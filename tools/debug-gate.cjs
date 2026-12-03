// 复现引擎闸门判定：为什么 志洁/一鸣 没生成
const fs = require("fs");
const path = require("path");
const { createRequire } = require("module");
const req = createRequire(path.join(__dirname, "generate.mjs"));
const OpenCC = req("opencc-js");
const t2s = OpenCC.Converter({ from: "t", to: "cn" });

const g = fs.readFileSync(path.join(__dirname, "generate.mjs"), "utf8");
const grab = (re) => (g.match(re) || ["", ""])[1];
const FUNC = new Set(grab(/const FUNC = new Set\("([^"]*)"/).split(""));
const NEG = new Set(grab(/const NEG = new Set\("([^"]*)"/).split(""));
const TEXTY = new Set(grab(/const TEXTY = new Set\("([^"]*)"/).split(""));
const WF = new Set(grab(/const WEAK_FIRST = new Set\("([^"]*)"/).split(""));
const WS = new Set(grab(/const WEAK_SECOND = new Set\("([^"]*)"/).split(""));
const WA = new Set(grab(/const WEAK_ANY = new Set\("([^"]*)"/).split(""));
const GOOD = new Set(grab(/const GOOD = "([^"]*)"/).split(""));
const hz = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "raw", "hanzibiao.json"), "utf8"))["通用规范汉字表"];
const zhengGui = new Set([...hz.matchAll(/:\d+\s([\u4e00-\u9fff])/g)].map((m) => m[1]));

for (const [line, pair] of [["其志絜，故其稱物芳", "志洁"], ["不鳴則已，一鳴驚人", "一鸣"]]) {
  const lineS = t2s(line);
  console.log(line, "→", lineS);
  const segs = lineS.split(/[，。！？；、：\s]/).filter((s) => s.length >= 2 && s.length <= 12);
  const hits = [];
  for (const seg of segs) {
    const chars = [...seg];
    for (let i = 0; i < chars.length - 1; i++)
      for (let j = i + 1; j <= Math.min(i + 3, chars.length - 1); j++) {
        const a = chars[i], b = chars[j];
        const why = [];
        if (!zhengGui.has(a) || !zhengGui.has(b)) why.push("白名单:" + (!zhengGui.has(a) ? a : "") + (!zhengGui.has(b) ? b : ""));
        if (FUNC.has(a) || FUNC.has(b)) why.push("虚词:" + (FUNC.has(a) ? a : "") + (FUNC.has(b) ? b : ""));
        if (NEG.has(a) || NEG.has(b)) why.push("负义");
        if (TEXTY.has(a) || TEXTY.has(b)) why.push("生硬");
        if (WF.has(a) || WS.has(b) || WA.has(a) || WA.has(b)) why.push("弱位:" + (WF.has(a) ? "首" + a : "") + (WS.has(b) ? "次" + b : "") + (WA.has(a) || WA.has(b) ? "any" : ""));
        console.log("  [" + (j === i + 1 ? "邻" : "隔") + "] " + a + b + (why.length ? " →弃(" + why.join(",") + ")" : " →过") + (a === pair[0] && b === pair[1] ? " ←目标" : ""));
        if (!why.length && a + b === pair) hits.push("过");
      }
  }
  console.log(pair + " 结论:", hits.length ? "应生成" : "被弃");
}
