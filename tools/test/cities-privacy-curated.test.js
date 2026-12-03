// 城市数据 / 存储隐私（静态断言真实源码） / 精选绑定 测试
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

const cj = JSON.parse(fs.readFileSync(P("data/cities.json"), "utf8"));
const find = (name) => { for (const g of cj.groups) for (const c of g.cs) if (c[0] === name) return { prov: g.p, c }; return null; };

test("城市：大同/中山/资阳/甘南经度已置 null（关闭修正，不伪造）", () => {
  for (const nm of ["大同市", "中山市", "资阳市", "甘南藏族自治州"]) {
    const r = find(nm);
    assert.ok(r, nm + " 缺失");
    assert.strictEqual(r.c[1], null, nm + " 经度应为 null（待核实）");
  }
});
test("城市：三沙保留 112.34（永兴岛参考，不能按海南本岛误删）", () => {
  const r = find("三沙市");
  assert.ok(r && Math.abs(r.c[1] - 112.34) < 0.01);
});
test("城市：拼音与首字母索引覆盖（tl 可命中铁岭）", () => {
  const hit = [];
  for (const g of cj.groups) for (const c of g.cs) if ((c[2] || "").indexOf("tielingshi") === 0 || (c[3] || "").indexOf("tl") === 0) hit.push(c[0]); // 磁盘层4字段：[名,经度,全拼,首字母]（app 层 loadData 重组为含省名5字段）
  assert.ok(hit.includes("铁岭市"));
});
test("存储隐私：保存块不含生辰字段；旧遗留 birthSpec 有一次性清理逻辑", () => {
  const src = fs.readFileSync(P("app.js"), "utf8");
  const saveBlock = src.match(/localStorage\.setItem\("wenmai"[\s\S]{0,400}?\}\);/);
  assert.ok(saveBlock, "保存块不存在");
  assert.ok(!/birthSpec\s*:/.test(saveBlock[0]), "保存块仍写入 birthSpec");
  assert.ok(/if \(last\.birthSpec\)/.test(src), "缺旧遗留 birthSpec 清理");
});
test("存储隐私：提供清除入口", () => {
  const html = fs.readFileSync(P("index.html"), "utf8");
  assert.ok(/clearLocal/.test(html), "缺清除本地记忆按钮");
});
test("评分口径：页面不再残留 90/60/30 与 +5 旧文案", () => {
  const src = fs.readFileSync(P("app.js"), "utf8");
  assert.ok(!/喜用90\/中性60\/忌30/.test(src), "旧评分文案残留");
  assert.ok(!/两字相生\+5/.test(src), "旧 +5 文案残留");
});
test("城市下拉：show 使用显式 block（CSS display:none 之下仍可显示）", () => {
  const src = fs.readFileSync(P("app.js"), "utf8");
  assert.ok(/var show = function \(\) \{ list\.style\.display = "block"; \}/.test(src), "未显式 block");
  assert.ok(!/list\.style\.display = "";/.test(src), "仍有置空行内值的隐藏 bug 写法");
});

// 精选绑定
const curated = JSON.parse(fs.readFileSync(P("data/curated.json"), "utf8"));
const works = JSON.parse(fs.readFileSync(P("data/works.json"), "utf8")).works;
const wmap = new Map(works.map((w) => [w.id, w]));
const names = JSON.parse(fs.readFileSync(P("data/names.json"), "utf8")).names;
const nameSet = new Set(names.map((e) => e.n));

test("精选：全部条目绑定实际 wk 且引文整句命中作品行、名字字在引文", () => {
  assert.ok(curated.entries.length > 0);
  for (const c of curated.entries) {
    const W = wmap.get(c.wk);
    assert.ok(W, c.n + " wk 不存在");
    assert.ok(W.lines.some((l) => norm(t2s(l)) === norm(c.quoteS)), c.n + " 引文与作品行不一致");
    const qn = norm(c.quoteS);
    for (const ch of [...c.n]) assert.ok(qn.indexOf(ch) >= 0, c.n + " 字 " + ch + " 不在引文");
    assert.ok(nameSet.has(c.n), c.n + " 不在推荐库");
    assert.ok(/CODEX-AI-SOURCE-REVIEWED/.test(c.reviewStatus), c.n + " 审校状态缺失");
  }
});
test("精选：preferred_citation 五名已按更准来源改绑（思齐/知新/浩然/长风/厚德）", () => {
  const expect = { 思齐: "里仁第四", 知新: "为政第二", 浩然: "公孙丑上", 长风: "行路难", 厚德: "坤卦" };
  for (const [nm, title] of Object.entries(expect)) {
    const e = curated.entries.find((x) => x.n === nm);
    assert.ok(e, nm + " 未入精选");
    assert.strictEqual(e.citationSource.indexOf("preferred"), 0, nm + " 未走 preferred");
    assert.strictEqual(t2s(e.title), title, nm + " 绑定篇目不符");
  }
});
test("精选：边界声明如实（AI 初审非人工认证）", () => {
  assert.ok(/not human philology certification|非人工训诂/.test(JSON.stringify(curated.meta)), "边界声明缺失");
});
