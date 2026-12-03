// 周易64卦（经+彖+大象+文言）→ corpus.json 第4语料 + poems.json 全文跳转
// 来源：../iching-pwa/data/iching.json（维基文库底本，公有领域）
// 小象不收：多为"……也"式短语，入名价值低、噪音高
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const OpenCC = require("opencc-js");
const t2s = OpenCC.Converter({ from: "t", to: "cn" });

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const iching = JSON.parse(readFileSync(join(ROOT, "vendor-data", "iching.json"), "utf8"));
const corpus = JSON.parse(readFileSync(join(ROOT, "data", "corpus.json"), "utf8"));
const poems = JSON.parse(readFileSync(join(ROOT, "data", "poems.json"), "utf8"));

const QIAN = ""; // 乾保护占位（t2s 会把单用乾错转成干）
const clean = (s) => (s || "").replace(/（[^）]*）/g, "").replace(/[「」（）]/g, "").replace(/乾/g, QIAN);
const splitSent = (s) => clean(s).split("。").map((x) => x.trim()).filter(Boolean).map((x) => (/[。！？]$/.test(x) ? x : x + "。"));

const yijingPoems = [];
for (const h of iching.hexagrams) {
  const title = h.name + "卦";
  const stanzas = [];
  stanzas.push(splitSent(h.judgement.replace(/^[^：:]*[：:]/, "")));               // 卦辞（去"乾："前缀）
  stanzas.push((h.yao || []).map((y) => y.label + "：" + clean(y.text)));           // 爻辞（带爻位标签，供读全诗）
  if (Array.isArray(h.tuan)) stanzas.push(h.tuan.map(clean));                      // 彖传
  else if (h.tuan) stanzas.push(splitSent(h.tuan));
  if (h.daxiang) stanzas.push([clean(h.daxiang)]);                                 // 大象
  if (Array.isArray(h.wenyan) && h.wenyan.length) stanzas.push(h.wenyan.map(clean)); // 文言（乾坤）
  yijingPoems.push({ title, cat: ("第" + h.num + "卦·" + h.fullName).replace(/乾/g, QIAN), stanzas });
}

// 幂等：已存在则替换
const others = corpus.books.filter((b) => b.key !== "yijing");
corpus.books = [...others, { key: "yijing", title: "易经", poems: yijingPoems }];
writeFileSync(join(ROOT, "data", "corpus.json"), JSON.stringify(corpus), "utf8");

// poems.json 全文（简体显示；键与 names.json 的 b|t 严格一致）
for (const p of yijingPoems) {
  poems["易经|" + p.title] = { t: p.title, cat: ("易经·" + p.cat).replace(new RegExp(QIAN, "g"), "乾"), a: "", st: p.stanzas.map((st) => st.map((l) => t2s(l).replace(new RegExp(QIAN, "g"), "乾"))) };
}
writeFileSync(join(ROOT, "data", "poems.json"), JSON.stringify(poems), "utf8");

const lineTotal = yijingPoems.reduce((n, p) => n + p.stanzas.reduce((m, st) => m + st.length, 0), 0);
console.log("易经语料并入：64卦 " + yijingPoems.length + " 篇，" + lineTotal + " 行；poems.json 现 " + Object.keys(poems).length + " 键");
