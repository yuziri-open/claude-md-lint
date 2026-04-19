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
 * Main entry function for running lint
 * @param {string} targetPath   target directory or file path
 * @param {object} options      CLI options
 * @returns {Promise<LintResult>}
 */
export async function run(targetPath, options = {}) {
  const absTarget = resolve(targetPath);

  // Verify the target exists
  if (!existsSync(absTarget)) {
    throw new Error(`Path not found: ${absTarget}`);
  }

  const isFile = statSync(absTarget).isFile();
  const rootDir = isFile ? dirname(absTarget) : absTarget;

  // Scan for files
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

  // List of discovered agent names (used for permission checks)
  const knownAgents = extractKnownAgentNames(scanResults);

  // Lint each file
  const fileResults = [];
  for (const scanResult of scanResults) {
    const fileResult = await lintFile(scanResult, rootDir, knownAgents, options);
    fileResults.push(fileResult);
  }

  // Aggregate summary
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

  // Formatted output
  if (options.format === 'json') {
    formatJson(result, rootDir);
  } else {
    formatText(result, rootDir, options);
  }

  return result;
}

/**
 * Run lint on a single file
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

  // 1. Structure checks
  switch (type) {
    case 'claude':
      issues.push(...checkClaudeStructure(parsed));
      break;
    case 'agents':
      issues.push(...checkAgentsStructure(parsed));
      // Also run spawn permission checks for agent files
      issues.push(...checkPermissions(parsed, knownAgents));
      break;
    case 'skill':
      issues.push(...checkSkillStructure(parsed));
      break;
    case 'agent-def':
      issues.push(...checkAgentDefStructure(parsed));
      break;
    default:
      // unknown type: basic checks only
      break;
  }

  // 2. Path reference checks (all file types)
  issues.push(...checkPaths(parsed.pathRefs, filePath, rootDir));

  // 3. Statistics (all file types)
  issues.push(...generateStats(parsed));

  // Sort issues by severity (error > warn > info)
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
 * Extract agent names from scan results
 * Derive names from filenames under .claude/agents/xxx.md
 */
function extractKnownAgentNames(scanResults) {
  const names = [];
  for (const r of scanResults) {
    const parts = r.path.replace(/\\/g, '/').split('/');
    const fileName = parts[parts.length - 1].replace('.md', '');
    // Register filenames under .claude/agents/ as agent names
    if (parts.includes('agents') && fileName !== 'AGENTS') {
      names.push(fileName);
    }
    // Also register the parent directory name of AGENTS.md under agents/
    if (fileName === 'AGENTS') {
      const parentDir = parts[parts.length - 2];
      if (parentDir && parentDir !== 'workspace' && parentDir !== '.') {
        names.push(parentDir);
      }
    }
  }
  return names;
}
