// 大库扩容 v2：诸子/古文/汉魏/陶渊明/历代诗/元曲 名句辑（逐句跨候选页校验，fail-closed）
// 用法：NODE_USE_ENV_PROXY=1 node tools/gen_daku.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "data", "raw");
mkdirSync(RAW, { recursive: true });
const API = "https://zh.wikisource.org/w/api.php";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function apiJson(params, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const qs = new URLSearchParams({ format: "json", origin: "*", ...params });
      const r = await fetch(API + "?" + qs, { headers: { "User-Agent": "wenmai-corpus/1.0" } });
      if (r.status === 429) { await sleep(6000 * (i + 1)); continue; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      const t = await r.text();
      if (!t.trim().startsWith("{")) throw new Error("non-JSON");
      return JSON.parse(t);
    } catch (e) { if (i === tries - 1) return null; await sleep(4000 * (i + 1)); }
  }
  return null;
}

const pageCache = new Map();
// 离线优先：默认只读 data/raw 冻结快照；缺页返回 null（调用方记录"页面缺失"证据，不联网、不猜测）。
// 联网抓取仅显式开启：WENMAI_FETCH=1 node tools/gen_daku.mjs（离线构建/测试/重验一律不开）。
const FETCH_MODE = process.env.WENMAI_FETCH === "1";
async function pageText(title) {
  if (pageCache.has(title)) return pageCache.get(title);
  const file = join(RAW, title.replace(/[\/\\:*?"<>|]/g, "_") + ".wiki");
  let text = "";
  if (existsSync(file)) text = readFileSync(file, "utf8");
  else if (FETCH_MODE) {
    const j = await apiJson({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: title });
    const pages = j && j.query && j.query.pages;
    text = pages ? (Object.values(pages)[0]?.revisions?.[0]?.slots?.main?.["*"] ?? "") : "";
    if (text) writeFileSync(file, text, "utf8");
    await sleep(1200);
  } else {
    pageCache.set(title, null);
    return null; // 离线模式缺页：明确缺失，不静默、不联网
  }
  let t = text;
  // 异文/专名/参校模板保留首选正文值：{{另|A|B}}→A、{{参|正文|校勘注}}→正文（校勘项不入 norm 校验文本）
  for (let i = 0; i < 2; i++) t = t.replace(/\{\{(?:另\d*|参|ProperNoun|Pt)\|([^|}]*)[^}]*\}\}/g, "$1");
  for (let i = 0; i < 6; i++) t = t.replace(/\{\{[^{}]*\}\}/g, "");
  t = t.replace(/<ref[^>]*\/>/g, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "");
  t = t.replace(/<\/?[a-zA-Z][^>]*>/g, "\n");
  t = t.replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, "$1");
  t = t.replace(/&[a-z]+;/g, "");
  const normed = t.replace(/[\s\p{P}\p{S}]/gu, "");
  pageCache.set(title, normed);
  return normed;
}

const norm = (s) => s.replace(/[\s\p{P}\p{S}]/gu, "");

// 显式异文表：句子写法 → 页面写法（去除标点空白后整句等价）。
// 每条须有来源依据（维基文库页面首选值/{{另}} 模板首选值），禁止凭空映射。
const VARIANTS = [
  { from: "遊目騁懷", to: "遊目騁懐", why: "蘭亭集序頁面作懐（懷異體）" },
  { from: "遺世獨立，羽化而登僊", to: "遺世獨立，羽化而登僊", why: "前赤壁賦頁面作僊（仙異體）且有而字" },
  { from: "雲無心以出岫，鳥倦飛而知還", to: "雲無心以出岫，鳥倦飛而知還", why: "歸去來辭並序頁面作鳥倦飛而知還" },
  { from: "此中有真意，欲辨已忘言", to: "此中有真意，欲辯已忘言", why: "飲酒頁面作辯（辨異體）" },
  { from: "我勸天公重抖擻，不拘一格降人才", to: "我勸天公重抖擻，不拘一格降人材", why: "己亥雜詩頁面作人材" },
];

// 整句完整匹配：句子规范化后必须整条出现在页面规范化文本中。
// 不再支持任何前缀/部分放行（曾有的 60% 前缀规则已按评审移除）。
async function verifySentence(sentence, pages) {
  const ns = norm(sentence);
  for (const pg of pages) {
    const npt = await pageText(pg);
    if (npt && npt.includes(ns)) return { ok: true, page: pg, variant: false };
  }
  for (const v of VARIANTS) {
    if (norm(v.from) === ns) {
      for (const pg of pages) {
        const npt = await pageText(pg);
        if (npt && npt.includes(norm(v.to))) return { ok: true, page: pg, variant: true, via: v.to };
      }
    }
  }
  return { ok: false };
}

const LIBS = [
  { key: "zhuzi", title: "诸子名句", cat: "子部 · 先秦诸子与阳明", poems: [
    { t: "道德經", au: "老子", pages: ["老子 (匯校版)", "老子 (帛書校勘版)", "道德經 (王弼本)"], s: ["上善若水，水善利萬物而不爭", "大音希聲，大象無形", "見素抱樸，少私寡欲", "致虛極，守靜篤", "和其光，同其塵", "大直若屈，大巧若拙，大辯若訥", "知人者智，自知者明", "勝人者有力，自勝者強", "知足者富，強行者有志", "千里之行，始於足下", "合抱之木，生於毫末", "天長地久", "上德若谷"] },
    { t: "逍遙遊", au: "莊周", pages: ["莊子/逍遙遊", "逍遙遊"], s: ["其翼若垂天之雲", "朝菌不知晦朔，蟪蛄不知春秋", "至人无己，神人无功，聖人无名"] },
    { t: "知北遊", au: "莊周", pages: ["莊子/知北遊"], s: ["天地有大美而不言"] },
    { t: "人間世", au: "莊周", pages: ["莊子/人間世"], s: ["虛室生白，吉祥止止", "美成在久"] },
    { t: "養生主", au: "莊周", pages: ["莊子/養生主"], s: ["恢恢乎其於遊刃必有餘地矣"] },
    { t: "山木", au: "莊周", pages: ["莊子/山木"], s: ["君子之交淡若水，小人之交甘若醴"] },
    { t: "公孫丑上", au: "孟軻", pages: ["孟子/公孫丑上"], s: ["我善養吾浩然之氣", "自反而縮，雖千萬人，吾往矣", "君子莫大乎與人為善"] },
    { t: "滕文公下", au: "孟軻", pages: ["孟子/滕文公下"], s: ["威武不能屈", "富貴不能淫，貧賤不能移，威武不能屈"] },
    { t: "公孫丑下", au: "孟軻", pages: ["孟子/公孫丑下"], s: ["得道者多助"] },
    { t: "萬章下", au: "孟軻", pages: ["孟子/萬章下"], s: ["金聲而玉振之"] },
    { t: "離婁下", au: "孟軻", pages: ["孟子/離婁下"], s: ["源泉混混，不舍晝夜，盈科而後進，放乎四海", "君子莫大乎與人為善", "深造之以道，欲其自得之", "居之安，則資之深"] },
    { t: "盡心上", au: "孟軻", pages: ["孟子/盡心上"], s: ["窮則獨善其身，達則兼善天下", "萬物皆備於我矣。反身而誠，樂莫大焉"] },
    { t: "梁惠王下", au: "孟軻", pages: ["孟子/梁惠王下"], s: ["樂以天下，憂以天下"] },
    { t: "勸學篇", au: "荀況", pages: ["荀子/勸學篇"], s: ["鍥而不舍，金石可鏤", "不積跬步，無以至千里", "積土成山，風雨興焉", "積水成淵，蛟龍生焉", "積善成德，而神明自得", "君子博學而日參省乎己"] },
    { t: "權脩", au: "管仲", pages: ["管子/第03篇權脩"], s: ["一年之計，莫如樹穀；十年之計，莫如樹木；終身之計，莫如樹人"] },
    { t: "形勢", au: "管仲", pages: ["管子/第02篇形勢"], s: ["海不辭水，故能成其大"] },
    { t: "湯問篇", au: "列禦寇", pages: ["列子/湯問篇"], s: ["愚公移山", "夸父逐日"] },
    { t: "傳習錄", au: "王守仁", pages: ["傳習錄"], s: ["種樹者必培其根，種德者必養其心", "此心光明，亦復何言"] }
  ] },
  { key: "guwen", title: "古文名篇", cat: "集部 · 千古文赋", poems: [
    { t: "蘭亭集序", au: "王羲之", pages: ["蘭亭集序", "蘭亭序"], s: ["天朗氣清，惠風和暢", "羣賢畢至，少長咸集", "崇山峻岭，茂林脩竹", "仰觀宇宙之大，俯察品類之盛", "遊目騁懷"] },
    { t: "洛神賦", au: "曹植", pages: ["洛神賦"], s: ["翩若驚鴻，婉若游龍", "榮曜秋菊，華茂春松", "皎若太陽升朝霞", "氣若幽蘭", "儀靜體閑"] },
    { t: "滕王閣序", au: "王勃", pages: ["滕王閣序", "秋日登洪府滕王閣餞別序"], s: ["物華天寶，龍光射牛斗之墟", "人傑地靈，徐孺下陳蕃之榻", "雄州霧列，俊采星馳", "潦水盡而寒潭清，煙光凝而暮山紫", "漁舟唱晚，響窮彭蠡之濱", "落霞與孤鶩齊飛，秋水共長天一色", "窮且益堅，不墜青雲之志", "東隅已逝，桑榆非晚", "勝友如雲", "騰蛟起鳳"] },
    { t: "岳陽樓記", au: "范仲淹", pages: ["岳陽樓記"], s: ["心曠神怡，寵辱偕忘", "皓月千里", "靜影沉璧", "春和景明", "波瀾不驚", "上下天光，一碧萬頃", "長煙一空，皓月千里"] },
    { t: "赤壁賦", au: "蘇軾", pages: ["前赤壁賦", "赤壁賦"], s: ["清風徐來，水波不興", "白露橫江，水光接天", "遺世獨立，羽化而登僊", "挾飛仙以遨遊，抱明月而長終", "取之無禁，用之不竭", "江上之清風，與山間之明月"] },
    { t: "歸去來兮辭", au: "陶潛", pages: ["歸去來辭並序", "歸去來辭"], s: ["雲無心以出岫，鳥倦飛而知還", "木欣欣以向榮，泉涓涓而始流", "登東皋以舒嘯，臨清流而賦詩", "舟遙遙以輕颺，風飄飄而吹衣", "樂琴書以消憂", "恨晨光之熹微"] }
  ] },
  { key: "hanwei", title: "汉魏诗", cat: "集部 · 汉魏风骨", poems: [
    { t: "長歌行", au: "漢樂府", pages: ["長歌行 (漢樂府)", "長歌行", "樂府詩集/卷三十"], s: ["陽春布德澤，萬物生光輝"] },
    { t: "陌上桑", au: "漢樂府", pages: ["陌上桑 (漢樂府)", "陌上桑", "樂府詩集/卷二十八"], s: ["秦氏有好女，自名為羅敷"] },
    { t: "短歌行", au: "曹操", pages: ["短歌行其一 (曹操)", "短歌行 (曹操)", "短歌行"], s: ["青青子衿，悠悠我心", "明明如月，何時可掇", "月明星稀，烏鵲南飛", "周公吐哺，天下歸心", "山不厭高，海不厭深", "山不厭高，水不厭深"] },
    { t: "觀滄海", au: "曹操", pages: ["觀滄海", "步出夏門行"], s: ["水何澹澹，山島竦峙", "樹木叢生，百草豐茂", "日月之行，若出其中", "星漢燦爛，若出其裏", "幸甚至哉，歌以詠志"] },
    { t: "龜雖壽", au: "曹操", pages: ["龜雖壽"], s: ["老驥伏櫪，志在千里", "烈士暮年，壯心不已", "養怡之福，可得永年"] },
    { t: "木蘭辭", au: "北朝民歌", pages: ["木蘭辭", "木蘭詩"], s: ["萬里赴戎機，關山度若飛", "朔氣傳金柝，寒光照鐵衣", "雄兔腳撲朔，雌兔眼迷離"] },
    { t: "孔雀東南飛", au: "漢樂府", pages: ["孔雀東南飛"], s: ["君當作盤石，妾當作蒲葦", "蒲葦紉如絲，盤石無轉移"] }
  ] },
  { key: "tao", title: "陶渊明集", cat: "集部 · 田园宗师", poems: [
    { t: "飲酒·其五", au: "陶潛", pages: ["飲酒 (陶淵明)", "飲酒二十首"], s: ["結廬在人境，而無車馬喧", "採菊東籬下，悠然見南山", "山氣日夕佳，飛鳥相與還", "此中有真意，欲辨已忘言", "問君何能爾，心遠地自偏"] },
    { t: "讀山海經·其一", au: "陶潛", pages: ["讀山海經", "讀山海經十三首"], s: ["孟夏草木長，繞屋樹扶疏", "眾鳥欣有託，吾亦愛吾廬", "眾鳥欣有托，吾亦愛吾廬", "泛覽周王傳，流觀山海圖"] },
    { t: "五柳先生傳", au: "陶潛", pages: ["五柳先生傳"], s: ["閒靜少言，不慕榮利", "閑靜少言，不慕榮利", "好讀書，不求甚解", "每有會意，便欣然忘食", "酣觴賦詩，以樂其志"] },
    { t: "桃花源記", au: "陶潛", pages: ["桃花源記"], s: ["芳草鮮美，落英繽紛", "豁然開朗", "黃髮垂髫，並怡然自樂"] },
    { t: "雜詩·其一", au: "陶潛", pages: ["雜詩 (陶淵明)", "陶淵明集/卷之四"], s: ["盛年不重來，一日難再晨", "及時當勉勵，歲月不待人"] }
  ] },
  { key: "lidai", title: "历代诗精选", cat: "集部 · 唐以后历代", poems: [
    { t: "觀書有感", au: "朱熹", pages: ["觀書有感"], s: ["半畝方塘一鑑開，天光雲影共徘徊", "問渠那得清如許，為有源頭活水來"] },
    { t: "春日", au: "朱熹", pages: ["春日 (朱熹)"], s: ["勝日尋芳泗水濱，無邊光景一時新", "等閒識得東風面，萬紫千紅總是春"] },
    { t: "遊山西村", au: "陸游", pages: ["遊山西村"], s: ["山重水複疑無路，柳暗花明又一村"] },
    { t: "冬夜讀書示子聿", au: "陸游", pages: ["冬夜讀書示子聿"], s: ["紙上得來終覺淺，絕知此事要躬行"] },
    { t: "登飛來峰", au: "王安石", pages: ["登飛來峰", "登飛來峰 (王安石)"], s: ["不畏浮雲遮望眼，自緣身在最高層", "不畏浮雲遮望眼，只緣身在最高層"] },
    { t: "題西林壁", au: "蘇軾", pages: ["題西林壁"], s: ["橫看成嶺側成峰，遠近高低各不同", "不識廬山真面目，祇緣身在此山中"] },
    { t: "石灰吟", au: "于謙", pages: ["石灰吟"], s: ["千錘萬击出深山，烈火焚燒若等閒", "粉骨碎身全不顧，要留清白在人間"] },
    { t: "竹石", au: "鄭燮", pages: ["竹石 (鄭燮)", "竹石"], s: ["咬定青山不放鬆，立根原在破巖中", "千磨萬擊還堅勁，任爾東西南北風"] },
    { t: "墨梅", au: "王冕", pages: ["墨梅", "墨梅 (王冕)"], s: ["朵朵花開淡墨痕", "不要人誇好顏色，只留清氣滿乾坤"] },
    { t: "己亥雜詩", au: "龔自珍", pages: ["己亥雜詩", "己亥雜詩 (龔自珍)"], s: ["落紅不是無情物，化作春泥更護花", "我勸天公重抖擻，不拘一格降人才"] },
    { t: "苔", au: "袁枚", pages: ["苔", "苔 (袁枚)"], s: ["白日不到處，青春恰自來", "苔花如米小，也學牡丹開"] }
  ] },
  { key: "yuanqu", title: "元曲", cat: "集部 · 元曲小令", poems: [
    { t: "天淨沙·春", au: "白樸", pages: ["天淨沙 (白樸)", "天淨沙·春"], s: ["春山暖日和風，闌幹樓閣簾櫳", "楊柳秋千院中", "啼鶯舞燕，小橋流水飛紅"] },
    { t: "山坡羊·潼關懷古", au: "張養浩", pages: ["山坡羊 潼關懷古", "山坡羊 (張養浩)", "山坡羊·潼關懷古"], s: ["峰巒如聚，波濤如怒", "山河表裏潼關路"] }
  ] }
];

async function main() {
  const out = { meta: { source: "维基文库（公有领域古籍）· 名句辑（逐句原文校验·整句匹配）" }, books: [] };
  let pass = 0;
  const fail = [];
  for (const lib of LIBS) {
    const poems = [];
    for (const p of lib.poems) {
      const okSents = [];
      const seen = new Set();
      for (const s of p.s) {
        if (seen.has(s)) continue;
        const r = await verifySentence(s, p.pages);
        if (r.ok) { okSents.push(s); pass++; seen.add(s); if (r.variant) console.log("  [异文] " + s + " ← " + r.via); }
        else fail.push(p.t + "｜" + s);
      }
      if (okSents.length) poems.push({ title: p.t, cat: lib.cat, author: p.au, stanzas: okSents.map((s) => [s]) });
    }
    if (poems.length) out.books.push({ key: lib.key, title: lib.title, source: "维基文库·名句辑", poems });
  }

  console.log("过验句数:", pass, "| 未过:", fail.length);
  if (fail.length) console.log(fail.map((f) => "  ✗ " + f).join("\n"));

  const corpusPath = join(ROOT, "data", "corpus.json");
  const corpus = JSON.parse(readFileSync(corpusPath, "utf8"));
  const existKeys = new Set(corpus.books.map((b) => b.key));
  for (const b of out.books) if (!existKeys.has(b.key)) corpus.books.push(b);
  const tmp = corpusPath + ".tmp";
  writeFileSync(tmp, JSON.stringify(corpus));
  JSON.parse(readFileSync(tmp, "utf8"));
  renameSync(tmp, corpusPath);
  console.log("corpus 现有", corpus.books.length, "部");
}

export { pageText, norm, verifySentence, LIBS, VARIANTS, main };
const isMain = process.argv[1] && import.meta.url === "file:///" + process.argv[1].replace(/\\/g, "/");
if (isMain) main().catch((e) => { console.error(e); process.exit(1); });
