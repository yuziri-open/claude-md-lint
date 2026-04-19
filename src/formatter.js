/**
 * formatter.js
 * Purpose: Render lint results as human-readable text or machine-readable JSON
 * Created: 2026-04-19
 */

import { relative, sep } from 'path';

const SEVERITY_ICON = {
  error: '✗',
  warn: '!',
  info: 'i',
};

const SEVERITY_PREFIX = {
  error: 'error',
  warn: ' warn',
  info: ' info',
};

/**
 * Output results in text format
 * @param {LintResult} result
 * @param {string} rootDir
 * @param {object} options
 * @returns {void}
 */
export function formatText(result, rootDir, options = {}) {
  const useColor = options.color !== false && process.stdout.isTTY;
  const c = useColor ? colors : noColors;
  const showFix = options.fixSuggestions;

  console.log('');
  console.log(`${c.bold('claude-md-lint')} v${result.version}`);
  console.log('');

  if (result.files.length === 0) {
    console.log(c.yellow('No CLAUDE.md / AGENTS.md / SKILL.md files found.'));
    console.log('');
    return;
  }

  for (const file of result.files) {
    const relPath = safeRelative(rootDir, file.path);
    const lineInfo = `(${file.lines} lines)`;
    console.log(`${c.cyan('File')} ${c.bold(relPath)} ${c.dim(lineInfo)}`);

    if (file.issues.length === 0) {
      console.log(`  ${c.green('+')} All checks passed`);
    } else {
      for (const issue of file.issues) {
        const icon = SEVERITY_ICON[issue.severity] || '?';
        const prefix = SEVERITY_PREFIX[issue.severity] || issue.severity;
        const lineStr = issue.line ? `:${issue.line}` : '';

        let line = `  `;
        if (issue.severity === 'error') {
          line += c.red(`${icon} ${prefix}${lineStr}`);
        } else if (issue.severity === 'warn') {
          line += c.yellow(`${icon} ${prefix}${lineStr}`);
        } else {
          line += c.dim(`${icon} ${prefix}${lineStr}`);
        }
        line += `: ${issue.message}`;

        console.log(line);

        if (showFix && issue.suggestion) {
          console.log(c.dim(`         Fix: ${issue.suggestion}`));
        }
      }
    }
    console.log('');
  }

  // Summary
  const s = result.summary;
  const statusIcon = s.errors > 0 ? c.red('FAIL') : (s.warnings > 0 ? c.yellow('WARN') : c.green('OK'));
  console.log(`Summary: ${statusIcon}`);
  console.log(`  Files scanned : ${s.files}`);
  console.log(`  Errors        : ${s.errors > 0 ? c.red(String(s.errors)) : s.errors}`);
  console.log(`  Warnings      : ${s.warnings > 0 ? c.yellow(String(s.warnings)) : s.warnings}`);
  console.log(`  Info          : ${s.info}`);
  console.log('');
}

/**
 * Output results in JSON format
 * @param {LintResult} result
 * @param {string} rootDir
 * @returns {void}
 */
export function formatJson(result, rootDir) {
  const output = {
    version: result.version,
    scannedAt: result.scannedAt,
    rootDir,
    files: result.files.map(f => ({
      path: f.path,
      relativePath: safeRelative(rootDir, f.path),
      lines: f.lines,
      type: f.type,
      issues: f.issues.map(i => ({
        severity: i.severity,
        message: i.message,
        line: i.line ?? null,
        rule: i.rule ?? null,
        suggestion: i.suggestion ?? null,
      })),
    })),
    summary: result.summary,
  };
  console.log(JSON.stringify(output, null, 2));
}

/**
 * Get relative path safely (return full path on failure)
 */
function safeRelative(from, to) {
  try {
    return relative(from, to).replace(/\\/g, '/');
  } catch {
    return to;
  }
}

// Color helpers (ANSI escape codes)
const colors = {
  red: s => `\x1b[31m${s}\x1b[0m`,
  green: s => `\x1b[32m${s}\x1b[0m`,
  yellow: s => `\x1b[33m${s}\x1b[0m`,
  cyan: s => `\x1b[36m${s}\x1b[0m`,
  bold: s => `\x1b[1m${s}\x1b[0m`,
  dim: s => `\x1b[2m${s}\x1b[0m`,
};

const noColors = {
  red: s => s,
  green: s => s,
  yellow: s => s,
  cyan: s => s,
  bold: s => s,
  dim: s => s,
};
