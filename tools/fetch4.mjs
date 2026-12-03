// 补抓子页结构语料：論語 20 篇 + 笠翁對韻 31 节
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "data", "raw");
const API = "https://zh.wikisource.org/w/api.php";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(params, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const qs = new URLSearchParams({ format: "json", origin: "*", ...params });
      const r = await fetch(API + "?" + qs, { headers: { "User-Agent": "wenmai-corpus/1.0" } });
      if (r.status === 429) { await sleep(5000 * (i + 1)); continue; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { if (i === tries - 1) throw e; await sleep(3000 * (i + 1)); }
  }
}

async function wikitext(title) {
  const file = join(RAW, title.replace(/[\/\\:*?"<>|]/g, "_") + ".wiki");
  if (existsSync(file)) return readFileSync(file, "utf8");
  const j = await api({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: title });
  const pages = (j.query && j.query.pages) || {};
  const text = Object.values(pages)[0]?.revisions?.[0]?.slots?.main?.["*"] ?? "";
  if (!text) { console.log("!! 空页面:", title); return ""; }
  writeFileSync(file, text, "utf8");
  await sleep(600);
  return text;
}

const lunyu = ["序說","學而第一","爲政第二","八佾第三","里仁第四","公冶長第五","雍也第六","述而第七","泰伯第八","子罕第九","鄉黨第十","先進第十一","顏淵第十二","子路第十三","憲問第十四","衞靈公第十五","季氏第十六","陽貨第十七","微子第十八","子張第十九","堯曰第二十"];
for (let i = 0; i < lunyu.length; i++) {
  await wikitext("論語/" + lunyu[i]);
  console.log("論語", i + 1, "/", lunyu.length);
}
const liweng = ["東一","冬二","江三","支四","微五","魚六","虞七","齊八","佳九","灰十","眞十一","文十二","元十三","寒十四","刪十五","先一","蕭二","肴三","豪四","歌五","麻六","陽七","庚八","青九","蒸十","尤十一","侵十二","覃十三","鹽十四","咸十五","目錄"];
for (const s of liweng) await wikitext("笠翁對韻/" + s);
console.log("子页补抓完成");
