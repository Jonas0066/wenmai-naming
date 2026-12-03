// A2: 六新库（名句辑）整句重验——对 corpus 中已入库的每一句做完整匹配复核（无前缀放行）。
// 未通过的句子从 corpus 移除并记录；只读 data/raw，不联网。
// 用法：node tools/reverify_daku.mjs
import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { pageText, verifySentence, LIBS, norm } from "./gen_daku.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const P = (p) => join(ROOT, p);
const NEW_KEYS = new Set(LIBS.map((l) => l.key));

const corpus = JSON.parse(readFileSync(P("data/corpus.json"), "utf8"));
const report = { date: "2026-10-16", mode: "整句完整匹配（无前缀放行）", dropped: [], kept: 0, variantPass: [] };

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
        if (r.ok) { keepLines.push(line); report.kept++; if (r.variant) report.variantPass.push({ line, via: r.via, page: r.page }); }
        else report.dropped.push({ book: b.title, poem: p.title, line, reason: pages.length ? "整句未在冻结页面中命中" : "句对应页面清单缺失（LIBS无此篇目映射）" });
      }
      if (keepLines.length) keep.push(keepLines);
    }
    p.stanzas = keep;
  }
  b.poems = b.poems.filter((p) => p.stanzas.length);
}
corpus.books = corpus.books.filter((b) => !NEW_KEYS.has(b.key) || b.poems.length);

mkdirSync(P("data/changes"), { recursive: true });
writeFileSync(P("data/changes/六新库整句重验.json"), JSON.stringify(report, null, 1));
const tmp = P("data/corpus.json.tmp");
writeFileSync(tmp, JSON.stringify(corpus));
JSON.parse(readFileSync(tmp, "utf8"));
renameSync(tmp, P("data/corpus.json"));
console.log("重验保留:", report.kept, "| 移除:", report.dropped.length, "| 异文通过:", report.variantPass.length);
report.dropped.forEach((d) => console.log("  ✗", d.book, "|", d.poem, "|", d.line.slice(0, 24), "|", d.reason));
