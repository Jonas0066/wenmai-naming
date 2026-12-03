// 统一离线构建管线（v3.0.1-oss.1）：从不可变输入完整重建，暂存校验后原子替换。
// 用法：node --require <offline-guard.cjs> tools/build.mjs
// 输入（不可变/只读）：vendor-data/original-corpus.json（哈希校验）、vendor-data/common-characters.json、
//   data/raw/*.wiki（207 冻结快照）、acceptance/semantic-curation-draft.json、data/poems.json、data/raw/hanzibiao.json
// 输出（原子替换）：data/{corpus,names,works,pinyin,curated}.json；失败保留上一份。
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, renameSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
const require = createRequire(import.meta.url);
const crypto = require("node:crypto");
const OpenCC = require("opencc-js");
const t2s = OpenCC.Converter({ from: "t", to: "cn" });

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const P = (p) => join(ROOT, p);
require("./lib/frozen.cjs").verifyFrozenInputs(ROOT);
const GUARD = process.env.WENMAI_GUARD || P("tools/offline-guard.cjs");
const norm = (s) => s.replace(/[\s\p{P}\p{S}]/gu, "");
const sha256 = (p) => crypto.createHash("sha256").update(readFileSync(p)).digest("hex");

const ORIG_SHA = "510e12ade261904f062ffdc8a4a37f306d8d72fe442e38b96519d1735f8e9934";
const POLLUTE = /毛詩序|毛诗序|有其義而亡其辭|有其义而亡其辞/;
const YUNNOTE = /【[^】]*】/g;

// 辑录源句修订表：旧辑录句 → 冻结页面原典句（每次构建显式应用并记录；依据=data/raw 页面实际用字）
const SENTENCE_FIX = [
  { from: "一年之計，莫如樹穀；十年之計，莫如樹木；百年之計，莫如樹人", to: "一年之計，莫如樹穀；十年之計，莫如樹木；終身之計，莫如樹人", why: "管子·權脩冻结页作「終身之計」，通行引文「百年」非底本原文" },
  { from: "遺世獨立，羽化登仙", to: "遺世獨立，羽化而登僊", why: "前赤壁賦冻结页原文有「而」字且作「僊」（仙異體），旧辑录缺字" },
  { from: "雲無心以出岫，鳥倦知還", to: "雲無心以出岫，鳥倦飛而知還", why: "歸去來辭並序冻结页原文「鳥倦飛而知還」，旧辑录缺「飛而」" },
];

function fail(msg) { console.error("!! 构建失败：" + msg); process.exit(1); }

// ---- 0. 不可变输入校验 ----
const origPath = P("vendor-data/original-corpus.json");
const origSha = sha256(origPath);
if (origSha !== ORIG_SHA) fail("original-corpus.json 哈希不符：" + origSha);

// ---- 1. 暂存区 ----
const STAGE = P("tools/.stage");
if (existsSync(STAGE)) rmSync(STAGE, { recursive: true, force: true });
mkdirSync(STAGE, { recursive: true });

// ---- 2. 清理：序文污染 + 韵部旁注 + 私用区占位符还原（冻结输入不改，只清管线内副本） ----
const corpus = JSON.parse(readFileSync(origPath, "utf8"));
const cleanLog = { pollution: [], yunNotes: [], sentenceFix: [], eupr: 0, dedupMerged: 0 };
// 私用区 U+E000 是历史"乾"转换占位符的泄漏——正文/题目/作者字段一律还原为"乾"（t2s 层已有真乾保护，语义不丢）
const restoreQian = (s) => {
  if (typeof s !== "string" || s.indexOf("\uE000") < 0) return s;
  cleanLog.eupr++;
  return s.replace(/\uE000/g, "乾");
};
for (const b of corpus.books) {
  b.title = restoreQian(b.title);
  for (const p of b.poems) {
    p.title = restoreQian(p.title);
    if (p.author) p.author = restoreQian(p.author);
    if (p.cat) p.cat = restoreQian(p.cat);
    for (const st of p.stanzas) for (let li = 0; li < st.length; li++) st[li] = restoreQian(st[li]);
  }
}
// 完全重复作品合并（同书+同题+同作者+同全部行 → 留一份；顺序无关 ID 之下重复即同 ID）
for (const b of corpus.books) {
  const seen = new Map();
  const keep = [];
  for (const p of b.poems) {
    const sig = p.title + "|" + (p.author || p.cat || "") + "|" + JSON.stringify(p.stanzas);
    if (seen.has(sig)) { cleanLog.dedupMerged++; continue; }
    seen.set(sig, p);
    keep.push(p);
  }
  b.poems = keep;
}
const FIXMAP = new Map(SENTENCE_FIX.map((f) => [f.from, f]));
for (const b of corpus.books) {
  const keepPoems = [];
  for (const p of b.poems) {
    const keepSt = [];
    for (const st of p.stanzas) {
      const keepLines = [];
      for (let line of st) {
        if (POLLUTE.test(line)) { cleanLog.pollution.push({ book: b.title, poem: p.title, line }); continue; }
        const fix = FIXMAP.get(line);
        if (fix) { cleanLog.sentenceFix.push({ book: b.title, poem: p.title, ...fix }); line = fix.to; }
        const stripped = line.replace(YUNNOTE, "");
        if (stripped !== line) cleanLog.yunNotes.push({ book: b.title, poem: p.title, from: line, to: stripped });
        line = stripped;
        if (line.trim()) keepLines.push(line);
      }
      if (keepLines.length) keepSt.push(keepLines);
    }
    if (keepSt.length) keepPoems.push({ ...p, stanzas: keepSt });
    else cleanLog.pollution.push({ book: b.title, poem: p.title, line: "(整篇仅说明/旁注，移除)" });
  }
  b.poems = keepPoems;
}
console.log("清理：序文污染", cleanLog.pollution.length, "条 | 韵部旁注", cleanLog.yunNotes.length, "处");

// ---- 3. 六新库整句核验（fail-closed；gen_daku 的 pageText 含另/参模板首选值展开） ----
const { verifySentence, LIBS } = await import("./gen_daku.mjs");
const NEW_KEYS = new Set(LIBS.map((l) => l.key));
const verifyLog = { kept: 0, dropped: [] };
for (const b of corpus.books) {
  if (!NEW_KEYS.has(b.key)) continue;
  const lib = LIBS.find((l) => l.key === b.key);
  for (const p of b.poems) {
    const meta = lib.poems.find((x) => x.t === p.title);
    const pages = meta ? meta.pages : [];
    const keep = [];
    for (const st of p.stanzas) {
      const keepLines = [];
      for (const line of st) {
        const r = pages.length ? await verifySentence(line, pages) : { ok: false };
        if (r.ok) { keepLines.push(line); verifyLog.kept++; }
        else verifyLog.dropped.push({ book: b.title, poem: p.title, line, reason: pages.length ? "整句未在冻结页面命中（隔离保留证据，不判伪造）" : "篇目页面映射缺失" });
      }
      if (keepLines.length) keep.push(keepLines);
    }
    p.stanzas = keep;
  }
  b.poems = b.poems.filter((p) => p.stanzas.length);
}
corpus.books = corpus.books.filter((b) => !NEW_KEYS.has(b.key) || b.poems.length);
console.log("六新库整句核验：保留", verifyLog.kept, "| 隔离", verifyLog.dropped.length);

writeFileSync(join(STAGE, "corpus.json"), JSON.stringify(corpus));
writeFileSync(join(STAGE, "build-changes.json"), JSON.stringify({ date: new Date().toISOString().slice(0, 10), inputSha: origSha, cleanLog, verifyLog }, null, 1));

// ---- 4/5/6. 名库+works → 拼音 → 精选绑定（子进程同挂离线 guard） ----
const run = (script, env) => {
  const r = spawnSync(process.execPath, ["--require", GUARD, script], { stdio: "inherit", env: { ...process.env, ...env }, cwd: ROOT });
  if (r.status !== 0) fail(script + " 退出码 " + r.status);
};
run("tools/generate.mjs", { WENMAI_STAGE: STAGE });
const editorial = require("./lib/editorial.cjs").applyEditorial(ROOT, STAGE);
console.log("整库文化与准确出处接入：", editorial);
run("tools/gen_pinyin.mjs", { WENMAI_STAGE: STAGE });
run("tools/gen_surnames.mjs", { WENMAI_STAGE: STAGE });

// ---- 7. 校验器（金标+机械关联+绑定完整性；全过才替换） ----
const names = JSON.parse(readFileSync(join(STAGE, "names.json"), "utf8")).names;
const works = JSON.parse(readFileSync(join(STAGE, "works.json"), "utf8")).works;
const curated = JSON.parse(readFileSync(join(STAGE, "curated.json"), "utf8"));
const culture = JSON.parse(readFileSync(join(STAGE, "culture.json"), "utf8"));
require("./lib/editorial.cjs").validateExact(JSON.parse(readFileSync(join(STAGE,"names.json"),"utf8")),JSON.parse(readFileSync(join(STAGE,"works.json"),"utf8")),culture,curated);
const pinyin = JSON.parse(readFileSync(join(STAGE, "pinyin.json"), "utf8"));
const golden = JSON.parse(readFileSync(P("tools/golden.json"), "utf8"));
const wmap = new Map(works.map((w) => [w.id, w]));
const nameCount = new Map(names.map((e) => [e.n, e]));

for (const bad of golden.mustNotExist) if (nameCount.has(bad)) fail("金标：杀名复活 " + bad);
const missing = golden.mustExist.filter((n) => !nameCount.has(n));
if (missing.length) fail("金标：经典名消失（需人工裁决或修规则）：" + missing.join("、"));
const perBook = {};
names.forEach((e) => { perBook[e.b] = (perBook[e.b] || 0) + 1; });
for (const [bk, min] of Object.entries(golden.minPerBook)) {
  if ((perBook[bk] || 0) < min) fail("金标：库 " + bk + " 产出 " + (perBook[bk] || 0) + " 低于腰斩下限 " + min);
}
// 机械关联全量
let assocBad = 0;
for (const n of names) {
  const W = wmap.get(n.wk);
  if (!W) { assocBad++; continue; }
  const lineOk = W.lines.some((l) => norm(t2s(l.replace(/乾/g, "\uE000")).replace(/\uE000/g, "乾")) === norm(n.ls));
  const chars = [...n.n], lsChars = [...n.ls];
  const posOk = n.pos && n.pos.length === chars.length && n.pos.every((p, i) => lsChars[p] === chars[i]);
  if (!lineOk || !posOk) assocBad++;
}
if (assocBad) fail("机械关联异常 " + assocBad + " 条（wk/pos/行一致性）");
// 拼音全覆盖
const missPy = new Set();
names.forEach((n) => [...n.n].forEach((c) => { if (!pinyin[c]) missPy.add(c); }));
if (missPy.size) fail("拼音缺字：" + [...missPy].join(""));
// 精选绑定完整性
for (const c of curated.entries) {
  const W = wmap.get(c.wk);
  if (!W) fail("精选绑定 wk 不存在：" + c.n);
  if (!W.lines.some((l) => norm(t2s(l)) === norm(c.quoteS))) fail("精选引文与作品行不一致：" + c.n);
}
// 案例锚点
for (const nm of ["洁", "墨", "润", "悠然", "心远", "若水", "天光"]) {
  const e = nameCount.get(nm);
  if (!e || !wmap.get(e.wk).lines.some((l) => norm(t2s(l)) === norm(e.ls))) fail("案例锚点失败：" + nm);
}
console.log("校验器：金标 | 机械关联", names.length, "| 拼音 | 精选", curated.entries.length, "| 案例锚点 全过");

// ---- 8. 事务式原子提交（全部成功才生效；任一失败恢复全部上版字节并清理 stage） ----
const commitMod = await import((await import("node:url")).pathToFileURL(P("tools/lib/commit.cjs")).href);
const doCommit = commitMod.commitAll || (commitMod.default && commitMod.default.commitAll);
mkdirSync(P("data/changes"), { recursive: true });
const pairs = ["corpus.json", "names.json", "works.json", "pinyin.json", "curated.json", "surnames.json", "culture.json"].map((f) => ({ stage: join(STAGE, f), dst: P("data/" + f) }));
pairs.push({stage:join(STAGE,"build-changes.json"),dst:P("data/changes/build-latest.json")});
const committed = doCommit(pairs, { dataDir: P("data"), stageDir: STAGE });
if (!committed.ok) fail("事务提交失败（已回滚）：" + committed.error);
rmSync(STAGE, {recursive:true,force:true});

console.log("原子替换完成：");
for (const f of ["corpus.json", "names.json", "works.json", "pinyin.json", "curated.json"]) console.log("  data/" + f, sha256(P("data/" + f)).slice(0, 16), (statSync(P("data/" + f)).size / 1024).toFixed(0) + "KB");
console.log("构建摘要：名字", names.length, "| 作品", works.length, "| 精选", curated.entries.length, "/ 草稿", curated.entries.length + curated.notAdmitted.length, "| 六库隔离", verifyLog.dropped.length, "句");
