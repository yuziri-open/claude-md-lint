#!/usr/bin/env node
/**
 * claude-md-lint CLI
 * Purpose: CLI entry point for validating CLAUDE.md / AGENTS.md / SKILL.md files
 * Created: 2026-04-19
 */

import { program } from 'commander';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { run } from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8'));

program
  .name('claude-md-lint')
  .description('Linter & Validator for CLAUDE.md, AGENTS.md, and SKILL.md files')
  .version(pkg.version)
  .argument('<path>', 'Path to project root or specific file to lint')
  .option('--format <format>', 'Output format: text | json', 'text')
  .option('--strict', 'Treat warnings as errors (exit code 1 on any issue)')
  .option('--fix-suggestions', 'Show fix suggestions for detected issues')
  .option('--no-color', 'Disable colored output')
  .action(async (targetPath, options) => {
    try {
      const result = await run(targetPath, options);
      const hasErrors = result.summary.errors > 0;
      const shouldFail = hasErrors || (options.strict && result.summary.warnings > 0);
      process.exit(shouldFail ? 1 : 0);
    } catch (err) {
      console.error(`Fatal error: ${err.message}`);
      process.exit(2);
    }
  });

program.parse();
