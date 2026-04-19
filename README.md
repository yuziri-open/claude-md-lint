# claude-md-lint

Linter & Validator for `CLAUDE.md`, `AGENTS.md`, and `SKILL.md` files.

Claude Code / multi-agent projects rely on these markdown files as the "source code" for agent behavior — but until now there's been no validation. `claude-md-lint` catches broken path references, missing sections, and spawn permission inconsistencies before they cause runtime failures.

## Features

- **File detection**: Auto-discovers `CLAUDE.md`, `AGENTS.md`, `SKILL.md`, and `.claude/agents/*.md`
- **Structure checks**: Validates required sections per file type
- **Path reference validation**: Detects broken file paths referenced inside markdown
- **Spawn permission analysis**: Checks agent roster consistency and circular references
- **Statistics**: Line count, section count, table count per file
- **CI-friendly**: Exit code 0 = no errors, Exit code 1 = errors found
- **JSON output**: Machine-readable results for CI integration
- **Fix suggestions**: Optional hints for resolving detected issues
- **Cross-platform**: Works on Windows and Unix (normalizes path separators)

## Installation

```bash
# Run directly without installation (recommended)
npx claude-md-lint .

# Or install globally
npm install -g claude-md-lint
```

## Usage

```bash
# Validate all CLAUDE.md/AGENTS.md/SKILL.md in the project
npx claude-md-lint .

# Validate a specific file
npx claude-md-lint CLAUDE.md

# JSON output (for CI/scripts)
npx claude-md-lint . --format json

# Strict mode (warnings also cause exit code 1)
npx claude-md-lint . --strict

# Show fix suggestions
npx claude-md-lint . --fix-suggestions

# Disable color output
npx claude-md-lint . --no-color
```

## Example Output

```
claude-md-lint v1.0.0

File CLAUDE.md (78 lines)
  x error:62: Path reference not found: workspace/memory/YYYY-MM-DD.md
  i  info: 10 path references, 1 broken
  i  info: 78 lines, 13 sections, 1 tables

File workspace/CLAUDE.md (329 lines)
  x error:44: Path reference not found: extract-session-learnings.js
  ! warn: Agent "codex" in spawn table but no AGENTS.md/agent definition found
  i  info: 22 path references, 13 broken
  i  info: 329 lines, 36 sections, 7 tables

Summary: FAIL
  Files scanned : 2
  Errors        : 14
  Warnings      : 1
  Info          : 4
```

## Rules Reference

### CLAUDE.md rules

| Rule | Severity | Description |
|------|----------|-------------|
| `claude/file-too-long` | warn | File exceeds 200 lines — consider splitting |
| `claude/missing-description` | warn | No top-level heading found |
| `claude/no-tech-stack` | info | No technology stack section detected |
| `claude/no-conventions` | info | No coding conventions section detected |

### AGENTS.md rules

| Rule | Severity | Description |
|------|----------|-------------|
| `agents/file-too-long` | warn | File exceeds 500 lines — consider splitting |
| `agents/missing-roster` | warn | No agent roster table found |
| `agents/no-workflow` | info | No workflow/flow definition section detected |
| `agents/no-path-conventions` | info | No file path conventions section detected |
| `permissions/circular-reference` | error | Circular spawn reference (A spawns B spawns A) |
| `permissions/undefined-agent` | warn | Agent in spawn table but no definition file found |

### SKILL.md rules

| Rule | Severity | Description |
|------|----------|-------------|
| `skill/file-too-long` | warn | Skill file exceeds 150 lines |
| `skill/missing-purpose` | warn | No purpose/overview section found |

### Path rules (all files)

| Rule | Severity | Description |
|------|----------|-------------|
| `paths/broken-reference` | error | Referenced file/path does not exist |
| `paths/stats` | info | Summary of total and broken path references |

### Statistics rules (all files)

| Rule | Severity | Description |
|------|----------|-------------|
| `stats/overview` | info | Line count, section count, table count |
| `stats/images` | info | Number of image references |
| `stats/code-blocks` | info | Number of code blocks |

## Claude Code Integration

Add to your project's `.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit",
        "hooks": [
          {
            "type": "command",
            "command": "node /path/to/claude-md-lint/bin/cli.js . --format json"
          }
        ]
      }
    ]
  }
}
```

Or add a validation step to your CI pipeline:

```yaml
# .github/workflows/claude-lint.yml
- name: Lint Claude configuration
  run: npx claude-md-lint . --strict
```

## JSON Output Schema

```json
{
  "version": "1.0.0",
  "scannedAt": "2026-04-19T07:30:00Z",
  "rootDir": "/path/to/project",
  "files": [
    {
      "path": "/abs/path/to/CLAUDE.md",
      "relativePath": "CLAUDE.md",
      "lines": 245,
      "type": "claude",
      "issues": [
        {
          "severity": "error",
          "message": "Path reference not found: workspace/scripts/foo.js",
          "line": 42,
          "rule": "paths/broken-reference",
          "suggestion": "Verify the path exists relative to project root"
        }
      ]
    }
  ],
  "summary": {
    "files": 5,
    "errors": 2,
    "warnings": 3,
    "info": 4
  }
}
```

File types in output: `claude` | `agents` | `skill` | `agent-def` | `unknown`

## Contributing

`claude-md-lint` is designed as a companion to any project that uses Claude Code, including single-agent and multi-agent setups.

Contributions are welcome:
1. Fork the repository
2. Create a feature branch (`git checkout -b feature/new-rule`)
3. Add your rule in `src/rules/`
4. Add test fixtures in `test/fixtures/`
5. Run `npm test` to verify
6. Submit a pull request

### Adding a Custom Rule

Rules are simple functions that receive a `ParseResult` and return `Issue[]`:

```js
// src/rules/my-rule.js
export function checkMyRule(parsed) {
  const issues = [];
  if (!parsed.raw.includes('my-required-section')) {
    issues.push({
      severity: 'warn',
      message: 'Missing required section: my-required-section',
      line: null,
      rule: 'custom/my-rule',
      suggestion: 'Add a section titled "my-required-section"',
    });
  }
  return issues;
}
```

Then register it in `src/index.js` inside `lintFile()`.

## License

MIT
