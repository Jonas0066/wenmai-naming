// 城市-经度库：pca 行政区划(31省342市) × citygeo(经纬度) → data/cities.json
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { pinyin } = require("pinyin-pro");

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const raw = (f) => readFileSync(join(ROOT, "data", "raw", f), "utf8");
const pca = JSON.parse(raw("pca.json"));
const geo = JSON.parse(raw("citygeo.json").replace(/,\s*}\s*$/, "}"));

const MANUAL = { "宁波市": 121.55, "南阳市": 112.53, "三沙市": 112.34, "儋州市": 109.58, "铜仁市": 109.19, "海南藏族自治州": 100.62 };
const withPy = (name, lng) => [name, lng, pinyin(name, { toneType: "none", type: "array" }).join(""), pinyin(name, { pattern: "first", toneType: "none", type: "array" }).join("")];
const ALIAS = { "襄阳市": "襄樊" };
const groups = [];
let miss = [];
for (const prov of pca) {
  const cs = [];
  const selfGeo = geo[prov.name.replace(/市$/, "")];
  if (selfGeo && (prov.children || []).every((c) => /市辖区|县/.test(c.name)) && !(prov.children||[]).some(c=>!/市辖区|县/.test(c.name))) cs.push(withPy(prov.name, Math.round(selfGeo.lng * 100) / 100));
  for (const city of prov.children || []) {
    if (/市辖区|直辖县级/.test(city.name)) continue;
    let key = ALIAS[city.name] !== undefined ? ALIAS[city.name] : city.name;
    let g = null;
    if (key) {
      const cands = [key, key.replace(/市$/, ""), key.replace(/(朝鲜族|土家族|苗族|回族|维吾尔|蒙古族|哈尼族|彝族|傣族|白族|壮族)?自治(州|县)$/g, ""), key.replace(/(地区|盟|自治州)$/, "")];
      for (const k of cands) { if (k && geo[k]) { g = geo[k]; break; } }
      if (!g) { const p2 = [...key][0] + ([...key][1] || ""); for (const gk in geo) if (gk.startsWith(p2) && key.startsWith(gk)) { g = geo[gk]; break; } }
    }
    if (MANUAL[city.name]) cs.push(withPy(city.name, MANUAL[city.name]));
    else if (g && g.lng) {
      const py = pinyin(city.name, { toneType: "none", type: "array" }).join("");
      const pyi = pinyin(city.name, { pattern: "first", toneType: "none", type: "array" }).join("");
      cs.push([city.name, Math.round(g.lng * 100) / 100, py, pyi]);
    }
    else miss.push(prov.name + "/" + city.name);
  }
  if (cs.length) groups.push({ p: prov.name.replace(/(省|自治区|维吾尔|回族|壮族|特别行政区)/g, "") || prov.name, cs });
}
writeFileSync(join(ROOT, "data", "cities.json"), JSON.stringify({ meta: { source: "行政区划 modood + 城市坐标 zhuyf8899（MIT）" }, groups }));
const total = groups.reduce((n, g) => n + g.cs.length, 0);
console.log("省组:", groups.length, "城市:", total, "未匹配:", miss.length);
miss.slice(0, 12).forEach((m) => console.log("  miss:", m));
