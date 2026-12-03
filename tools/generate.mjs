// 名字引擎：corpus.json + 汉字表 → data/names.json
// 准入：白名单(规范字∪现代常用字) + 非虚词/负义 + 非词组黑名单 + 非弱位 + 至少一字雅正
// 排序：雅正字数×性别倾向×常用度×跨语料出现度
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const OpenCC = require("opencc-js");
const t2s = OpenCC.Converter({ from: "t", to: "cn" });

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const crypto = require("node:crypto");
const poemsAll = JSON.parse(readFileSync(join(ROOT, "data", "poems.json"), "utf8"));
const workIdLib = require("./lib/workid.cjs");
const normKey = workIdLib.normKey;

/* ---------- 白名单 ---------- */
const hz = JSON.parse(readFileSync(join(ROOT, "data", "raw", "hanzibiao.json"), "utf8"))["通用规范汉字表"];
const zhengGui = new Set([...hz.matchAll(/:\d+\s([\u4e00-\u9fff])/g)].map((m) => m[1]));
const commonData = JSON.parse(readFileSync(join(ROOT, "vendor-data", "common-characters.json"), "utf8"));
const common = new Set([...commonData.chars]);
const whitelist = new Set([...zhengGui, ...common]);

/* ---------- 排除规则 ---------- */
const FUNC = new Set("之乎者也于以而乃且焉哉矣兮其所不无毋弗勿是斯此彼亦耳盖维".split(""));
const NEG = new Set("病死哭泪孤独寡悲凶灾祸殃坟墓棺柩伤残疾衰老丑臭尸鬼魂魄妖魔贼盗匪奸偷怨恨愁苦凄凉惨涕血汗垢粪尿虫鼠蚁蟒蛇蝎豺狼豹犀鳄鬣龌龊猥鄙妄谗佞昏聩戾虐苛刑狱囚缚勒劫殴骂詈咒诅凋枯朽腐溃烂瘟疫瘴疥癣痔疟殍骸骷髅魑魅魍魉猖獗逃亡败破灭沉溺坠跌陷坑牢笼锁枷械槛辕轭羁缧绁悔憾辱耻卑别色咎吝眚泣丧寇疾挛濡患对户酒荡违累撞恐羞烦贫忧穷惧乞谮惔吃仇馘迷囊检磨示掣崩罴愠薄假呼戈龟虼鳖菊妻妾婦妇奴仆僕婢嫂伎倡媒媪嫠姬庶".split(""));
const STOP_NAMES = new Set(
  "君子,天子,王侯,公卿,大夫,丈夫,妇人,女子,小子,大人,圣人,先王,文王,武王,上帝,皇天,后土,苍天,青天,兄弟,父母,夫妻,朋友,四方,天下,东西,南北,左右,上下,前后,古今,中外,归来,来归,我心,其心,汝心,尔心,何处,何方,何日,何时,如何,若何,云何,见君,见我,美人,佳人,狂夫,征夫,役夫,忧心,愁心,哀心,白云,白日,黄叶,尘土,泥土,道路,门户,城池,城郭,宫室,殿堂,衣裳,衣冠,车马,牛羊,鸡犬,黍稷,稻粱,酒食,杯盘,樽罍,干戈,甲兵,旌旗,钟鼓,笙磬,龟甲,蓍草,巫祝,日月,风雷,山川,丘壑,田园,园圃,屋室,津渡,关隘,舟楫,罗网,机阱,言笑,涕泪,颜色,面目,手足,肌肤,毛发,耳目,口舌,胸臆,皮骨,薪柴,洪水,大火,烈焰,雷霆,霹雳,烟雾,瘴气,豺虎,鱼鳖,凫雁,仓庚,蟋蟀,不遑,庶几,云云,等等,某某,定命,子实,齐大,大任,威仪,秉心,远犹,辰告,则百,百斯,京室,维民,民之,无涯,有涯,夜半,日暮,月出,日出,风起,云飞,水落,石出,春归,客来,客去,人归,人来,我去,我去,君来,君去,相思?保留,相忆,相送,远客,行客,过客,逆旅,旅人,行人,役人,仆夫,御者,舟人,渔父,樵夫,牧童?保留,浣女,征人,闺中,梦里,觉后,醉后,醒后,起坐,坐起,俯仰,出入,进退,语默,动静,寒暑,旦暮,朝夕,朝暮,昏晓,今夕,何夕,此夕,终朝,竟夕,永夜,长夜,清夜,良夜,昨夜,秋夜,春夜,江上,山上,水边,溪边,路旁,道旁,门前,庭前,窗前,镜中,画中,醉中,梦中,望中,眼中,掌中,胸中,心中,此中,个中,潜龙,终日,匪寇,婚媾,龙战,括囊,丧朋,舆尸,号咷,泣血,遇毒,莫夜,郊野,先迷,柔变,筮元,子体,分刚,沱若,明南,刚长,山雷,子征,后笑,居德,直内,柔文,地如,后说,先张,乘刚,震往,利天,乾行,干行,健笃,行育,义大,翰音,明夷,宴乐,天文,雷雨,如舍,涟如,班如,泽上,子路,康子,叔文,晋文,石门,明贾,产润,荡子,知面,后人,雨对,对雪,生克,腾致,鸣人,一博,亦凡,子韬,必善,桃言,齐桓,申生,开元,俨然,音信,遥望,河边,人歌,诗句,明终,路傍,光忽,如遗,德北,龙受,罗张,斜鸿,明生,阴露,竹怜,常柱,山夷,黄时,载飞,月摇,书素,阔山,同行,子知,居然,仇方,欺天,世溷,香瘢,然后,干忠,馘安,去仁,在罗,世孰,常怀,光铁,照铁,厌深,出深,烧若,若等,觉浅,岭成,边光,满乾,山度,山真,便欣,静少,荣利,远地,然山,然南,然朗,强行,善天,桥飞,水飞,河表,关路,波如,峦如,涛如,山岭,茂修,光天,烈士,安乐,夸父,培根,明星,神明,秋千,羽化,人才,青春,自来,最高,鲜美,慕荣,亮执,中石,如远,德唱,石固,里远,远结,山陂,路致,怀袖,依北,含意,齐心,同愿,音响,愿鸣,鸣东,东壁,东摇,晨怀,风怀,知柱,遥北,望北,柏路,广路,纨素,王子,照罗,罗床,君生,面安,出素,衢罗,妙入,声妙,先据,要路,杞梁,曲正,惜歌,泽多,驰情,贤莫,怀千,秋鸣,服罗,罗裳,亮晨,亮风,宿西,歇歌,甚时,强携,正徘,远具,阴风,射天,混世,拔剑,剑四,剑作,笑韩,才岂,机雄,瑁梁,骑竹,始展,后千,风忽,塞川,比云,世贵,深忽,拂行,樽清,愿常,可乐,非常,元二,月黑,儿好,好身,阳好,子已,时作,南欲,北空,常人,善保,夜东,北服,服南,常赐,杂风,远戍,怜王,路隅,路阻,行曲,舟斟,飞提,究安,手玉,然笑,盛气,照弹,英绿,馔玉,角宿,余意,风大,眉仍,波面,河饮,南宫,承主,番风,香屏,芳世,涉波,文彩,抑志,才知,生由,愿陈,同南,绣户,光过,深开,生怀,水知,时铁,信春,直深,泽天,刚上,柔外,柔时,柔刚"
    .split(",")
    .filter((s) => s && !s.includes("?"))
);
const WEAK_FIRST = new Set("我你他她它见何此彼其自从曰被把虽但及与或者各每某凡皆已未将曾来有既言殿为作遹厥故旧上生呼护".split(""));
const WEAK_SECOND = new Set("来去回事物者矣焉哉到就还又再皆都俱悉咸既夙步同师定上下外在我你他她它门窗台阁楼宫府馆军动".split(""));
const WEAK_ANY = new Set("到就还又走坐卧立凭但使令教得".split(""));
const TEXTY = new Set("命实告犹阶则斯男母妇妾胥役什戎疆聿祜女稷肥晦皇贞夬膏絜".split("")); // 经文叙述字，入名生硬
// 经典名强制保留（+100 分；仍在语料与白名单规则之内，只是不因低频被截断）
const FAMOUS = new Set("静姝,子衿,子佩,琼瑶,婉清,清扬,窈窕,望舒,扶摇,徽音,依依,兰芷,采薇,静好,芳华,芳菲,如雪,德音,呦呦,乔木,蒹葭,修远,江离,秋兰,信芳,灵均,怀瑾,握瑜,陆离,飞扬,心远,悠然,静嘉,令仪,攸宁,秉文,懿德,穆清,维夏,陶陶,椒聊,裳裳,思齐,大成,闻韶,振鹭,鹤鸣,凤凰,梧桐,卷阿,琴瑟,芃芃,麦芃,其琛,纯熙,骏惠,於铄,思柔,柔嘉,徽猷,缉熙,怙冒,闻天,声远,乔岳,维岳,崧高,维申,及辰,景行,如英,舜华,孟姜,洵美,邦媛,佩玉,琇莹,充耳,舍命,不瑕?无,金玉,山甫,懿铄,含章,直方,厚德,元亨,嘉会,继明,昭明,养正,经纶,崇德,迁善,介石,成蹊,一鸣,志洁,善始,善成,鸿鹄,桃李".split(",").filter((s) => s && !s.includes("?")));


  /* 蒙学三库与史记：白名单制（对仗/谚语残片无命名性，只留人审通过者） */
  var CORPUS_KEY = { "声律启蒙": "shenglv", "笠翁对韵": "liweng", "增广贤文": "zengguang", "史记": "shiji" };
  var BOOK_KEEP = {
    shenglv: "晨钟 晚霞 锦绣 玉振 绣虎 雕龙 澄明 澄碧 丹心 博雅 俊逸 飞跃 安闲 青鸾 白鹤 鹤鸾 玉笛 紫燕 上智 菊兰 馥兰 月朗 清朗 露珠 玉兔 龙凤 秋霜 莺蝶 龙渊 千言 怀仁 舒锦 霜菊 春波".split(" "),
    liweng: "明远 玉润 驰骏 天姿 天真 清晓 甘霖 晓燕 碧桃 雪梅 桃溪 溪月 琴鹤 玉成 晓春 春莺 茂林 德光 碧荷 成蹊".split(" "),
    zengguang: "积德 忠厚 知足 知常 安然 悦容 闻香 知止 心静 静心 三光 良方 学成 礼和 行善".split(" "),
    shiji: "善成 善始 一鸣 争光 拔山 必诚 云扬 燕安 知荣 鹄志".split(" ")
  };

/* ---------- 雅正/性别字集 ---------- */
const FEMALE = "婉婷媛姝窈窕瑶琼琳琅琪琦璇玑薇菁芸芳菲兰蕙芷若汀湄莎荷莉茜菡萱蕊倪妮娜娇姣婵娟嫦妙曼玲珑翠碧珠玉钗环燕莺鹃鸾蝶雪霜露霞虹晴暖曦晓桃杏梨菱萍苓莞苒绮绫罗纱锦绣纨素洁浅柔慈怜怡悦欣笑倩盼眉眸歌舞姿容彤丹黛香馨馥郁娴淑静";
const MALE = "刚强健毅勇武壮雄伟昂扬飞腾跃驰骏鹏鸿鹄龙霖雷震山岳峰峦磊石坚锐锋剑戟戈博渊深海江河湖波涛澜潮舟帆航远遥途路桥栋梁柱基乾坤宇寰辰宿旭昀昊旻晟煜炜烨焕炳照明亮朗旷瀚灏泽润滋生荣茂盛英俊杰才贤忠信仁义礼智文武斌彬弘毅致远明哲诚正修齐治安邦定国兴立业泽祖德绍继承先启后光翰墨砚铁钢鑫淼焱森垚";
const GOOD = "子清风云雨月明星辰光晖晨昕春晖华秋实山川岳峰岭溪泉澄澈净温润泽朴真思怀志意愿慕芷蕙洲卉好嘉淑仪静安然乐康宁懿睿渊雅儒诗书琴歌韵舞舒展望鹏鹄鹤鹿凤桐柏楠梓竹梅菊兰莲荷英秀茂荣欢悦欣喜惟知行言笑同如常悠然南山东海西窗北辰于飞振鹭闻天德音时行知远清明朗润依扶摇徽瑾瑜灵呦乔修峻曼琛莹琇元亨含章厚直方成蹊善世鸣";
const SET_F = new Set(FEMALE.split(""));
const SET_M = new Set(MALE.split(""));
const SET_G = new Set(GOOD.split(""));

/* ---------- 生成 ---------- */
// WENMAI_STAGE=目录 时：corpus 从 stage 读，names/works 写入 stage（统一管线用；缺省保持原行为）
const STAGE = process.env.WENMAI_STAGE || "";
const OUTDIR = STAGE || join(ROOT, "data");
const corpus = JSON.parse(readFileSync(STAGE ? join(STAGE, "corpus.json") : join(ROOT, "data", "corpus.json"), "utf8"));
const seenPoem = new Set();
const cand = new Map();
let lineCount = 0;

// ---- 作品稳定 ID 与证据：works[] 与名字取字坐标（wk/pos/contig）同源生成 ----
const works = [];
const workIdentities = new Map();
const fullKeyOf = (bookTitle, poemTitle) => bookTitle + "|" + poemTitle;

for (const book of corpus.books) {
  let wi = 0;
  for (const p of book.poems) {
    const key = t2s(p.title) + "|" + t2s(p.stanzas[0][0] || "").slice(0, 12);
    if (book.key === "chuci" && seenPoem.has(key)) continue;
    seenPoem.add(key);
    // 确定性作品 ID（tools/lib/workid.cjs 单一实现，测试共用）：书目+作品身份内容哈希——与书内顺序无关
    const firstLine = (p.stanzas[0] && p.stanzas[0][0]) || "";
    const fullLines = p.stanzas.flat();
    const wk = book.key + "-" + workIdLib.workId(book.key, p.title, p.author || p.cat || "", firstLine, fullLines).base;
    const identity = JSON.stringify([book.key,p.title,p.author || p.cat || "",fullLines]);
    if(workIdentities.has(wk)){if(workIdentities.get(wk)!==identity)throw Error("Work identity hash collision");continue;}
    workIdentities.set(wk,identity);
    const fullKey = fullKeyOf(book.title, p.title);
    const workEntry = {
      id: wk, book: book.title, bookKey: book.key, t: p.title, ts: t2s(p.title).replace(/\uE000/g, "乾"),
      a: p.author || p.cat || "", as: t2s(p.author || p.cat || "").replace(/\uE000/g, "乾"),
      lines: [], fullKey, hasFull: !!poemsAll[fullKey],
      lineHash: null, edition: book.key === "shiji" || ["zhuzi", "guwen", "hanwei", "tao", "lidai", "yuanqu"].includes(book.key) ? "维基文库·名句辑（冻结快照 data/raw，修订号未记录）" : "维基文库（原始页名与修订号未记录，按 data/raw 快照）",
    };
    works.push(workEntry);
    for (const stanza of p.stanzas) {
      for (const lineT of stanza) {
        if (/毛詩序|毛诗序|有其義而亡其辭|有其义而亡其辞/.test(lineT)) continue; // 序文/编者说明不入名
        lineCount++;
        const lineS = t2s(lineT.replace(/乾/g, "\uE000")).replace(/\uE000/g, "乾");
        workEntry.lines.push(lineT);
        (workEntry.linesS = workEntry.linesS || []).push(lineS); // 简体行：前端展示/高亮用（繁体证据行与简体展示分开）
        const segs = lineS.split(/[，。！？；、：\s]/).filter((s) => s.length >= 2 && s.length <= 12);
        let searchFrom = 0;
        for (const seg of segs) {
          const off = lineS.indexOf(seg, searchFrom);
          if (off >= 0) searchFrom = off + seg.length;
          const cpOff = off >= 0 ? [...lineS.slice(0, off)].length : 0;
          const chars = [...seg];
          for (let i = 0; i < chars.length - 1; i++) {
            const bothGood = (x, y) => (SET_G.has(x) || SET_F.has(x) || SET_M.has(x)) && (SET_G.has(y) || SET_F.has(y) || SET_M.has(y));
            const js = i + 3 < chars.length && chars.length <= 6 ? [i + 1, i + 2, i + 3] : [i + 1, i + 2];
            for (const j of js) {
              if (j >= chars.length) break;
              const a = chars[i], b = chars[j];
            if (!/[一-鿿]/.test(a) || !/[一-鿿]/.test(b)) continue;
              if (!whitelist.has(a) || !whitelist.has(b)) continue;
              if (FUNC.has(a) || FUNC.has(b) || NEG.has(a) || NEG.has(b)) continue;
              const name = a + b;
              if (a === b && !FAMOUS.has(name)) continue; // 叠字名只留经典
              if (TEXTY.has(a) || TEXTY.has(b)) continue;
              if (STOP_NAMES.has(name)) continue;
              if (WEAK_FIRST.has(a) || WEAK_SECOND.has(b) || WEAK_ANY.has(a) || WEAK_ANY.has(b)) continue;
              const goodA = SET_G.has(a) || SET_F.has(a) || SET_M.has(a);
              const goodB = SET_G.has(b) || SET_F.has(b) || SET_M.has(b);
              if (j > i + 1) { if (!bothGood(a, b)) continue; } else if (!goodA && !goodB) continue; // 隔字对须双雅；相邻对至少一字雅
              let e = cand.get(name);
              if (!e) {
                e = { n: name, b: book.title, t: p.title, ts: t2s(p.title).replace(/\uE000/g, "乾"), a: p.author || p.cat, as: t2s(p.author || p.cat).replace(/\uE000/g, "乾"), ls: lineS, occ: 0, srcs: new Set(), wk, pos: [cpOff + i, cpOff + j], contig: j === i + 1 };
                cand.set(name, e);
              }
              e.occ++;
              e.srcs.add(book.key + p.title);
            }
          }
        }
      }
    }
  }
}

// ---- 单字名（遍历 works：与主循环同源、同跳过、带 wk 坐标） ----
const singleOcc = new Map(); // char -> {occ, poems:Set, best}
for (const w of works) {
  if (w.bookKey === "chuci") continue; // 沿用历史行为：楚辞重复篇目不参与单字名
  for (const lineT of w.lines) {
    const lineS = t2s(lineT.replace(/乾/g, "\uE000")).replace(/\uE000/g, "乾");
    for (const seg of lineS.split(/[，。！？；、：\s]/)) {
      for (const c of seg) {
        if (!/[一-鿿]/.test(c) || !whitelist.has(c) || FUNC.has(c) || NEG.has(c) || TEXTY.has(c) || WEAK_ANY.has(c) || WEAK_FIRST.has(c) || WEAK_SECOND.has(c)) continue;
        if (!SET_G.has(c) && !SET_F.has(c) && !SET_M.has(c)) continue; // 单字名要求字本身强雅正
        let e = singleOcc.get(c);
        if (!e) { e = { occ: 0, poems: new Set(), best: null }; singleOcc.set(c, e); }
        e.occ++;
        e.poems.add(w.bookKey + w.t);
        if (!e.best) e.best = { b: w.book, t: w.t, a: w.a, ls: lineS, wk: w.id, pos: [(function(){ const u = lineS.indexOf(c); return u >= 0 ? [...lineS.slice(0, u)].length : -1; })()], contig: true };
      }
    }
  }
}

const list = [];
for (const e of cand.values()) {
  const f = [...e.n].some((c) => SET_F.has(c));
  const m = [...e.n].some((c) => SET_M.has(c));
  const g = f && !m ? 1 : m && !f ? 2 : 0;
  const lf = f, lm = m;
  const goodCount = [...e.n].filter((c) => SET_G.has(c) || SET_F.has(c) || SET_M.has(c)).length;
  const sc =
    (FAMOUS.has(e.n) ? 100 : 0) +
    goodCount * 2 + (g ? 1 : 0) + (common.has(e.n[0]) ? 1 : 0) + (common.has(e.n[1]) ? 1 : 0) +
    Math.min(e.occ, 3) + Math.min(e.srcs.size, 4);
  list.push({ n: e.n, g, lf, lm, b: e.b, t: e.t, ts: e.ts, a: e.a, as: e.as, ls: e.ls, sc, wk: e.wk, pos: e.pos, contig: e.contig });
}
for (const [c, e] of singleOcc) {
  if (e.poems.size < 2) continue;
  const f = SET_F.has(c), m = SET_M.has(c);
  list.push({ n: c, g: f && !m ? 1 : m && !f ? 2 : 0, b: e.best.b, t: e.best.t, ts: t2s(e.best.t).replace(/\uE000/g, "乾"), a: e.best.a, as: t2s(e.best.a).replace(/\uE000/g, "乾"), ls: e.best.ls, sc: 10 + Math.min(e.poems.size, 8), wk: e.best.wk, pos: e.best.pos, contig: e.best.contig });
}
list.sort((x, y) => y.sc - x.sc);
var keptList = list.filter(function (e) {
  var k = BOOK_KEEP[corpus.books.find(function (b) { return b.title === e.b; }) && corpus.books.find(function (b) { return b.title === e.b; }).key] || CORPUS_KEY[e.b];
  return !k || k.indexOf(e.n) >= 0;
});
var kept2 = keptList.filter(function (e) { return e.sc >= 7; });
const kept = kept2.slice(0, 9800);

const out = {
  meta: {
    source: "诗经311篇·楚辞32篇·唐诗三百首320首（维基文库，公有领域古籍）",
    rules: "相邻字对与隔一字对；通用规范汉字表+现代常用字白名单；虚词/负义/词组/弱位排除；至少一字雅正；雅正度×常用度×跨语料出现度评分",
    boundaries: "一级字表无文本，白名单为近似方案；未做谐音/方言检查；性别标签为字面启发式",
    generatedAt: "2026-10-14",
  },
  names: kept,
};
writeFileSync(join(OUTDIR, "names.json"), JSON.stringify(out), "utf8");
console.log(`语料行 ${lineCount} | 唯一候选 ${cand.size} | 入库 ${kept.length}`);
console.log(`names.json ${(statSync(join(OUTDIR, "names.json")).size / 1024).toFixed(0)} KB`);

// ---- works.json：作品稳定 ID + 冻结证据（行哈希、来源状态、全文关联） ----
// IDs include the complete frozen work identity before any names are generated.
for (const w of works) w.lineHash = crypto.createHash("sha256").update(w.lines.join("\n"), "utf8").digest("hex").slice(0, 16);
const withName = new Set(kept.map((e) => e.wk));
const worksOut = {
  meta: {
    version: "3.0.1-rc.2", date: "2026-10-16",
    note: "work_id = 书key + 书目/题名/作者/全部冻结行的确定性哈希；重排或插入其他作品不改变ID。lines为该作品本站已收录行，名句辑保持片段边界；旧同题全文必须逐行核验才能展开。",
    editionNote: "全部底本=维基文库冻结快照（data/raw 207 份）；原始修订号未记录，如实标未知，不伪造",
  },
  works: works.map((w) => ({ ...w, nameCount: withName.has(w.id) ? kept.filter((e) => e.wk === w.id).length : 0 })),
};
writeFileSync(join(OUTDIR, "works.json"), JSON.stringify(worksOut), "utf8");
console.log(`works.json ${works.length} 作品 | ${(statSync(join(OUTDIR, "works.json")).size / 1024).toFixed(0)} KB | 有名作品 ${withName.size}`);
