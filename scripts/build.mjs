// 构建脚本：校验 data/phrases.tsv 并生成 dist/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'data', 'phrases.tsv');
const WEB = path.join(ROOT, 'web');
const DIST = path.join(ROOT, 'dist');

const errors = [];
const warnings = [];
const seen = new Map();
const phrases = [];

const lines = fs.readFileSync(SRC, 'utf8').split(/\r?\n/);
lines.forEach((rawLine, idx) => {
  const lineNo = idx + 1;
  const line = rawLine.trim();
  if (!line || line.startsWith('#')) return;
  const parts = line.split('|').map((s) => s.replace(/\s+/g, ' ').trim());
  if (parts.length !== 4) {
    errors.push(`第 ${lineNo} 行：应为 4 个字段（词组|含义|例句模板|中文分块），实际 ${parts.length} 个`);
    return;
  }
  const [phrase, meaning, tpl, zhRaw] = parts;
  if (!phrase || !meaning || !tpl || !zhRaw) {
    errors.push(`第 ${lineNo} 行：存在空字段`);
    return;
  }
  const key = phrase.toLowerCase();
  if (seen.has(key)) {
    errors.push(`第 ${lineNo} 行：词组重复 "${phrase}"（首次出现在第 ${seen.get(key)} 行）`);
    return;
  }
  seen.set(key, lineNo);

  const cMarks = tpl.match(/\{c:[^}]+\}/g) || [];
  const pMarks = tpl.match(/\{p:[^}]+\}/g) || [];
  if (cMarks.length !== 1) errors.push(`第 ${lineNo} 行（${phrase}）：模板必须有且仅有 1 个 {c:核心词}，实际 ${cMarks.length} 个`);
  if (pMarks.length !== 1) errors.push(`第 ${lineNo} 行（${phrase}）：模板必须有且仅有 1 个 {p:介词}，实际 ${pMarks.length} 个`);
  if (/\{(?!c:|p:)[^}]*\}/.test(tpl.replace(/\{[cp]:[^}]+\}/g, ''))) {
    errors.push(`第 ${lineNo} 行（${phrase}）：模板存在未识别的花括号标记`);
  }
  const core = (cMarks[0] || '').slice(3, -1);
  const prep = (pMarks[0] || '').slice(3, -1);
  if (!/^[A-Za-z][A-Za-z' -]*(\/[A-Za-z][A-Za-z' -]*)*$/.test(core)) {
    errors.push(`第 ${lineNo} 行（${phrase}）：核心词格式不合法 "${core}"`);
  }
  if (!/^[a-z]+$/.test(prep)) {
    errors.push(`第 ${lineNo} 行（${phrase}）：介词必须是单个小写英文单词 "${prep}"`);
  }
  if (core.toLowerCase() === prep) {
    // 允许同形（如 not as...as 的两个 as），但提示
    warnings.push(`第 ${lineNo} 行（${phrase}）：核心词与介词同为 "${prep}"，请确认句中出现了两次`);
  }

  // 中文分块：用 / 分隔，目标块用 *...* 包裹
  const zh = zhRaw.replace(/\s*\/\s*/g, ' / ').trim();
  const starCount = (zh.match(/\*/g) || []).length;
  if (starCount !== 2 || !/\*[^*]+\*/.test(zh)) {
    errors.push(`第 ${lineNo} 行（${phrase}）：中文分块必须恰好有一对 *...* 标记目标语义块（实际 ${starCount} 个 *）`);
  }
  const chunks = zh.split(' / ').map((s) => s.trim()).filter(Boolean);
  if (chunks.length < 2) errors.push(`第 ${lineNo} 行（${phrase}）：中文至少需要 2 个语义块`);
  const targetChunks = chunks.filter((c) => /\*[^*]+\*/.test(c));
  if (targetChunks.length !== 1) errors.push(`第 ${lineNo} 行（${phrase}）：必须有且仅有一个语义块包含 *...* 目标标记`);
  const targetText = (targetChunks[0] || '').replace(/\*/g, '');
  if (chunks.filter((c) => c.replace(/\*/g, '') === targetText).length > 1) {
    errors.push(`第 ${lineNo} 行（${phrase}）：目标语义块与其它块文本重复，无法区分`);
  }

  // 字母
  const m = phrase.match(/[A-Za-z]/);
  const letter = m ? m[0].toUpperCase() : '';
  if (!/^[A-Z]$/.test(letter)) errors.push(`第 ${lineNo} 行（${phrase}）：无法确定首字母`);

  phrases.push({ id: phrases.length + 1, p: phrase, m: meaning, l: letter, t: tpl, z: chunks });
});

if (errors.length) {
  console.error(`校验失败，共 ${errors.length} 处错误：`);
  errors.slice(0, 60).forEach((e) => console.error('  - ' + e));
  process.exit(1);
}

// 输出 dist
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
for (const f of fs.readdirSync(WEB)) {
  fs.copyFileSync(path.join(WEB, f), path.join(DIST, f));
}
const buildInfo = {
  version: (process.env.GITHUB_SHA || 'local').slice(0, 8),
  builtAt: new Date().toISOString(),
  count: phrases.length
};
const dataJs = 'window.PHRASE_DATA = ' + JSON.stringify({ version: buildInfo.version, builtAt: buildInfo.builtAt, phrases }) + ';\n';
fs.writeFileSync(path.join(DIST, 'data.js'), dataJs, 'utf8');

// 统计
const byLetter = {};
phrases.forEach((p) => { byLetter[p.l] = (byLetter[p.l] || 0) + 1; });
console.log(`构建成功：${phrases.length} 个词组`);
console.log('字母分布：' + Object.keys(byLetter).sort().map((k) => `${k}:${byLetter[k]}`).join(' '));
if (warnings.length) {
  console.log(`提示（${warnings.length} 条）：`);
  warnings.forEach((w) => console.log('  · ' + w));
}
console.log(`输出目录：${DIST}（data.js ${(dataJs.length / 1024).toFixed(1)} KB）`);
