// A1: 清理 corpus 中混入的序文/说明文字（毛诗序、「有其義而亡其辭」类编者说明）
// 原子写：先写 .tmp，JSON 可解析后才替换；保留清理清单 data/changes/序文清理.json
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const P = (p) => path.join(ROOT, p);

const POLLUTE = /毛詩序|毛诗序|有其義而亡其辭|有其义而亡其辞/;
const corpus = JSON.parse(fs.readFileSync(P("data/corpus.json"), "utf8"));

const removed = [];
for (const b of corpus.books) {
  const keepPoems = [];
  for (const p of b.poems) {
    const keepSt = [];
    for (const st of p.stanzas) {
      const keep = st.filter((line) => {
        if (POLLUTE.test(line)) { removed.push({ book: b.title, poem: p.title, line }); return false; }
        return true;
      });
      if (keep.length) keepSt.push(keep);
    }
    if (keepSt.length) keepPoems.push(Object.assign({}, p, { stanzas: keepSt }));
    else removed.push({ book: b.title, poem: p.title, line: "(整篇仅含说明文字，移除)" });
  }
  b.poems = keepPoems;
}

fs.mkdirSync(P("data/changes"), { recursive: true });
fs.writeFileSync(P("data/changes/序文清理.json"), JSON.stringify({ date: "2026-10-16", removedLines: removed }, null, 1));
const tmp = P("data/corpus.json.tmp");
fs.writeFileSync(tmp, JSON.stringify(corpus));
JSON.parse(fs.readFileSync(tmp, "utf8")); // 可解析才替换
fs.renameSync(tmp, P("data/corpus.json"));
console.log("已移除污染行/空篇:", removed.length, "条；清单见 data/changes/序文清理.json");
removed.forEach((r) => console.log("  -", r.book, "|", r.poem, "|", r.line.slice(0, 30)));
