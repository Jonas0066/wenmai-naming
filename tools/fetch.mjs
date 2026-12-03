// 抓取名用语料：诗经(逐篇) + 楚辞(顶层篇) + 唐诗三百首(逐首) + 通用规范汉字表(二三级文本部分)
// 用法: NODE_USE_ENV_PROXY=1 node tools/fetch.mjs
import { writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://zh.wikisource.org/w/api.php";
const UA = "wenmai-naming-builder/0.1 (personal offline study tool; contact: local)";

async function apiGet(params, tries = 5) {
  const qs = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  for (let i = 0; i < tries; i++) {
    const res = await fetch(`${API}?${qs}`, { headers: { "User-Agent": UA } });
    if (res.status === 429) {
      const wait = 5000 * (i + 1);
      console.log(`  429 限流，等 ${wait}ms 重试`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} ${Object.keys(params)}`);
    return res.json();
  }
  throw new Error(`重试耗尽: ${Object.keys(params)}`);
}

async function allpages(prefix) {
  const out = [];
  let cont = "";
  do {
    const j = await apiGet({ action: "query", list: "allpages", apprefix: prefix, aplimit: "500", ...(cont ? { apcontinue: cont } : {}) });
    out.push(...j.query.allpages.map((p) => p.title));
    cont = j.continue?.apcontinue ?? "";
  } while (cont);
  return out;
}

async function fetchBatch(titles) {
  const j = await apiGet({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: titles.join("|") });
  const out = {};
  for (const p of j.query.pages) {
    const c = p.revisions?.[0]?.slots?.main?.content;
    if (c != null) out[p.title] = c;
    else console.error(`MISSING: ${p.title}`);
  }
  return out;
}

async function fetchAll(titles, batchSize = 40) {
  const out = {};
  for (let i = 0; i < titles.length; i += batchSize) {
    Object.assign(out, await fetchBatch(titles.slice(i, i + batchSize)));
    process.stdout.write(`  fetched ${Math.min(i + batchSize, titles.length)}/${titles.length}\r`);
    await new Promise((r) => setTimeout(r, 600));
  }
  console.log();
  return out;
}

// ---- 诗经（断点续抓）----
const sjPath = join(ROOT, "data", "raw", "shijing.json");
let shijing;
if (existsSync(sjPath)) {
  shijing = JSON.parse((await import("node:fs")).readFileSync(sjPath, "utf8"));
  console.log(`诗经已存在 ${Object.keys(shijing).length} 页，跳过`);
} else {
  const sjTitles = (await allpages("詩經/")).filter((t) => !/\/序$/.test(t));
  console.log(`诗经页: ${sjTitles.length}`);
  shijing = await fetchAll(sjTitles);
  writeFileSync(sjPath, JSON.stringify(shijing, null, 1), "utf8");
}

// ---- 楚辞（楚辭/xx 是重定向，取重定向目标的顶层页）----
const ccRedirects = await allpages("楚辭/");
const ccTargets = [];
for (const t of ccRedirects) {
  const name = t.split("/")[1];
  const j = await apiGet({ action: "query", titles: name, redirects: "1" });
  const page = j.query.pages[0];
  const target = page.title;
  if (!ccTargets.includes(target)) ccTargets.push(target);
  await new Promise((r) => setTimeout(r, 120));
}
console.log(`楚辞目标页: ${ccTargets.length} -> ${ccTargets.join(", ")}`);
for (const extra of ["離騷", "天問"]) if (!ccTargets.includes(extra)) ccTargets.push(extra); // 顶层正篇，不在 楚辭/ 命名空间
const chuci = await fetchAll(ccTargets);
writeFileSync(join(ROOT, "data", "raw", "chuci.json"), JSON.stringify(chuci, null, 1), "utf8");

// ---- 唐诗三百首（解析目录页链接）----
const toc = (await fetchBatch(["唐詩三百首"]))["唐詩三百首"];
const tsLinks = [...toc.matchAll(/#\s*[^\[\n]*\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)].map((m) => m[1]);
console.log(`唐诗目录链接: ${tsLinks.length}`);
const tangshi = await fetchAll(tsLinks);
writeFileSync(join(ROOT, "data", "raw", "tangshi.json"), JSON.stringify(tangshi, null, 1), "utf8");

// ---- 通用规范汉字表 ----
const hanzi = await fetchBatch(["通用规范汉字表"]);
writeFileSync(join(ROOT, "data", "raw", "hanzibiao.json"), JSON.stringify(hanzi, null, 1), "utf8");

const s = {
  诗经: Object.keys(shijing).length,
  楚辞: Object.keys(chuci).length,
  唐诗: Object.keys(tangshi).length,
  汉字表: Object.keys(hanzi).length,
};
console.log("抓取汇总:", JSON.stringify(s));
const errs = [];
if (s.诗经 < 300) errs.push("诗经少于300篇");
if (s.楚辞 < 10) errs.push("楚辞少于10篇");
if (s.唐诗 < 290) errs.push("唐诗少于290首");
if (errs.length) { console.error("FAIL: " + errs.join("; ")); process.exit(1); }
console.log("PASS");
