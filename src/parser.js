/**
 * parser.js
 * Purpose: Parse a Markdown file and extract structure, path references, and statistics
 * Created: 2026-04-19
 *
 * Depends on: markdown-it (lightweight MD parser)
 */

import { readFileSync } from 'fs';
import MarkdownIt from 'markdown-it';

const md = new MarkdownIt({ html: true, linkify: false });

/**
 * ファイルを読み込み、解析結果を返す
 * @param {string} filePath 絶対パス
 * @returns {ParseResult}
 */
export function parseFile(filePath) {
  const raw = readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  const tokens = md.parse(raw, {});
  const sections = extractSections(tokens, lines);
  const pathRefs = extractPathReferences(raw, lines);
  const tables = extractTables(tokens, lines);
  const images = extractImages(tokens);
  const codeBlocks = extractCodeBlocks(tokens);

  return {
    raw,
    lines,
    lineCount: lines.length,
    sections,
    pathRefs,
    tables,
    images,
    codeBlocks,
  };
}

/**
 * 見出しセクションを抽出
 */
function extractSections(tokens, lines) {
  const sections = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'heading_open') {
      const level = parseInt(tok.tag.replace('h', ''), 10);
      const inline = tokens[i + 1];
      if (inline && inline.type === 'inline') {
        const title = inline.content.trim();
        const lineNum = tok.map ? tok.map[0] + 1 : null;
        sections.push({ level, title, line: lineNum });
      }
    }
  }
  return sections;
}

/**
 * パス参照を抽出する
 * 対象パターン:
 *   1. バッククォート内のパス: `path/to/file`
 *   2. Markdownリンク: [text](path)
 *   3. path: フィールド（YAML-like行）
 *   4. → path 形式
 */
function extractPathReferences(raw, lines) {
  const refs = [];
  const seen = new Set();

  const addRef = (path, lineNum, source) => {
    const key = `${path}:${lineNum}`;
    if (seen.has(key)) return;
    seen.add(key);
    // パスらしいものだけ登録（拡張子あり or スラッシュ/バックスラッシュ含む）
    if (isLikelyFilePath(path)) {
      refs.push({ path: normalizePath(path), rawPath: path, line: lineNum, source });
    }
  };

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;

    // バッククォート: `path/to/file` or `C:\path\to`
    const backtickMatches = line.matchAll(/`([^`]+)`/g);
    for (const m of backtickMatches) {
      addRef(m[1], lineNum, 'backtick');
    }

    // Markdown link: [text](./path/to/file)
    const linkMatches = line.matchAll(/\[([^\]]*)\]\(([^)]+)\)/g);
    for (const m of linkMatches) {
      const href = m[2].split('#')[0]; // アンカー除去
      if (href && !href.startsWith('http') && !href.startsWith('mailto:')) {
        addRef(href, lineNum, 'link');
      }
    }

    // path: value 形式
    const pathFieldMatch = line.match(/^\s*(?:path|file|source|dest|output)\s*:\s*(.+)$/i);
    if (pathFieldMatch) {
      addRef(pathFieldMatch[1].trim(), lineNum, 'field');
    }

    // → path/to/file 形式（エージェント定義でよく使う）
    const arrowMatch = line.match(/→\s*(`?)([^\s`]+\.(md|js|ts|json|py|sh|txt|yaml|yml))(`?)/i);
    if (arrowMatch) {
      addRef(arrowMatch[2], lineNum, 'arrow');
    }
  });

  return refs;
}

/**
 * テーブルを抽出（権限テーブル検出用）
 */
function extractTables(tokens, lines) {
  const tables = [];
  let inTable = false;
  let tableStart = null;
  let headers = [];
  let rows = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'table_open') {
      inTable = true;
      tableStart = tok.map ? tok.map[0] + 1 : null;
      headers = [];
      rows = [];
    } else if (tok.type === 'table_close') {
      tables.push({ line: tableStart, headers, rows });
      inTable = false;
    } else if (inTable && tok.type === 'thead_open') {
      // 次のtr内のthを収集
    } else if (inTable && tok.type === 'inline') {
      const parent = tokens[i - 1];
      if (parent && parent.type === 'th_open') {
        headers.push(tok.content.trim());
      } else if (parent && parent.type === 'td_open') {
        const lastRow = rows[rows.length - 1];
        if (lastRow) {
          lastRow.push(tok.content.trim());
        }
      }
    } else if (inTable && tok.type === 'tr_open') {
      const parent = tokens[i - 1];
      // tbody内のtrだけrow追加
      if (parent && parent.type !== 'thead_open') {
        rows.push([]);
      }
    }
  }

  return tables;
}

/**
 * 画像参照を抽出
 */
function extractImages(tokens) {
  const images = [];
  for (const tok of tokens) {
    if (tok.type === 'inline' && tok.children) {
      for (const child of tok.children) {
        if (child.type === 'image') {
          const src = child.attrGet('src');
          if (src) {
            images.push({ src, line: tok.map ? tok.map[0] + 1 : null });
          }
        }
      }
    }
  }
  return images;
}

/**
 * コードブロックを抽出
 */
function extractCodeBlocks(tokens) {
  const blocks = [];
  for (const tok of tokens) {
    if (tok.type === 'fence') {
      blocks.push({
        lang: tok.info.trim(),
        content: tok.content,
        line: tok.map ? tok.map[0] + 1 : null,
      });
    }
  }
  return blocks;
}

/**
 * パスらしいかを判定
 * - 拡張子を持つ、またはスラッシュ/バックスラッシュを含む
 * - URLではない
 * - 短すぎない（2文字以上）
 */
function isLikelyFilePath(str) {
  if (!str || str.length < 2) return false;
  if (str.startsWith('http://') || str.startsWith('https://')) return false;
  if (str.startsWith('#')) return false;
  // コマンド例は除外
  if (/^(npm|node|npx|git|cd|ls|mkdir|cp|mv|rm|echo|cat|curl|wget)\s/.test(str)) return false;
  // 拡張子あり
  if (/\.[a-zA-Z0-9]{1,6}$/.test(str)) return true;
  // スラッシュ含む（ディレクトリ参照）
  if (/[/\\]/.test(str) && str.length > 3) return true;
  return false;
}

/**
 * パスをUnix形式に正規化（比較用）
 */
function normalizePath(p) {
  return p.replace(/\\/g, '/').trim();
}
