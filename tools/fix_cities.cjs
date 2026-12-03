// 城市经度修正：按 Codex 独立核查（work/acceptance/city-reference-check.json）处理越界值。
// 精确代表点无独立证据的城市 → lng=null（关闭该市经度修正，前端明示"经度未核实"），不伪造数值。
// 三沙 112.34 为合理永兴岛参考点，保留。
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const P = (p) => path.join(ROOT, p);

const FIX = {
  "山西|大同市": { old: 124.82, set: null, why: "124.82 越出大同市官方市域（112.1–114.55，来源 ai.dt.gov.cn）；精确代表点待源，置 null 关闭修正" },
  "广东|中山市": { old: 121.63, set: null, why: "121.63 越出中山市域（113.15–113.77，来源 zs.gov.cn）；代表点待源，置 null" },
  "甘肃|甘南藏族自治州": { old: 123.5, set: null, why: "123.5 远越甘南州域（100.75–104.75，甘肃省地方志）；代表点待源，置 null" },
  "四川|资阳市": { old: 112.32, set: null, why: "112.32 为湖南资阳同名错位；四川资阳 sanity 区间 104.1–105.8，官方原始参考待查，置 null，不造数" }
};

const cj = JSON.parse(fs.readFileSync(P("data/cities.json"), "utf8"));
const changed = [];
for (const g of cj.groups) {
  for (const c of g.cs) {
    const f = FIX[g.p + "|" + c[0]];
    if (f && c[1] === f.old) { c[1] = f.set; changed.push({ prov: g.p, city: c[0], ...f }); }
    else if (f && c[1] !== f.old) changed.push({ prov: g.p, city: c[0], note: "现值 " + c[1] + " 与预期旧值不符，未改动" });
  }
}
fs.mkdirSync(P("data/changes"), { recursive: true });
fs.writeFileSync(P("data/changes/城市经度修正.json"), JSON.stringify({ date: "2026-10-16", basis: "work/acceptance/city-reference-check.json（Codex 独立核查）", changed }, null, 1));
const tmp = P("data/cities.json.tmp");
fs.writeFileSync(tmp, JSON.stringify(cj));
JSON.parse(fs.readFileSync(tmp, "utf8"));
fs.renameSync(tmp, P("data/cities.json"));
console.log("处理:", changed.length, "城；null=关闭该市经度修正");
changed.forEach((c) => console.log("  ", c.prov, c.city, "→", c.set, "|", (c.why || c.note || "").slice(0, 40)));
