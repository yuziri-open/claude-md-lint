/**
 * rules/stats.js
 * Purpose: Report file statistics as info-level issues
 * Created: 2026-04-19
 */

/**
 * Generate info-level issues reporting file statistics
 * @param {ParseResult} parsed
 * @returns {Issue[]}
 */
export function generateStats(parsed) {
  const issues = [];
  const { lineCount, sections, pathRefs, images, tables, codeBlocks } = parsed;

  issues.push({
    severity: 'info',
    message: `${lineCount} lines, ${sections.length} sections, ${tables.length} tables`,
    line: null,
    rule: 'stats/overview',
  });

  if (images.length > 0) {
    issues.push({
      severity: 'info',
      message: `${images.length} image reference(s) found`,
      line: null,
      rule: 'stats/images',
    });
  }

  if (codeBlocks.length > 0) {
    issues.push({
      severity: 'info',
      message: `${codeBlocks.length} code block(s) found`,
      line: null,
      rule: 'stats/code-blocks',
    });
  }

  return issues;
}
