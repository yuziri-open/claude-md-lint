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
 * パス参照チェックを実行
 * @param {PathRef[]} pathRefs   parser.js で抽出したパス参照
 * @param {string}   filePath   対象ファイルの絶対パス
 * @param {string}   rootDir    プロジェクトルートの絶対パス
 * @returns {Issue[]}
 */
export function checkPaths(pathRefs, filePath, rootDir) {
  const issues = [];
  const fileDir = dirname(filePath);

  for (const ref of pathRefs) {
    const { path: refPath, rawPath, line, source } = ref;

    // チェック対象外のパターン
    if (shouldSkip(refPath)) continue;

    // パスを解決（絶対パス / プロジェクトルート相対 / ファイル相対の順で試す）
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

  // 統計情報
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
 * スキップすべきパスパターン
 */
function shouldSkip(refPath) {
  if (!refPath) return true;
  // プレースホルダ（YYYY-MM-DD、{xxx}、YOUR_xxx、example 等）
  if (refPath.includes('YOUR_') || refPath.includes('example') || refPath.includes('...')) return true;
  if (/YYYY|MM-DD|\{[^}]+\}/.test(refPath)) return true;
  // タスク名・クライアント名などの日本語プレースホルダ
  if (/タスク名|クライアント名|カテゴリ|シリーズ名/.test(refPath)) return true;
  // URL
  if (refPath.startsWith('http://') || refPath.startsWith('https://')) return true;
  // localhost URLパス（APIエンドポイント等）
  if (/^\/api\//.test(refPath) || /localhost/.test(refPath)) return true;
  // アンカーのみ
  if (refPath.startsWith('#')) return true;
  // 環境変数的な記述
  if (refPath.startsWith('$') || refPath.startsWith('%')) return true;
  // 拡張子なし短文（コマンドフラグ等）
  if (!refPath.includes('/') && !refPath.includes('\\') && !/\.[a-zA-Z]{1,6}$/.test(refPath)) return true;
  // 明らかにコードスニペット（カッコ含む等）
  if (/[(){}[\]<>]/.test(refPath)) return true;
  // node_modules など
  if (refPath.includes('node_modules')) return true;
  // パイプ区切りのテーブルセル（Markdown tableの誤検出）
  if (refPath.includes(' | ') || refPath.includes('|')) return true;
  // スペース含みかつ拡張子なし（コマンド行の誤検出）
  if (refPath.includes(' ') && !/\.[a-zA-Z]{1,6}$/.test(refPath)) return true;
  return false;
}

/**
 * パス候補を複数生成して返す
 * 絶対パス → プロジェクトルート相対 → ファイル相対 の順に試す
 */
function resolveCandidates(refPath, fileDir, rootDir) {
  const normalized = refPath.replace(/\\/g, '/');
  const candidates = [];

  if (isAbsolute(refPath)) {
    // 絶対パスをそのまま
    candidates.push(refPath);
    // Windowsドライブレター付きの場合も変換して試す
    candidates.push(refPath.replace(/\\/g, '/'));
  } else {
    // Relative to project root
    candidates.push(resolve(rootDir, normalized));
    // Relative to the file's own directory
    candidates.push(resolve(fileDir, normalized));
  }

  return candidates;
}
