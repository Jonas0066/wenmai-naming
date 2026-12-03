// 单文件离线版构建（v3.0.1-oss.1）：core.js + app.js + 全部数据内联；暂存校验后原子替换 dist。
// 依赖：先跑 node tools/build.mjs 保证 data/ 为最新管线产物（版本一致）。
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = "3.0.1-oss.1";
const VTAG = "3_0_1_oss1"; // 资源标签版本（不含连字符，兼容 \w+ 正则）
const html = readFileSync(join(ROOT, "index.html"), "utf8");
const css = readFileSync(join(ROOT, "style.css"), "utf8");
const coreJs = readFileSync(join(ROOT, "core.js"), "utf8");
const js = readFileSync(join(ROOT, "app.js"), "utf8");
const F = (p) => readFileSync(join(ROOT, "data", p), "utf8");
const culture = F("culture.json");
const data = F("names.json"), py = F("pinyin.json"), poems = F("poems.json"), lunar = F("vendor/lunar.min.js"),
  wx = F("wuxing.json"), gloss = F("gloss.json"), cities = F("cities.json"), poemctx = F("poemctx.json"),
  linesense = F("linesense.json"), works = F("works.json"), curated = F("curated.json"), surnames = F("surnames.json");
const safe = (s) => s.replace(/<\//g, "<\\/");

let out = html;
// 版本一致性：页面资源版本与本构建版本统一
out = out.replace(/style\.css\?v=\w+/, "style.css?v=" + VTAG);
out = out.replace(/core\.js\?v=\w+/, "core.js?v=" + VTAG);
out = out.replace(/app\.js\?v=\w+/, "app.js?v=" + VTAG);
// 样式内联
out = out.replace(/<link rel="stylesheet" href="style\.css(\?v=\w+)?">/, "<style>\n" + css + "\n</style>");
out = out.replace(/<link rel="manifest" href="manifest\.webmanifest">/, "");
out = out.replace(/<link rel="icon" href="icon\.svg" type="image\/svg\+xml">/, "");
// lunar 库内联
out = out.replace(/<script src="data\/vendor\/lunar\.min\.js" defer><\/script>/, "<script>\n" + lunar + "\n</script>");
// core.js 内联（在数据与 app 之前）
out = out.replace(/<script src="core\.js(\?v=\w+)?"><\/script>/, "<script>\n" + coreJs + "\n</script>");
// 数据 + app 内联
out = out.replace(
  /<script src="app\.js(\?v=\w+)?"><\/script>/,
  "<script>\nwindow.WENMAI_DATA = " + safe(data) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_PY = " + safe(py) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_POEMS = " + safe(poems) + "\n</script>\n" +
  "<script>\nwindow.WENMAI_WX = " + safe(wx) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_GLOSS = " + safe(gloss) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_CITIES = " + safe(cities) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_CTX = " + safe(poemctx) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_LINES = " + safe(linesense) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_WORKS = " + safe(works) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_CURATED = " + safe(curated) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_CULTURE = " + safe(culture) + ";\n</script>\n" +
  "<script>\nwindow.WENMAI_SURNAMES = " + safe(surnames) + ";\n</script>\n" +
  "<script>\n" + js + "\n</script>"
);
out = out.replace("文脉起名 · 每个名字都有出处（3.0.1-oss.1 开源版）</title>", "文脉起名 · 每个名字都有出处（单文件离线版 " + VERSION + "）</title>");

// fail-closed 校验：全部注入才落盘
const mustHave = ["WENMAI_CITIES", "WENMAI_CTX", "WENMAI_LINES", "WENMAI_WORKS", "WENMAI_CURATED", "WENMAI_CULTURE", "WenmaiCore"];
for (const k of mustHave) if (!out.includes(k)) { console.error("!! 内联失败：" + k + " 未注入"); process.exit(1); }
if (!/<style>/.test(out) || /style\.css\?v=/.test(out)) { console.error("!! 内联失败：样式未注入"); process.exit(1); }
if (/src="core\.js|src="app\.js/.test(out)) { console.error("!! 内联失败：脚本仍外链"); process.exit(1); }

mkdirSync(join(ROOT, "dist"), { recursive: true });
const stage = join(ROOT, "dist", ".single-stage");
mkdirSync(stage, {recursive:true});
const tmp = join(stage, "文脉起名.html");
writeFileSync(tmp, out, "utf8");
const sha = createHash("sha256").update(out, "utf8").digest("hex");
writeFileSync(join(stage,"文脉起名.html.sha256"),sha+"  文脉起名.html  (v"+VERSION+")\n");
const {createRequire}=await import("node:module");
const {commitAll}=createRequire(import.meta.url)("./lib/commit.cjs");
const result=commitAll(["文脉起名.html","文脉起名.html.sha256"].map(f=>({stage:join(stage,f),dst:join(ROOT,"dist",f)})),{dataDir:join(ROOT,"dist"),stageDir:stage});
if(!result.ok)throw Error("Single-file commit failed: "+result.error);
rmSync(stage,{recursive:true,force:true});
console.log("Single-file build: "+sha);
