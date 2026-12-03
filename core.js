/* 文脉起名 core.js —— 前端与 Node 测试共用的纯函数模块（v3.0.1-rc.2）
 * 浏览器：以 script 标签载入 core.js（带版本参数）→ window.WenmaiCore
 * Node：const Core = require("./core.js")（测试调用真实实现，不写镜像）
 * 无 DOM、无 IO、无网络。 */
(function (g) {
  "use strict";

  /* ---------- 常量 ---------- */
  var WX_SHENG = { "金": "水", "水": "木", "木": "火", "火": "土", "土": "金" }; // A生B
  var WX_KE = { "金": "木", "木": "土", "土": "水", "水": "火", "火": "金" }; // A克B
  var GAN = "甲乙丙丁戊己庚辛壬癸";
  var GAN_WX = ["木", "木", "火", "火", "土", "土", "金", "金", "水", "水"];
  var COMPOUND_SURNAMES = ["欧阳", "司马", "上官", "诸葛", "东方", "独孤", "南宫", "万俟", "闻人", "夏侯", "令狐", "尉迟", "长孙", "慕容", "宇文", "司徒", "鲜于", "闾丘", "亓官", "司寇", "巫马", "公西", "颛孙", "公良", "漆雕", "乐正", "宰父", "谷梁", "拓跋", "夹谷", "轩辕", "段干", "百里", "呼延", "贺兰", "皇甫", "羊舌", "微生", "南门", "西门", "东门", "左丘", "东郭", "第五"];

  // 当前评分口径唯一来源（页面展示与规则说明共用，禁再出现 90/60/30、相生+5 旧口径）
  var SCORE_RULE_NOTE = "逐字九级（扶抑）：补最弱相宜行92 · 相宜84 · 生相宜行76 · 中性65 · 生相滞行55 · 相滞42 · 相滞且克日主32；两字相生+4；六视角模式：本星90 · 与本星相生70 · 无关50；未归类字50。传统子平扶抑法之简化实现（未做调候与格局），属文化参考，非吉凶定论。";

  /* ---------- 生辰输入校验（computeBazi 入口） ---------- */
  // 返回 {ok:true, date, h, m, mode} 或 {ok:false, msg}。空值保持未知/报错，绝不静默填 12:00。
  function validGregorian(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!m) return false;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1) return false;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return false; // 2026-02-30 等不存在日期
    return true;
  }
  function resolveBirthInput(spec) {
    if (!spec || !spec.mode) return { ok: false, msg: "请先选择生辰笺模式" };
    if (!spec.date || !validGregorian(spec.date)) return { ok: false, msg: "请填写真实存在的公历出生日期（格式 yyyy-mm-dd）" };
    if (spec.mode === "exact") {
      if (!spec.time || !/^\d{1,2}:\d{2}$/.test(spec.time)) return { ok: false, msg: "精确模式需填写出生时间（时:分），留空将无法排盘——不默认按 12:00" };
      var tp = spec.time.split(":");
      var h = parseInt(tp[0], 10), m = parseInt(tp[1], 10);
      if (h > 23 || m > 59) return { ok: false, msg: "出生时间超出范围（0-23 时）" };
      return { ok: true, date: spec.date, h: h, m: m, mode: "exact" };
    }
    if (spec.mode === "shichen") {
      var sc = parseInt(spec.shichen, 10);
      if (!(sc >= 0 && sc < 12)) return { ok: false, msg: "请选择时辰（十二时辰）" };
      return { ok: true, date: spec.date, h: SHICHEN_H[sc], m: 0, mode: "shichen" };
    }
    if (spec.mode === "none") return { ok: true, date: spec.date, h: 12, m: 0, mode: "none" }; // 时辰未知：三柱，不伪装分钟
    return { ok: false, msg: "未知的生辰笺模式" };
  }
  var SHICHEN_H = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

  /* ---------- 经度修正（地方平太阳时近似） ---------- */
  // lng 为 null（未核实城市）→ 不修正并明示；均时差未计始终可见。
  function solarOffsetMin(lng) {
    if (lng === null || lng === undefined || typeof lng !== "number" || isNaN(lng)) {
      return { offset: 0, note: "该市经度未核实，未做经度修正（按东经120°标准时）" };
    }
    return { offset: (lng - 120) * 4, note: "东经" + lng.toFixed(1) + "°" };
  }

  /* ---------- 排盘派生（纯算术） ---------- */
  // pillars: ["甲子","丙寅","辛酉"(,"乙未")]；hasHour: 是否含时柱
  function deriveBaziMeta(wxc, pillars, hasHour) {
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
    var weakXi = xi.slice().sort(function (a, b) { return wxc[a] - wxc[b]; })[0];
    return { dm: dm, strong: strong, xi: xi, ji: ji, weakXi: weakXi, shengWo: shengWo, keWo: keWo, woSheng: woSheng, woKe: woKe, noHour: !hasHour };
  }

  /* ---------- 评分（列表/详情/报告/分享/测名共用同一实现） ---------- */
  // wxOf: 函数 char→五行|null；bz: deriveBaziMeta 结果；dirTarget: 视角目标五行或 null（综合）
  function nameScoreCalc(name, wxOf, bz, dirTarget) {
    var target = dirTarget || null;
    var targetIsXi = target ? bz.xi.indexOf(target) >= 0 : false;
    var targetIsJi = target ? bz.ji.indexOf(target) >= 0 : false;
    var per = [], sum = 0;
    for (var i = 0; i < name.length; i++) {
      var wx = wxOf(name[i]);
      if (!wx) { per.push({ c: name[i], wx: null, s: 50, why: "未归类" }); sum += 50; continue; }
      var gr;
      if (!target) gr = charGradeCalc(wx, bz);
      else if (wx === target) gr = [90, "本星"];
      else if (WX_SHENG[target] === wx || WX_SHENG[wx] === target) gr = [70, "与本星相生"];
      else gr = [50, "无关"];
      per.push({ c: name[i], wx: wx, s: gr[0], why: gr[1] });
      sum += gr[0];
    }
    var score = Math.round(sum / name.length);
    var notes = [];
    if (name.length === 2) {
      var a = wxOf(name[0]), b = wxOf(name[1]);
      if (a && b && (WX_SHENG[a] === b || WX_SHENG[b] === a)) { score = Math.min(100, score + 4); notes.push("两字相生 +4"); }
    }
    var tag;
    if (target) tag = targetIsXi ? "本星为相宜之行" : targetIsJi ? "本星为相滞之行（如实降序提示）" : "本星为中性之行";
    else tag = bz.strong ? "扶抑：气偏强，泄而化之" : "扶抑：气偏弱，扶而助之";
    return { score: score, per: per, notes: notes, tag: tag, ruleNote: SCORE_RULE_NOTE };
  }
  function charGradeCalc(wx, bz) {
    if (bz.weakXi && wx === bz.weakXi) return [92, "补最弱相宜行"];
    if (bz.xi.indexOf(wx) >= 0) return [84, "相宜"];
    for (var i = 0; i < bz.xi.length; i++) if (WX_SHENG[wx] === bz.xi[i]) return [76, "生相宜之行"];
    if (bz.ji.indexOf(wx) >= 0) return [WX_KE[wx] === bz.dm ? 32 : 42, WX_KE[wx] === bz.dm ? "相滞·克日主" : "相滞"];
    for (i = 0; i < bz.ji.length; i++) if (WX_SHENG[wx] === bz.ji[i]) return [55, "生相滞之行"];
    return [65, "中性"];
  }

  /* ---------- 谐音自查（全读音组合；未穷尽不称 ok） ---------- */
  // pyOf: char→[读音] 或 null（缺）；badSet: 不雅词集合；full: 全名字符串；overrides: {字: 读音}（姓氏读音选择）
  // 规则：主读音组合必查（命中即 bad，不得因溢出丢弃）；多音组合≤上限则穷尽；未穷尽时返回 partial，不称 ok。
  function checkHomophoneCalc(full, pyOf, badSet, overrides) {
    var MAX_COMBOS = 64;
    var syl = [], unknown = [], multi = [];
    var chars = [...full];
    for (var i = 0; i < chars.length; i++) {
      var selected = overrides && overrides.positions && overrides.positions[i];
      var r = selected && /^[a-zvü]+$/.test(selected) ? [selected] : pyOf(chars[i]);
      if (!r || !r.length) { unknown.push(chars[i]); syl.push(null); continue; }
      if (!selected && overrides && overrides[chars[i]]) {
        var ov = overrides[chars[i]];
        var filtered = r.indexOf(ov) >= 0 ? [ov] : r; // 覆盖值须是其读音之一，否则忽略
        syl.push(filtered);
        if (filtered.length > 1) multi.push(chars[i] + "(" + filtered.join("/") + ")");
        continue;
      }
      syl.push(r);
      if (r.length > 1) multi.push(chars[i] + "(" + r.join("/") + ")");
    }
    if (unknown.length) return { level: "?", note: "「" + unknown.join("") + "」不在拼音表中，无法完整自查连读" };
    var has = function (w) { return badSet.has ? badSet.has(w) : badSet.indexOf(w) >= 0; };
    var probe = function (arr) {
      var found = [];
      for (var len = 2; len <= 3; len++) {
        for (var s = 0; s + len <= arr.length; s++) {
          var w = arr.slice(s, s + len).join("");
          if (has(w)) found.push(w);
        }
      }
      return found;
    };
    // ① 主读音组合必查（命中即 bad，绝不因后续溢出丢失）
    var mainHits = probe(syl.map(function (r) { return r[0]; }));
    if (mainHits.length) return { level: "bad", hits: [...new Set(mainHits)] };
    // ② 多音组合数
    var combos = 1;
    for (i = 0; i < syl.length; i++) combos *= syl[i].length;
    if (combos <= 1) return { level: "ok", note: "未命中常见不雅谐音（词库有限，方言与冷僻谐音请自行连读核查）" };
    if (combos <= MAX_COMBOS) {
      var hits = [], idx = syl.map(function () { return 0; }), iter = 0;
      while (true) {
        var f2 = probe(syl.map(function (r, k) { return r[idx[k]]; }));
        if (f2.length) hits = hits.concat(f2);
        var p = syl.length - 1;
        while (p >= 0) { idx[p]++; if (idx[p] < syl[p].length) break; idx[p] = 0; p--; }
        if (p < 0) break;
        if (++iter > 4096) break;
      }
      if (hits.length) return { level: "bad", hits: [...new Set(hits)] };
      return { level: "ok", note: "未命中常见不雅谐音（已穷尽 " + combos + " 种读音组合；词库有限，方言与冷僻谐音请自行连读核查）" + (multi.length ? "；多音字：" + multi.join("、") : "") };
    }
    // ③ 未穷尽：不称 ok
    return { level: "partial", note: "多音组合 " + combos + " 种超出穷尽上限，仅完成主读音自查（未命中），其余读音未能穷尽——不能视为完全通过" + (multi.length ? "；多音字：" + multi.join("、") : "") };
  }

  /* ---------- 报告多样性选取（定字豁免） ---------- */
  // entries: 已按优先级排序的候选；opts: {ding, dingpos, max:30, singleMax:5, posMax:2, anyMax:3}
  // 定字从 首位/末位/全局重复上限中豁免——用户硬条件不被自身多样性策略排斥；多样性只优化其余字。
  // 计数只在整条候选通过全部检查后一次性提交——被拒绝的候选不占用任何额度。
  function pickReportDiversity(entries, opts) {
    opts = opts || {};
    var max = opts.max || 30, singleMax = opts.singleMax || 5, posMax = opts.posMax || 2, anyMax = opts.anyMax || 3;
    var ding = opts.ding || "";
    var picked = [], firstCount = {}, lastCount = {}, anyCount = {}, singleCount = 0;
    var rejectedBy = { pos: 0, any: 0, single: 0 };
    for (var e = 0; e < entries.length; e++) {
      var item = entries[e];
      if (picked.length >= max) break;
      var nm = item.n;
      var f = nm[0], l = nm[nm.length - 1];
      var isDingFirst = nm.length > 1 && ding && f === ding && opts.dingpos !== "last";
      var isDingLast = nm.length > 1 && ding && l === ding && opts.dingpos !== "first";
      if (nm.length === 1 && ding && nm === ding) { picked.push(item); continue; } // 定字单字名直入
      if (nm.length === 1) {
        if (singleCount >= singleMax) { rejectedBy.single++; continue; }
        singleCount++; // 单字名无其他计数，直接提交
        picked.push(item);
        continue;
      }
      // 先做全部检查（不提交计数）
      if (!isDingFirst && (firstCount[f] || 0) >= posMax || !isDingLast && (lastCount[l] || 0) >= posMax) { rejectedBy.pos++; continue; }
      var blocked = false;
      for (var ci = 0; ci < nm.length; ci++) {
        var c = nm[ci];
        if (ding && c === ding) continue; // 定字豁免全局上限
        if ((anyCount[c] || 0) >= anyMax) { blocked = true; break; }
      }
      if (blocked) { rejectedBy.any++; continue; }
      // 通过全部检查，一次性提交所有计数
      if (!isDingFirst) firstCount[f] = (firstCount[f] || 0) + 1;
      if (!isDingLast) lastCount[l] = (lastCount[l] || 0) + 1;
      for (ci = 0; ci < nm.length; ci++) anyCount[nm[ci]] = (anyCount[nm[ci]] || 0) + 1;
      picked.push(item);
    }
    return { picked: picked, rejectedBy: rejectedBy };
  }

  /* ---------- 复姓拆分 ---------- */
  function splitFullName(input) {
    var s = (input || "").trim();
    for (var i = 0; i < COMPOUND_SURNAMES.length; i++) {
      if (s.startsWith(COMPOUND_SURNAMES[i]) && s.length > COMPOUND_SURNAMES[i].length) {
        return { surname: COMPOUND_SURNAMES[i], given: s.slice(COMPOUND_SURNAMES[i].length), compound: true, guess: true };
      }
    }
    return { surname: s.slice(0, 1), given: s.slice(1), compound: false, guess: false };
  }

  // A reviewed name is bound to its precise work and quote, never just its text.
  function bindCuratedEntriesCalc(data, works, curated, culture) {
    var errors = [], entries = [];
    if (!data || !Array.isArray(data.names) || !works || !Array.isArray(works.works) || !curated || !Array.isArray(curated.entries) || !curated.entries.length) return { entries: [], errors: ["精选或作品数据缺失"] };
    var originals = new Map(data.names.map(function (e) { return [e.n, e]; }));
    var index = new Map(works.works.map(function (w) { return [w.id, w]; }));
    var seen = new Set();
    var canonical = null;
    if (culture) {
      var refs = curated.entries.map(function(c) {var base=originals.get(c.n),w=index.get(c.wk);return Object.assign({},base,{wk:c.wk,b:c.book,t:c.title,ls:c.quoteS,cultureQuoteId:c.cultureQuoteId,pos:c.posInQuote,contig:c.contig});});
      var bound=bindCultureEntriesCalc({names:refs},works,culture);
      if(bound.errors.length)return {entries:[],errors:bound.errors};
      canonical=new Map(bound.entries.map(function(e){return [e.n,e];}));
    }
    curated.entries.forEach(function (c) {
      var w = index.get(c.wk), base = originals.get(c.n);
      var line = w && Array.isArray(w.lines) ? w.lines.indexOf(c.quote) : -1;
      var pos = c.posInQuote, chars = [...(c.quoteS || "")];
      if (!base || !w || seen.has(c.n) || w.book !== c.book || w.t !== c.title || line < 0 || !w.linesS || w.linesS[line] !== c.quoteS || !Array.isArray(pos) || pos.map(function (i) { return chars[i]; }).join("") !== c.n || !c.displayNote) {
        errors.push("精选出处绑定无效：" + (c.n || "未知条目")); return;
      }
      var accepted=canonical&&canonical.get(c.n);
      if(canonical&&(!accepted||accepted.culture.suitability!=='suitable'||JSON.stringify(c.culture)!==JSON.stringify(accepted.culture)||c.displayNote!==accepted.reviewNote)){errors.push('精选释读不一致：'+c.n);return;}
      seen.add(c.n);
      entries.push(Object.assign({}, base, { wk: c.wk, b: c.book, t: c.title, ts: c.ts || w.ts, a: c.author || w.a, as: c.author || w.displayAuthor || w.as || w.a, l: c.quote, ls: c.quoteS, pos: pos.slice(), contig: c.contig, reviewed: true, curated: true, reviewNote: c.displayNote, culture: c.culture || null }));
    });
    return { entries: errors.length ? [] : entries, errors: errors };
  }

  function bindCultureEntriesCalc(data,works,culture) {
    if(!data||!Array.isArray(data.names)||!works||!Array.isArray(works.works)||!culture||!Array.isArray(culture.quotes))return {entries:[],errors:['文化释读或作品数据缺失']};
    var wm=new Map(works.works.map(function(w){return [w.id,w];})),qm=new Map(culture.quotes.map(function(q){return [q.id,q];})),out=[],errors=[],seen=new Set();
    if(wm.size!==works.works.length||qm.size!==culture.quotes.length)return {entries:[],errors:['文化出处身份重复']};
    data.names.forEach(function(e){
      var q=qm.get(e.cultureQuoteId),w=wm.get(e.wk),i=q&&w?w.lines.indexOf(q.sourceOriginal):-1;
      var n=q&&Array.isArray(q.names)&&q.names.find(function(n){return n.n===e.n;}),p=q&&Array.isArray(q.sourcePositions)&&q.sourcePositions.find(function(p){return p.n===e.n;});
      if(seen.has(e.n)||!q||typeof q.meaning!=='string'||q.meaning.length<15||typeof q.context!=='string'||q.context.length<10||q.wk!==e.wk||q.quote!==e.ls||i<0||!w.linesS||w.linesS[i]!==q.quote||!n||!p||!Array.isArray(p.pos)||p.pos.length!==[...e.n].length||p.pos.some(function(v,i){return !Number.isInteger(v)||v<0||(i>0&&v<=p.pos[i-1]);})||JSON.stringify(p.pos)!==JSON.stringify(e.pos)||p.contig!==e.contig||p.pos.map(function(i){return [...q.quote][i];}).join('')!==e.n||!['suitable','conditional','avoid'].includes(n.suitability)||['words','rationale','reason'].some(function(k){return typeof n[k]!=='string'||n[k].length<10;})) {errors.push('文化出处绑定无效：'+e.n);return;}
      seen.add(e.n);
      out.push(Object.assign({},e,{l:q.sourceOriginal,ts:q.displayTitle||w.displayTitle||w.ts,as:q.displayAuthor||w.displayAuthor||w.as,reviewed:true,curated:false,reviewNote:n.rationale,suitability:n.suitability,culture:{meaning:q.meaning,context:q.context,words:n.words,rationale:n.rationale,wish:n.suitability==='avoid'?'':n.wish,suitability:n.suitability,reason:n.reason,pronunciation:n.pronunciation,risks:q.risks}}));
    });
    return {entries:errors.length?[]:out,errors:errors};
  }
  function sourceHighlightPartsCalc(text,positions){
    var cp=[...(text||'')],set=new Set(positions||[]);
    return cp.map(function(c,i){return {text:c,selected:set.has(i)};});
  }
  function resolveSavedCultureCalc(data,works,culture,saved){
    if(!saved||!culture||!Array.isArray(culture.quotes))return null;
    var q=culture.quotes.find(function(q){return q.wk===saved.wk&&q.sourceOriginal===saved.l&&q.names.some(function(n){return n.n===saved.n;});});
    if(!q)return null;
    var n=data.names.find(function(n){return n.n===saved.n;}),p=q.sourcePositions.find(function(p){return p.n===saved.n;});
    if(!n||!p)return null;
    var w=works.works.find(function(w){return w.id===q.wk;});if(!w)return null;
    return bindCultureEntriesCalc({names:[Object.assign({},n,{wk:q.wk,b:w.book,t:w.t,ts:w.ts,a:w.a,as:w.as,ls:q.quote,cultureQuoteId:q.id,pos:p.pos,contig:p.contig})]},works,culture).entries[0]||null;
  }
  function shortlistKeyCalc(x) { return JSON.stringify([x.surname, x.n, x.wk, x.l]); }
  function normalizeShortlistCalc(items) {
    var out = [], seen = new Set();
    if (!Array.isArray(items)) return out;
    items.forEach(function (x) {
      if (!x || typeof x.surname !== "string" || !/^[\u3400-\u9fff]{1,2}$/.test(x.surname) || typeof x.n !== "string" || !/^[\u3400-\u9fff]{1,2}$/.test(x.n) || typeof x.wk !== "string" || !x.wk || x.wk.length > 150 || typeof x.l !== "string" || !x.l || x.l.length > 20000) return;
      var clean = {surname:x.surname, n:x.n, wk:x.wk, l:x.l}, key = shortlistKeyCalc(clean);
      if (out.length < 10 && !seen.has(key)) { seen.add(key); out.push(clean); }
    });
    return out;
  }
  var API = {
    WX_SHENG: WX_SHENG, WX_KE: WX_KE, GAN: GAN, GAN_WX: GAN_WX,
    COMPOUND_SURNAMES: COMPOUND_SURNAMES, SCORE_RULE_NOTE: SCORE_RULE_NOTE,
    resolveBirthInput: resolveBirthInput, solarOffsetMin: solarOffsetMin,
    deriveBaziMeta: deriveBaziMeta, nameScoreCalc: nameScoreCalc, charGradeCalc: charGradeCalc,
    checkHomophoneCalc: checkHomophoneCalc, pickReportDiversity: pickReportDiversity,
    splitFullName: splitFullName,
    bindCuratedEntriesCalc: bindCuratedEntriesCalc,
    bindCultureEntriesCalc: bindCultureEntriesCalc, sourceHighlightPartsCalc: sourceHighlightPartsCalc, resolveSavedCultureCalc: resolveSavedCultureCalc,
    shortlistKeyCalc: shortlistKeyCalc, normalizeShortlistCalc: normalizeShortlistCalc,
  };
  g.WenmaiCore = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
