// 六新库重建：移除 corpus 中六库后调用 gen_daku main（离线、整句校验、异文表）重新合入。
// 用法：node tools/rebuild_daku.cjs
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const P = (p) => path.join(ROOT, p);

const LIBS_KEYS = ["zhuzi", "guwen", "hanwei", "tao", "lidai", "yuanqu"];
const corpus = JSON.parse(fs.readFileSync(P("data/corpus.json"), "utf8"));
const before = corpus.books.length;
corpus.books = corpus.books.filter((b) => !LIBS_KEYS.includes(b.key));
console.log("移除旧六库:", before - corpus.books.length);
fs.writeFileSync(P("data/corpus.json"), JSON.stringify(corpus));

import(pathToFileURL(P("tools/gen_daku.mjs")).href).then((m) => m.main()).catch((e) => { console.error(e); process.exit(1); });
function pathToFileURL(p) { return require("node:url").pathToFileURL(p); }
