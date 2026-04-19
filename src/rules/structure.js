/**
 * rules/structure.js
 * Purpose: Structural validation rules for CLAUDE.md / AGENTS.md / SKILL.md
 * Created: 2026-04-19
 *
 * severity: error | warn | info
 */

const CLAUDE_MD_WARN_LINES = 200;
const AGENTS_MD_WARN_LINES = 500;
const SKILL_MD_WARN_LINES = 150;

/**
 * CLAUDE.md structure checks
 * @param {ParseResult} parsed
 * @returns {Issue[]}
 */
export function checkClaudeStructure(parsed) {
  const issues = [];
  const { sections, lineCount, raw } = parsed;

  // File size warning
  if (lineCount > CLAUDE_MD_WARN_LINES) {
    issues.push({
      severity: 'warn',
      message: `File exceeds ${CLAUDE_MD_WARN_LINES} lines (${lineCount}) — consider splitting into imports`,
      line: null,
      rule: 'claude/file-too-long',
      suggestion: 'Split into multiple files and use `→ path/to/file` references',
    });
  }

  // Check for project description (first H1 or H2 heading)
  const hasH1 = sections.some(s => s.level === 1);
  const hasH2 = sections.some(s => s.level === 2);
  if (!hasH1 && !hasH2) {
    issues.push({
      severity: 'warn',
      message: 'No top-level heading (H1/H2) found — project description missing',
      line: null,
      rule: 'claude/missing-description',
      suggestion: 'Add a project title and 1-line description at the top',
    });
  }

  // Check for technology stack information
  const techKeywords = ['stack', 'tech', 'language', 'framework', 'node', 'python', 'typescript'];
  const hasTechSection = sections.some(s =>
    techKeywords.some(kw => s.title.toLowerCase().includes(kw))
  );
  const hasTechInContent = techKeywords.some(kw => raw.toLowerCase().includes(kw));
  if (!hasTechSection && !hasTechInContent) {
    issues.push({
      severity: 'info',
      message: 'No technology stack section detected',
      line: null,
      rule: 'claude/no-tech-stack',
      suggestion: 'Add a section describing the technology stack and environment',
    });
  }

  // Check for coding conventions section
  const styleKeywords = ['coding', 'convention', 'style', 'forbidden', 'rule'];
  const hasStyleSection = sections.some(s =>
    styleKeywords.some(kw => s.title.toLowerCase().includes(kw))
  );
  if (!hasStyleSection) {
    issues.push({
      severity: 'info',
      message: 'No coding conventions section detected',
      line: null,
      rule: 'claude/no-conventions',
      suggestion: 'Add a coding conventions or style guide section',
    });
  }

  return issues;
}

/**
 * AGENTS.md structure checks
 * @param {ParseResult} parsed
 * @returns {Issue[]}
 */
export function checkAgentsStructure(parsed) {
  const issues = [];
  const { sections, tables, lineCount, raw } = parsed;

  // File size warning
  if (lineCount > AGENTS_MD_WARN_LINES) {
    issues.push({
      severity: 'warn',
      message: `File exceeds ${AGENTS_MD_WARN_LINES} lines (${lineCount}) — consider splitting agent definitions`,
      line: null,
      rule: 'agents/file-too-long',
      suggestion: 'Move individual agent specs to separate files in .claude/agents/',
    });
  }

  // Check for agent roster (listing table)
  const hasRoster = tables.length > 0 ||
    ['agent roster', 'agent list', 'agents', '@'].some(kw =>
      raw.toLowerCase().includes(kw)
    );
  if (!hasRoster) {
    issues.push({
      severity: 'warn',
      message: 'No agent roster table found',
      line: null,
      rule: 'agents/missing-roster',
      suggestion: 'Add a table listing all agents with their roles and spawn methods',
    });
  }

  // Check for workflow/flow definitions
  const flowKeywords = ['workflow', 'flow', 'process', 'phase'];
  const hasFlow = sections.some(s =>
    flowKeywords.some(kw => s.title.toLowerCase().includes(kw))
  ) || flowKeywords.some(kw => raw.toLowerCase().includes(kw));
  if (!hasFlow) {
    issues.push({
      severity: 'info',
      message: 'No workflow/flow definition section detected',
      line: null,
      rule: 'agents/no-workflow',
      suggestion: 'Add a workflow section describing how agents collaborate',
    });
  }

  // Check for file path conventions
  const pathKeywords = ['path', 'directory', 'folder', 'output', 'workspace'];
  const hasPathConventions = sections.some(s =>
    pathKeywords.some(kw => s.title.toLowerCase().includes(kw))
  );
  if (!hasPathConventions) {
    issues.push({
      severity: 'info',
      message: 'No file path conventions section detected',
      line: null,
      rule: 'agents/no-path-conventions',
      suggestion: 'Add a section documenting file path conventions and output directories',
    });
  }

  return issues;
}

/**
 * SKILL.md structure checks
 * @param {ParseResult} parsed
 * @returns {Issue[]}
 */
export function checkSkillStructure(parsed) {
  const issues = [];
  const { sections, lineCount, raw } = parsed;

  // File size warning
  if (lineCount > SKILL_MD_WARN_LINES) {
    issues.push({
      severity: 'warn',
      message: `Skill file exceeds ${SKILL_MD_WARN_LINES} lines (${lineCount}) — consider simplifying`,
      line: null,
      rule: 'skill/file-too-long',
    });
  }

  // Check for purpose/overview section
  const purposeKeywords = ['purpose', 'overview', 'description', 'what'];
  const hasPurpose = sections.some(s =>
    purposeKeywords.some(kw => s.title.toLowerCase().includes(kw))
  ) || raw.toLowerCase().includes('when to use');
  if (!hasPurpose) {
    issues.push({
      severity: 'warn',
      message: 'No purpose/overview section in SKILL.md',
      line: null,
      rule: 'skill/missing-purpose',
      suggestion: 'Add a section explaining what this skill does and when to use it',
    });
  }

  return issues;
}

/**
 * Generic agent definition file check (.claude/agents/*.md)
 * @param {ParseResult} parsed
 * @returns {Issue[]}
 */
export function checkAgentDefStructure(parsed) {
  const issues = [];
  const { sections, raw, lineCount } = parsed;

  if (lineCount > 300) {
    issues.push({
      severity: 'warn',
      message: `Agent definition file exceeds 300 lines (${lineCount})`,
      line: null,
      rule: 'agent-def/file-too-long',
    });
  }

  // Check for role definition
  const roleKeywords = ['role', 'identity', 'who', 'agent'];
  const hasRole = sections.some(s =>
    roleKeywords.some(kw => s.title.toLowerCase().includes(kw))
  ) || roleKeywords.slice(0, 3).some(kw => raw.toLowerCase().includes(kw));

  if (!hasRole) {
    issues.push({
      severity: 'info',
      message: 'No role/identity section found in agent definition',
      line: null,
      rule: 'agent-def/missing-role',
    });
  }

  return issues;
}
