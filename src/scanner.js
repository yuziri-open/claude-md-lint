/**
 * scanner.js
 * Purpose: Auto-discover CLAUDE.md / AGENTS.md / SKILL.md from a project root
 * Created: 2026-04-19
 */

import { readdirSync, statSync, existsSync } from 'fs';
import { join, resolve, sep } from 'path';

/**
 * 対象ファイルのパターン定義
 */
const TARGET_PATTERNS = [
  // Root-level files
  { pattern: 'CLAUDE.md', priority: 1, type: 'claude' },
  { pattern: '.claude/CLAUDE.md', priority: 1, type: 'claude' },
  { pattern: 'AGENTS.md', priority: 1, type: 'agents' },
];

/**
 * 再帰スキャン対象のディレクトリ名（除外リスト）
 */
const EXCLUDE_DIRS = new Set([
  'node_modules',
  '.git',
  '.svn',
  'dist',
  'build',
  '.next',
  'out',
  '__pycache__',
  '.venv',
  'venv',
]);

/**
 * 対象ファイル名のセット（再帰スキャン用）
 */
const TARGET_FILENAMES = new Set(['CLAUDE.md', 'AGENTS.md', 'SKILL.md']);

/**
 * 単一ファイルのスキャン
 * @param {string} filePath
 * @returns {ScanResult[]}
 */
export function scanFile(filePath) {
  const absPath = resolve(filePath);
  if (!existsSync(absPath)) {
    throw new Error(`File not found: ${absPath}`);
  }
  const name = absPath.split(sep).pop();
  const type = detectFileType(name);
  return [{ path: absPath, type, priority: 1 }];
}

/**
 * ディレクトリ内の対象ファイルを全て検出
 * @param {string} rootDir
 * @returns {ScanResult[]}
 */
export function scanDirectory(rootDir) {
  const absRoot = resolve(rootDir);
  if (!existsSync(absRoot)) {
    throw new Error(`Directory not found: ${absRoot}`);
  }

  const found = new Map(); // path -> ScanResult（重複防止）

  // 優先パターンを先に確認
  for (const { pattern, priority, type } of TARGET_PATTERNS) {
    const fullPath = join(absRoot, ...pattern.split('/'));
    if (existsSync(fullPath)) {
      found.set(fullPath, { path: fullPath, type, priority });
    }
  }

  // .claude/agents/ ディレクトリのエージェント定義ファイル
  const agentsDir = join(absRoot, '.claude', 'agents');
  if (existsSync(agentsDir)) {
    try {
      const agentFiles = readdirSync(agentsDir);
      for (const f of agentFiles) {
        if (f.endsWith('.md')) {
          const fullPath = join(agentsDir, f);
          if (!found.has(fullPath)) {
            found.set(fullPath, { path: fullPath, type: 'agent-def', priority: 3 });
          }
        }
      }
    } catch {
      // 読み取れない場合はスキップ
    }
  }

  // 再帰スキャン（深さ制限: 6）
  const recursive = collectRecursive(absRoot, absRoot, 0, 6);
  for (const result of recursive) {
    if (!found.has(result.path)) {
      found.set(result.path, result);
    }
  }

  // 優先度でソート
  return [...found.values()].sort((a, b) => a.priority - b.priority);
}

/**
 * 再帰的にファイルを収集
 */
function collectRecursive(rootDir, currentDir, depth, maxDepth) {
  if (depth > maxDepth) return [];
  const results = [];

  let entries;
  try {
    entries = readdirSync(currentDir);
  } catch {
    return [];
  }

  for (const entry of entries) {
    if (EXCLUDE_DIRS.has(entry)) continue;

    const fullPath = join(currentDir, entry);
    let stat;
    try {
      stat = statSync(fullPath);
    } catch {
      continue;
    }

    if (stat.isDirectory()) {
      results.push(...collectRecursive(rootDir, fullPath, depth + 1, maxDepth));
    } else if (stat.isFile() && TARGET_FILENAMES.has(entry)) {
      const type = detectFileType(entry);
      // priorityは深さに応じて変える（浅いほど高優先）
      results.push({ path: fullPath, type, priority: 10 + depth });
    }
  }

  return results;
}

/**
 * ファイル名からタイプを判定
 */
function detectFileType(filename) {
  const lower = filename.toLowerCase();
  if (lower === 'claude.md') return 'claude';
  if (lower === 'agents.md') return 'agents';
  if (lower === 'skill.md') return 'skill';
  return 'unknown';
}
