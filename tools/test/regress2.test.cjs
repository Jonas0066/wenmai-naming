// 第二批回归：确定性 ID 顺序无关 / 私用区零残留 / SW / 事务故障注入 / 姓氏读音 / displayNote / 失败关闭 / showPoem 出口
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const crypto = require("node:crypto");
const Core = require("../../core.js");
const { workId } = require("../lib/workid.cjs");
const { commitAll } = require("../lib/commit.cjs");

const ROOT = path.join(__dirname, "..", "..");
const P = (p) => path.join(ROOT, p);
const shaOf = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const works = JSON.parse(fs.readFileSync(P("data/works.json"), "utf8")).works;
const curated = JSON.parse(fs.readFileSync(P("data/curated.json"), "utf8"));

test("确定性 ID：RC2真实身份保留；修正文记录原哈希与独立审读回执", () => {
  const before=JSON.parse(fs.readFileSync(P('vendor-data/rc2-works-identity-fixture.json'),'utf8')).works;
  const index=new Map(works.map(w=>[w.id,w]));
  assert.strictEqual(before.length,1179);
  for (const old of [...before].reverse()) {
    assert.strictEqual(old.id,old.bookKey+'-'+workId(old.bookKey,old.t,old.a,old.lines[0],old.lines).base);
    const current=index.get(old.id);assert.ok(current,'Lost stable identity '+old.id);
    if(JSON.stringify(current.lines)!==JSON.stringify(old.lines)) {
      assert.strictEqual(current.previousLineHash,old.lineHash);
      assert.ok(current.sourceRepair,'Unrecorded body repair '+old.id);
    }
  }
  const added=works.filter(w=>!before.some(o=>o.id===w.id));assert.strictEqual(added.length,1);
  assert.strictEqual(added[0].sourceExtent,'RECOVERED-SELECTED-WORK-WITNESS');
  const body=crypto.createHash('sha256').update(added[0].lines.join('\n')).digest('hex');
  assert.strictEqual(added[0].id,'chuci-recovered-'+body.slice(0,16));
});

test("确定性 ID：格式与唯一性（唯一恢复篇有显式 recovered 标识）", () => {
  assert.strictEqual(new Set(works.map(w=>w.id)).size,works.length);
  for(const w of works)assert.match(w.id,w.sourceExtent==='RECOVERED-SELECTED-WORK-WITNESS'?/^chuci-recovered-[0-9a-f]{16}$/:/^[a-z0-9]+-[0-9a-f]{16}$/);
});

test("私用区占位符（U+E000）零残留于产物", () => {
  for (const f of ["corpus.json", "works.json", "names.json", "curated.json"]) {
    const t = fs.readFileSync(P("data/" + f), "utf8");
    assert.ok(!t.includes("\uE000"), f + " 仍含 U+E000");
  }
});
test("SW：ignoreSearch 化配 ?v= 请求；只清本应用命名空间", () => {
  const sw = fs.readFileSync(P("sw.js"), "utf8");
  assert.ok(/ignoreSearch:\s*true/.test(sw), "缺 ignoreSearch");
  assert.ok(/k\.indexOf\("wenmai-"\) === 0/.test(sw), "缓存清理未限定 wenmai- 前缀");
  assert.ok(sw.includes("data/works.json") && sw.includes("data/curated.json") && sw.includes("data/culture.json") && sw.includes("core.js"), "ASSETS 清单不全");
});
test("事务提交：故障注入后 data 目录字节级恢复（fixture，不碰正式 data）", () => {
  const fx = path.join(__dirname, ".fixture");
  fs.rmSync(fx, { recursive: true, force: true });
  const dataDir = path.join(fx, "data"), stageDir = path.join(fx, "stage");
  fs.mkdirSync(dataDir, { recursive: true }); fs.mkdirSync(stageDir, { recursive: true });
  for (let i = 1; i <= 3; i++) fs.writeFileSync(path.join(dataDir, "f" + i + ".json"), "OLD-" + i);
  const before = ["f1", "f2", "f3"].map((n) => shaOf(path.join(dataDir, n + ".json")));
  for (let i = 1; i <= 3; i++) fs.writeFileSync(path.join(stageDir, "f" + i + ".json"), "NEW-" + i);
  const r = commitAll([1, 2, 3].map((i) => ({ stage: path.join(stageDir, "f" + i + ".json"), dst: path.join(dataDir, "f" + i + ".json") })), { dataDir, stageDir, failAt: 2 });
  assert.strictEqual(r.ok, false, "注入应失败");
  const after = ["f1", "f2", "f3"].map((n) => shaOf(path.join(dataDir, n + ".json")));
  assert.deepStrictEqual(after, before, "部分提交失败后必须恢复全部上版字节");
  assert.ok(!fs.existsSync(path.join(dataDir, ".commit-bak")), "备份残留未清理");
  assert.ok(!fs.existsSync(stageDir), "stage 未清理");
  // 正常提交路径
  fs.mkdirSync(stageDir, { recursive: true });
  for (let i = 1; i <= 3; i++) fs.writeFileSync(path.join(stageDir, "f" + i + ".json"), "NEW-" + i);
  const ok2 = commitAll([1, 2, 3].map((i) => ({ stage: path.join(stageDir, "f" + i + ".json"), dst: path.join(dataDir, "f" + i + ".json") })), { dataDir, stageDir });
  assert.strictEqual(ok2.ok, true);
  assert.strictEqual(fs.readFileSync(path.join(dataDir, "f2.json"), "utf8"), "NEW-2");
  fs.rmSync(fx, { recursive: true, force: true });
});
test("姓氏读音覆盖：仇 qiu/chou 选择后谐音检查随之改变", () => {
  const pyOf = (c) => ({ 仇: ["chou", "qiu"], 云: ["yun"] }[c] || null);
  const bad = new Set(["qiuyun"]);
  assert.strictEqual(Core.checkHomophoneCalc("仇云", pyOf, bad).level, "bad"); // 默认主读音外的次读音也应命中（穷尽）
  const r = Core.checkHomophoneCalc("仇云", pyOf, new Set(["chouyun"]));
  assert.strictEqual(r.level, "bad"); // 主读音命中
  assert.strictEqual(Core.checkHomophoneCalc("仇云", pyOf, new Set(["x"]), { 仇: "qiu" }).level, "ok"); // 覆盖为 qiu 后按 qiu 查
});
test("精选 displayNote：公开字段非空且不含内部指令词；internalNote 不入展示层", () => {
  for (const c of curated.entries) {
    assert.ok(c.displayNote && c.displayNote.length >= 6, c.n + " displayNote 缺失");
    assert.ok(!/须改绑|不能沿用|首次复核|baseline|preferred/.test(c.displayNote), c.n + " displayNote 泄漏内部指令");
  }
  const app = fs.readFileSync(P("app.js"), "utf8");
  assert.ok(!/internalNote/.test(app), "展示层引用了 internalNote");
  // Detail now consumes the exact-citation-bound reviewNote instead of a name-only map.
  assert.ok(app.includes("e.reviewed?e.reviewNote"), "详情未接来源绑定的公开取义");
  const bound=Core.bindCuratedEntriesCalc(JSON.parse(fs.readFileSync(P('data/names.json'),'utf8')),{works},curated);
  assert.ok(bound.entries.every(e=>e.reviewNote===curated.entries.find(c=>c.n===e.n).displayNote));
});
test("精选真实出处绑定与关键数据失败关闭", () => {
  const data=JSON.parse(fs.readFileSync(P("data/names.json"),"utf8"));
  const all=Core.bindCuratedEntriesCalc(data,{works},curated);
  assert.strictEqual(all.errors.length,0);
  assert.strictEqual(all.entries.length,curated.entries.length);
  const known=all.entries.find(e=>e.n==='知新');
  assert.strictEqual(known.b,'论语');
  assert.ok(known.ls.includes('温故而知新'));
  assert.deepStrictEqual(Core.bindCuratedEntriesCalc(data,null,curated).entries,[]);
  assert.deepStrictEqual(Core.bindCuratedEntriesCalc(data,{works},{entries:[]}).entries,[]);
  const corrupted=structuredClone(curated);corrupted.entries[0].quote='篡改引文';
  assert.deepStrictEqual(Core.bindCuratedEntriesCalc(data,{works},corrupted).entries,[]);
});

test("姓氏位置覆盖不改变名字中同字的其他读音",()=>{
  const r=Core.checkHomophoneCalc('曾曾',()=>['zeng','ceng'],new Set(['zengceng']),{positions:{0:'zeng'}});
  assert.strictEqual(r.level,'bad');
});

test("同题同首句不同后文的作品插入不改变已有ID",()=>{
  const a=['相同首句','甲作品余文'],b=['相同首句','乙作品余文'];
  const first=workId('sample','同题','作者',a[0],a).base;
  assert.notStrictEqual(first,workId('sample','同题','作者',b[0],b).base);
  assert.strictEqual(first,workId('sample','同题','作者',a[0],a).base);
});
test("showPoem 串篇出口已移除：无旧 POEMS[书名|篇名] 全文展示、无「仅供参阅」免责", () => {
  const app = fs.readFileSync(P("app.js"), "utf8");
  const fn = app.slice(app.indexOf("function showPoem"), app.indexOf("出处卡（Canvas"));
  assert.ok(!/POEMS\[key\]/.test(fn.replace(/var p = POEMS && POEMS\[key\];/, "")), "函数体内仍直接按旧键取全文展示");
  assert.ok(!/仅供参阅/.test(fn), "免责提示仍在");
  assert.ok(!/POEMS\s*&&|POEMS\[/.test(fn), "不得从旧共享词牌索引取全文");
  assert.ok(fn.includes('W.displayStanzas') && fn.includes("stanzas.flat().join('') !== lines.join('')"), "分段显示必须对应本作品全部收录行");
  assert.ok(fn.includes('sourceHighlightPartsCalc(text, e.pos)'), "必须按已审读坐标高亮");
});
