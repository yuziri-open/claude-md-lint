/**
 * scanner.js
 * Purpose: Auto-discover CLAUDE.md / AGENTS.md / SKILL.md from a project root
 * Created: 2026-04-19
 */

import { readdirSync, statSync, existsSync } from 'fs';
import { join, resolve, sep } from 'path';

/**
 * Target file pattern definitions
 */
const TARGET_PATTERNS = [
  // Root-level files
  { pattern: 'CLAUDE.md', priority: 1, type: 'claude' },
  { pattern: '.claude/CLAUDE.md', priority: 1, type: 'claude' },
  { pattern: 'AGENTS.md', priority: 1, type: 'agents' },
];

/**
 * Directory names excluded from recursive scanning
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
 * Set of target filenames for recursive scanning
 */
const TARGET_FILENAMES = new Set(['CLAUDE.md', 'AGENTS.md', 'SKILL.md']);

/**
 * Scan a single file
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
 * Detect all target files within a directory
 * @param {string} rootDir
 * @returns {ScanResult[]}
 */
export function scanDirectory(rootDir) {
  const absRoot = resolve(rootDir);
  if (!existsSync(absRoot)) {
    throw new Error(`Directory not found: ${absRoot}`);
  }

  const found = new Map(); // path -> ScanResult (deduplication)

  // Check priority patterns first
  for (const { pattern, priority, type } of TARGET_PATTERNS) {
    const fullPath = join(absRoot, ...pattern.split('/'));
    if (existsSync(fullPath)) {
      found.set(fullPath, { path: fullPath, type, priority });
    }
  }

  // Agent definition files under .claude/agents/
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
      // Skip if unreadable
    }
  }

  // Recursive scan (depth limit: 6)
  const recursive = collectRecursive(absRoot, absRoot, 0, 6);
  for (const result of recursive) {
    if (!found.has(result.path)) {
      found.set(result.path, result);
    }
  }

  // Sort by priority
  return [...found.values()].sort((a, b) => a.priority - b.priority);
}

/**
 * Recursively collect files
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
      // Priority varies with depth (shallower = higher priority)
      results.push({ path: fullPath, type, priority: 10 + depth });
    }
  }

  return results;
}

/**
 * Determine file type from filename
 */
function detectFileType(filename) {
  const lower = filename.toLowerCase();
  if (lower === 'claude.md') return 'claude';
  if (lower === 'agents.md') return 'agents';
  if (lower === 'skill.md') return 'skill';
  return 'unknown';
}
