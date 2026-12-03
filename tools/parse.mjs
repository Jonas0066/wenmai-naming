// 解析语料 → data/corpus.json（容错版：兼容新旧页面格式、重定向、行内 ref）
// 诗经: 优先 ===篇名=== 或 ===詩文=== 段；楚辞: ==子篇== 分节，无节则整页为一篇；
// 唐诗: <onlyinclude>（或 <poem>）内容，作者取 header
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "data", "raw");

function clean(l) {
  return l
    .replace(/<ref>[\s\S]*?<\/ref>/g, "")
    .replace(/<references\s*\/?>/g, "")
    .replace(/<templatestyles[^>]*>/g, "")
    .replace(/<\/?(CENTER|center|div|poem|onlyinclude|small|sup|blockquote|p|br|span|u|b|i|em|font|big|ruby|rt|rb)[^>]*>/g, "")
    .replace(/\{\{另2?\|([^}|]*)(?:\|[^}]*)?\}\}/g, "$1")
    .replace(/\{\{參\|([^}|]*)(?:\|[^}]*)?\}\}/g, "$1")
    .replace(/\{\{(?:ul|cd|bc|hi|bd|b|kbd)\|([^}|]*)(?:\|[^}]*)?\}\}/g, "$1") // 高亮/强调包裹模板，取正文
    .replace(/\{\{[Hh]eader[\s\S]*?\}\}/g, "")
    .replace(/\{\{[^}]*\}\}/g, "")
    .replace(/-\{A\|zh:([^;}-]*)[^}]*\}-/g, "$1")
    .replace(/-\{zh-hans:([^;}-]*)[^}]*\}-/g, "$1")
    .replace(/-\{([^}-]*)\}-/g, "$1")
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1")
    .replace(/\[\[([^\]]*)\]\]/g, "$1")
    .replace(/^\s*[:：;；]+\s*/, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

const META_LINE = /^《.+》.{0,15}(章|句)/; // 「《靜女》，三章，章四句。」之类章句信息
function isVerse(s) {
  if (/^\|/.test(s) || /\|\s*\w+\s*=/.test(s)) return false; // 模板参数残行（如 "| title = 離騷"）
  return /[\u4e00-\u9fff]/.test(s) && !/[<{]/.test(s) && s.length >= 2 && !META_LINE.test(s);
}

function stanzasFrom(block) {
  // 先做块级清理：跨行模板包裹（另/參/ul 等）必须整体处理
  block = block
    .replace(/\{\{(?:另2?|參)\|([^}|]*)(?:\|[^}]*)?\}\}/g, "$1")
    .replace(/\{\{(?:ul|cd|bc|hi|bd|b|kbd)\|([^}|]*)(?:\|[^}]*)?\}\}/g, "$1")
    .replace(/\{\{[^}]*\}\}/g, "");
  const groups = [];
  let cur = [];
  for (const raw of block.split("\n")) {
    const t = clean(raw);
    if (!t) { if (cur.length) groups.push(cur); cur = []; continue; }
    if (isVerse(t)) cur.push(t);
  }
  if (cur.length) groups.push(cur);
  return groups.filter((g) => g.length >= 2 || g[0].length >= 6); // 单行也要有点分量
}

const errs = [];
const books = [];

/* ---------- 诗经 ---------- */
const sj = JSON.parse(readFileSync(join(RAW, "shijing.json"), "utf8"));
const sjPoems = [];
for (const [title, wikitext] of Object.entries(sj)) {
  if (/^#(重定向|REDIRECT)/i.test(wikitext) || /\{\{disambig/i.test(wikitext)) continue; // 重定向/消歧义壳，正文在消歧页
  const name = title.split("/")[1];
  // 分类：==國風‧周南‧葛覃== 或 == 詩·國風·周南·關雎 ==
  const mCat = wikitext.match(/^==\s*(?:詩·)?(.+?)[‧·]([^=‧·]+)==\s*$/m);
  const cat = mCat ? mCat[1].trim() : "";
  // 收集 ===X=== 小节
  const secs = [];
  const re = /^===\s*(.+?)\s*===$/gm;
  let m;
  while ((m = re.exec(wikitext))) {
    const start = m.index + m[0].length;
    const next = wikitext.slice(start).search(/^===/m);
    secs.push({ head: m[1].trim(), body: next >= 0 ? wikitext.slice(start, start + next) : wikitext.slice(start) });
  }
  const bad = /序|註|注|說|參考|譯/;
  const wanted = secs.filter((s) => !bad.test(s.head) && (s.head === name || /詩文|原文|正文/.test(s.head)));
  let pool = wanted.length ? wanted : secs.filter((s) => !bad.test(s.head));
  let st = pool.flatMap((s) => stanzasFrom(s.body));
  if (!st.length) {
    // 兜底：无可用小节的页面，取顶部 ==分类== 标题之后、以「:」缩进的原始行（wikisource 诗行惯例）
    const mTop = wikitext.match(/^==[^=\n]+==$/m);
    if (mTop) {
      const after = wikitext.slice(mTop.index + mTop[0].length);
      const until = after.search(/^===/m);
      const block = (until >= 0 ? after.slice(0, until) : after)
        .split("\n").filter((l) => /^\s*[:：]/.test(l)).join("\n");
      st = stanzasFrom(block);
    }
  }
  if (!st.length) { errs.push(`诗经 ${name}: 诗节为空`); continue; }
  sjPoems.push({ title: name, cat: "詩經·" + cat, stanzas: st });
}
books.push({ key: "shijing", title: "诗经", poems: sjPoems });

/* ---------- 楚辞 ---------- */
const cc = JSON.parse(readFileSync(join(RAW, "chuci.json"), "utf8"));
const ccPoems = [];
for (const [title, wikitext] of Object.entries(cc)) {
  if (/^#(重定向|REDIRECT)/i.test(wikitext)) continue;
  const parts = wikitext.split(/^==(.+)==$/m);
  if (parts.length >= 3) {
    for (let i = 1; i + 1 < parts.length; i += 2) {
      if (/註|注|譯|序/.test(parts[i])) continue;
      const st = stanzasFrom(parts[i + 1]);
      if (st.length) ccPoems.push({ title: parts[i].trim(), cat: "楚辭", stanzas: st });
    }
  } else {
    // 无小节标题的整页：优先 <poem> 块 → 「:」缩进行 → 整页（散文篇如卜居/漁父）
    const poems = [...wikitext.matchAll(/<poem[^>]*>([\s\S]*?)<\/poem>/g)].map((m) => m[1]);
    let st;
    if (poems.length) st = poems.flatMap((b) => stanzasFrom(b));
    else {
      const indented = wikitext.split("\n").filter((l) => /^\s*[:：]/.test(l)).join("\n");
      st = stanzasFrom(indented);
      if (!st.length) st = stanzasFrom(wikitext);
    }
    if (st.length) ccPoems.push({ title: title.split("/").pop(), cat: "楚辭", stanzas: st });
  }
}
books.push({ key: "chuci", title: "楚辞", poems: ccPoems });

/* ---------- 唐诗三百首 ---------- */
const ts = JSON.parse(readFileSync(join(RAW, "tangshi.json"), "utf8"));
const tsPoems = [];
for (const [title, wikitext] of Object.entries(ts)) {
  if (/^#(重定向|REDIRECT)/i.test(wikitext)) continue;
  const mAuthor = wikitext.match(/\|\s*author\s*=\s*([^\n|]+)/);
  const mTitle = wikitext.match(/\|\s*title\s*=\s*([^\n|]+)/);
  let body = null;
  const pms = [...wikitext.matchAll(/<poem[^>]*>([\s\S]*?)<\/poem>/g)].map((m) => m[1]);
  const inc = wikitext.match(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/);
  if (pms.length) body = pms.join("\n\n"); // 先取 <poem> 块，不受 center block 等包裹模板影响
  else if (inc) body = inc[1];
  else body = wikitext;
  const st = stanzasFrom(body);
  if (!st.length) { errs.push(`唐诗 ${title}: 诗节为空`); continue; }
  tsPoems.push({
    title: clean(mTitle ? mTitle[1] : title) || title.split(" (")[0],
    cat: "唐詩三百首",
    author: clean(mAuthor ? mAuthor[1] : ""),
    stanzas: st,
  });
}
books.push({ key: "tangshi", title: "唐诗三百首", poems: tsPoems });

/* ---------- 校验 ---------- */
const counts = Object.fromEntries(books.map((b) => [b.title, b.poems.length]));
console.log("篇数:", JSON.stringify(counts));
if (sjPoems.length < 300) errs.push(`诗经 ${sjPoems.length} < 300`);
if (ccPoems.length < 20) errs.push(`楚辞 ${ccPoems.length} < 20`);
if (tsPoems.length < 300) errs.push(`唐诗 ${tsPoems.length} < 300`);
let resid = 0;
for (const b of books) {
  for (const p of b.poems) {
    for (const line of p.stanzas.flat()) {
      if (/\{\{|\[\[|<poem|<ref|-\{/.test(line)) { if (resid < 5) console.error("残留:", b.title, p.title, line.slice(0, 40)); resid++; }
    }
  }
}
if (resid) errs.push(`残留标记 ${resid} 处`);
if (errs.length) { console.error("FAIL:\n" + errs.join("\n")); process.exit(1); }

writeFileSync(
  join(ROOT, "data", "corpus.json"),
  JSON.stringify({ meta: { source: "维基文库：詩經、楚辭、唐詩三百首（公有领域古籍）" }, books }, null, 1),
  "utf8"
);
console.log("PASS → data/corpus.json");
