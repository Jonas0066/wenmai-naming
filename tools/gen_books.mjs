// 七源语料解析入库：宋词三百首/论语/古诗十九首/千字文/声律启蒙/笠翁对韵/增广贤文
// → corpus.json 新 books + poems.json 全文（幂等：按 key 替换）
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const OpenCC = require("opencc-js");
const t2s = OpenCC.Converter({ from: "t", to: "cn" });
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "data", "raw");

const clean = (s) =>
  (s || "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/\{\{另\|([^|}]+)[^}]*\}\}/g, "$1")
    .replace(/-\{([^}-]+)\}-/g, "$1")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\{\{[^}]*\}\}/g, "")
    .replace(/'''?/g, "")
    .replace(/<\/?[a-z][^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/^[#:\s\u3000]+/, "")
    .replace(/\s{2,}$/g, "")
    .trim();

const linesWith = (text) => text.split(/\n/).map(clean).filter((l) => l && /[，。；？！]/.test(l));

/* ---- 1. 宋词三百首：=='''词牌'''（[[Author:作者|作者]]）== + poem ---- */
function parseSongci() {
  const t = readFileSync(join(RAW, "宋詞三百首.wiki"), "utf8");
  const re = /==+''''?([^='<>]+?)'''?[（(]\[\[Author:([^|\]]+)[^\]]*\]\][）)]==+([\s\S]*?)(?====|\n==|$)/g;
  const poems = [];
  let m;
  while ((m = re.exec(t))) {
    const title = m[1].trim(), author = m[2].trim();
    const body = m[3].includes("<poem>") ? (m[3].match(/<poem>([\s\S]*?)<\/poem>/) || ["", ""])[1] : m[3];
    const stanzas = [[]];
    for (const l of linesWith(body)) {
      if (stanzas[stanzas.length - 1].length >= 4) stanzas.push([]);
      stanzas[stanzas.length - 1].push(l);
    }
    if (stanzas[0].length) poems.push({ title, author, cat: "宋词·" + author, stanzas: stanzas.filter((s) => s.length) });
  }
  return poems;
}

/* ---- 2. 论语：20 篇子页，章句行 ---- */
function parseLunyu() {
  const names = ["學而第一", "爲政第二", "八佾第三", "里仁第四", "公冶長第五", "雍也第六", "述而第七", "泰伯第八", "子罕第九", "鄉黨第十", "先進第十一", "顏淵第十二", "子路第十三", "憲問第十四", "衞靈公第十五", "季氏第十六", "陽貨第十七", "微子第十八", "子張第十九", "堯曰第二十"];
  const poems = [];
  for (const n of names) {
    const f = join(RAW, "論語_" + n + ".wiki");
    if (!existsSync(f)) { console.log("!! 缺", n); continue; }
    let t = readFileSync(f, "utf8");
    if (t.includes("<onlyinclude>")) t = (t.match(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/) || ["", ""])[1];
    const ls = t.split(/\n/).map(clean).filter((l) => l && /[。？]/.test(l) && !/^(註疏|卷)/.test(l));
    const stanzas = [[]];
    for (const l of ls) {
      if (stanzas[stanzas.length - 1].length >= 8) stanzas.push([]);
      stanzas[stanzas.length - 1].push(l);
    }
    if (stanzas[0].length) poems.push({ title: n, cat: "論語", stanzas: stanzas.filter((s) => s.length) });
  }
  return poems;
}

/* ---- 3. 古诗十九首：索引页 {{:诗名}} → 独立页 ---- */
function parseGushi19() {
  const idx = readFileSync(join(RAW, "古詩十九首.wiki"), "utf8");
  const titles = [...idx.matchAll(/\{\{:([^}|]+)/g)].map((m) => m[1].trim());
  const poems = [];
  for (const tt of titles) {
    const f = join(RAW, tt + ".wiki");
    if (!existsSync(f)) { console.log("!! 缺古诗页:", tt); continue; }
    let t = readFileSync(f, "utf8");
    if (t.includes("<onlyinclude>")) t = (t.match(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/) || ["", ""])[1];
    const body = t.includes("<poem>") ? (t.match(/<poem>([\s\S]*?)<\/poem>/) || ["", ""])[1] : t;
    let ls = linesWith(body);
    if (!ls.length) ls = body.split(String.fromCharCode(10)).map((x) => clean(x)).filter(Boolean).map((x) => x.replace(/　+/g, "," === "," ? "，" : "，") + (/[。？!]$/.test(x) ? "" : "。"));
    if (ls.length) poems.push({ title: tt, cat: "古詩十九首", stanzas: [ls] });
  }
  return poems;
}

/* ---- 4. 千字文：4字短语两两成行 ---- */
function parseQianzi() {
  const t = readFileSync(join(RAW, "千字文.wiki"), "utf8");
  const body = (t.match(/<div class=prose>([\s\S]*?)<\/div>/) || ["", t])[1];
  const phrases = [];
  for (const raw of body.split(/\n/)) {
    const l = clean(raw).replace(/[，。、\s]/g, "");
    if (l.length === 8 && /^[一-龥]+$/.test(l)) phrases.push(l.slice(0, 4), l.slice(4));
    else if (l.length === 4 && /^[一-龥]+$/.test(l)) phrases.push(l);
  }
  const lines = [];
  for (let i = 0; i + 1 < phrases.length; i += 2) lines.push(phrases[i] + "，" + phrases[i + 1] + "。");
  return [{ title: "千字文", author: "周興嗣", cat: "千字文·南梁", stanzas: chunk(lines, 16) }];
}

/* ---- 5. 声律启蒙：===N、韵=== + poem ---- */
function parseShenglv() {
  const t = readFileSync(join(RAW, "聲律啟蒙.wiki"), "utf8");
  const re = /===([^=]+)===([\s\S]*?)(?====|==[^=]|$)/g;
  const poems = [];
  let m;
  while ((m = re.exec(t))) {
    const sec = m[1].trim();
    const body = (m[2].match(/<poem>([\s\S]*?)<\/poem>/) || ["", ""])[1];
    const ls = linesWith(body);
    if (ls.length) poems.push({ title: sec, author: "車萬育", cat: "聲律啟蒙", stanzas: [ls] });
  }
  return poems;
}

/* ---- 6. 笠翁对韵：30 子页，: 行 ---- */
function parseLiweng() {
  const names = ["東一", "冬二", "江三", "支四", "微五", "魚六", "虞七", "齊八", "佳九", "灰十", "眞十一", "文十二", "元十三", "寒十四", "刪十五", "先一", "蕭二", "肴三", "豪四", "歌五", "麻六", "陽七", "庚八", "青九", "蒸十", "尤十一", "侵十二", "覃十三", "鹽十四", "咸十五"];
  const poems = [];
  for (const n of names) {
    const f = join(RAW, "笠翁對韻_" + n + ".wiki");
    let f2 = f;
    if (!existsSync(f)) { const alt = join(RAW, "笠翁對韻_" + n.replace("眞", "真") + ".wiki"); if (existsSync(alt)) f2 = alt; else { console.log("!! 缺笠翁:", n); continue; } }
    const ls = readFileSync(f2, "utf8").split(/\n/).map(clean).filter((l) => l && /[，。]/.test(l));
    if (ls.length) poems.push({ title: n, author: "李漁", cat: "笠翁對韻", stanzas: [ls] });
  }
  return poems;
}

/* ---- 7. 增广贤文：上/下集 poem，# 行 ---- */
function parseZengguang() {
  const t = readFileSync(join(RAW, "增廣賢文.wiki"), "utf8");
  const re = /==([^=]+)==\s*<poem>([\s\S]*?)<\/poem>/g;
  const poems = [];
  let m;
  while ((m = re.exec(t))) {
    const ls = linesWith(m[2]);
    if (ls.length) poems.push({ title: m[1].trim(), cat: "增廣賢文", stanzas: [ls] });
  }
  return poems;
}

const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };

/* ---- 合并入库 ---- */
const NEWBOOKS = [
  { key: "songci", title: "宋词三百首", poems: parseSongci() },
  { key: "lunyu", title: "论语", poems: parseLunyu() },
  { key: "gushi19", title: "古诗十九首", poems: parseGushi19() },
  { key: "qianzi", title: "千字文", poems: parseQianzi() },
  { key: "shenglv", title: "声律启蒙", poems: parseShenglv() },
  { key: "liweng", title: "笠翁对韵", poems: parseLiweng() },
  { key: "zengguang", title: "增广贤文", poems: parseZengguang() },
];

const corpus = JSON.parse(readFileSync(join(ROOT, "data", "corpus.json"), "utf8"));
const poems = JSON.parse(readFileSync(join(ROOT, "data", "poems.json"), "utf8"));
const newKeys = new Set(NEWBOOKS.map((b) => b.key));
corpus.books = [...corpus.books.filter((b) => !newKeys.has(b.key)), ...NEWBOOKS];
for (const b of NEWBOOKS) {
  for (const p of b.poems) {
    poems[b.title + "|" + p.title] = {
      t: t2s(p.title), cat: b.title + "·" + t2s((p.cat || "").replace(new RegExp("^" + b.title + "·?"), "") || ""),
      a: p.author ? t2s(p.author) : "",
      st: p.stanzas.map((st) => st.map(t2s)),
    };
  }
}
writeFileSync(join(ROOT, "data", "corpus.json"), JSON.stringify(corpus));
writeFileSync(join(ROOT, "data", "poems.json"), JSON.stringify(poems));
for (const b of NEWBOOKS) {
  const lines = b.poems.reduce((n, p) => n + p.stanzas.reduce((m, s) => m + s.length, 0), 0);
  console.log(b.title + ": " + b.poems.length + "篇 " + lines + "行");
}
console.log("corpus books:", corpus.books.map((b) => b.key).join(","), "| poems keys:", Object.keys(poems).length);
