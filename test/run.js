/**
 * test/run.js
 * Purpose: Basic functionality tests for claude-md-lint
 * Created: 2026-04-19
 */

import { run } from '../src/index.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  + PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  x FAIL: ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

console.log('Running claude-md-lint tests...\n');

// Test 1: A valid CLAUDE.md produces no errors
await test('Valid CLAUDE.md has no errors', async () => {
  const result = await run(join(__dirname, 'fixtures/valid-claude.md'), { format: 'text' });
  const errorCount = result.files[0].issues.filter(i => i.severity === 'error').length;
  assert(errorCount === 0, `Expected 0 errors, got ${errorCount}`);
});

// Test 2: Broken path references are detected
await test('Broken path references are detected as errors', async () => {
  const result = await run(join(__dirname, 'fixtures/broken-paths.md'), { format: 'text' });
  const errors = result.files[0].issues.filter(i => i.severity === 'error');
  const brokenPathErrors = errors.filter(i => i.rule === 'paths/broken-reference');
  assert(brokenPathErrors.length >= 1, `Expected at least 1 broken path error, got ${brokenPathErrors.length}`);
});

// Test 3: JSON output returns a valid JSON structure
await test('JSON format output is valid JSON structure', async () => {
  const result = await run(join(__dirname, 'fixtures/valid-claude.md'), { format: 'json' });
  assert(result.version, 'Missing version');
  assert(result.scannedAt, 'Missing scannedAt');
  assert(Array.isArray(result.files), 'files should be array');
  assert(typeof result.summary === 'object', 'summary should be object');
  assert(typeof result.summary.errors === 'number', 'summary.errors should be number');
});

// Test 4: Summary counts match actual issue counts
await test('Summary counts match actual issues', async () => {
  const result = await run(join(__dirname, 'fixtures/broken-paths.md'), { format: 'text' });
  let actualErrors = 0, actualWarns = 0, actualInfo = 0;
  for (const f of result.files) {
    for (const i of f.issues) {
      if (i.severity === 'error') actualErrors++;
      else if (i.severity === 'warn') actualWarns++;
      else if (i.severity === 'info') actualInfo++;
    }
  }
  assert(result.summary.errors === actualErrors, `errors mismatch: ${result.summary.errors} vs ${actualErrors}`);
  assert(result.summary.warnings === actualWarns, `warnings mismatch`);
  assert(result.summary.info === actualInfo, `info mismatch`);
});

console.log(`\nResults: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
