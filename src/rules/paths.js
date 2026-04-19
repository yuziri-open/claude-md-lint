/**
 * rules/paths.js
 * Purpose: Validate file path references found inside Markdown files
 * Created: 2026-04-19
 *
 * Logic:
 *   1. Receive pre-parsed path reference list
 *   2. Check whether each path exists on disk
 *   3. Report missing paths as errors
 */

import { existsSync } from 'fs';
import { resolve, join, isAbsolute, dirname } from 'path';

/**
 * Run path reference checks
 * @param {PathRef[]} pathRefs   path references extracted by parser.js
 * @param {string}   filePath   absolute path of the target file
 * @param {string}   rootDir    absolute path of the project root
 * @returns {Issue[]}
 */
export function checkPaths(pathRefs, filePath, rootDir) {
  const issues = [];
  const fileDir = dirname(filePath);

  for (const ref of pathRefs) {
    const { path: refPath, rawPath, line, source } = ref;

    // Skip patterns that should not be checked
    if (shouldSkip(refPath)) continue;

    // Resolve path (try absolute / project-root-relative / file-relative in order)
    const candidates = resolveCandidates(refPath, fileDir, rootDir);
    const exists = candidates.some(p => existsSync(p));

    if (!exists) {
      issues.push({
        severity: 'error',
        message: `Path reference not found: ${rawPath}`,
        line,
        rule: 'paths/broken-reference',
        suggestion: `Verify the path exists relative to project root (${rootDir})`,
        meta: { candidates },
      });
    }
  }

  // Summary statistics
  const broken = issues.length;
  const total = pathRefs.filter(r => !shouldSkip(r.path)).length;
  if (total > 0) {
    issues.push({
      severity: 'info',
      message: `${total} path references, ${broken} broken`,
      line: null,
      rule: 'paths/stats',
    });
  }

  return issues;
}

/**
 * Path patterns that should be skipped
 */
function shouldSkip(refPath) {
  if (!refPath) return true;
  // Placeholders (YYYY-MM-DD, {xxx}, YOUR_xxx, example, etc.)
  if (refPath.includes('YOUR_') || refPath.includes('example') || refPath.includes('...')) return true;
  if (/YYYY|MM-DD|\{[^}]+\}/.test(refPath)) return true;
  // Generic placeholder segments (task-name, client-name, etc.)
  if (/task-name|client-name|category|series-name/.test(refPath)) return true;
  // URL
  if (refPath.startsWith('http://') || refPath.startsWith('https://')) return true;
  // localhost URL paths (API endpoints, etc.)
  if (/^\/api\//.test(refPath) || /localhost/.test(refPath)) return true;
  // Anchor-only references
  if (refPath.startsWith('#')) return true;
  // Environment variable references
  if (refPath.startsWith('$') || refPath.startsWith('%')) return true;
  // Short strings without extension (command flags, etc.)
  if (!refPath.includes('/') && !refPath.includes('\\') && !/\.[a-zA-Z]{1,6}$/.test(refPath)) return true;
  // Clearly a code snippet (contains brackets, etc.)
  if (/[(){}[\]<>]/.test(refPath)) return true;
  // node_modules and similar
  if (refPath.includes('node_modules')) return true;
  // Pipe-delimited table cells (false positive from Markdown tables)
  if (refPath.includes(' | ') || refPath.includes('|')) return true;
  // Contains spaces but no extension (false positive from command lines)
  if (refPath.includes(' ') && !/\.[a-zA-Z]{1,6}$/.test(refPath)) return true;
  return false;
}

/**
 * Generate multiple path candidates to check
 * Try in order: absolute path → project-root-relative → file-relative
 */
function resolveCandidates(refPath, fileDir, rootDir) {
  const normalized = refPath.replace(/\\/g, '/');
  const candidates = [];

  if (isAbsolute(refPath)) {
    // Use absolute path as-is
    candidates.push(refPath);
    // Also try converting Windows drive-letter paths
    candidates.push(refPath.replace(/\\/g, '/'));
  } else {
    // Relative to project root
    candidates.push(resolve(rootDir, normalized));
    // Relative to the file's own directory
    candidates.push(resolve(fileDir, normalized));
  }

  return candidates;
}
