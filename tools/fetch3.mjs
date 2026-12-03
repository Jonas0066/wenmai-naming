// 语料扩容抓取：宋词三百首(TOC子页) + 论语/古诗十九首/千字文/声律启蒙/笠翁对韵/增广贤文(单页)
// 用法：NODE_USE_ENV_PROXY=1 node tools/fetch3.mjs   （可重跑续传，落盘 data/raw/*.wiki）
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "data", "raw");
mkdirSync(RAW, { recursive: true });
const API = "https://zh.wikisource.org/w/api.php";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(params, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const qs = new URLSearchParams({ format: "json", origin: "*", ...params });
      const r = await fetch(API + "?" + qs, { headers: { "User-Agent": "wenmai-corpus/1.0" } });
      if (r.status === 429) { await sleep(5000 * (i + 1)); continue; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { if (i === tries - 1) throw e; await sleep(3000 * (i + 1)); }
  }
}

async function wikitext(title) {
  const file = join(RAW, title.replace(/[\/\\:*?"<>|]/g, "_") + ".wiki");
  if (existsSync(file)) return readFileSync(file, "utf8");
  const j = await api({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: title });
  const pages = j.query.pages;
  const text = Object.values(pages)[0]?.revisions?.[0]?.slots?.main?.["*"] ?? "";
  if (!text) { console.log("!! 空页面:", title); return ""; }
  writeFileSync(file, text, "utf8");
  await sleep(600);
  return text;
}

// ---- 宋词三百首：从目录页抓子页链接 ----
async function fetchSongci() {
  const toc = await wikitext("宋詞三百首");
  const links = [...toc.matchAll(/\[\[([^\]|#]+)/g)].map((m) => m[1].trim())
    .filter((t) => /\/|詞|滿江紅|水調歌頭|念奴嬌|沁園春|賀新郎|蘭陵王|六州歌頭|燭影搖紅|摸魚兒|甘州|木蘭花|鷓鴣天|臨江仙|蝶戀花|菩薩蠻|虞美人|南鄉子|西江月|浣溪沙|清平樂|卜算子|點絳唇|謁金門|好事近|憶秦娥|更漏子|相見歡|烏夜啼|長相思|生查子|醉花陰|鳳凰臺上憶吹簫|聲聲慢|永遇樂|青玉案|天仙子|破陣子|定風波|江城子|蝶戀花|雨霖鈴|少年遊|望海潮|八聲甘州/.test(t))
    .filter((t) => !/^(Category|Wikisource|Template|Author):/i.test(t));
  const uniq = [...new Set(links)];
  console.log("宋词候选子页:", uniq.length);
  const out = [];
  for (let i = 0; i < uniq.length; i++) {
    const t = uniq[i];
    const txt = await wikitext(t);
    if (txt) out.push({ title: t, text: txt });
    if (i % 20 === 0) console.log("宋词进度", i, "/", uniq.length);
  }
  writeFileSync(join(RAW, "songci.json"), JSON.stringify(out), "utf8");
  console.log("宋词抓取完成:", out.length);
}

async function fetchSingles() {
  const singles = ["論語", "古詩十九首", "千字文", "聲律啟蒙", "笠翁對韻", "增廣賢文"];
  for (const t of singles) {
    const txt = await wikitext(t);
    console.log(t, txt.length + " 字");
  }
}

await fetchSingles();
await fetchSongci();
console.log("全部抓取完成");
