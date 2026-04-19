/**
 * index.js
 * Purpose: Main entry point for claude-md-lint
 *          Orchestrates: scan → parse → apply rules → format output
 * Created: 2026-04-19
 */

import { existsSync, statSync } from 'fs';
import { resolve } from 'path';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

import { scanFile, scanDirectory } from './scanner.js';
import { parseFile } from './parser.js';
import {
  checkClaudeStructure,
  checkAgentsStructure,
  checkSkillStructure,
  checkAgentDefStructure,
} from './rules/structure.js';
import { checkPaths } from './rules/paths.js';
import { checkPermissions } from './rules/permissions.js';
import { generateStats } from './rules/stats.js';
import { formatText, formatJson } from './formatter.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgPath = join(__dirname, '../package.json');
const VERSION = JSON.parse(readFileSync(pkgPath, 'utf8')).version;

/**
 * lint 実行のメイン関数
 * @param {string} targetPath   対象ディレクトリまたはファイルパス
 * @param {object} options      CLIオプション
 * @returns {Promise<LintResult>}
 */
export async function run(targetPath, options = {}) {
  const absTarget = resolve(targetPath);

  // 対象が存在するか確認
  if (!existsSync(absTarget)) {
    throw new Error(`Path not found: ${absTarget}`);
  }

  const isFile = statSync(absTarget).isFile();
  const rootDir = isFile ? dirname(absTarget) : absTarget;

  // ファイルスキャン
  let scanResults;
  if (isFile) {
    scanResults = scanFile(absTarget);
  } else {
    scanResults = scanDirectory(absTarget);
  }

  if (scanResults.length === 0) {
    const result = {
      version: VERSION,
      scannedAt: new Date().toISOString(),
      files: [],
      summary: { files: 0, errors: 0, warnings: 0, info: 0 },
    };
    if (options.format === 'json') {
      formatJson(result, rootDir);
    } else {
      formatText(result, rootDir, options);
    }
    return result;
  }

  // 検出されたエージェント名リスト（権限チェック用）
  const knownAgents = extractKnownAgentNames(scanResults);

  // 各ファイルを lint
  const fileResults = [];
  for (const scanResult of scanResults) {
    const fileResult = await lintFile(scanResult, rootDir, knownAgents, options);
    fileResults.push(fileResult);
  }

  // サマリー集計
  const summary = {
    files: fileResults.length,
    errors: 0,
    warnings: 0,
    info: 0,
  };
  for (const f of fileResults) {
    for (const issue of f.issues) {
      if (issue.severity === 'error') summary.errors++;
      else if (issue.severity === 'warn') summary.warnings++;
      else if (issue.severity === 'info') summary.info++;
    }
  }

  const result = {
    version: VERSION,
    scannedAt: new Date().toISOString(),
    files: fileResults,
    summary,
  };

  // フォーマット出力
  if (options.format === 'json') {
    formatJson(result, rootDir);
  } else {
    formatText(result, rootDir, options);
  }

  return result;
}

/**
 * 単一ファイルの lint を実行
 */
async function lintFile(scanResult, rootDir, knownAgents, options) {
  const { path: filePath, type } = scanResult;

  let parsed;
  try {
    parsed = parseFile(filePath);
  } catch (err) {
    return {
      path: filePath,
      type,
      lines: 0,
      issues: [{
        severity: 'error',
        message: `Failed to parse file: ${err.message}`,
        line: null,
        rule: 'parse/error',
      }],
    };
  }

  const issues = [];

  // 1. 構造チェック
  switch (type) {
    case 'claude':
      issues.push(...checkClaudeStructure(parsed));
      break;
    case 'agents':
      issues.push(...checkAgentsStructure(parsed));
      // エージェントファイルではspawn権限チェックも実行
      issues.push(...checkPermissions(parsed, knownAgents));
      break;
    case 'skill':
      issues.push(...checkSkillStructure(parsed));
      break;
    case 'agent-def':
      issues.push(...checkAgentDefStructure(parsed));
      break;
    default:
      // unknown type: 基本チェックのみ
      break;
  }

  // 2. パス参照チェック（全ファイル共通）
  issues.push(...checkPaths(parsed.pathRefs, filePath, rootDir));

  // 3. 統計情報（全ファイル共通）
  issues.push(...generateStats(parsed));

  // issueを severity 順にソート（error > warn > info）
  const severityOrder = { error: 0, warn: 1, info: 2 };
  issues.sort((a, b) => {
    const so = (severityOrder[a.severity] ?? 3) - (severityOrder[b.severity] ?? 3);
    if (so !== 0) return so;
    return (a.line ?? Infinity) - (b.line ?? Infinity);
  });

  return {
    path: filePath,
    type,
    lines: parsed.lineCount,
    issues,
  };
}

/**
 * スキャン結果からエージェント名を抽出
 * ファイル名（.claude/agents/xxx.md）から名前を抜く
 */
function extractKnownAgentNames(scanResults) {
  const names = [];
  for (const r of scanResults) {
    const parts = r.path.replace(/\\/g, '/').split('/');
    const fileName = parts[parts.length - 1].replace('.md', '');
    // .claude/agents/ 配下のファイル名をエージェント名として登録
    if (parts.includes('agents') && fileName !== 'AGENTS') {
      names.push(fileName);
    }
    // agents/ ディレクトリ配下の AGENTS.md の親ディレクトリ名も登録
    if (fileName === 'AGENTS') {
      const parentDir = parts[parts.length - 2];
      if (parentDir && parentDir !== 'workspace' && parentDir !== '.') {
        names.push(parentDir);
      }
    }
  }
  return names;
}
