// 史记名句辑 → corpus 第12库 + poems（读全句辑）；幂等
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const OpenCC = require("opencc-js");
const t2s = OpenCC.Converter({ from: "t", to: "cn" });
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const VOLNAME = {
  7: "项羽本纪", 8: "高祖本纪", 23: "礼书", 24: "乐书", 32: "齐太公世家", 33: "鲁周公世家",
  41: "越王勾践世家", 47: "孔子世家", 48: "陈涉世家", 53: "萧相国世家", 55: "留侯世家", 56: "陈丞相世家",
  57: "绛侯周勃世家", 58: "梁孝王世家", 61: "伯夷列传", 62: "管晏列传", 63: "老子韩非列传", 68: "商君列传",
  73: "白起王翦列传", 74: "孟尝君列传", 76: "平原君虞卿列传", 77: "魏公子列传", 78: "春申君列传", 79: "范雎蔡泽列传",
  80: "乐毅列传", 81: "廉颇蔺相如列传", 82: "田单列传", 83: "鲁仲连邹阳列传", 84: "屈原贾生列传", 86: "刺客列传",
  92: "淮阴侯列传", 94: "田儋列传", 97: "郦生陆贾列传", 98: "傅靳蒯成列传", 102: "张释之冯唐列传", 105: "扁鹊仓公列传",
  108: "韩长孺列传", 109: "李将军列传", 111: "卫将军骠骑列传", 112: "平津侯主父列传", 117: "司马相如列传", 120: "汲郑列传",
  121: "儒林列传", 122: "酷吏列传", 123: "大宛列传", 124: "游侠列传", 126: "滑稽列传", 127: "日者列传", 128: "龟策列传",
  129: "货殖列传", 130: "太史公自序",
};

const { ok } = JSON.parse(readFileSync(join(ROOT, "data", "raw", "shiji_verified.json"), "utf8"));
const byVol = new Map();
for (const q of ok) {
  if (!byVol.has(q.vol)) byVol.set(q.vol, []);
  byVol.get(q.vol).push(q.line);
}
const poems = [];
for (const [vol, lines] of [...byVol.entries()].sort((a, b) => a[0] - b[0])) {
  const name = VOLNAME[vol] || "卷" + String(vol).padStart(3, "0");
  poems.push({ title: name, cat: "史記·司馬遷", author: "司馬遷", stanzas: [lines], vol });
}

const corpus = JSON.parse(readFileSync(join(ROOT, "data", "corpus.json"), "utf8"));
const poemsF = JSON.parse(readFileSync(join(ROOT, "data", "poems.json"), "utf8"));
corpus.books = [...corpus.books.filter((b) => b.key !== "shiji"), { key: "shiji", title: "史记", poems }];
for (const p of poems) {
  poemsF["史记|" + p.title] = { t: t2s(p.title), cat: "史记·名句辑（" + t2s(p.title) + "）", a: "司马迁", st: p.stanzas.map((st) => st.map(t2s)) };
}
writeFileSync(join(ROOT, "data", "corpus.json"), JSON.stringify(corpus));
writeFileSync(join(ROOT, "data", "poems.json"), JSON.stringify(poemsF));
console.log("史记入库: " + poems.length + "篇 " + ok.length + "句 | poems keys: " + Object.keys(poemsF).length);
