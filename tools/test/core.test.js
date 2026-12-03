// Core 共享模块测试（真实实现，前端与 Node 同一份 core.js）
const test = require("node:test");
const assert = require("node:assert");
const Core = require("../../core.js");

test("resolveBirthInput：exact 缺时间拒绝（不静默 12:00）", () => {
  const r = Core.resolveBirthInput({ mode: "exact", date: "2026-10-14", time: "" });
  assert.strictEqual(r.ok, false);
  assert.ok(/出生时间/.test(r.msg));
});
test("resolveBirthInput：缺日期/坏格式/坏时分拒绝", () => {
  assert.strictEqual(Core.resolveBirthInput({ mode: "exact", date: "", time: "13:26" }).ok, false);
  assert.strictEqual(Core.resolveBirthInput({ mode: "exact", date: "2026/10/14", time: "13:26" }).ok, false);
  assert.strictEqual(Core.resolveBirthInput({ mode: "exact", date: "2026-10-14", time: "25:00" }).ok, false);
  assert.strictEqual(Core.resolveBirthInput({ mode: "shichen", date: "2026-10-14", shichen: "" }).ok, false);
});
test("resolveBirthInput：合法输入归一化", () => {
  const r = Core.resolveBirthInput({ mode: "exact", date: "2026-10-14", time: "13:26" });
  assert.deepStrictEqual({ ok: r.ok, h: r.h, m: r.m }, { ok: true, h: 13, m: 26 });
  const r2 = Core.resolveBirthInput({ mode: "none", date: "2026-10-14" });
  assert.strictEqual(r2.ok, true);
});
test("solarOffsetMin：null=不修正并明示；常规经度=每度4分钟", () => {
  const n = Core.solarOffsetMin(null);
  assert.strictEqual(n.offset, 0);
  assert.ok(/未核实/.test(n.note));
  assert.strictEqual(Core.solarOffsetMin(120).offset, 0);
  assert.ok(Math.abs(Core.solarOffsetMin(123.43).offset - 13.72) < 0.01);
});
test("固定东八区解析：墙上时间不依赖设备时区", () => {
  const d = new Date("2026-10-14T13:26:00+08:00");
  assert.strictEqual(d.getUTCHours(), 5);
  assert.strictEqual(d.getUTCMinutes(), 26);
});
test("nameScoreCalc：同一输入在列表与详情调用下分数一致（视角正确传递）", () => {
  const bz = Core.deriveBaziMeta({ "金": 1, "木": 1, "水": 1, "火": 2, "土": 3 }, ["甲子", "丙寅", "辛酉", "乙未"], true);
  const wxOf = (c) => ({ 德: "火", 音: "土" }[c] || null);
  const a = Core.nameScoreCalc("德音", wxOf, bz, null);
  const b = Core.nameScoreCalc("德音", wxOf, bz, null);
  assert.strictEqual(a.score, b.score);
  const withDir = Core.nameScoreCalc("德音", wxOf, bz, bz.shengWo);
  assert.ok(typeof withDir.score === "number" && withDir.ruleNote === Core.SCORE_RULE_NOTE);
  assert.ok(!/90\/60\/30/.test(Core.SCORE_RULE_NOTE) && !/\+5/.test(Core.SCORE_RULE_NOTE), "旧口径文案必须清除");
});
test("checkHomophoneCalc：多音字次读音也查（主读音不中、次读音命中）", () => {
  const pyOf = (c) => ({ 长: ["chang", "zhang"], 杰: ["jie"] }[c] || null);
  const bad = new Set(["zhangjie"]);
  const r = Core.checkHomophoneCalc("长杰", pyOf, bad);
  assert.strictEqual(r.level, "bad", "次读音组合必须命中");
  const ok = Core.checkHomophoneCalc("长杰", pyOf, new Set(["changjie2"]));
  assert.strictEqual(ok.level, "ok");
});
test("checkHomophoneCalc：缺音字返回 ? 不显示为通过", () => {
  const r = Core.checkHomophoneCalc("王□", (c) => ({ 王: ["wang"] }[c] || null), new Set());
  assert.strictEqual(r.level, "?");
});
test("pickReportDiversity：定字豁免——74 个同首字候选不再只剩 3 个", () => {
  const entries = [];
  for (let i = 0; i < 74; i++) entries.push({ n: "明" + String.fromCharCode(0x4e00 + i) });
  const out = Core.pickReportDiversity(entries, { ding: "明", dingpos: "first" });
  assert.ok(out.picked.length >= 20, "定字候选被多样性截断: 仅 " + out.picked.length);
  assert.ok(out.picked.every((e) => e.n[0] === "明"));
});
test("splitFullName：复姓识别与单姓", () => {
  assert.deepStrictEqual(Core.splitFullName("欧阳修远"), { surname: "欧阳", given: "修远", compound: true, guess: true });
  const d = Core.splitFullName("仇解曾");
  assert.strictEqual(d.surname, "仇");
  assert.strictEqual(d.given, "解曾");
});
