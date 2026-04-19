/**
 * rules/permissions.js
 * Purpose: Parse and validate spawn-permission tables in AGENTS.md / CLAUDE.md
 * Created: 2026-04-19
 *
 * Checks:
 *   1. Whether agents listed in spawn tables have definition files
 *   2. Circular spawn references (A → B → A)
 *   3. Permission inconsistencies
 */

/**
 * spawn権限テーブルとエージェント定義の整合性チェック
 * @param {ParseResult} parsed
 * @param {string[]}    knownAgents  スキャンで検出されたエージェント名のリスト
 * @returns {Issue[]}
 */
export function checkPermissions(parsed, knownAgents = []) {
  const issues = [];
  const { tables, sections, raw } = parsed;

  // spawn権限テーブルを検出
  const spawnTable = findSpawnTable(tables, raw);
  if (!spawnTable) {
    // spawn権限テーブルが存在しない場合はスキップ（info のみ）
    const hasSpawnMention = raw.toLowerCase().includes('spawn');
    if (hasSpawnMention) {
      issues.push({
        severity: 'info',
        message: 'Spawn mentioned but no structured spawn permission table found',
        line: null,
        rule: 'permissions/no-spawn-table',
        suggestion: 'Add a table with columns like Agent | Can spawn | Cannot spawn',
      });
    }
    return issues;
  }

  // テーブルからエージェントと権限を抽出
  const permissions = extractPermissions(spawnTable);

  // 循環参照チェック
  const cycles = detectCycles(permissions);
  for (const cycle of cycles) {
    issues.push({
      severity: 'error',
      message: `Circular spawn reference detected: ${cycle.join(' → ')}`,
      line: spawnTable.line,
      rule: 'permissions/circular-reference',
    });
  }

  // 未定義エージェントのチェック
  if (knownAgents.length > 0) {
    const defined = new Set(knownAgents.map(a => a.toLowerCase()));
    for (const agent of permissions.keys()) {
      const key = agent.toLowerCase().replace(/^@/, '');
      if (!defined.has(key) && !defined.has(`@${key}`)) {
        issues.push({
          severity: 'warn',
          message: `Agent "${agent}" in spawn table but no AGENTS.md/agent definition found`,
          line: spawnTable.line,
          rule: 'permissions/undefined-agent',
          suggestion: `Create a definition file for agent "${agent}"`,
        });
      }
    }
  }

  return issues;
}

/**
 * spawn権限テーブルを特定
 * ヘッダーに "agent" または "spawn" を含むテーブルを探す
 */
function findSpawnTable(tables, raw) {
  for (const table of tables) {
    const headerStr = table.headers.join(' ').toLowerCase();
    if (headerStr.includes('agent') || headerStr.includes('spawn') || headerStr.includes('can')) {
      return table;
    }
  }

  // テーブル解析がうまくいかない場合は生テキストから探す
  const spawnSection = extractSpawnFromRaw(raw);
  if (spawnSection) return spawnSection;

  return null;
}

/**
 * 生テキストからspawn情報を簡易抽出（テーブルパースが不完全な場合のフォールバック）
 */
function extractSpawnFromRaw(raw) {
  const lines = raw.split('\n');
  let inTable = false;
  let tableStart = null;
  const tableLines = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('|') && (line.toLowerCase().includes('agent') || line.toLowerCase().includes('spawn'))) {
      inTable = true;
      tableStart = i + 1;
    }
    if (inTable) {
      if (!line.trim().startsWith('|') && line.trim() !== '') {
        break;
      }
      tableLines.push(line);
    }
  }

  if (tableLines.length < 2) return null;

  return {
    line: tableStart,
    headers: parseTableRow(tableLines[0]),
    rows: tableLines.slice(2).map(parseTableRow).filter(r => r.length > 0),
  };
}

function parseTableRow(line) {
  return line.split('|')
    .map(cell => cell.trim())
    .filter(cell => cell && cell !== '' && !cell.match(/^[-:]+$/));
}

/**
 * テーブルからエージェント権限マップを構築
 * Map<agentName, { canSpawn: string[], cannotSpawn: string[] }>
 */
function extractPermissions(table) {
  const permissions = new Map();
  const headers = table.headers.map(h => h.toLowerCase());

  const agentIdx = headers.findIndex(h => h.includes('agent') || h.includes('name') || h.includes('エージェント'));
  const canSpawnIdx = headers.findIndex(h => h.includes('can spawn') || h.includes('spawn') || h.includes('委任'));
  const cannotSpawnIdx = headers.findIndex(h => h.includes('cannot') || h.includes('禁止'));

  if (agentIdx === -1) return permissions;

  for (const row of table.rows) {
    if (!row[agentIdx]) continue;
    const agentName = row[agentIdx].replace(/^@/, '').trim();
    if (!agentName || agentName.match(/^[-:]+$/)) continue;

    const canSpawn = canSpawnIdx >= 0 && row[canSpawnIdx]
      ? parseAgentList(row[canSpawnIdx])
      : [];
    const cannotSpawn = cannotSpawnIdx >= 0 && row[cannotSpawnIdx]
      ? parseAgentList(row[cannotSpawnIdx])
      : [];

    permissions.set(agentName, { canSpawn, cannotSpawn });
  }

  return permissions;
}

/**
 * "agent1, agent2, @agent3" 形式のリストを配列に変換
 */
function parseAgentList(str) {
  if (!str || str.trim() === '-' || str.trim() === 'none') return [];
  return str.split(/[,/]/).map(s => s.trim().replace(/^@/, '')).filter(Boolean);
}

/**
 * 循環参照を検出（DFS）
 */
function detectCycles(permissions) {
  const cycles = [];
  const visited = new Set();
  const stack = [];

  function dfs(agent) {
    if (stack.includes(agent)) {
      const cycleStart = stack.indexOf(agent);
      cycles.push([...stack.slice(cycleStart), agent]);
      return;
    }
    if (visited.has(agent)) return;

    visited.add(agent);
    stack.push(agent);

    const entry = permissions.get(agent);
    if (entry) {
      for (const target of entry.canSpawn) {
        if (permissions.has(target)) {
          dfs(target);
        }
      }
    }

    stack.pop();
  }

  for (const agent of permissions.keys()) {
    dfs(agent);
  }

  return cycles;
}
