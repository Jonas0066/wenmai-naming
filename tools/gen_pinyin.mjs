// 生成 data/pinyin.json：名字用字 ∪ 百家姓 ∪ 现代常用字 的读音表（含多音字）
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { pinyin } = require("pinyin-pro");
const OpenCC = require("opencc-js");
const t2s = OpenCC.Converter({ from: "t", to: "cn" });

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BAIJIA = t2s("趙錢孫李周吳鄭王馮陳褚衛蔣沈韓楊朱秦尤許何呂施張孔曹嚴華金魏陶姜戚謝鄒喻柏水竇章雲蘇潘葛奚範彭郎魯韋昌馬苗鳳花方俞任袁柳酆鮑史唐費廉岑薛雷賀倪湯滕殷羅畢安常樂於時傅皮卞齊康伍餘元卜顧孟平黃和穆蕭尹姚邵湛汪祁毛禹狄米貝明臧計伏成戴談宋茅龐熊紀舒屈項祝董梁杜阮藍閔席季麻強賈路婁危江童顏郭梅盛林刁鍾徐邱駱高夏蔡田樊胡凌霍虞萬支柯昝管盧莫經房裘繆幹解應宗丁宣賁鄧鬱單杭洪包諸左石崔吉鈕龔程嵇邢滑裴陸榮翁荀羊於惠甄曲家封芮羿儲靳汲邴糜松井段富巫烏焦巴弓牧隗山谷車侯宓蓬全郗班仰秋仲伊宮寧仇欒暴甘鈄厲戎祖武符劉景詹束龍葉幸司韶郜黎薊薄印宿白懷蒲邰從鄂索咸籍賴卓藺屠蒙池喬陰鬱胥能蒼雙聞莘黨翟譚貢勞逄姬申扶堵冉宰酈雍卻璩桑桂濮牛壽通邊扈燕冀郟浦尚農溫別莊晏柴瞿閻充慕連茹習宦艾魚容向古易慎戈廖庾終暨居衡步都耿滿弘匡國文寇廣祿闕東殳沃利蔚越夔隆師鞏厙聶晁勾敖融冷訾辛闞那簡饒空曾毋沙乜養鞠須豐巢關蒯相查後荊紅游竺權逯蓋益桓公");

const chars = new Set();
const STAGE = process.env.WENMAI_STAGE || "";
const OUTDIR = STAGE || join(ROOT, "data");
const names = JSON.parse(readFileSync(join(OUTDIR, "names.json"), "utf8"));
for (const e of names.names) { chars.add(e.n[0]); chars.add(e.n[1]); }
for (const ch of BAIJIA) chars.add(ch);
for (const ch of "区单仇解曾乐查翟") chars.add(ch);
for (const surname of require("../core.js").COMPOUND_SURNAMES) for (const ch of surname) chars.add(ch);
const commonData = JSON.parse(readFileSync(join(ROOT, "vendor-data", "common-characters.json"), "utf8"));
for (const ch of commonData.chars) chars.add(ch);

// 手工补录：pinyin-pro 词库未收的用字读音（现代汉语词典通行音，公开可查证）
const MANUAL_PINYIN = {
  蹊:["xi","qi"], 韵:["yun"], 杏:["xing"], 芸:["yun"], 婷:["ting"], 鹏:["peng"], 湄:["mei"], 溷:["hun"], 恁:["nen","nin"], 淡:["dan"], 娉:["ping"], 陌:["mo"], 蔷:["qiang"], 棠:["tang"], 兔:["tu"], 筝:["zheng"], 衫:["shan"], 乳:["ru"], 桡:["rao"], 扇:["shan"], 暑:["shu"], 彬:["bin"], 梳:["shu"], 街:["jie"], 睡:["shui"], 帕:["pa"], 题:["ti"], 骢:["cong"], 瘢:["ban"], 骞:["qian"], 雕:["diao"], 笛:["di"], 枭:["xiao"], 圜:["yuan","huan"], 脂:["zhi"], 乍:["zha"], 腻:["ni"], 洒:["sa"], 缺:["que"], 笳:["jia"], 绡:["xiao"], 软:["ruan"], 霎:["sha"], 菽:["shu"], 遽:["ju"], 萋:["qi"], 欺:["qi"], 鲈:["lu"], 踏:["ta"], 罕:["han"], 喟:["kui"], 侃:["kan"], 訚:["yin"], 勃:["bo"], 雩:["yu"], 慝:["te"], 希:["xi"], 璇:["xuan"], 馥:["fu"],
};

const out = {};
const manualUsed = [];
let multi = 0;
for (const ch of chars) {
  if (!/[\u4e00-\u9fff]/.test(ch)) continue;
  const arr = pinyin(ch, { toneType: "none", type: "array", multiple: true });
  const uniq = [...new Set(arr.map((x) => x.replace(/[üv]/g, (m) => (m === "ü" ? "v" : "v"))))];
  if (!uniq.length) {
    if (MANUAL_PINYIN[ch]) { out[ch] = MANUAL_PINYIN[ch]; manualUsed.push(ch); }
    continue;
  }
  out[ch] = uniq;
  if (uniq.length > 1) multi++;
}
writeFileSync(join(OUTDIR, "pinyin.json"), JSON.stringify(out), "utf8");
const missCh = [...chars].filter((ch) => /[一-鿿]/.test(ch) && !out[ch]);
if (missCh.length) { console.error("!! 仍有缺音字:", missCh.join("")); process.exit(1); }
console.log(`拼音表 ${Object.keys(out).length} 字（多音 ${multi}，手工补录 ${manualUsed.length}） | ${(statSync(join(OUTDIR, "pinyin.json")).size / 1024).toFixed(0)}KB`);
