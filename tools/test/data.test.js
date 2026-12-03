// 数据层测试：金标 / 机械关联（wk/pos/行一致） / 污染零残留 / 参模板整句核验
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const req = require("module").createRequire(path.join(__dirname, "../../package.json"));
const OpenCC = req("opencc-js");
const t2s = OpenCC.Converter({ from: "t", to: "cn" });

const ROOT = path.join(__dirname, "..", "..");
const P = (p) => path.join(ROOT, p);
const norm = (s) => s.replace(/[\s\p{P}\p{S}]/gu, "");
const names = JSON.parse(fs.readFileSync(P("data/names.json"), "utf8")).names;
const works = JSON.parse(fs.readFileSync(P("data/works.json"), "utf8")).works;
const corpus = JSON.parse(fs.readFileSync(P("data/corpus.json"), "utf8"));
const golden = JSON.parse(fs.readFileSync(P("tools/golden.json"), "utf8"));
const wmap = new Map(works.map((w) => [w.id, w]));
const nameCount = new Map(names.map((e) => [e.n, e]));

test("金标：杀名不复活", () => {
  const alive = golden.mustNotExist.filter((n) => nameCount.has(n));
  assert.deepStrictEqual(alive, [], "杀名复活: " + alive.join(","));
});
test("金标：经典名安全网", () => {
  const miss = golden.mustExist.filter((n) => !nameCount.has(n));
  assert.deepStrictEqual(miss, [], "经典名消失: " + miss.join(","));
});
test("金标：每库产出不低于腰斩线", () => {
  const per = {};
  names.forEach((e) => { per[e.b] = (per[e.b] || 0) + 1; });
  for (const [bk, min] of Object.entries(golden.minPerBook)) assert.ok((per[bk] || 0) >= min, bk + " 产出 " + (per[bk] || 0) + " < " + min);
});
test("机械关联全量：wk 存在 / pos 码点坐标复原名字 / 源句与作品行一致", () => {
  let bad = 0;
  for (const n of names) {
    const W = wmap.get(n.wk);
    if (!W) { bad++; continue; }
    const lineOk = W.lines.some((l) => norm(t2s(l.replace(/乾/g, "\uE000")).replace(/\uE000/g, "乾")) === norm(n.ls));
    const chars = [...n.n], lsChars = [...n.ls];
    const posOk = n.pos && n.pos.length === chars.length && n.pos.every((p, i) => lsChars[p] === chars[i]);
    if (!lineOk || !posOk) bad++;
  }
  assert.strictEqual(bad, 0, "关联异常 " + bad + " 条");
});
test("串篇案例：洁/墨 打开的作品行含其源句（不再指向同题另一首）", () => {
  for (const nm of ["洁", "墨", "润"]) {
    const e = nameCount.get(nm);
    const W = wmap.get(e.wk);
    assert.ok(W.lines.some((l) => norm(t2s(l)) === norm(e.ls)), nm + " 串篇");
  }
});
test("名句辑片段：悠然/心远/若水/天光 有作品且 hasFull=false（片段如实标注）", () => {
  for (const nm of ["悠然", "心远", "若水", "天光"]) {
    const e = nameCount.get(nm);
    const W = wmap.get(e.wk);
    assert.ok(W, nm + " 无作品");
    assert.ok(W.lines.some((l) => norm(t2s(l)) === norm(e.ls)), nm + " 源句不在作品行");
    assert.strictEqual(W.hasFull, false, nm + " 应为片段收录");
  }
});
test("污染零残留：序文与韵部旁注不入 corpus 正文", () => {
  for (const b of corpus.books) for (const p of b.poems) for (const st of p.stanzas) for (const l of st) {
    assert.ok(!/毛詩序|毛诗序|有其義而亡其辭|有其义而亡其辞/.test(l), "序文残留: " + l.slice(0, 20));
    assert.ok(!/【[^】]*】/.test(l), "韵注残留: " + l.slice(0, 20));
  }
});
test("参模板整句核验（真实管线函数 pageText）：上善若水整句在匯校版命中", async () => {
  const { pageText, verifySentence, VARIANTS } = await import("../gen_daku.mjs");
  const pt = await pageText("老子 (匯校版)");
  assert.ok(pt && pt.includes(norm("上善若水，水善利萬物而不爭")), "参模板首选值未展开");
  const r = await verifySentence("上善若水，水善利萬物而不爭", ["老子 (匯校版)"]);
  assert.strictEqual(r.ok, true, "上善若水应整句命中");
  for (const v of VARIANTS) assert.ok(v.why && v.why.length > 4, "异文映射缺来源说明");
  // 60% 前缀放行已移除：构造后半不存在的句子必须失败
  const bad = await verifySentence("上善若水，此后半句绝不在页面上", ["老子 (匯校版)"]);
  assert.strictEqual(bad.ok, false, "前缀放行仍存在（不得通过）");
});
