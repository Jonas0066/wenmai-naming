// 史部第一批：史记名句辑——精选名句 → 抓维基文库对应篇目 → 逐句原文校验（验不上即弃，fail-closed）
// 用法：NODE_USE_ENV_PROXY=1 node tools/shiji.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "data", "raw");
const API = "https://zh.wikisource.org/w/api.php";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 名句清单：[篇名, 名句]——句为我方精选，校验通过才入库
const QUOTES = [
  [7, "力拔山兮氣蓋世"],
  [7, "倜儻非常之人"],
  [48, "燕雀安知鴻鵠之志哉"],
  [48, "王侯將相寧有種乎"],
  [8, "大風起兮雲飛揚"],
  [109, "桃李不言，下自成蹊"],
  [92, "智者千慮，必有一失"],
  [92, "愚者千慮，必有一得"],
  [84, "其志絜，故其稱物芳"],
  [84, "雖與日月爭光可也"],
  [126, "不鳴則已，一鳴驚人"],
  [124, "其言必信，其行必果"],
  [124, "已諾必誠"],
  [80, "善作者不必善成"],
  [80, "善始者不必善終"],
  [73, "尺有所短，寸有所長"],
  [130, "究天人之際"],
  [130, "通古今之變"],
  [130, "成一家之言"],
  [130, "述往事，思來者"],
  [130, "聰以知遠，明以察微"],
  [130, "春生夏長，秋收冬藏"],
  [62, "倉廩實而知禮節"],
  [62, "衣食足而知榮辱"],
  [129, "天下熙熙，皆為利來"],
  [77, "仁而下士"],
  [77, "謙而禮交之"],
  [86, "風蕭蕭兮易水寒"],
  [47, "高山仰止，景行行止"],
  [47, "形容不改"],
  [63, "其學以自隱無名為務"],
  [41, "苦身焦思"],
  [68, "疑行無成，疑事無功"],
  [76, "錐處囊中，其末立見"],
  [79, "遠交近攻"],
  [61, "天道無親，常與善人"],
  [23, "人道經緯萬端"],
  [24, "樂者，天地之和也"],
  [24, "德者，性之端也"],
  [120, "後來者居上"],
  [102, "法者，天子所與天下公共也"],
  [53, "鎮國家，撫百姓"],
  [55, "運籌策帷帳之中"],
  [55, "決勝於千里之外"],
  [56, "奇計紛出"],
  [57, "厚重少文"],
  [58, "不知其人"],
  [60, "高山之行"],
  [61, "歲寒，然後知松柏之後凋"],
  ["游俠列傳", "以財濟急"],
  [105, "人之所病，病疾多"],
  [105, "醫之所病，病道少"],
  ["孟子荀卿列傳", "當今之世"],
  [74, "長鋏歸來乎"],
  [78, "無望之福"],
  [81, "先國家之急而後私讎"],
  [82, "以即墨為功"],
  [33, "一沐三捉髮"],
  [32, "因其俗，簡其禮"],
  [83, "義不苟取"],
  [97, "馬上得天下"],
  [98, "攻城野戰"],
  [94, "蝮螫手則斬手"],
  [108, "彊弩之極"],
  [109, "其身正，不令而行"],
  [109, "其身不正，雖令不從"],
  [111, "匈奴未滅，無以家為"],
  [112, "國雖大，好戰必亡"],
  [117, "明者遠見於未萌"],
  [117, "智者避危於無形"],
  [117, "家累千金，坐不垂堂"],
  [121, "言雅馴"],
  [122, "法令者治之具"],
  [123, "窮河源"],
  [128, "福不虛至"],
  [127, "正其言，必信其行"]
];

async function api(params, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const qs = new URLSearchParams({ format: "json", origin: "*", ...params });
      const r = await fetch(API + "?" + qs, { headers: { "User-Agent": "wenmai-corpus/1.0" } });
      const txt = await r.text();
      if (r.status === 429 || !txt.trim().startsWith("{")) { console.log("限流，退避", 6 * (i + 1), "s"); await sleep(6000 * (i + 1)); continue; }
      return JSON.parse(txt);
    } catch (e) { if (i === tries - 1) throw e; await sleep(3000 * (i + 1)); }
  }
}

async function wikitext(title) {
  const file = join(RAW, "史記_卷" + String(title).padStart(3, "0") + ".wiki");
  if (existsSync(file)) return readFileSync(file, "utf8");
  let j = null;
  for (let a = 0; a < 6 && !j; a++) {
    j = await api({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: "史記/卷" + String(title).padStart(3, "0") });
    if (!j) await sleep(8000);
  }
  if (!j) return "";
  const pages = (j.query && j.query.pages) || {};
  const text = Object.values(pages)[0]?.revisions?.[0]?.slots?.main?.["*"] ?? "";
  if (text) writeFileSync(file, text, "utf8");
  await sleep(1400);
  return text;
}

const strip = (s) => (s || "").replace(/[\s，。、；：？！「」『』（）]/g, "");

// ---- 主流程 ----
const chapters = [...new Set(QUOTES.map((q) => q[0]))].filter((c) => typeof c === "number");
console.log("需抓卷数:", chapters.length);
const texts = {};
const chapName = {};
for (const c of chapters) {
  const t = await wikitext(c);
  texts[c] = t;
  const m = t.match(/==+([^=][^=]*?)==+/);
  chapName[c] = m ? m[1].trim() : "卷" + String(c).padStart(3, "0");
  console.log("卷" + String(c).padStart(3, "0") + " → " + chapName[c] + (t ? " (" + t.length + "字)" : " 空!"));
}
const ok = [], fail = [];
for (const [chap, quote] of QUOTES) {
  const q = strip(quote);
  let found = null;
  if (typeof chap === "number" && texts[chap] && strip(texts[chap]).includes(q)) found = chap;
  else { for (const c of chapters) { if (texts[c] && strip(texts[c]).includes(q)) { found = c; break; } } }
  if (found) ok.push({ chapter: chapName[found], vol: found, line: quote });
  else fail.push(chap + "|" + quote);
}
writeFileSync(join(RAW, "shiji_verified.json"), JSON.stringify({ ok, fail }, null, 1), "utf8");
console.log("校验通过 " + ok.length + " 条，未过 " + fail.length + " 条：");
fail.forEach((f) => console.log("  弃:" + f));
