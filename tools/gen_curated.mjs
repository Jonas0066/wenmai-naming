// 精选层绑定：semantic-curation-draft（Codex AI 初审）→ data/curated.json
// 规则（fail-closed）：
//  1) 每条绑定到最终实际 work（book+title 精确匹配 stage/works.json）
//  2) 引文整句须在该 work 的行中 norm 命中（繁简统一后）；preferred_citation 优先
//  3) 草稿 quote 哈希校验（防草稿传输中被改）
//  4) 名字用字须在引文中出现（记录连续/隔字）
//  5) 任一失败 → 不入精选，记录原因；不按名字文字继承审校状态；不硬凑数量
// 初审性质：AI 对指定段落的语义复核，非人工训诂认证，不覆盖姓氏/方言/预测。
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const crypto = require("node:crypto");
const OpenCC = require("opencc-js");
const t2s = OpenCC.Converter({ from: "t", to: "cn" });

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STAGE = process.env.WENMAI_STAGE || join(ROOT, "data");
const DRAFT = process.env.WENMAI_DRAFT || join(ROOT, "vendor-data", "semantic-curation-draft.json");
const norm = (s) => s.replace(/[\s\p{P}\p{S}]/gu, "");
const sha = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");

const names = JSON.parse(readFileSync(join(STAGE, "names.json"), "utf8")).names;
const nameSet = new Set(names.map((e) => e.n));
const works = JSON.parse(readFileSync(join(STAGE, "works.json"), "utf8")).works;
const draft = JSON.parse(readFileSync(DRAFT, "utf8"));

const notes = JSON.parse(readFileSync(join(ROOT, "vendor-data/cultural-notes-draft.json"), "utf8")).entries;
const admitted = [];
const notAdmitted = [];
for (const ent of draft.entries) {
  const cite = ent.preferred_citation || { book: ent.baseline_book, title: ent.baseline_title, quote: ent.baseline_quote, original_line: ent.baseline_quote, line_sha256: ent.baseline_quote_sha256, preferred: false };
  const quoteText = cite.original_line || cite.quote || ent.baseline_quote;
  const reasons = [];
  // ① 草稿哈希完整性
  const refHash = cite.line_sha256 || ent.baseline_quote_sha256;
  if (refHash && sha(quoteText) !== refHash) reasons.push("引文哈希与草稿不符（" + sha(quoteText).slice(0, 8) + "）");
  // ② 名字在库
  if (!nameSet.has(ent.name)) { reasons.push("名字不在当前推荐库"); }
  // ③ work 精确匹配 + 引文命中
  let bound = null;
  if (!reasons.length) {
    const cands = works.filter((w) => w.book === cite.book && w.t === cite.title);
    if (!cands.length) reasons.push("works 中无 书" + cite.book + "·篇" + cite.title + " 的精确匹配");
    for (const w of cands) {
      const hitLine = w.lines.find((l) => norm(t2s(l)).includes(norm(t2s(quoteText))) || norm(l).includes(norm(quoteText)));
      if (!hitLine) continue;
      // ④ 名字用字在引文中
      const quoteS = t2s(hitLine.replace(/乾/g, "\uE000")).replace(/\uE000/g, "乾");
      const qn = [...quoteS];
      const chars = [...ent.name];
      let cursor = 0;
      const positions = chars.map((c) => { const at = qn.indexOf(c, cursor); cursor = at + 1; return at; });
      if (positions.some((p) => p < 0)) continue;
      const contig = positions.every((p, i) => p === positions[0] + i);
      bound = {
        n: ent.name, wk: w.id, book: w.book, title: w.t, ts: w.ts, author: w.a,
        quote: hitLine, quoteS: quoteS, quoteSha256: sha(hitLine), posInQuote: positions, contig: contig,
        displayNote: ent.display_note || "", // 公开取义说明（直接展示）
        internalNote: ent.semantic_note || "", // 内部审校依据，不展示给用户
        reviewStatus: ent.review_status,
        phoneticsStatus: ent.phonetics_status, citationSource: ent.preferred_citation ? "preferred_citation（已按更准来源改绑）" : "baseline",
      };
      break;
    }
    if (!bound && !reasons.length) reasons.push("引文未在该作品行中整句命中（不可绑定，不入精选）");
  }
  if (bound && !reasons.length) {
    const note = notes.find(x => x.n === bound.n && x.wk === bound.wk && x.quoteSha256 === bound.quoteSha256);
    if (!note || ![note.meaning, note.words, note.wish].every(x => typeof x === "string" && x.trim())) throw Error("Cultural note citation mismatch: " + bound.n);
    bound.culture = {meaning:note.meaning, words:note.words, wish:note.wish, note:note.note || ""};
    admitted.push(bound);
  }
  else notAdmitted.push({ name: ent.name, reasons });
}

const out = {
  meta: {
    version: "3.0.1-rc.2", date: "2026-10-18", source: "vendor-data/semantic-curation-draft.json（Codex AI 初审）",
    reviewBoundaries: draft.review_boundaries,
    userDecision: draft.user_decision,
    note: "精选=逐条绑定实际作品与源句的初审候选；未绑定者留在全库探索，不继承审校状态；语义说明为参考非权威唯一训释",
  },
  entries: admitted,
  notAdmitted: notAdmitted,
};
writeFileSync(join(STAGE, "curated.json"), JSON.stringify(out), "utf8");
console.log("精选绑定: 入选 " + admitted.length + " | 未入 " + notAdmitted.length + "（原因见 curated.json notAdmitted）");
notAdmitted.forEach((x) => console.log("  ✗", x.name, "—", x.reasons.join("；")));
