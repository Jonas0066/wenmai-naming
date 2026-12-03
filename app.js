/* 文脉起名 —— 纯静态、无账号、本地运行 */
(function () {
  "use strict";
  var DATA = null, PY = null, POEMS = null, WX = null, GLOSS = null, CTX = null, LINES = null, SURNAME_REF = null, CULTURE = null, CULTURE_VALID = false;
  var state = { surname: "", gender: 0, book: "", pool: [], offset: 0, tags: [], ding: "", dingpos: "first", avoid: "", dir: "zh", bazi: null, birthSpec: { mode: "", date: "", time: "", shichen: "", city: "" }, scope: "curated", surnamePy: null };
  var WORKS = null, CURATED = null, CURATED_SET = new Set(), CURATED_MAP = new Map(), CURATED_BROKEN = false; // 作品索引与精选层（scope=curated 时过滤；损坏=失败关闭不放全库）
  var Core = (typeof window !== "undefined" && window.WenmaiCore) || (typeof WenmaiCore !== "undefined" ? WenmaiCore : null);

  /* ---------- 常见不雅/不佳谐音词（音节级，2~3 音节；方言与生僻谐音不在内） ---------- */
  var BAD = new Set(("shabi,erbi,biaozi,jinv,piaochang,dabian,xiaobian,fangpi,shini,weishengjin,duziteng,pangguang,yangwei,baidai,wangba,wangbadan,goupi,niaochuang," +
    "siren,sile,siwang,duanming,guihun,sangshi,sangshi," +
    "shazi,baichi,chunhuo,bendan,feiwu,laji,pianzi,qionggui,yaoguai,choumei,xiuchou," +
    "daomei,wandan,peiqian,kusi," +
    "fantong,xiajian,qinshou,duqiyan,shizhenxiang,diaosi,jiannen,goushi,niangpao,biantai," +
    "chusheng,zhuzhang,yangyang,luanlai,hunqiu,meibing,shifei,paohui,shazi").split(","));

  /* ---------- 四库书架：经史子集分组，组标可整组选 ---------- */
  var BOOK_GROUPS = { "经部": ["诗经", "易经", "论语"], "史部": ["史记"], "子部": ["千字文", "声律启蒙", "笠翁对韵", "增广贤文", "诸子名句"], "集部": ["楚辞", "古诗十九首", "汉魏诗", "陶渊明集", "唐诗三百首", "宋词三百首", "古文名篇", "历代诗精选", "元曲"] };
  var BOOKSHELF = [
    { grp: "经", v: "经部", books: [{ v: "诗经", t: "诗经" }, { v: "易经", t: "周易" }, { v: "论语", t: "论语" }] },
    { grp: "史", v: "史部", books: [{ v: "史记", t: "史记" }] },
    { grp: "子", v: "子部", books: [{ v: "千字文", t: "千字文" }, { v: "声律启蒙", t: "声律" }, { v: "笠翁对韵", t: "笠翁" }, { v: "增广贤文", t: "增广" }, { v: "诸子名句", t: "诸子" }] },
    { grp: "集", v: "集部", books: [{ v: "楚辞", t: "楚辞" }, { v: "古诗十九首", t: "古诗" }, { v: "汉魏诗", t: "汉魏" }, { v: "陶渊明集", t: "陶集" }, { v: "唐诗三百首", t: "唐诗" }, { v: "宋词三百首", t: "宋词" }, { v: "古文名篇", t: "古文" }, { v: "历代诗精选", t: "历代" }, { v: "元曲", t: "元曲" }] }
  ];
  /* ---------- 期望特质：标签→用字（按字面联想；仅提升排序，不作筛选，非命理） ---------- */
  var TAGS = {
    "智慧": "睿哲慧明悟颖思知聪", "才华": "文才华翰墨诗书琴歌韵", "志向": "志远鸿鹄鹏程凌云望",
    "坚毅": "毅坚刚健勇恒卓", "温润": "温润泽澄淑柔", "端方": "正直诚信义忠",
    "谦雅": "谦和雅儒彬", "安康": "安康宁泰然平", "喜乐": "乐欣悦喜欢怡笑",
    "光明": "光明晖晨昕曦旭朗", "秀婉": "秀美娟婉姝丽倩", "高洁": "洁清芳蕙兰芷莲菊",
    "山川": "山川岳峰岭溪泉江湖海", "星辰": "星辰月日汉", "传承": "绍承先德继",
    "器宇": "宇寰乾坤昊天渊", "英杰": "英杰俊彦贤良", "灵动": "灵动飞翔跃",
    "春秋": "春秋冬雪霜", "江海": "江海波涛澜潮河"
  };
  function tagHits(name, tags) {
    var hits = [];
    tags.forEach(function (t) {
      var chars = TAGS[t];
      if (chars && [...name].some(function (c) { return chars.indexOf(c) >= 0; })) hits.push(t);
    });
    return hits;
  }

  /* ---------- 五行与生辰参考（文化参考，非吉凶；规则见"我们的规则"） ---------- */
  var WX_SHENG = { "金": "水", "水": "木", "木": "火", "火": "土", "土": "金" }; // A生B
  var WX_KE = { "金": "木", "木": "土", "土": "水", "水": "火", "火": "金" }; // A克B
  var WX_NAME = { "金": "金", "木": "木", "水": "水", "火": "火", "土": "土" };
  var GAN = "甲乙丙丁戊己庚辛壬癸";
  var ZHI = "子丑寅卯辰巳午未申酉戌亥";
  var GAN_WX = ["木", "木", "火", "火", "土", "土", "金", "金", "水", "水"];
  var ZHI_HIDE = [["癸"], ["己", "癸", "辛"], ["甲", "丙", "戊"], ["乙"], ["戊", "乙", "癸"], ["丙", "庚", "戊"], ["丁", "己"], ["己", "丁", "乙"], ["庚", "壬", "戊"], ["辛"], ["戊", "辛", "丁"], ["壬", "甲"]]; // 地支藏干（主/中/余）
  var HIDE_W = [[1], [0.6, 0.25, 0.15], [0.6, 0.25, 0.15], [1], [0.6, 0.25, 0.15], [0.6, 0.25, 0.15], [0.7, 0.3], [0.6, 0.25, 0.15], [0.6, 0.25, 0.15], [1], [0.6, 0.25, 0.15], [0.7, 0.3]];
  var CITIES = []; // 由 data/cities.json 加载（31省337城市，含经度）
  var SHICHEN = [["子时 · 夜半", 0], ["丑时 · 鸡鸣", 2], ["寅时 · 平旦", 4], ["卯时 · 日出", 6], ["辰时 · 食时", 8], ["巳时 · 隅中", 10], ["午时 · 日中", 12], ["未时 · 日昳", 14], ["申时 · 晡时", 16], ["酉时 · 日入", 18], ["戌时 · 黄昏", 20], ["亥时 · 人定", 22]];


  /* 十神视角：元素由日主推导（生我=印 我生=食伤 我克=财 克我=官杀 同我=比肩） */
  var DIRS = [
    { k: "zh", name: "综合（扶抑喜用）", f: null, d: "不偏重某一面向：按命局强弱取相宜五行（日主偏弱扶之、偏强泄之，扶抑法），是传统主流用法" },
    { k: "yin", name: "学识 · 印星", f: "shengWo", d: "印星＝生我者，传统对应学识、滋养、庇荫——重读书与涵养的名字排前" },
    { k: "shi", name: "才华 · 食伤", f: "woSheng", d: "食伤＝我生者，传统对应才华、表达、创造——重才思流露的名字排前" },
    { k: "cai", name: "财禄 · 财星", f: "woKe", d: "财星＝我克者，传统对应务实、财禄——重踏实经营的名字排前（非旺财承诺）" },
    { k: "guan", name: "事业 · 官杀", f: "keWo", d: "官杀＝克我者，传统对应事业、规矩、担当——重格局气度的名字排前" },
    { k: "bi", name: "自立 · 比肩", f: "dm", d: "比肩＝同我者，传统对应自立、同侪之助——重自立自强的名字排前" }
  ];

  function wxOf(ch) { return WX && WX.t ? WX.t[ch] || null : null; }
  function wxShengOf(x) { return WX_SHENG[x]; }
  function wxKeOf(x) { return WX_KE[x]; }
  function wxPairNote(a, b) { // 两字五行关系描述
    if (!a || !b) return "";
    if (a === b) return a + b + " 比和（同属" + a + "）";
    if (WX_SHENG[a] === b) return a + "生" + b + "（" + a + b + "相生）";
    if (WX_SHENG[b] === a) return b + "生" + a + "（" + b + a + "相生）";
    if (WX_KE[a] === b) return a + "克" + b + "（" + a + b + "相克）";
    return b + "克" + a + "（" + b + a + "相克）";
  }

  function computeBazi(spec) { // spec = {mode, date, time, shichen, city}
    if (!spec || !spec.mode || !spec.date) return null;
    var Solar = window.LunarTS && window.LunarTS.Solar;
    if (!Solar) return { err: "排盘库未加载（离线包需联网首次加载，或用单文件版）" };
    var inp = Core ? Core.resolveBirthInput(spec) : null;
    if (!inp || !inp.ok) return { err: inp ? inp.msg : "生辰输入无法识别" };
    var h = inp.h, m = inp.m, shichenName = spec.mode === "shichen" ? (SHICHEN[parseInt(spec.shichen, 10)] || [""])[0] : "";
    // 城市空值保持未知（不再静默用北京）；城市标识=「省|市名」字符串，按名解析（不依赖数组位置）
    var city = null;
    if (spec.city && typeof spec.city === "string" && spec.city.indexOf("|") > 0) {
      var pp = spec.city.split("|");
      for (var ci = 0; ci < CITIES.length; ci++) if (CITIES[ci][0] === pp[1] && CITIES[ci][2] === pp[0]) { city = CITIES[ci]; break; }
    }
    var lon = city ? city[1] : null;
    var off = Core ? Core.solarOffsetMin(lon) : { offset: 0, note: "" };
    // 日历墙上时间一律按东八区解析（不依赖设备时区）
    var dt = new Date(spec.date + "T" + (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m + ":00+08:00");
    if (isNaN(dt.getTime())) return { err: "出生时间无法识别" };
    var trueMs = dt.getTime() + off.offset * 60000; // 地方平太阳时近似（均时差未计）
    var d = new Date(trueMs + 8 * 3600000); // fixed +08 wall-clock components, independent of device timezone
    var s = Solar.fromYmdHms(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), 0);
    var ec = s.getLunar().getEightChar();
    var pillars = [ec.getYear(), ec.getMonth(), ec.getDay()];
    var wxc = { "金": 0, "木": 0, "水": 0, "火": 0, "土": 0 };
    var countP = function (p) {
      var g = GAN.indexOf(p[0]), z = ZHI.indexOf(p[1]);
      if (g >= 0) wxc[GAN_WX[g]] += 1;
      if (z >= 0) ZHI_HIDE[z].forEach(function (hh, i) { wxc[GAN_WX[GAN.indexOf(hh)]] += HIDE_W[z][i]; });
    };
    pillars.forEach(countP);
    var noHour = spec.mode === "none";
    if (!noHour) { pillars.push(ec.getTime()); countP(ec.getTime()); }
    var dayG = GAN.indexOf(pillars[2][0]);
    var dm = GAN_WX[dayG];
    var shengWo = null, keWo = null, woSheng = WX_SHENG[dm], woKe = WX_KE[dm];
    for (var k in WX_SHENG) if (WX_SHENG[k] === dm) shengWo = k;
    for (k in WX_KE) if (WX_KE[k] === dm) keWo = k;
    var total = wxc["金"] + wxc["木"] + wxc["水"] + wxc["火"] + wxc["土"];
    var ally = wxc[shengWo] + wxc[dm];
    var strong = ally / total >= 0.5;
    var xi, ji;
    if (!strong) { xi = [shengWo, dm]; ji = [keWo, woSheng, woKe]; }
    else { xi = [keWo, woSheng, woKe]; ji = [shengWo, dm]; }
    var weakXi = xi.slice().sort(function (a, b) { return wxc[a] - wxc[b]; })[0]; // 全局最弱之喜行（精准补益加分）
    var tNote = noHour
      ? "时辰未知：仅排三柱，时柱不计入五行（判断精度低于四柱，如实标注，不冒充等精度）"
      : "地方平太阳时≈" + d.getUTCHours() + ":" + (d.getUTCMinutes() < 10 ? "0" : "") + d.getUTCMinutes() +
        (city ? (lon === null ? "（" + city[0] + "经度未核实，未做经度修正；均时差未计）" : "（" + city[0] + " " + off.note + "，均时差未计）") : "（未选城市，未做经度修正，按东经120°标准时）");
    return {
      pillars: pillars, wxc: wxc, dm: dm, strong: strong, xi: xi, ji: ji, weakXi: weakXi, noHour: noHour,
      shengWo: shengWo, keWo: keWo, woSheng: woSheng, woKe: woKe, shichenName: shichenName, trueNote: tNote,
    };
  }

  function dirElement(dirK) { // 当前视角目标五行
    var d = DIRS.find(function (x) { return x.k === dirK; }) || DIRS[0];
    if (!d.f) return null;
    return state.bazi ? state.bazi[d.f] : null;
  }
  function charGrade(wx, bz) { return Core ? Core.charGradeCalc(wx, bz) : [65, "中性"]; }
  // 统一评分入口（列表/详情/报告/分享/测名共用 Core.nameScoreCalc；dirK 省略＝综合扶抑）
  function nameScore(n, dirK) {
    if (!state.bazi || state.bazi.err) return null;
    var bz = state.bazi;
    var target = dirK ? dirElement(dirK) : null;
    if (dirK && !target) return null;
    return Core.nameScoreCalc(n, wxOf, bz, target);
  }

  function $(s) { return document.querySelector(s); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function hl(line, name) {
    var out = esc(line);
    for (const ch of name) out = out.split(ch).join("<mark>" + ch + "</mark>");
    return out;
  }
  function excerpt(line, name, win) {
    win = win || 46;
    if (line.length <= win * 2 + 4) return { text: line, cut: false };
    var idx = Math.max(line.indexOf(name[0]), line.indexOf(name[1]));
    if (idx < 0) idx = 0;
    var s = Math.max(0, idx - win);
    var e = Math.min(line.length, idx + win);
    return { text: (s > 0 ? "…" : "") + line.slice(s, e) + (e < line.length ? "…" : ""), cut: true };
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- 谐音自查（多音字全读音组合，Node/前端共用 Core 实现；姓氏读音覆盖） ---------- */
  function checkHomophone(full) {
    if (!PY) return { level: "?", note: "拼音数据未加载，无法自查" };
    var sx = state.surname && full.indexOf(state.surname) === 0 ? state.surname : Core.splitFullName(full).surname;
    var ref = surnameReference(sx), positions = {};
    ref.preferred.forEach(function (rd, i) { if (rd) positions[i] = rd; });
    if (state.surnamePy && state.surnamePy.surname === sx) Object.assign(positions, state.surnamePy.positions);
    return Core.checkHomophoneCalc(full, function (c) { return PY[c] || null; }, BAD, {positions:positions});
  }

  function surnameReference(sx) {
    if (SURNAME_REF) {
      if (SURNAME_REF.compound[sx]) return SURNAME_REF.compound[sx];
      if (sx.length === 1 && SURNAME_REF.single[sx]) return SURNAME_REF.single[sx];
    }
    return {preferred:[], options:[...sx].map(function (c) { return PY && PY[c] || []; })};
  }

  function scopeEntries() {
    if (!CULTURE_VALID || !DATA || !Array.isArray(DATA.names) || !WORKS) return [];
    if (state.scope !== "curated") return DATA.names;
    var result = Core.bindCuratedEntriesCalc(DATA, WORKS, CURATED, CULTURE);
    if (result.errors.length) { CURATED_BROKEN = true; return []; }
    return result.entries;
  }

  function loadData() {
    var verTag = document.querySelector('script[src*="app.js"]');
    var VER = verTag && verTag.getAttribute("src").indexOf("v=") > -1 ? verTag.getAttribute("src").split("v=")[1] : "";
    var bust = function (p) { return p + (VER ? "?v=" + VER : ""); };
    function fetchOr(k, path) {
      if (window[k]) return Promise.resolve(window[k]);
      return fetch(bust(path)).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    }
    if (window.WENMAI_DATA) {
      DATA = window.WENMAI_DATA;
      return Promise.all([fetchOr("WENMAI_PY", "data/pinyin.json"), fetchOr("WENMAI_POEMS", "data/poems.json"), fetchOr("WENMAI_WX", "data/wuxing.json"), fetchOr("WENMAI_GLOSS", "data/gloss.json"), fetchOr("WENMAI_CITIES", "data/cities.json"), fetchOr("WENMAI_CTX", "data/poemctx.json"), fetchOr("WENMAI_LINES", "data/linesense.json"), fetchOr("WENMAI_WORKS", "data/works.json"), fetchOr("WENMAI_CURATED", "data/curated.json"), fetchOr("WENMAI_SURNAMES", "data/surnames.json"), fetchOr("WENMAI_CULTURE", "data/culture.json")])
        .then(function (rs) { PY = rs[0]; POEMS = rs[1]; WX = rs[2]; GLOSS = rs[3] && rs[3].g ? rs[3].g : (rs[3] || null); CTX = rs[5] && rs[5].g ? rs[5].g : null; LINES = rs[6] && rs[6].g ? rs[6].g : null; WORKS = rs[7] && rs[7].works && rs[7].works.length ? rs[7] : null; CURATED = rs[8] || null; SURNAME_REF = rs[9] || null; CULTURE = rs[10] || null; CURATED_BROKEN = !(CURATED && CURATED.entries && CURATED.entries.length); if (!CURATED_BROKEN) CURATED.entries.forEach(function (c) { CURATED_SET.add(c.n); CURATED_MAP.set(c.n, c.displayNote || ""); });
      var cg = rs[4];
      if (cg && cg.groups) { cg.groups.forEach(function (g) { g.cs.forEach(function (c) { CITIES.push([c[0], c[1], g.p, c[2], c[3]]); }); }); } });
    }
    return fetch(bust("data/names.json")).then(function (r) {
      if (!r.ok) throw new Error("数据加载失败 HTTP " + r.status);
      return r.json();
    }).then(function (d) {
      DATA = d;
      return Promise.all([fetchOr("WENMAI_PY", "data/pinyin.json"), fetchOr("WENMAI_POEMS", "data/poems.json"), fetchOr("WENMAI_WX", "data/wuxing.json"), fetchOr("WENMAI_GLOSS", "data/gloss.json"), fetchOr("WENMAI_CITIES", "data/cities.json"), fetchOr("WENMAI_CTX", "data/poemctx.json"), fetchOr("WENMAI_LINES", "data/linesense.json"), fetchOr("WENMAI_WORKS", "data/works.json"), fetchOr("WENMAI_CURATED", "data/curated.json"), fetchOr("WENMAI_SURNAMES", "data/surnames.json"), fetchOr("WENMAI_CULTURE", "data/culture.json")]);
    }).then(function (rs) { PY = rs[0]; POEMS = rs[1]; WX = rs[2]; GLOSS = rs[3] && rs[3].g ? rs[3].g : (rs[3] || null); CTX = rs[5] && rs[5].g ? rs[5].g : null; LINES = rs[6] && rs[6].g ? rs[6].g : null; WORKS = rs[7] && rs[7].works && rs[7].works.length ? rs[7] : null; CURATED = rs[8] || null; SURNAME_REF = rs[9] || null; CULTURE = rs[10] || null; CURATED_BROKEN = !(CURATED && CURATED.entries && CURATED.entries.length); if (!CURATED_BROKEN) CURATED.entries.forEach(function (c) { CURATED_SET.add(c.n); CURATED_MAP.set(c.n, c.displayNote || ""); });
      var cg = rs[4];
      if (cg && cg.groups) { cg.groups.forEach(function (g) { g.cs.forEach(function (c) { CITIES.push([c[0], c[1], g.p, c[2], c[3]]); }); }); } });
  }

  function buildPool() {
    var sx = state.surname.trim();
    var s0 = sx[0];
    var ding = (state.ding || "").trim()[0] || "";
    var pos = state.dingpos || "first";
    var avoid = [];
    for (const ch of (state.avoid || "")) if (/[\u4e00-\u9fa5]/.test(ch) && avoid.indexOf(ch) < 0) avoid.push(ch);
    return scopeEntries().filter(function (e) {
      if (!e.culture || e.culture.suitability === "avoid") return false;
      if (state.book) { var grp = BOOK_GROUPS[state.book]; if (grp ? grp.indexOf(e.b) < 0 : e.b !== state.book) return false; }
      if (state.gender && e.g !== 0 && e.g !== state.gender) return false;
      if (state.gender === 1 && e.lm && e.g !== 1) return false; // 女孩模式：含男字的中性名不进
      if (state.gender === 2 && e.lf && e.g !== 2) return false;
      if ([...e.n].some(function(c) { return sx.indexOf(c) >= 0; })) return false;
      if (ding && !(e.n === ding || (pos === "first" ? e.n[0] === ding : e.n[e.n.length - 1] === ding))) return false;
      if (avoid.length && [...e.n].some(function (c) { return avoid.indexOf(c) >= 0; })) return false;
      return true;
    });
  }

  function renderPage(reset) {
    var el = $("#result");
    if (reset) {
      var seed = (Date.now() / 60000) | 0;
      var rnd = mulberry32(seed + state.surname.length * 131 + state.gender * 7 + (state.book || "").length + state.tags.length * 17 + (state.ding || "").length * 29);
      state.pool = state.pool.slice();
      for (var i = state.pool.length - 1; i > 0; i--) {
        var jx = Math.floor(rnd() * (i + 1));
        var t = state.pool[i]; state.pool[i] = state.pool[jx]; state.pool[jx] = t;
      }
      var baziOn = !!(state.bazi && !state.bazi.err);
      var scoreMap = null;
      if (baziOn) { // 生辰参考分优先排序（分数同则特质命中、再库内评分）
        scoreMap = new Map();
        state.pool.forEach(function (e) { scoreMap.set(e, nameScore(e.n, state.dir === "zh" ? null : state.dir).score); });
        var hcB = new Map();
        state.pool.forEach(function (e) { hcB.set(e, state.tags.length ? tagHits(e.n, state.tags).length : 0); });
        state.pool.sort(function (a, b) {
          var sa = scoreMap.get(a), sb = scoreMap.get(b);
          if (sa !== sb) return sb - sa;
          if (b.sc !== a.sc) return b.sc - a.sc;
          return hcB.get(b) - hcB.get(a);
        });
      }
      if (state.gender && !baziOn) { // 性别契合优先：严格契合（g匹配）在前，纯中性垫后
        state.pool.sort(function (a, b) { return (a.g === state.gender ? 0 : 1) - (b.g === state.gender ? 0 : 1); });
      }
      if (state.tags.length && !baziOn) { // 特质命中优先：命中多者在前（同数按评分），未命中保持随机序垫后
        var hc2 = new Map();
        state.pool.forEach(function (e) { hc2.set(e, tagHits(e.n, state.tags).length); });
        state.pool.sort(function (a, b) {
          var ha = hc2.get(a), hb = hc2.get(b);
          if (ha !== hb) return hb - ha;
          return ha === 0 ? 0 : b.sc - a.sc;
        });
      }
      state.offset = 0;
    }
    var slice = state.pool.slice(state.offset, state.offset + 12);
    if (state.offset === 0) { // 首屏保证至少一个单字名，其余屏靠自然混排
      var si = state.pool.findIndex(function (e, k) { return k >= state.offset && e.n.length === 1; });
      if (si >= 0 && !slice.some(function (e) { return e.n.length === 1; })) slice[11] = state.pool[si];
    }
    if (!slice.length && state.offset === 0) {
      var tip = !WORKS ? "作品数据未加载，无法确认出处，已停止推荐。请重新载入。" : "当前所选范围与条件下没有候选。可以手动调整条件，或切换到全库探索；我们不会自动放宽性别、典籍、定字或避讳。";
      el.innerHTML = '<div class="empty">' + esc(tip) + "</div>";
      return;
    }
    if (!slice.length) { el.innerHTML = '<div class="empty">都翻完了，再取一次换一批。</div>'; return; }
    var sx = state.surname.trim();
    var tagNote = "";
    if (state.tags.length) {
      var matched = state.pool.filter(function (e) { return tagHits(e.n, state.tags).length > 0; }).length;
      tagNote = " · 特质「" + state.tags.join("、") + "」命中 " + matched + " 个（优先展示）";
    }
    var baziNote = "";
    if (state.bazi && state.bazi.err) baziNote = " · ⚠ " + state.bazi.err;
    else if (state.bazi) {
      var dn = (DIRS.find(function (x) { return x.k === state.dir; }) || DIRS[0]).name;
      baziNote = " · 生辰打分：" + dn + "（日主" + state.bazi.dm + "·喜" + state.bazi.xi.join("") + "，按分排序，规则公开）";
      if (state.dir !== "zh") { var tEl = dirElement(state.dir); if (state.bazi.ji.indexOf(tEl) >= 0) { var dNm = (DIRS.find(function (x) { return x.k === state.dir; }) || {}).name || ""; baziNote += " · 注意：" + dNm.split(" · ")[0] + "之五行（" + tEl + "）在此局为忌，仅作视角参考"; } }
    }
    el.innerHTML =
      '<div class="grid">' +
      slice.map(function (e, i) {
        var ex = excerpt(e.ls, e.n, 22);
        var hc = checkHomophone(sx + e.n);
        var ns = state.bazi && !state.bazi.err ? nameScore(e.n, state.dir === "zh" ? null : state.dir) : null;
        var badge = ns ? '<span class="score-reference">生辰参考 <span class="sc' + (ns.score >= 75 ? "" : ns.score >= 55 ? " mid" : " low") + '">' + ns.score + "</span></span>" : "";
        var gl1 = e.reviewed ? "取字理由：" + e.reviewNote : (GLOSS && GLOSS[e.n]) ? GLOSS[e.n] : (LINES && LINES[e.b + "|" + e.ls] ? "为何取此名：" + LINES[e.b + "|" + e.ls].yun : "");
        var thm = state.tags.length ? tagHits(e.n, state.tags) : [];
        var thmHTML = thm.length ? '<div class="tagmark">' + thm.map(function (t) { return "◇" + esc(t); }).join(" ") + "</div>" : "";
        return (
          '<div class="nm" data-i="' + i + '">' + favoriteMarkup(e, sx) + '<div class="full">' + esc(sx) + "<b>" + esc(e.n) + "</b>" +
          badge + (hc.level === "bad" ? '<span class="warn">⚠</span>' : "") + "</div>" +
          thmHTML +
          '<div class="src">「' + hl(ex.text, e.n) + '」</div>' +
          '<div class="from">——' + esc(sourceText(e)) + '</div>' +
          (gl1 ? '<div class="cgloss">' + esc(gl1) + "</div>" : "") + "</div>"
        );
      }).join("") +
      "</div>" +
      (state.relaxedNote ? '<div class="relax-tip">' + esc(state.relaxedNote) + "</div>" : "") +
      '<div class="cnt">本条件共 ' + state.pool.length + " 个候选 · 已展示 " + Math.min(state.offset + 12, state.pool.length) + tagNote + baziNote +
      ' · 带 ⚠ 者连读有疑似不雅谐音，点开看详情</div>' +
      '<div class="more"><button id="more">换一批</button></div>';
    state.offset += 12;

    el.querySelectorAll(".nm").forEach(function (c) {
      c.tabIndex=0; c.setAttribute("aria-label",sx+slice[Number(c.dataset.i)].n+"，查看文化出处");
      c.addEventListener("keydown",function(ev){if(ev.target===c&&(ev.key==="Enter"||ev.key===" ")){ev.preventDefault();showDetail(slice[Number(c.dataset.i)],sx);}});
      c.addEventListener("click", function () {
        var e = slice[parseInt(c.getAttribute("data-i"), 10)];
        showDetail(e, sx);
      });
      bindFavorite(c.querySelector(".fav"), slice[parseInt(c.getAttribute("data-i"), 10)], sx);
    });
    $("#more").addEventListener("click", function () {
      renderPage(false);
      // Keep the action row above the first results, without revisiting the form.
      var action = $("#f .go"), top = (action || $("#result")).getBoundingClientRect().top + window.scrollY - 16;
      window.scrollTo({top:Math.max(0, top), behavior:"instant"});
      var firstCard = $("#result .nm");
      if (firstCard) { firstCard.tabIndex = -1; firstCard.focus({preventScroll:true}); }
    });
  }

  function showDetail(e, sx, options) {
    options = options || {};
    var el = $("#result");
    var first = el.querySelector(".detail");
    if (first) first.remove();
    var div = document.createElement("div");
    div.className = "detail";
    var hc = checkHomophone(sx + e.n);
    var th = state.tags.length ? tagHits(e.n, state.tags) : [];
    var thHTML = th.length
      ? '<div class="tagbadges">特质命中 ' + th.map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + "</div>"
      : "";
    var hcHTML =
      hc.level === "bad"
        ? '<div class="hom bad">连读自查 ⚠ 疑似「' + esc(hc.hits.join("、")) + "」谐音，请谨慎</div>"
        : hc.level === "?" || hc.level === "partial"
        ? '<div class="hom warn">连读自查 ? ' + esc(hc.note) + "</div>"
        : '<div class="hom ok">连读自查 ✓ ' + esc(hc.note) + "</div>";
    /* 五行标注（文化参考，常显） */
    var wxHTML = "";
    if (WX && WX.t) {
      var w1 = wxOf(e.n[0]), w2 = e.n.length > 1 ? wxOf(e.n[e.n.length - 1]) : null;
      if (w1) {
        var rel = e.n.length > 1 && w2 ? " · " + wxPairNote(w1, w2) : "";
        wxHTML = '<div class="bazi wxonly"><h4>字的五行（传统归类参考）</h4><div class="wxrow">' +
          [...e.n].map(function (c) { var w = wxOf(c); return '<span class="wxtag">' + esc(c) + ' <b>' + (w || "未归类") + "</b></span>"; }).join("") +
          (e.n.length > 1 && w1 && w2 ? '<span class="wxtag">' + esc(wxPairNote(w1, w2)) + "</span>" : "") +
          '</div><div class="note">本工具采用第三方汉字数据中的传统五行标签，不是《通用规范汉字表》的官方分类；不同资料可能有异，不作吉凶判断。</div></div>';
      }
    }
    /* 生辰参考卡（填了出生时间才显示） */
    var bzHTML = "";
    if (!options.fromShortlist && state.bazi && !state.bazi.err) {
      var bz = state.bazi, ns = nameScore(e.n, state.dir === "zh" ? null : state.dir); // 详情与列表同一评分与视角
      var maxW = Math.max(bz.wxc["金"], bz.wxc["木"], bz.wxc["水"], bz.wxc["火"], bz.wxc["土"], 1);
      var WXC = { "金": "#b08d3e", "木": "#6f8f4f", "水": "#4f7d9e", "火": "#b23a2f", "土": "#2b2f36" };
      var barSegs = ["金", "木", "水", "火", "土"].map(function (k) {
        return '<i style="width:' + (bz.wxc[k] / maxW * 100).toFixed(0) + '%;background:' + WXC[k] + '"></i>';
      }).join("");
      bzHTML =
        '<div class="bazi"><h4>生辰笺 · ' + ns.score + ' 分' + (state.dir !== "zh" ? '（' + (DIRS.find(function (x) { return x.k === state.dir; }) || {}).name + '视角' + (ns.targetIsJi ? '·该星为相滞之行，仅作视角参考' : '') + '）' : '') + '</h4>' +
        '<div class="pillars">' + bz.pillars.join("　") + '</div>' +
        '<div class="wxbar"><div class="seg1">' + barSegs + '</div><span class="wxlegend">' +
        ["金", "木", "水", "火", "土"].map(function (k) { return k + bz.wxc[k].toFixed(1).replace(/\.0$/, ""); }).join(" ") +
        "</span></div>" +
        "<div>日主：" + bz.dm + " · 气偏" + (bz.strong ? "强" : "弱") + "（印比 " + (bz.wxc[bz.shengWo] + bz.wxc[bz.dm]).toFixed(1) + " / 全局 " + (bz.wxc["金"] + bz.wxc["木"] + bz.wxc["水"] + bz.wxc["火"] + bz.wxc["土"]).toFixed(1) + "）→ 扶抑之衡：<b>相宜 " + bz.xi.join("、") + "</b>｜相滞 " + bz.ji.join("、") + "</div>" +
        '<div class="wxrow">' + ns.per.map(function (p) {
          return '<span class="wxtag">' + esc(p.c) + " " + (p.wx ? "<b>" + p.wx + "</b>" : "未归类") + " · " + p.s + "（" + p.why + "）</span>";
        }).join("") + (ns.per.bonus ? '<span class="wxtag">' + esc(ns.per.bonus) + "</span>" : "") + "</div>" +
        '<div class="note">' + esc(bz.trueNote) + "。" + esc(Core.SCORE_RULE_NOTE) + "排盘含节气月令；不同流派可能得出不同喜用——<b>文化参考，非吉凶定论</b>。</div></div>";
    } else if (state.bazi && state.bazi.err) {
      bzHTML = '<div class="hom warn">生辰参考不可用：' + esc(state.bazi.err) + "</div>";
    }
    div.innerHTML =
      favoriteMarkup(e, sx) + '<div class="big">' + esc(sx) + "<b>" + esc(e.n) + "</b></div>" +
      '<p class="name-readings">读音参考：' + esc(nameReadings(e,sx,options.fromShortlist)) + '（多音请按实际读法确认）</p>' +
      '<div class="stanza">' + hl(excerpt(e.ls, e.n, 60).text, e.n) + "</div>" +
      '<div class="from">出处：' + esc(sourceText(e)) + '</div>' +
      cultureHTML(e) +
      thHTML +
      hcHTML +
      (options.fromShortlist ? '<p class="note">备选只保存名字与出处，不套用当前表单的生辰。</p>' : '') +
      (wxHTML ? '<details class="reference-fold"><summary>字的五行 · ' + [...e.n].map(function(c){return esc(c) + ' ' + esc(wxOf(c) || '未归类');}).join('、') + ' <span>查看归类与依据</span></summary>' + wxHTML + '</details>' : '') +
      (bzHTML ? '<details class="reference-fold birth-fold"><summary>生辰参考 · ' + nameScore(e.n, state.dir === "zh" ? null : state.dir).score + '分 <span>查看四柱、权重与完整规则</span></summary>' + bzHTML + '</details>' : '') +
      '<div class="ops"><button class="copy">复制「' + esc(sx + e.n) + "」</button>" +
      '<button class="poem">读原篇／更多原文</button><button class="card">生成卡片</button><button class="close">收起</button></div>';
    var grid = el.querySelector(".grid");
    if (grid) grid.parentNode.insertBefore(div, grid); else el.appendChild(div);
    bindFavorite(div.querySelector(".fav"), e, sx);
    div.querySelector(".read-source").addEventListener("click",function(){showPoem(e,sx+e.n);});
    div.querySelector(".copy").addEventListener("click", function (ev) {
      var name = sx + e.n;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(name).then(function () { ev.target.textContent = "已复制 ✓"; });
      } else { ev.target.textContent = name; }
    });
    div.querySelector(".poem").addEventListener("click", function () { showPoem(e, sx + e.n); });
    div.querySelector(".card").addEventListener("click", function () { showCard(e, sx); });
    div.querySelector(".close").addEventListener("click", function () { div.remove(); });
    div.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function showPoem(e, fullName) {
    var old = document.querySelector(".poemview");
    if (old) old.remove();
    var ov = document.createElement("div");
    ov.className = "poemview";
    // 唯一出口：作品稳定 ID → 该作品自身收录行（与名字同源，绝不串篇）。
    // 仅使用作品自身保存的正文与独立补充见证，避免共享题名覆盖。
    var W = WORKS && WORKS.works ? WORKS.works.find(function (w) { return w.id === e.wk; }) : null;
    if (!W) { alert("作品索引未加载或该作品缺失，无法展示出处原文（不回退旧书名索引）"); return; }
    var lines = W.linesS && W.linesS.length ? W.linesS : W.lines;
    var head = esc(e.ts || W.displayTitle || W.ts || W.t) + (W.displaySection ? " · " + esc(W.displaySection) : "") +
      ((W.displayAuthor || W.as) ? " · " + esc(W.displayAuthor || W.as) : "") + " · " + esc(W.book);
    var exact = function (text) {
      return Core.sourceHighlightPartsCalc(text, e.pos).map(function (p) { return p.selected ? '<mark>'+esc(p.text)+'</mark>' : esc(p.text); }).join('');
    };
    var body = '<div class="pv-stanza"><h3>这个名字的原句与取字</h3><p>' + exact(e.ls) + '</p></div>';
    if (W.selectedPrefaces && W.selectedPrefaces.length) body += '<div class="pv-stanza"><h3>选本题序</h3>' + W.selectedPrefaces.map(function(p){return '<p>'+esc(p)+'</p>';}).join('') + '</div>';
    if (W.prefaceSupplement) {
      var pre = W.prefaceSupplement;
      body += '<details class="pv-full"><summary>补读题序（另附见证' + (pre.shared ? ' · 与另一首共序' : '') + '）</summary><p>'+esc(pre.text)+'</p><p>补序出处：'+esc(pre.source.title || pre.source.page || '所选古籍见证')+'。补序单独署源，词的正文仍保留选本字形。</p></details>';
    }
    var stanzas = W.displayStanzas;
    if (!stanzas || stanzas.flat().join('') !== lines.join('')) stanzas = [lines];
    body += '<details class="pv-full" open><summary>' + (W.hasFull ? '本作品所选见证' : '本作品已收录摘句') + '</summary>' +
      stanzas.map(function(st){return '<div class="pv-stanza">'+st.map(function(l){return '<p>'+esc(l)+'</p>';}).join('')+'</div>';}).join('') + '</details>';
    if (W.fullTextSupplement) {
      var supp = W.fullTextSupplement;
      body += '<details class="pv-full"><summary>展开全文补充见证</summary>' + (supp.paragraphsS || supp.paragraphs).map(function(p){return '<p>'+esc(p)+'</p>';}).join('') +
        '<p>全文补充：《'+esc(supp.source.page)+'》。摘句与全文的个别异体字分别保留；'+(W.ts==='兰亭集序'?'兰亭「懷／懐」属明确异体记录。':'')+'</p></details>';
    }
    ov.innerHTML = '<div class="pv-inner"><div class="pv-head"><span>' + head + '</span><button class="pv-close">✕ 关闭</button></div>' + body +
      '<div class="pv-note">先看标出的取字，再放回篇章理解。原文来自公有领域古籍的所选见证；简体显示保留已注明的异文，不代表各版本完全一致。</div></div>';
    document.body.appendChild(ov);
    ov.querySelector(".pv-close").addEventListener("click", function () { ov.remove(); });
    ov.addEventListener("click", function (ev) { if (ev.target === ov) ov.remove(); });
  }

  /* ---------- 出处卡（Canvas 竖版 3:4） ---------- */
  var FONT = '"Noto Serif SC","Source Han Serif SC","SimSun","宋体",serif';
  function drawHlLine(ctx, text, cx, y, size, hlChars, gap) {
    ctx.font = size + "px " + FONT;
    var widths = [...text].map(function (c) { return ctx.measureText(c).width; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + gap * (text.length - 1);
    var x = cx - total / 2;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (var i = 0; i < text.length; i++) {
      ctx.fillStyle = hlChars.indexOf(text[i]) >= 0 ? "#a0522d" : "#22272c";
      ctx.fillText(text[i], x, y);
      x += widths[i] + gap;
    }
  }
  function wrapCenter(ctx, text, size, maxWidth) {
    ctx.font = size + "px " + FONT;
    var lines = [], cur = "", w = 0;
    for (var k = 0; k < text.length; k++) {
      var ch = text[k];
      var cw = ctx.measureText(ch).width;
      var glue = k + 1 < text.length && text[k + 1] === ch && cur.slice(-1) !== ch; // 叠词前半不收尾
      if (w + cw > maxWidth && cur && !glue) { lines.push(cur); cur = ""; w = 0; }
      cur += ch; w += cw;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function generateCard(e, sx) {
    var W = 750, H = 1000;
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#f7f5ef"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#2b2f36"; ctx.lineWidth = 2; ctx.strokeRect(26, 26, W - 52, H - 52);
    ctx.strokeStyle = "#d8cdb4"; ctx.lineWidth = 1; ctx.strokeRect(40, 40, W - 80, H - 80);
    drawHlLine(ctx, "文 脉 起 名", W / 2, 108, 30, "", 6);
    ctx.strokeStyle = "#2b2f36"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W / 2 - 36, 140); ctx.lineTo(W / 2 + 36, 140); ctx.stroke();
    var full = sx + e.n;
    var nameSize = full.length >= 4 ? 110 : full.length === 3 ? 140 : 170;
    drawHlLine(ctx, full, W / 2, 280, nameSize, e.n, 8);
    var ex = excerpt(e.ls, e.n, 30).text;
    var lines = wrapCenter(ctx, ex, 34, W - 170).slice(0, 4);
    ctx.fillStyle = "#2b2f36"; ctx.textAlign = "center"; ctx.font = "34px " + FONT;
    ctx.fillText("「", W / 2, 408);
    for (var i = 0; i < lines.length; i++) drawHlLine(ctx, lines[i], W / 2, 456 + i * 62, 34, e.n, 2);
    ctx.fillStyle = "#2b2f36";
    ctx.fillText("」", W / 2, 456 + lines.length * 62 - 14);
    var ft = e.ts || e.t, fa = e.as || e.a, fb = e.b;
    var from = "——《" + ft + "》" + (fa ? " · " + fa : "") + " · " + fb;
    drawHlLine(ctx, from, W / 2, 456 + lines.length * 62 + 58, 26, "", 0);
    ctx.fillStyle = "#8a857c"; ctx.textAlign = "center"; ctx.font = "22px " + FONT;
    ctx.fillText("文脉起名 · 每个名字都有出处", W / 2, H - 136);
    ctx.fillText(e.reviewed ? "出处释读 · AI参考" : "出处释读 · AI参考", W / 2, H - 100);
    var px = W - 132, py = H - 196;
    ctx.fillStyle = "#b23a2f"; ctx.fillRect(px, py, 64, 64);
    ctx.fillStyle = "#f7f5ef"; ctx.font = "42px " + FONT;
    ctx.fillText("名", px + 32, py + 35);
    return cv.toDataURL("image/png");
  }

  function showCard(e, sx) {
    var old = document.querySelector(".cardview");
    if (old) old.remove();
    var dataUrl = generateCard(e, sx);
    var ov = document.createElement("div");
    ov.className = "poemview cardview";
    ov.innerHTML =
      '<div class="pv-inner" style="text-align:center"><div class="pv-head"><span>出处卡（竖版 3:4）</span><button class="pv-close">✕ 关闭</button></div>' +
      '<img class="cardimg" alt="出处卡" src="' + dataUrl + '">' +
      '<div class="card-ops"><a class="dl" download="文脉起名-' + (sx + e.n) + '.png" href="' + dataUrl + '">保存图片</a>' +
      '<span class="tip">手机端可长按图片保存；发小红书请配正文说明</span></div></div>';
    document.body.appendChild(ov);
    ov.querySelector(".pv-close").addEventListener("click", function () { ov.remove(); });
    ov.addEventListener("click", function (ev) { if (ev.target === ov) ov.remove(); });
  }

  /* ---------- 约名报告（复用当前表单条件；避讳升级到同音级） ---------- */
  function avoidSyllables(avoidStr) {
    var chars = [...(avoidStr || "").replace(/[\s，,、]/g, "")];
    var syls = new Set(), cs = new Set(chars);
    for (const ch of chars) { var r = PY && PY[ch]; if (r) for (const x of r) syls.add(x); }
    return function (name) {
      for (const ch of name) {
        if (cs.has(ch)) return true;
        var r = PY && PY[ch];
        if (r) for (const x of r) if (syls.has(x)) return true;
      }
      return false;
    };
  }

  function buildReportPool() {
    var base = buildPool(); // 已含 姓/性别/文集/定字/字级避讳
    var sylAvoid = avoidSyllables(state.avoid);
    var out = base.filter(function (e) {
      if (sylAvoid(e.n)) return false; // 报告级：同字＋同音
      return checkHomophone(state.surname.trim() + e.n).level !== "bad";
    });
    var tags = state.tags || [];
    var hits = new Map();
    out.forEach(function (e) { hits.set(e, tags.length ? tagHits(e.n, tags).length : -1); });
    var bzOn = !!(state.bazi && !state.bazi.err);
    var rScore = new Map();
    if (bzOn) out.forEach(function (e) { rScore.set(e, nameScore(e.n, state.dir === "zh" ? null : state.dir).score); });
    out.sort(function (a, b) {
      if (bzOn && rScore.get(b) !== rScore.get(a)) return rScore.get(b) - rScore.get(a);
      var ha = hits.get(a), hb = hits.get(b);
      if (ha !== hb) return hb - ha;
      return b.sc - a.sc;
    });
    // 多样性选取走 Core（定字豁免首/尾/全局上限——用户硬条件不被自身策略排斥）
    return Core.pickReportDiversity(out, { ding: state.ding, dingpos: state.dingpos }).picked;
  }

  function showReport() {
    var sx = state.surname.trim();
    if (!sx) { $("#surname").focus(); return; }
    if (!state.pool.length) { alert("请先取名生成候选，再生成报告。"); return; }
      var picked = buildReportPool();
    if (!picked.length) { alert("当前条件下没有候选（避讳或过滤后为空）。可切到「全库探索」或放宽条件再试。"); return; }
    if (picked.length < 5 && state.scope === "curated") { /* 精选不足 5 也按实际数量出报告，不拒生成 */ }
    var old = document.querySelector(".reportview");
    if (old) old.remove();
    var d = new Date();
    var dateStr = d.getFullYear() + " 年 " + (d.getMonth() + 1) + " 月 " + d.getDate() + " 日";
    var conds = [];
    if (state.gender) conds.push(state.gender === 1 ? "女孩" : "男孩");
    if (state.book) conds.push(state.book);
    if (state.tags.length) conds.push("特质「" + state.tags.join("、") + "」");
    if (state.ding) conds.push("定字「" + state.ding + "」（" + (state.dingpos === "first" ? "首" : "尾") + "）");
    var avoidNote = state.avoid ? " · 已避「" + state.avoid.replace(/\s+/g, "、") + "」同字与同音" : "";
    var bz = state.bazi && !state.bazi.err ? state.bazi : null;
    if (bz) conds.push("生辰笺：日主" + bz.dm + "·相宜" + bz.xi.join(""));
    var rScore = new Map();
    if (bz) picked.forEach(function (e) { rScore.set(e, nameScore(e.n, state.dir === "zh" ? null : state.dir).score); });
    var entries = picked.map(function (e, i) {
      var hc = checkHomophone(sx + e.n);
      var hom = hc.level === "ok" ? "✓ 当前词库未命中" : "⚠ 读音未全检";
      return (
        '<div class="rp-item"><div class="rp-name">' + esc(sx) + "<b>" + esc(e.n) + "</b>" +
        (bz ? '<span class="rp-score">' + rScore.get(e) + "</span>" : "") +
        '<span class="rp-hom ok">' + hom + "</span></div>" +
        '<div class="rp-src">「' + hl(excerpt(e.ls, e.n, 34).text, e.n) + "」</div>" +
        '<div class="rp-from">——《' + esc(e.ts || e.t) + "》" + (e.as || e.a ? " · " + esc(e.as || e.a) : "") + " · " + esc(e.b) + (e.reviewed ? " · 取字理由：" + esc(e.reviewNote) : GLOSS && GLOSS[e.n] ? " · 释意（参考）：" + esc(GLOSS[e.n]) : "") + "　#" + (i + 1) + "</div></div>"
      );
    }).join("");
    var voteRows = picked.slice(0, 10).map(function (e, i) {
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(sx + e.n) + "</td><td>" + esc(e.b + "·" + (e.ts || e.t)) + "</td><td></td><td></td><td></td></tr>";
    }).join("");
    var ov = document.createElement("div");
    ov.className = "reportview";
    ov.innerHTML =
      '<div class="rp-inner">' +
      '<div class="rp-toolbar no-print"><button class="rp-print">打印 / 存为 PDF</button><button class="rp-card">家庭群合集卡</button><button class="rp-close">✕ 关闭</button></div>' +
      '<div class="rp-paper">' +
      '<div class="rp-cover"><h1>' + esc(sx) + " 氏 约 名 报 告</h1>" +
      '<p class="rp-date">文脉起名 · ' + dateStr + (conds.length ? " · " + conds.join(" · ") : "") + avoidNote + "</p>" +
      '<p class="rp-motto">愿得一名，有源可溯。</p></div>' +
      '<div class="rp-sec"><h2>凡例</h2><p>本报告名字均由本站十八类古籍语料原文取字，出处逐条可查证；用字筛选参考《通用规范汉字表》与常用字集，请定名前确认字形和读音；连读自查按已选姓氏读音与名字多读音进行；缺音或组合未穷尽会标明，未命中不代表所有方言都适用；避讳在筛选基础上升级为同字加同音。建议本人或家人定名前连读三遍，并以公安政务服务平台核查重名。' + (bz ? "生辰参考分按九级阶梯逐字评定（补最弱相宜行92→相滞克日主32，两字相生+4），规则全公开，属传统文化参考而非吉凶定论。" : "") + '</p></div>' +
      '<div class="rp-sec"><h2>' + (state.scope === "curated" ? "精选初审候选（" : "全库探索候选（") + picked.length + "）</h2>" + entries + "</div>" +
      '<div class="rp-sec rp-vote"><h2>共同斟酌</h2><p>宝宝起名与成人改名均可使用；请记录本人及亲友意见：</p>' +
      '<table><tr><th>#</th><th>名字</th><th>出处</th><th>本人</th><th>亲友</th><th>备注</th></tr>' + voteRows + "</table></div>" +
      '<div class="rp-foot">文脉起名 · 每个名字都有出处 · 本报告由本地工具生成，不联网、不留存</div>' +
      "</div></div>";
    document.body.appendChild(ov);
    document.body.classList.add("report-open");
    ov.querySelector(".rp-close").addEventListener("click", function () { ov.remove(); document.body.classList.remove("report-open"); });
    ov.querySelector(".rp-print").addEventListener("click", function () { window.print(); });
    ov.querySelector(".rp-card").addEventListener("click", function () { showGroupCard(sx, picked.slice(0, 4)); });
    window.scrollTo(0, 0);
  }

  function showGroupCard(sx, picked) {
    var W = 750, H = 1000;
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#f7f5ef"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#2b2f36"; ctx.lineWidth = 2; ctx.strokeRect(26, 26, W - 52, H - 52);
    ctx.strokeStyle = "#d8cdb4"; ctx.lineWidth = 1; ctx.strokeRect(40, 40, W - 80, H - 80);
    drawHlLine(ctx, sx + "家候选好名", W / 2, 120, 44, "", 4);
    ctx.strokeStyle = "#2b2f36"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W / 2 - 40, 158); ctx.lineTo(W / 2 + 40, 158); ctx.stroke();
    var y = 250;
    for (var i = 0; i < picked.length && i < 4; i++) {
      var e = picked[i];
      drawHlLine(ctx, sx + e.n, W / 2, y, 84, e.n, 4);
      var src = excerpt(e.ls, e.n, 14).text.replace(/^…+|…+$/g, "");
      drawHlLine(ctx, "「" + src + "」", W / 2, y + 64, 26, e.n, 1);
      drawHlLine(ctx, "——《" + (e.ts || e.t) + "》·" + e.b, W / 2, y + 104, 22, "", 0);
      y += 176;
    }
    ctx.fillStyle = "#8a857c"; ctx.textAlign = "center"; ctx.font = "26px " + FONT;
    ctx.fillText("一起斟酌，选一个？", W / 2, H - 150);
    ctx.font = "20px " + FONT;
    ctx.fillText(state.scope === "curated" ? "文脉起名 · 文化释读参考" : "文脉起名 · 出处释读参考", W / 2, H - 108);
    var dataUrl = cv.toDataURL("image/png");
    var old = document.querySelector(".cardview");
    if (old) old.remove();
    var ov = document.createElement("div");
    ov.className = "poemview cardview";
    ov.innerHTML =
      '<div class="pv-inner" style="text-align:center"><div class="pv-head"><span>家庭群合集卡</span><button class="pv-close">✕ 关闭</button></div>' +
      '<img class="cardimg" alt="合集卡" src="' + dataUrl + '">' +
      '<div class="card-ops"><a class="dl" download="文脉起名-合集.png" href="' + dataUrl + '">保存图片</a><span class="tip">发到家庭群，让长辈圈一个</span></div></div>';
    document.body.appendChild(ov);
    ov.querySelector(".pv-close").addEventListener("click", function () { ov.remove(); });
    ov.addEventListener("click", function (ev) { if (ev.target === ov) ov.remove(); });
  }

  /* ---------- 文脉总目：四库分类收书目录 ---------- */
  var CATALOG = [
    { cat: "经部 · 义理之府", note: "立身之典，取名之正源", books: [
      { b: "诗经", meta: "西周—春秋 · 五经之首 · 311 篇", desc: "四言古朴，叠字与女名之宗——「女诗经」传统所自出" },
      { b: "易经", meta: "周易经传 · 群经之首 · 64 卦", desc: "卦爻辞与彖象文言，哲思端正——「文易经」，元亨、含章、养正" },
      { b: "论语", meta: "春秋 · 四书 · 20 篇", desc: "儒家语录，端正大气，长辈缘最好" } ] },
    { cat: "集部 · 文章之薮", note: "抒情达意，意象之名所出", books: [
      { b: "楚辞", meta: "战国 · 骚体 · 32 篇", desc: "瑰丽浪漫，香草美人——「男楚辞」，望舒、怀瑾、修远" },
      { b: "古诗十九首", meta: "汉 · 五言 · 19 首", desc: "浑然天成，五言之冠冕" },
      { b: "汉魏诗", meta: "汉魏 · 乐府与建安 · 名句辑", desc: "长歌行、短歌行、观沧海、龟虽寿、木兰辞、孔雀东南飞——汉魏风骨，建安气象" },
      { b: "陶渊明集", meta: "东晋 · 田园宗师 · 名句辑", desc: "饮酒、读山海经、桃花源、五柳先生——悠然、心远、真意，田园清趣" },
      { b: "唐诗三百首", meta: "唐 · 近体为主 · 320 首", desc: "意象最富，产量之最（库里 2300 余名）" },
      { b: "宋词三百首", meta: "宋 · 长短句 · 282 首", desc: "婉约与豪放并存，清浅、锦绣、风光" },
      { b: "古文名篇", meta: "晋—宋 · 千古文赋 · 名句辑", desc: "兰亭、洛神、滕王阁、岳阳楼、赤壁、归去来——千古名句密度最高的文体" },
      { b: "历代诗精选", meta: "宋—清 · 观书有感/石灰吟/竹石/墨梅/己亥杂诗", desc: "宋明理趣与清风傲骨——源头活水、清白人间、只留清气" },
      { b: "元曲", meta: "元 · 小令 · 名句辑", desc: "天净沙、山坡羊——市井与山河的元气" } ] },
    { cat: "子部 · 蒙学之基", note: "声律对仗，字字铿锵", books: [
      { b: "千字文", meta: "南梁 · 韵文 · 千字无一重字", desc: "天地万象，字字常用" },
      { b: "声律启蒙", meta: "清 · 对仗教材 · 30 韵", desc: "音韵最工整，晨钟、晚照、锦绣" },
      { b: "笠翁对韵", meta: "清 · 李渔 · 30 韵", desc: "对仗入门经典，玉润、明远" },
      { b: "增广贤文", meta: "明清 · 谚语集", desc: "处世智慧，积德、忠厚、礼义" },
      { b: "诸子名句", meta: "先秦—明 · 老庄孟荀管 · 名句辑", desc: "上善若水、浩然之气、青出于蓝、金石可镂——诸子义理，字字千钧" } ] },
    { cat: "史部 · 鉴往之治", note: "究天人之际，通古今之变", books: [
      { b: "史记", meta: "西汉 · 司马迁 · 名句辑 53 句（逐句原文校验）", desc: "桃李、鸿鹄、一鸣、善成、争光——史家绝唱，散文体暂以名句辑方式收录，整篇引擎在设计中。续收计划：汉书、后汉书、资治通鉴" },
      { b: "", meta: "为何暂不收整篇", desc: "史部为文言散文体，整篇抽取易出叙事噪音（人名地名连缀），故先以校验过的名句辑方式收录；四大名著（白话小说）同因噪音更高暂缓" } ] }
  ];

  function renderCitySel() {
    var q = $("#birthCityQ"), list = $("#cityList");
    if (!q || !list || !CITIES.length) return;
    var lastComp = "";
    var hide = function () { setTimeout(function () { list.style.display = "none"; }, 180); };
    var show = function () { list.style.display = "block"; }; // 显式 block：.citylist 的 CSS 默认 display:none，置空行内值无法显示（真实DOM回归覆盖）
    var pick = function (i) {
      var c = CITIES[i];
      q.value = c[2] + " · " + c[0].replace(/市$/, "");
      state.city = c[2] + "|" + c[0]; // 持久标识=省|市名（不依赖数组位置）
      list.style.display = "none";
    };
    var region = $("#regionDialog"), province = $("#regionProvince"), cities = $("#regionCity");
    province.innerHTML = '<option value="">请选择省级地区</option>' + [...new Set(CITIES.map(function(c){return c[2];}))].map(function(p){return '<option>' + esc(p) + '</option>';}).join('');
    function fillCities() {
      cities.innerHTML = '<option value="">请选择城市</option>' + CITIES.map(function(c,i){return c[2] === province.value ? '<option value="'+i+'">'+esc(c[0])+'</option>' : '';}).join('');
      cities.disabled = !province.value; regionNote();
    }
    function regionNote() {
      var c = cities.value !== '' ? CITIES[Number(cities.value)] : null;
      $("#regionNote").textContent = c ? (c[1] == null ? '此地经度待核实，不做经度修正。' : '将使用该城市参考经度作近似修正；不代表出生点的精确坐标。') : '也可以取消，直接搜索城市名或拼音。';
      $("#regionConfirm").disabled = !c;
    }
    province.addEventListener('change',fillCities); cities.addEventListener('change',regionNote);
    $("#pickRegion").addEventListener('click',function(){
      province.value = state.city ? state.city.split('|')[0] : ''; fillCities();
      if (state.city) { var i=CITIES.findIndex(function(c){return c[2]+'|'+c[0]===state.city;}); if(i>=0)cities.value=String(i); }
      regionNote(); region.showModal();
    });
    $("#regionConfirm").addEventListener('click',function(){if(cities.value!==''){pick(Number(cities.value));region.close();}});
    $("#regionCancel").addEventListener('click',function(){region.close();});
    $("#clearCity").addEventListener('click',function(){state.city='';q.value='';list.style.display='none';});
    var search = function (ov) {
      var s = ((ov != null ? ov : q.value) + "").trim().toLowerCase();
      if (!s) { list.style.display = "none"; return; }
      var hits = [];
      for (var i = 0; i < CITIES.length && hits.length < 9; i++) {
        var c = CITIES[i];
        var py = (c[3] || "").toLowerCase(), pyi = (c[4] || "").toLowerCase(), nm = c[0];
        if (nm.indexOf(s) >= 0 || py.indexOf(s) === 0 || pyi.indexOf(s) === 0) hits.push(i);
      }
      if (!hits.length) { list.innerHTML = '<div class="ci-none">未找到城市，试试拼音首字母（如 sy=沈阳）</div>'; show(); return; }
      list.innerHTML = hits.map(function (i) {
        var lng = CITIES[i][1];
        return '<div class="ci" data-i="' + i + '"><b>' + esc(CITIES[i][0].replace(/市$/, "")) + "</b><span>" + esc(CITIES[i][2]) + " · " + (lng === null || lng === undefined ? "经度待核实（不做修正）" : "东经" + lng.toFixed(1) + "°") + "</span></div>";
      }).join("");
      show();
      list.querySelectorAll(".ci").forEach(function (el) {
        el.addEventListener("mousedown", function (ev) { ev.preventDefault(); pick(parseInt(el.getAttribute("data-i"), 10)); });
      });
    };
    q.addEventListener("input", function () { state.city = ""; search(); });
    q.addEventListener("compositionupdate", function (ev) { lastComp = ev.data || ""; if (ev.data) search(ev.data); });
    q.addEventListener("compositionend", function () { lastComp = ""; search(); });
    q.addEventListener("keyup", function () { if (!q.value.trim() && lastComp) search(lastComp); });
    q.addEventListener("focus", function () { if (q.value.trim()) search(); });
    q.addEventListener("blur", hide);
  }

  function showCatalog() {
    var old = document.querySelector(".poemview");
    if (old) old.remove();
    var ov = document.createElement("div");
    ov.className = "poemview";
    var secs = CATALOG.map(function (c) {
      var items = c.books.map(function (bk) {
        return '<div class="cat-book"><div class="cat-name">' + esc(bk.b || "") + " <span>" + esc(bk.meta) + "</span></div>" +
          '<div class="cat-desc">' + esc(bk.desc) + "</div></div>";
      }).join("");
      return '<div class="cat-sec"><h3>' + esc(c.cat) + ' <span>' + esc(c.note) + "</span></h3>" + items + "</div>";
    }).join("");
    ov.innerHTML = '<div class="pv-inner"><div class="pv-head"><span>文脉总目 · 收书十八部 · 经史子集</span><button class="pv-close">✕ 关闭</button></div>' +
      '<div class="catalog">' + secs +
      '<div class="cat-rule"><b>收书三准</b>：①公有领域（维基文库底本，名句辑逐句回原文校验，出处永远可查证）；②韵文、对仗或千锤名句（适配字对抽取）；③全部用字过《通用规范汉字表》（2013，教育部）。名字总数：7910（质量地板：每名至少两重信号；散文整篇引擎在设计中，暂以校验过的名句辑收录）。续收计划：传习录（王阳明）、历代赋选、汉魏文、乐府全集' +
      "</div></div></div>";
    document.body.appendChild(ov);
    ov.querySelector(".pv-close").addEventListener("click", function () { ov.remove(); });
    ov.addEventListener("click", function (ev) { if (ev.target === ov) ov.remove(); });
  }

  /* ---------- 测名：已有名字 → 出处匹配 + 生辰参考 + 谐音 + 分享卡 ---------- */
  function generateTestCard(full, hit, ns, wxTags) {
    var W = 750, H = 1000;
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#f7f5ef"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#2b2f36"; ctx.lineWidth = 2; ctx.strokeRect(26, 26, W - 52, H - 52);
    ctx.strokeStyle = "#d8cdb4"; ctx.lineWidth = 1; ctx.strokeRect(40, 40, W - 80, H - 80);
    drawHlLine(ctx, "文 脉 测 名", W / 2, 108, 30, "", 6);
    ctx.strokeStyle = "#2b2f36"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W / 2 - 36, 140); ctx.lineTo(W / 2 + 36, 140); ctx.stroke();
    drawHlLine(ctx, full, W / 2, 262, full.length >= 4 ? 108 : 138, full.slice(1), 8);
    var y = 400;
    if (hit) {
      var ex = excerpt(hit.ls, hit.n, 26).text;
      var lines = wrapCenter(ctx, ex, 34, W - 170).slice(0, 3);
      ctx.fillStyle = "#2b2f36"; ctx.textAlign = "center"; ctx.font = "34px " + FONT;
      ctx.fillText("「", W / 2, y - 34);
      for (var i = 0; i < lines.length; i++) drawHlLine(ctx, lines[i], W / 2, y + i * 60, 34, hit.n, 2);
      y += lines.length * 60 + 20;
      drawHlLine(ctx, "——《" + (hit.ts || hit.t) + "》· " + hit.b, W / 2, y, 26, "", 0);
      y += 70;
      drawHlLine(ctx, "此名出自典籍原文，出处可查证", W / 2, y, 26, "", 0);
    } else {
      ctx.fillStyle = "#2b2f36"; ctx.font = "30px " + FONT;
      ctx.fillText("当前所选范围未收录此名", W / 2, y);
      ctx.font = "24px " + FONT; ctx.fillStyle = "#8a857c";
      ctx.fillText("（非本工具字对抽取所得，不代表无来历）", W / 2, y + 48);
      y += 110;
    }
    if (wxTags) { drawHlLine(ctx, "五行 · " + wxTags, W / 2, y, 26, "", 0); y += 56; }
    if (ns) { // 印章分数
      ctx.save();
      ctx.translate(W / 2, y + 78); ctx.rotate(-0.09);
      ctx.fillStyle = "#a63a2b";
      ctx.fillRect(-64, -64, 128, 128);
      ctx.strokeStyle = "rgba(246,241,229,.7)"; ctx.lineWidth = 3;
      ctx.strokeRect(-54, -54, 108, 108);
      ctx.fillStyle = "#f7f5ef"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "54px " + FONT; ctx.fillText(String(ns.score), 0, -14);
      ctx.font = "26px " + FONT; ctx.fillText("生辰笺", 0, 40);
      ctx.restore();
      y += 180;
    }
    ctx.fillStyle = "#8a857c"; ctx.textAlign = "center"; ctx.font = "22px " + FONT;
    ctx.fillText(hit && hit.reviewed ? "文脉起名 · 文化释读参考" : "文脉起名 · 当前范围核对，未作完整语义审校", W / 2, H - 100);
    return cv.toDataURL("image/png");
  }

  function showTest() {
    var old = document.querySelector(".testview");
    if (old) old.remove();
    var ov = document.createElement("div");
    ov.className = "poemview testview";
    ov.innerHTML =
      '<div class="pv-inner"><div class="pv-head"><span>查名 · 读出处与取舍</span><button class="pv-close">✕ 关闭</button></div>' +
      '<div class="test-form"><input id="testName" maxlength="4" placeholder="输入完整姓名，如：王志远" autocomplete="off">' +
      '<button id="testGo">测 一 测</button></div>' +
      '<div id="testOut"><div class="empty">纯本地测算，不留任何记录。填了「生辰笺」会一并给出传统历法参考分。</div></div></div>';
    document.body.appendChild(ov);
    ov.querySelector(".pv-close").addEventListener("click", function () { ov.remove(); });
    ov.addEventListener("click", function (ev) { if (ev.target === ov) ov.remove(); });
    var run = function () {
      var full = ov.querySelector("#testName").value.trim();
      var out = ov.querySelector("#testOut");
      if (!/^[\u4e00-\u9fa5]{2,4}$/.test(full)) { out.innerHTML = '<div class="empty">请输入 2~4 个汉字的姓名</div>'; return; }
      var sp = Core.splitFullName(full); // 复姓识别（猜测可纠，默认按复姓拆）
      var sx = sp.surname, n = sp.given;
      var splitNote = sp.compound ? '<div class="empty2">已按复姓「' + esc(sx) + '」拆分（自动识别，若有误请按单姓输入姓名两字）</div>' : "";
      var hit = null, hits = (CULTURE_VALID ? DATA.names : []).filter(function (e) { return e.n === n; });
      if (hits.length) hit = hits.sort(function (a, b) { return b.sc - a.sc; })[0];
      var wxTags = null;
      if (WX && WX.t && n.split("").every(function (c) { return wxOf(c); })) {
        wxTags = n.split("").map(function (c) { return c + wxOf(c); }).join("·") +
          (n.length === 2 ? " · " + (wxOf(n[0]) === wxOf(n[1]) ? wxOf(n[0]) + wxOf(n[1]) + "比和" : (function (a, b) { return (wxShengOf(a) === b) ? a + "生" + b : (wxShengOf(b) === a) ? b + "生" + a : (wxKeOf(a) === b) ? a + "克" + b : b + "克" + a; })(wxOf(n[0]), wxOf(n[1]))) : "");
      }
      var ns = state.bazi && !state.bazi.err ? nameScore(n, state.dir === "zh" ? null : state.dir) : null;
      var hc = checkHomophone(full);
      var hitHTML = hit
        ? '<div class="test-hit"><div class="stanza">' + hl(excerpt(hit.ls, hit.n, 60).text, hit.n) + "</div>" +
          '<div class="from">——《' + esc(hit.ts || hit.t) + "》" + (hit.as ? " · " + esc(hit.as) : "") + " · " + esc(hit.b) + "（" + (hit.reviewed ? "文化释读命中" : "出处释读参考") + (hit.contig === false ? "·同句取字" : "") + "）</div></div>"
        : '<div class="test-miss">当前已审读名字库未见此名——<b>不等于典籍无此出处</b>。可进一步查阅原文；不把未收录判作名字好坏。</div>';
      var gl = hit ? cultureHTML(hit) : '';
      var nsHTML = "";
      if (ns) {
        nsHTML = '<div class="test-sec"><h4>生辰笺 · ' + ns.score + " 分</h4><div class=\"wxrow\">" +
          ns.per.map(function (p) { return '<span class="wxtag">' + esc(p.c) + " " + (p.wx ? "<b>" + p.wx + "</b>" : "未归类") + " · " + p.s + "（" + p.why + "）</span>"; }).join("") +
          (ns.notes.length ? '<span class="wxtag">' + esc(ns.notes.join("；")) + "</span>" : "") + "</div></div>";
      } else if (state.bazi && state.bazi.err) {
        nsHTML = '<div class="test-sec"><div class="empty">' + esc(state.bazi.err) + "</div></div>";
      } else {
        nsHTML = '<div class="test-sec"><div class="empty2">想看传统历法参考分？回到首页「生辰笺」填好再来测。</div></div>';
      }
      var cardUrl = generateTestCard(full, hit, ns, wxTags);
      out.innerHTML =
        '<div class="test-big">' + esc(full) + "</div>" +
        '<div class="test-sec"><h4>典籍出处</h4>' + hitHTML + gl + "</div>" +
        (wxTags ? '<div class="test-sec"><h4>字的五行</h4><div class="wxrow"><span class="wxtag">' + esc(wxTags) + "</span></div></div>" : "") +
        nsHTML +
        '<div class="test-sec"><h4>连读自查</h4><div class="hom ' + (hc.level === "bad" ? "bad" : hc.level !== "ok" ? "warn" : "ok") + '">' +
        (hc.level === "bad" ? "⚠ 疑似「" + esc(hc.hits.join("、")) + "」谐音" : hc.level !== "ok" ? "⚠ " + esc(hc.note) : "✓ " + esc(hc.note)) + "</div></div>" +
        '<div class="test-sec" style="text-align:center"><img class="cardimg" alt="测名卡" src="' + cardUrl + '">' +
        '<div class="card-ops"><a class="dl" download="文脉测名-' + esc(full) + '.png" href="' + cardUrl + '">保存测名卡</a>' +
        '<span class="tip">分享给家人朋友：测测他们的名字出自哪部典籍</span></div></div>';
      if(hit)out.querySelector('.read-source').addEventListener('click',function(){showPoem(hit,full);});
    };
    ov.querySelector("#testGo").addEventListener("click", run);
    ov.querySelector("#testName").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
    setTimeout(function () { ov.querySelector("#testName").focus(); }, 60);
  }

  function showRules() {
    var old = document.querySelector(".poemview");
    if (old) old.remove();
    var ov = document.createElement("div");
    ov.className = "poemview";
    ov.innerHTML =
      '<div class="pv-inner"><div class="pv-head"><span>我们的规则（为什么可以信任）</span><button class="pv-close">✕ 关闭</button></div>' +
      '<div class="rules"><p><b>1. 先查出处，再看是否适合。</b>本站有十八类古籍语料。每条候选关联具体作品、引用行和取字位置；有原文字形依据，不等于语义就适合人名。整库逐条作过AI语义审读，分别说明原义、寄意和适用性。默认精选从可优先考虑项中遴选，全库探索包含需斟酌项，不建议项只供查名了解；AI审读不是人工训诂认证。</p>' +
      "<p><b>2. 用字有筛选，读音仍需确认。</b>用字筛选参考规范汉字与常用字集，不能保证所有人都会读，或适合所有登记场景。请在定名前确认字形、读音与当地登记要求。</p>" +
      "<p><b>3. 过滤不能代替语义审校。</b>程序排除一批虚词、负义字与不适合的组合；全库仍有仅从原句取字、需要斟酌的条目。连续取字与同句隔字会作区分，不把机械命中包装成原作者对名字的解释。</p>" +
      "<p><b>4. 期望特质是字面联想。</b>标签只提高相应用字的排序，不改变出处与硬筛选，也不预测命运。</p>" +
      "<p><b>5. 定字、典籍与避讳保持所选条件。</b>定字按首尾位置匹配，避讳先按字排除，报告进一步排除同音。没有结果时由你决定是否改条件，程序不会自动放宽。</p>" +
      "<p><b>6. 生辰分只作文化参考。</b>开源历法库按节气排干支，本工具使用简化五行权重和扶抑规则排序；时辰不明时只计三柱。输入按北京时间固定+08处理，未处理历史夏令时或海外时区；城市经度只作地方平太阳时近似，未计均时差，未经核实的坐标不参与修正。" + esc(Core.SCORE_RULE_NOTE) + "不同流派可能有不同结论，分数不是命运或实际能力评定。</p>" +
      '<p><b>7. 隐私。</b>姓氏、筛选条件和读音选择等普通偏好保存在本机浏览器，可点“清除本地记忆”删除。备选最多10个，另存于当前浏览器，只保存名字及出处，可随时移除或清空；清除本地记忆也会清除备选。生日、时间和地点默认只在本次会话内存使用；不联网、不注册，可完全离线（单文件版）。</p>' +
      '<p><b>8. 重名查询。</b>我们不做重名库（做不准），请用官方渠道：<a href="https://zwfw.mps.gov.cn/" target="_blank" rel="noopener">公安部政务服务平台</a>。</p>' +
      '<p><b>9. 诚实边界。</b>姓氏使用单独读音参考并可选择；名字保留多读音。缺音或超过组合检查上限会提示未全检，不能当作通过；词库未命中也不能覆盖全部方言。</p></div></div>';
    document.body.appendChild(ov);
    ov.querySelector(".pv-close").addEventListener("click", function () { ov.remove(); });
    ov.addEventListener("click", function (ev) { if (ev.target === ov) ov.remove(); });
  }

  /* Local shortlist. Only explicit name + exact citation, never birth or scores. */
  var shortlist = [], compareKeys = new Set();
  function favoriteRecord(e, sx) { return {surname:sx,n:e.n,wk:e.wk,l:e.l}; }
  function favoriteKey(e, sx) { return Core.shortlistKeyCalc(favoriteRecord(e,sx)); }
  function isFavorite(e,sx) { var k=favoriteKey(e,sx); return shortlist.some(function(x){return Core.shortlistKeyCalc(x)===k;}); }
  function favoriteMarkup(e,sx) {
    if(!sx)return '';
    var on=isFavorite(e,sx);
    return '<button type="button" class="fav" data-key="'+esc(favoriteKey(e,sx))+'" aria-pressed="'+on+'" aria-label="'+(on?'移出备选 ':'加入备选 ')+esc(sx+e.n)+'">'+(on?'★':'☆')+'</button>';
  }
  function syncFavorites(message) {
    $('#shortlistCount').textContent=shortlist.length; $('#headerShortlistCount').textContent=shortlist.length;
    document.querySelectorAll('.fav').forEach(function(b){
      var on=shortlist.some(function(x){return Core.shortlistKeyCalc(x)===b.getAttribute('data-key');});
      b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));
      b.setAttribute('aria-label',b.getAttribute('aria-label').replace(/^(加入备选|移出备选)/,on?'移出备选':'加入备选'));
    });
    if(message)$('#shortlistStatus').textContent=message;
  }
  function saveShortlist(message) {
    try { localStorage.setItem('wenmai-shortlist',JSON.stringify({v:1,items:shortlist})); }
    catch(e) { message='浏览器无法保存，备选仅在本次页面保留；刷新可能丢失。'; alert(message); }
    syncFavorites(message);
  }
  function bindFavorite(button,e,sx) {
    if(!button)return;
    button.addEventListener('click',function(ev){
      ev.stopPropagation();var key=favoriteKey(e,sx),i=shortlist.findIndex(function(x){return Core.shortlistKeyCalc(x)===key;});
      if(i>=0){shortlist.splice(i,1);compareKeys.delete(key);saveShortlist('已移出备选 '+sx+e.n);}
      else {if(shortlist.length>=10){alert('已存满10个。请打开备选，移除后再加入。');return;}shortlist.push(favoriteRecord(e,sx));saveShortlist('已加入备选 '+sx+e.n);}
    });
  }
  function resolvedFavorite(x) {
    if(!DATA||!WORKS)return null;
    var current=Core.bindCuratedEntriesCalc(DATA,WORKS,CURATED,CULTURE).entries.concat(DATA.names).find(function(e){return e.n===x.n && e.wk===x.wk && e.l===x.l;});
    return current || Core.resolveSavedCultureCalc(DATA,WORKS,CULTURE,x);
  }
  function nameReadings(e,sx,referenceOnly) {
    var ref=surnameReference(sx);
    var chosen=!referenceOnly&&state.surnamePy&&state.surnamePy.surname===sx?state.surnamePy.positions:{};
    return [...sx].map(function(c,i){return chosen[i] || ref.preferred[i] || (PY&&PY[c]||[]).join('/') || '读音待核';}).concat([...e.n].map(function(c){return (PY&&PY[c]||[]).join('/') || '读音待核';})).join(' · ');
  }
  function sourceText(e) {
    var extra=(e.as || e.a || '').split('·').map(function(x){return x.trim();}).filter(function(x){return x && x!==e.b;});
    return ['《'+(e.ts || e.t)+'》', e.b].concat(extra).join(' · ');
  }
  function cultureHTML(e) {
    var c=e.reviewed&&e.culture;
    if (!c) return '<section class="culture-reading"><p>这条出处的文化释读尚未加载，暂不作取义推荐。</p><button type="button" class="read-source">读原篇／更多原文</button></section>';
    var unit=function(title,text){return text ? '<div class="culture-unit"><h4>'+title+'</h4><p>'+esc(text)+'</p></div>' : '';};
    var label={suitable:'可优先考虑',conditional:'需要斟酌',avoid:'不建议据此取名'}[c.suitability];
    var extraction=e.contig?'用字在原句中连续出现。':'用字按原句先后取出，并非连续的词组。';
    return '<section class="culture-reading" aria-label="文化出处与取义"><h3>读懂这个名字</h3>'+
      unit('原句在讲什么',c.meaning)+unit('放回篇章看',c.context)+unit('字在原文中',c.words)+unit('为什么这样取字',extraction+' '+c.rationale)+
      (c.suitability!=='avoid'?unit('今天用作名字的寄意',c.wish):'')+unit(label,c.reason)+unit('读音提醒',c.pronunciation)+
      (c.risks&&c.risks.length?'<details><summary>这段原文的阅读提醒</summary><p>'+esc(c.risks.map(function(r){return typeof r==='string'?r:(r.note||'');}).filter(Boolean).join('；'))+'</p></details>':'')+
      '<p class="culture-note">以上为AI释读参考；现代寄意与古文原意分别说明，请结合姓氏和个人喜好取舍。</p><button type="button" class="read-source">读原篇／更多原文</button></section>';
  }
  function renderShortlist() {
    $('#shortlistItems').innerHTML=shortlist.length?shortlist.map(function(x,i){
      var e=resolvedFavorite(x),key=Core.shortlistKeyCalc(x);
      return '<article class="shortlist-item"><label><input type="checkbox" class="compare-check" data-i="'+i+'" '+(compareKeys.has(key)?'checked ':'')+(e?'':'disabled ')+'>比较</label><h3>'+esc(x.surname+x.n)+'</h3><p>'+esc(e?'《'+(e.ts||e.t)+'》 · '+e.b:'此出处在当前数据中不可用，原备选保留，暂不能比较。')+'</p><button class="favorite-view" data-i="'+i+'" '+(e?'':'disabled')+'>看详情</button><button class="favorite-remove" data-i="'+i+'">移除</button></article>';
    }).join(''):'<p class="empty">还没有备选。点击名字卡右上角的☆，先把喜欢的留住。</p>';
    $('#compareNames').textContent='比较所选（'+compareKeys.size+'/3）';
    $('#compareNames').disabled=compareKeys.size<2;
    $('#clearShortlist').disabled=!shortlist.length;
    $('#shortlistComparison').innerHTML='';
    document.querySelectorAll('.compare-check').forEach(function(b){b.addEventListener('change',function(){
      var key=Core.shortlistKeyCalc(shortlist[Number(b.dataset.i)]);
      if(b.checked&&compareKeys.size>=3){b.checked=false;alert('一次最多比较3个，先取消一个再选择。');return;}
      if(b.checked)compareKeys.add(key);else compareKeys.delete(key);
      $('#compareNames').textContent='比较所选（'+compareKeys.size+'/3）';$('#compareNames').disabled=compareKeys.size<2;
      $('#shortlistComparison').innerHTML='';
    });});
    document.querySelectorAll('.favorite-remove').forEach(function(b){b.addEventListener('click',function(){
      var x=shortlist.splice(Number(b.dataset.i),1)[0];compareKeys.delete(Core.shortlistKeyCalc(x));saveShortlist('已移出备选 '+x.surname+x.n);renderShortlist();
    });});
    document.querySelectorAll('.favorite-view').forEach(function(b){b.addEventListener('click',function(){
      var x=shortlist[Number(b.dataset.i)],e=resolvedFavorite(x);if(e){$('#shortlistDialog').close();showDetail(e,x.surname,{fromShortlist:true});}
    });});
  }
  function initShortlist() {
    try{var saved=JSON.parse(localStorage.getItem('wenmai-shortlist')||'null');shortlist=Core.normalizeShortlistCalc(saved&&saved.v===1?saved.items:[]);}catch(e){shortlist=[];}
    syncFavorites();
    ['#shortlistOpen','#headerShortlistOpen'].forEach(function(id){$(id).addEventListener('click',function(){renderShortlist();$('#shortlistDialog').showModal();});});
    $('#shortlistClose').addEventListener('click',function(){$('#shortlistDialog').close();});
    $('#clearShortlist').addEventListener('click',function(){if(confirm('清空这'+shortlist.length+'个备选？')){shortlist=[];compareKeys.clear();saveShortlist('已清空备选');renderShortlist();}});
    $('#compareNames').addEventListener('click',function(){
      var selected=shortlist.filter(function(x){return compareKeys.has(Core.shortlistKeyCalc(x));}).slice(0,3);
      $('#shortlistComparison').innerHTML='<h3>并排比较</h3><p class="note">读音列出字典候选音，姓氏采用参考读音；请按本人读音确认并连读。此处不比较生辰分。</p><div class="comparison-grid">'+selected.map(function(x){
        var e=resolvedFavorite(x);if(!e)return '';
        return '<article><h3>'+esc(x.surname+x.n)+'</h3><h4>读音参考</h4><p>'+esc(nameReadings(e,x.surname,true))+'</p><h4>原文出处</h4><p>《'+esc(e.ts||e.t)+'》 · '+esc(e.b)+'</p><p>'+hl(excerpt(e.ls,e.n,60).text,e.n)+'</p><h4>取义</h4><p>'+esc(e.reviewed?e.reviewNote:'文化释读未加载')+'</p>'+(e.culture?'<h4>取舍提醒</h4><p>'+esc(e.culture.reason)+'</p>'+(e.culture.wish?'<h4>现代寄意</h4><p>'+esc(e.culture.wish)+'</p>':''):'')+'</article>';
      }).join('')+'</div>';
      $('#shortlistComparison').scrollIntoView({block:'nearest'});
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initShortlist();
    var last = null;
    try { last = JSON.parse(localStorage.getItem("wenmai") || "null"); } catch (e) {}
    if (last && last.surname) {
      $("#surname").value = last.surname;
      state.gender = last.gender || 0; state.book = last.book || "";
      state.tags = Array.isArray(last.tags) ? last.tags.filter(function (t) { return TAGS[t]; }).slice(0, 3) : [];
      state.ding = last.ding || ""; state.dingpos = last.dingpos || "first"; state.avoid = last.avoid || "";
      state.scope = last.scope === "all" ? "all" : "curated";
      if (last.surnamePy && last.surnamePy.surname === last.surname && last.surnamePy.positions && typeof last.surnamePy.positions === "object") state.surnamePy = last.surnamePy;
      else if (last.surnamePy && last.surnamePy.ch === last.surname[0] && last.surnamePy.reading) state.surnamePy = {surname:last.surname,positions:{0:last.surnamePy.reading}};
      $("#ding").value = state.ding; $("#avoid").value = state.avoid;
      // 隐私清理：旧版本曾持久保存 birthSpec（含日期/时间/时辰/城市），恢复时一次性抹除并回写
      if (last.birthSpec) {
        try {
          var cleaned = { v: 2, surname: last.surname, gender: last.gender, book: last.book, tags: state.tags, ding: state.ding, dingpos: state.dingpos, avoid: state.avoid, scope: state.scope, dir: last.dir || "zh" };
          localStorage.setItem("wenmai", JSON.stringify(cleaned));
        } catch (e) {}
      }
    }
    state.birthSpec = { mode: "", date: "", time: "", shichen: "", city: "" }; // 生辰每次会话从空开始
    // 生辰笺：模式切换 + 时辰/城市选项
    var shichenSel = $("#birthShichen"), citySel = $("#birthCityQ");
    SHICHEN.forEach(function (s, i) { var o = document.createElement("option"); o.value = i; o.textContent = s[0]; shichenSel.appendChild(o); });
    renderCitySel();
    var bMode = $("#birthMode"), bDate = $("#birthDate"), bTime = $("#birthTime");
    var spec = state.birthSpec || { mode: "", date: "", time: "", shichen: "", city: "" };
    bMode.value = spec.mode || ""; bDate.value = spec.date || ""; bTime.value = spec.time || "";
    if (spec.shichen !== "") shichenSel.value = spec.shichen;

    var syncBirthUI = function () {
      var m = bMode.value;
      bTime.style.display = m === "exact" ? "" : "none";
      shichenSel.style.display = m === "shichen" ? "" : "none";
      bDate.style.display = m ? "" : "none";
    };
    bMode.addEventListener("change", syncBirthUI); syncBirthUI();
    var dirSel = $("#baziDir"); dirSel.value = state.dir;
    var dirHint = $("#dirHint");
    var syncDirHint = function () { var d = DIRS.find(function (x) { return x.k === dirSel.value; }); if (dirHint && d) dirHint.textContent = d.d; };
    dirSel.addEventListener("change", syncDirHint); syncDirHint();
    // Surname defaults come from the locked surname dictionary; override by position.
    var surnameInput = $("#surname"), pyBox = $("#surnamePyBox");
    var syncSurnamePy = function () {
      if (!pyBox) return;
      var sx = surnameInput.value.trim(), ref = surnameReference(sx);
      if (!state.surnamePy || state.surnamePy.surname !== sx) state.surnamePy = {surname:sx, positions:{}};
      Object.keys(state.surnamePy.positions).forEach(function(i) { if (!(ref.options[i] || []).includes(state.surnamePy.positions[i])) delete state.surnamePy.positions[i]; });
      if (ref.options.length && ref.options.every(function(options) { return options.length === 1; })) { pyBox.innerHTML = ""; return; }
      var controls = [...sx].map(function (c, i) {
        var options = ref.options[i] || [], chosen = state.surnamePy.positions[i] || ref.preferred[i];
        return esc(c) + "：" + (options.length ? options.map(function (rd) {
          return '<button type="button" class="rules-btn py-opt' + (chosen === rd ? " on" : "") + '" data-pos="' + i + '" data-rd="' + rd + '">' + rd + '</button>';
        }).join(" ") : "读音未收录，请另行核对");
      }).join("； ");
      pyBox.innerHTML = sx ? '<small>姓氏读音参考（按家族习惯确认）：' + controls + '</small>' : "";
      pyBox.querySelectorAll(".py-opt").forEach(function (button) {
        button.addEventListener("click", function () {
          state.surnamePy.positions[button.getAttribute("data-pos")] = button.getAttribute("data-rd");
          syncSurnamePy();
          if (state.pool.length) $("#f").requestSubmit();
        });
      });
    };
    if (surnameInput) surnameInput.addEventListener("input", function () { state.surnamePy = null; syncSurnamePy(); });
    // 范围切换：精选（逐条初审）/ 全库探索——平铺切换，不偷偷扩大范围
    document.querySelectorAll("#scope button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-v") === state.scope);
      b.addEventListener("click", function () {
        document.querySelectorAll("#scope button").forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        if (b.getAttribute("data-v") === "curated" && CURATED_BROKEN) { alert("精选数据未加载或为空，暂不能切换到精选（失败关闭）。可继续使用全库探索。"); b.classList.remove("on"); return; }
        state.scope = b.getAttribute("data-v");
        try {
          var cur = JSON.parse(localStorage.getItem("wenmai") || "{}");
          cur.scope = state.scope;
          localStorage.setItem("wenmai", JSON.stringify(cur));
        } catch (e) {}
        if (!$("#surname").value) showCurated();
      });
    });
    // 清除本地记忆（普通偏好 + 可能的历史遗留生辰字段一并抹除）
    var clearBtn = $("#clearLocal");
    if (clearBtn) clearBtn.addEventListener("click", function () {
      try { localStorage.removeItem("wenmai"); localStorage.removeItem("wenmai-shortlist"); } catch (e) {}
      shortlist = []; compareKeys.clear(); syncFavorites();
      clearBtn.textContent = "已清除 ✓";
      setTimeout(function () { clearBtn.textContent = "清除本地记忆"; }, 1600);
    });
    document.querySelectorAll("#gender button").forEach(function (b) {
      b.classList.toggle("on", parseInt(b.getAttribute("data-v"), 10) === state.gender);
      b.addEventListener("click", function () {
        document.querySelectorAll("#gender button").forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        state.gender = parseInt(b.getAttribute("data-v"), 10);
      });
    });
    document.querySelectorAll("#dingpos button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-v") === state.dingpos);
      b.addEventListener("click", function () {
        document.querySelectorAll("#dingpos button").forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        state.dingpos = b.getAttribute("data-v");
      });
    });
    // 期望特质 chips（最多 3 个）
    var chipBox = $("#tags");
    Object.keys(TAGS).forEach(function (t) {
      var c = document.createElement("button");
      c.type = "button"; c.className = "chip"; c.textContent = t;
      c.classList.toggle("on", state.tags.indexOf(t) >= 0);
      c.addEventListener("click", function () {
        var i = state.tags.indexOf(t);
        if (i >= 0) { state.tags.splice(i, 1); c.classList.remove("on"); }
        else if (state.tags.length >= 3) {
          c.animate([{ transform: "translateX(0)" }, { transform: "translateX(-2px)" }, { transform: "translateX(2px)" }, { transform: "translateX(0)" }], 180);
        } else { state.tags.push(t); c.classList.add("on"); }
      });
      chipBox.appendChild(c);
    });
    var bookbar = $("#bookbar");
    if (bookbar) {
      var clearAll = function () { bookbar.querySelectorAll(".bk-chip,.bk-grp").forEach(function (x) { x.classList.remove("on"); }); };
      BOOKSHELF.forEach(function (g) {
        var row = document.createElement("div");
        row.className = "shelf-row";
        var gl = document.createElement("button");
        gl.type = "button"; gl.className = "bk-grp"; gl.textContent = g.grp; gl.dataset.v = g.v;
        gl.classList.toggle("on", state.book === g.v);
        gl.title = g.v + "整组";
        gl.addEventListener("click", function () {
          clearAll(); gl.classList.add("on"); state.book = g.v;
        });
        row.appendChild(gl);
        g.books.forEach(function (b) {
          var c = document.createElement("button");
          c.type = "button"; c.className = "bk-chip"; c.textContent = b.t; c.dataset.v = b.v;
          c.classList.toggle("on", state.book === b.v);
          c.addEventListener("click", function () {
            clearAll(); c.classList.add("on"); state.book = b.v;
          });
          row.appendChild(c);
        });
        bookbar.appendChild(row);
      });
    }
    $("#catalog").addEventListener("click", showCatalog);
    $("#rules").addEventListener("click", showRules);
    $("#reportBtn").addEventListener("click", showReport);
    $("#testBtn").addEventListener("click", showTest);

    // 首屏内容化：未输入姓氏时先展示精选名字（点击任一名引导输入姓氏）
    function showCurated() {
      if (!CULTURE_VALID || !DATA || !DATA.names || !DATA.names.length) return;
      var seed = Math.floor(Date.now() / 86400000);
      var rnd = mulberry32(seed);
      // 今日卡遵循所选范围：精选层（初审绑定）优先；全库模式下排除不建议项，再从高分池取
      var pool2;
      if (state.scope === "curated" && CURATED_BROKEN) {
        $("#result").innerHTML = '<div class="empty">精选数据未加载或为空（失败关闭，不放全库）。请切换「全库探索（含需斟酌项）」。'+'</div>';
        return;
      }
      if (state.scope === "curated" && CURATED_SET.size) {
        pool2 = scopeEntries();
      } else {
        var eligible = scopeEntries().filter(function(e){return e.culture && e.culture.suitability !== "avoid";});
        var top = eligible.filter(function (e) { return e.sc >= 100; });
        pool2 = top.length >= 12 ? top : eligible.slice(0, 300);
      }
      var picks = [], guard = 0;
      var used = new Set();
      while (picks.length < 8 && guard++ < 400 && pool2.length) {
        var e2 = pool2[Math.floor(rnd() * pool2.length)];
        if (used.has(e2.n)) continue;
        if (picks.filter(function (p) { return p.b === e2.b; }).length >= 2) continue;
        used.add(e2.n); picks.push(e2);
      }
      $("#result").innerHTML =
        '<div class="curated-head">' + (state.scope === "curated" && CURATED_SET.size ? "今日精选 · 逐条初审绑定的名字" : "今日名字 · 全库探索") + "</div>" +
        '<div class="grid curated">' +
        picks.map(function (e) {
          return '<div class="nm"><div class="full"><b>' + esc(e.n) + "</b></div>" +
            '<div class="src">「' + hl(excerpt(e.ls, e.n, 20).text, e.n) + '」</div>' +
            '<div class="from">——《' + esc(e.ts || e.t) + "》" + esc(e.as ? " · " + e.as : "") + " · " + esc(e.b) + "</div></div>";
        }).join("") + "</div>" +
        '<div class="cnt">' + (state.scope === "curated" && CURATED_SET.size ? "初审=AI 对指定段落的语义复核，非人工训诂认证；输入姓氏按条件重新遴选。" : "输入姓氏，为您排查同字与谐音、按条件重新遴选。") + "</div>";
      $("#result").querySelectorAll(".nm").forEach(function (c) {
        c.addEventListener("click", function () {
          $("#surname").focus();
          $("#surname").scrollIntoView({ behavior: "smooth", block: "center" });
        });
      });
    }

    $("#f").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var sx = $("#surname").value.trim();
      if (!sx) { $("#surname").focus(); return; }
      var dingRaw = $("#ding").value.trim();
      if (dingRaw && !/[\u4e00-\u9fa5]/.test(dingRaw)) { $("#ding").focus(); return; }
      state.surname = sx;
      state.ding = dingRaw[0] || ""; state.avoid = $("#avoid").value.trim();
      state.dir = dirSel.value;
      state.birthSpec = { mode: bMode.value, date: bDate.value, time: bTime.value, shichen: shichenSel.value, city: state.city || "" };
      state.bazi = state.birthSpec.mode ? computeBazi(state.birthSpec) : null;
      if (state.bazi && state.bazi.err) { alert(state.bazi.err); state.bazi = null; state.birthSpec = { mode: "", date: "", time: "", shichen: "", city: "" }; bMode.value = ""; bDate.value = ""; bTime.value = ""; }
      // 本地只记普通偏好；生辰（日期/时间/时辰/城市）不持久保存，仅当次会话内存中使用
      try {
        localStorage.setItem("wenmai", JSON.stringify({
          v: 2, surname: sx, gender: state.gender, book: state.book, tags: state.tags,
          ding: state.ding, dingpos: state.dingpos, avoid: state.avoid, scope: state.scope, dir: state.dir, surnamePy: state.surnamePy
        }));
      } catch (e) {}
      // 失败关闭：精选模式下精选数据缺失/空/损坏 → 明确报错并停止，不放全库（用户可主动切全库探索）
      if (state.scope === "curated" && CURATED_BROKEN) {
        $("#result").innerHTML = '<div class="empty">精选数据未加载或为空——已停止推荐（不会自动放出全库）。请切换到「全库探索（含需斟酌项）」后重试。</div>';
        return;
      }
      state.pool = buildPool();
      state.relaxedNote = "";

      renderPage(true);
    });

    loadData().then(function () {
      if (!WORKS) throw new Error("作品索引（works.json）加载失败——出处链不可用，不回退旧书名索引");
      var binding = Core.bindCultureEntriesCalc(DATA, WORKS, CULTURE);
      if (binding.errors.length || !binding.entries.length) throw new Error("文化出处数据核对失败，已停止推荐");
      DATA = Object.assign({}, DATA, {names:binding.entries});
      CULTURE_VALID = true;
      scopeEntries(); // validate every curated citation against the same cultural layer
      renderCitySel();
      syncSurnamePy();
      if (!$("#surname").value) showCurated(); // 生辰/城市不再持久恢复，每次会话从空开始（隐私承诺一致）
    }).catch(function (e) { $("#result").innerHTML = '<div class="empty">数据加载失败：' + esc(e.message) + "</div>"; });

    var swEnabled =
      "serviceWorker" in navigator &&
      (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1");
    if (swEnabled) navigator.serviceWorker.register("sw.js").catch(function () {});
  });
})();
