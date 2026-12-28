import { regularFinal } from './regular-final-2027.mjs';
// 정시 환산점 계산 — 화면과 분리된 순수 함수. 로컬 LLM·화면·시험이 같은 함수를 부른다.
// 입력: unit(대학 자료 JSON, docs/unit-schema.md), student(src/engine/student.mjs 형식), dataset({bv, mx})
// 출력: { status:'ok'|'unsupported', conv, notes[], warns[], reasons[] }
// 숫자는 이 함수만 만든다. 해석 못 하는 자료는 숫자를 지어내지 않고 status='unsupported' 로 돌려준다.

const norm = s => String(s || '').replace(/\s|·|ㆍ/g, '').replace(/Ⅰ/g, 'I').replace(/Ⅱ/g, 'II');
const isSci = s => /물리|화학|생명|지구/.test(s || '');
const isII = s => /II$|Ⅱ$/.test(String(s || '').trim());
const r9 = v => Math.round(v * 1e9) / 1e9;
const gradeNorm = g => (g ? (9 - g) / 8 : 0);
const tblMax = a => { const v = (a || []).filter(x => x != null); return v.length ? Math.max(...v) : null; };

export function parseArea(a) {
  a = String(a || '국수영탐');
  const m = a.match(/(.*?)\s*중\s*택\s*(\d)/);
  const ch = x => x.match(/[국수영탐]/g) || [];
  if (!m) return { fixed: ch(a), pool: [], n: 0 };
  const L = m[1];
  if (L.includes('+')) { const [f, pl] = L.split('+'); return { fixed: ch(f), pool: ch(pl), n: +m[2] }; }
  return { fixed: [], pool: ch(L), n: +m[2] };
}

// 변환표준점수 표에서 값 찾기(표에 없는 백분위는 이웃 두 값 사이 보간)
export function bvLookup(b, pct, sci) {
  const t = b.tbl, col = b.kind === '분리' && sci ? 1 : 0;
  const ks = Object.keys(t).map(Number).sort((x, y) => x - y);
  const g = k => { const r = t[k]; return r[col] != null ? r[col] : r[0]; };
  if (t[pct]) return { v: g(pct), interp: false };
  let lo = null, hi = null;
  for (const k of ks) { if (k < pct) lo = k; if (k > pct && hi == null) hi = k; }
  if (lo == null || hi == null) return { v: null };
  return { v: g(lo) + (g(hi) - g(lo)) * (pct - lo) / (hi - lo), interp: true };
}
function bvOf(b, t) {
  if (!b.ss) return bvLookup(b, t.p, isSci(t.sub));
  const m = b.ss[norm(t.sub)]; if (!m || t.s == null) return { v: null };
  const ks = Object.keys(m).map(Number).filter(k => k <= t.s);
  return { v: m[ks.length ? Math.max(...ks) : Math.min(...Object.keys(m).map(Number))] };
}
const bvTop = (b, sub) => b.ss ? Math.max(...Object.values(b.ss).flatMap(m => Object.values(m))) : bvLookup(b, 100, isSci(sub)).v;

// 가산 규칙(자료에 구조로 저장됨)을 학생에 맞게 풀기: 수학 가산율, 탐구 과목별 가산율
function resolveBonus(rules, stu) {
  const out = { mb: 0, tb: [0, 0] };
  if (!rules) return out;
  const key = /미적/.test(stu.ma.sel || '') ? '미적분' : /기하/.test(stu.ma.sel || '') ? '기하' : '확률과통계';
  out.mb = (rules.math && rules.math[key]) || 0;
  const subs = [stu.t1.sub, stu.t2.sub];
  subs.forEach((sb, i) => {
    const grp = isSci(sb) ? rules.sci : rules.soc; if (!grp) return;
    if (grp.need2 && !subs.every(x => x && (isSci(x) === isSci(sb)))) return;
    out.tb[i] = isII(sb) ? (grp.II || 0) : (grp.I || 0);
  });
  return out;
}

import { regularBatch } from './regular-batch-2027.mjs';
import { regularNext } from './regular-next-2027.mjs';
import { regularDecember } from './regular-december-2027.mjs';
import { regularCampus } from './regular-campus-2027.mjs';
import { regularFollow } from './regular-follow-2027.mjs';
import { SPECIAL } from './univ-special.mjs';
// 정시 수능최저학력기준: {areas, count, sumMax, must, tam:'avg'|'avgFloor'|'top1', hiMax, label}. 충족이면 null, 아니면 점수를 내지 않는 사유.
export function minReason(rule, stu) {
  const g = o => (o && Number.isFinite(o.g) ? o.g : null), t = [g(stu.t1), g(stu.t2)];
  const tam = t.some(v => v == null) ? null : rule.tam === 'top1' ? Math.min(...t) : rule.tam === 'avgFloor' ? Math.floor((t[0] + t[1]) / 2) : (t[0] + t[1]) / 2;
  const val = { ko: g(stu.ko), ma: g(stu.ma), en: Number.isFinite(stu.en) ? stu.en : null, tam };
  if (rule.areas.some(a => val[a] == null) || (rule.hiMax != null && !Number.isFinite(stu.hi))) return '수능최저학력기준을 확인할 영역별 등급이 필요합니다(' + rule.label + ')';
  const must = rule.must || [], rest = rule.areas.filter(a => !must.includes(a)).map(a => val[a]).sort((a, b) => a - b).slice(0, rule.count - must.length);
  const sum = must.reduce((n, a) => n + val[a], 0) + rest.reduce((n, v) => n + v, 0);
  if (rule.hiMax != null && stu.hi > rule.hiMax) return '수능최저학력기준 미충족(' + rule.label + ')';
  if (sum <= rule.sumMax) return null;
  if (rule.tam === 'avg' && rule.areas.includes('tam') && Math.floor(sum) <= rule.sumMax) return '탐구 2과목 평균의 소수점 처리 규정을 요강에서 확인하지 못해 최저 충족을 판정하지 않습니다(' + rule.label + ')';
  return '수능최저학력기준 미충족(' + rule.label + ')';
}
export function computeConversion(unit, stu, ds, naesin) {
  const sc0 = unit.scoring || {};
  if (sc0.formula === 'regular-batch-2027') return regularBatch(unit, stu, ds);
  if (sc0.formula === 'regular-next-2027') return regularNext(unit, stu);
  if (sc0.formula === 'regular-december-2027') return regularDecember(unit, stu);
  if (sc0.formula === 'regular-final-2027') return regularFinal(unit, stu, naesin);
  if (sc0.formula === 'regular-campus-2027') return regularCampus(unit, stu);
  if (sc0.formula === 'regular-follow-2027') return regularFollow(unit, stu);
  if (sc0.tamConvKey) {   // 입학처가 공지한 탐구 변환표준점수(백분위→점수)로 탐구 점수를 바꿔 계산
    const T = ds.tamConv && ds.tamConv[sc0.tamConvKey]; if (!T) return { status: 'unsupported', conv: null, notes: [], warns: [], reasons: ['탐구 변환표준점수 표가 자료에 없어 계산하지 않습니다'] };
    const cv = t => { const tb = isSci(t.sub) ? T.sci : T.soc, v = tb && tb[t.p]; return v == null ? null : { ...t, s: v }; };
    const a = cv(stu.t1), c = cv(stu.t2); if (!a || !c) return { status: 'unsupported', conv: null, notes: [], warns: [], reasons: ['탐구 백분위로 변환표준점수를 찾지 못했습니다(직업탐구 등 입력 불가)'] };
    return computeConversion({ ...unit, scoring: { ...sc0, tamConvKey: null } }, { ...stu, t1: a, t2: c }, ds);
  }
  const rq = sc0.req;   // 요강의 지정과목: 맞지 않으면 점수를 내지 않는다
  if (rq) {
    const why = [];
    if (rq.math && !/미적|기하/.test((stu.ma && stu.ma.sel) || '')) why.push('이 모집단위는 수학 미적분·기하 응시자만 지원할 수 있습니다');
    if (rq.sci1 && !(isSci(stu.t1 && stu.t1.sub) || isSci(stu.t2 && stu.t2.sub))) why.push('이 모집단위는 과학탐구를 1과목 이상 응시해야 지원할 수 있습니다');
    if (rq.sci2 && !(isSci(stu.t1 && stu.t1.sub) && isSci(stu.t2 && stu.t2.sub))) why.push('이 모집단위는 과학탐구 2과목 응시자만 지원할 수 있습니다');
    if (why.length) return { status: 'unsupported', conv: null, notes: [], warns: [], reasons: why };
  }
  if (sc0.min) { const why = minReason(sc0.min, stu); if (why) return { status: 'unsupported', conv: null, notes: [], warns: [], reasons: [why] }; }
  if (sc0.formula && SPECIAL[sc0.formula]) return SPECIAL[sc0.formula](unit, stu, ds, { bvLookup });
  if (sc0.alts && sc0.alts.length && !(sc0.unsupported && sc0.unsupported.length)) {   // 유형 여러 개 중 높은 점수
    let best = null;
    for (const a of sc0.alts) {
      const r = computeOne({ ...unit, scoring: { ...sc0, ratio: a.ratio, rank: a.rank, alts: null } }, stu, ds);
      if (r.status !== 'ok') return r; if (!best || r.conv > best.conv) { best = r; best.altLabel = a.label; }
    }
    best.notes.push(sc0.alts.map(a => a.label).join('·') + ' 중 높은 점수 → ' + best.altLabel + ' 적용'); return best;
  }
  return computeOne(unit, stu, ds);
}
function computeOne(unit, stu, ds) {
  const sc = unit.scoring || {};
  if (sc.unsupported && sc.unsupported.length) return { status: 'unsupported', conv: null, reasons: sc.unsupported, notes: [], warns: [] };
  const R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const ra = sc.ratio || {};
  const ms = stu.ma.sel || '', calcM = /미적|기하/.test(ms);
  let rm = calcM ? (ra.maA ?? ra.ma ?? ra.maB) : (ra.maB ?? ra.ma);
  if (!calcM && rm == null && ra.maA != null) { R.warns.push('수학 미적분·기하 지정'); rm = ra.maA; }
  const ratio = { 국: ra.ko || 0, 수: rm || 0, 영: ra.en || 0, 탐: ra.ta || 0 };
  const use = sc.use || '백', stot = sc.total || 1000, kS = sc.scale || 1, MX = ds.mx;
  const subMax = s => (MX && MX[norm(s)]) || 70;
  const mh = sc.bonusRules && sc.bonusRules.sci && sc.bonusRules.sci.mixedHold;
  if (mh && isSci(stu.t1.sub) !== isSci(stu.t2.sub)) return { status: 'unsupported', conv: null, notes: [], warns: [], reasons: ['가산 규정 확인 필요: ' + mh + '. 계산하지 않으니 입학처에 확인하세요'] };
  const bonus = resolveBonus(sc.bonusRules, stu);
  const bvb = sc.bv && sc.bv.applied ? ds.bv[sc.bv.key] : null;
  if (sc.bv && sc.bv.applied && !bvb) return { status: 'unsupported', conv: null, notes: [], warns: [], reasons: ['변환표준점수 표가 자료에 없어 계산하지 않습니다(성적 발표 후 입학처 공고 표가 필요)'] };
  const eT0 = sc.englishTable || [], eMax0 = tblMax(eT0);
  const engIncl0 = ratio.영 > 0 && eMax0 > 0 && sc.englishMode === '등급별';
  // 수능 척도 만점(N)과 영역 분모
  const f200 = (use === '표' || use === '표+백') && sc.top !== '반영';
  let S;
  if (!f200) S = { dK: MX['국어'] || 139, dM: MX['수학'] || 139, dT: 70, N: stot, eDen: eMax0 };
  else {
    S = { dK: 200, dM: 200, dT: 100, N: stot, eDen: eMax0 };
    if (engIncl0 && eMax0 >= 125 && eMax0 <= 150) { S.eDen = 200; if (Math.abs(stot - 735) < 1) S.N = 800; if (Math.abs(stot - 635) < 1) S.N = 700; }
    else if (stot === 1010) S.N = 1000;
  }
  S.eDen = S.eDen ? S.eDen * kS : S.eDen;
  const scT = a => kS === 1 ? a : a.map(x => x == null ? x : x * kS);
  // 탐구
  const tamItems = [stu.t1, stu.t2].map((t, i) => {
    let v = 0, how = '';
    if (use === '백') { v = (t.p || 0) / 100; how = '백분위'; }
    else if (use === '표') { if (sc.top === '반영') { v = (t.s || 0) / subMax(t.sub); how = '표준/최고점'; } else { v = (t.s || 0) / S.dT; how = '표준점수'; } }
    else if (sc.avgSP) { v = ((t.s || 0) + (t.p || 0)) / 2 / S.dT; how = '표준·백분위 평균'; }
    else if (use === '표+백') {
      if (bvb) { const r = bvOf(bvb, t); const top = f200 ? S.dT : (bvTop(bvb, t.sub) || 70); if (r.v != null) { v = r.v / top; how = '변표'; } else { v = (t.s || 0) / S.dT; how = '표준점수'; } }
      else { v = (t.s || 0) / S.dT; how = '표준점수(변표 미반영)'; }
    } else { v = gradeNorm(t.g); how = '등급'; }
    const den = how === '백분위' ? 100 : how === '변표' ? (f200 ? S.dT : (bvTop(bvb, t.sub) || 70)) : how === '표준/최고점' ? subMax(t.sub) : how.startsWith('표준') ? S.dT : 0;
    return { v, vb: v * (1 + bonus.tb[i]), how };
  });
  const A = parseArea(sc.area);
  const hT = scT(sc.historyTable || []).map(x => x == null || !sc.historyWeight ? x : x * sc.historyWeight);
  const hMax = tblMax(hT);
  const nTam = sc.tamCount || 2;
  const tamV = nTam === 1 ? tamItems.reduce((a, b) => b.vb > a.vb ? b : a).v : (tamItems[0].v + tamItems[1].v) / 2;
  const tamVb = nTam === 1 ? tamItems.reduce((a, b) => b.vb > a.vb ? b : a).vb : (tamItems[0].vb + tamItems[1].vb) / 2;
  const area = (x, d) => use === '백' ? (x.p || 0) / 100 : use === '등급' ? gradeNorm(x.g) : (x.s || 0) / d;
  const kV = area(stu.ko, S.dK), mV = area(stu.ma, S.dM);
  const eT = scT(eT0), eMax = tblMax(eT), eDen = S.eDen || eMax;
  const engIncl = engIncl0 && eMax > 0;
  const engAdd = !engIncl && eMax != null && sc.englishMode === '등급별';
  const eNorm = g => engIncl && eT[g - 1] != null ? r9(eT[g - 1] / eDen) : 0;
  const mDen = use === '백' ? 100 : use === '등급' ? 0 : S.dM;
  const nrm = { 국: kV, 수: mV * (1 + bonus.mb), 영: eNorm(stu.en), 탐: tamVb };
  const nrmNB = { 국: kV, 수: mV, 영: eNorm(stu.en), 탐: tamV };
  const rk = (calcM ? (sc.rank || {}).calc : (sc.rank || {}).noCalc) || null;   // 성적순(우수 영역 순) 비율 규칙(자료에 구조로 저장)
  // 영역 선택
  let sel = [...A.fixed];
  if (A.n > 0) {
    const pool = A.pool.filter(x => !(x === '영' && !engIncl && ratio.영 === 0)).map(x => ({ x, c: (rk && rk.onSel ? 1 : (ratio[x] || 1)) * nrm[x] })).sort((a, b) => b.c - a.c);
    sel = sel.concat(pool.slice(0, A.n).map(o => o.x));
  }
  if (!engIncl) sel = sel.filter(x => x !== '영');
  let rsum = 0, sum = 0, sumNB = 0;
  const add = (x, r) => { rsum += r; sum += r * nrm[x]; sumNB += r * nrmNB[x]; };
  if (rk && rk.full) {                                  // 상위 N개 영역을 1순위·2순위… 비율로
    const pool = rk.full.pool.filter(x => x !== '영' || engIncl);
    const ord = pool.slice().sort((a, b) => nrm[b] - nrm[a]).slice(0, rk.full.w.length);
    A.fixed.filter(x => !ord.includes(x) && (x !== '영' || engIncl)).forEach(x => add(x, ratio[x] || 0));
    ord.forEach((x, i) => add(x, rk.full.w[i])); sel = ord;
  } else if (rk && rk.pairs && rk.pairs.length) {       // 두 영역 중 높은 쪽 a%, 낮은 쪽 b%
    const done = new Set();
    rk.pairs.forEach(g => { const [x, y] = g.a; const hi = nrm[x] >= nrm[y] ? x : y, lo = hi === x ? y : x; add(hi, g.w[0]); add(lo, g.w[1]); done.add(x); done.add(y); });
    const rest = sel.filter(x => !done.has(x)); rest.forEach(x => add(x, ratio[x] || 0));
  } else if (rk && rk.onSel && sel.length === rk.onSel.length) {   // 고른 영역끼리 성적순 비율
    const ord = sel.slice().sort((a, b) => nrm[b] - nrm[a]); ord.forEach((x, i) => add(x, rk.onSel[i])); sel = ord;
  } else sel.forEach(x => add(x, ratio[x] || 0));
  if (!rsum) { R.status = 'unsupported'; R.reasons.push('반영비율 정보 부족'); return R; }
  const hisIncl = (ra.hi || 0) > 0 && hMax > 0;
  let base = sc.total ? S.N * sum / rsum : null;
  if (hisIncl && base != null) { const hv = S.N * (ra.hi / 100) * ((hT[stu.hi - 1] || 0) / hMax); base = base * (1 - ra.hi / 100) + hv; }
  let addE = 0, addH = 0;
  if (engAdd && eT[stu.en - 1] != null) addE = eT[stu.en - 1];
  if (!hisIncl && hT[stu.hi - 1] != null) addH = hT[stu.hi - 1];
  // 총점에 더하는 과탐 가산(서울대형 Ⅰ+Ⅱ 서로 다른 분야 / Ⅱ+Ⅱ, 청주대형 과탐 2과목)
  let addB = 0; const tb = sc.bonusRules && sc.bonusRules.total;
  if (tb) {
    const subs = [stu.t1.sub, stu.t2.sub], both = isSci(subs[0]) && isSci(subs[1]), nII = subs.filter(isII).length;
    const fld = x => String(x || '').replace(/\s*(I|II|Ⅰ|Ⅱ)$/, '');
    if (tb.kind === 'sciPair' && both) { if (nII === 2) addB = tb.II2; else if (nII === 1 && fld(subs[0]) !== fld(subs[1])) addB = tb.mixed; }
    else if (tb.kind === 'sciBoth' && both && (!tb.cond || sel.includes(tb.cond))) addB = tb.value;
    addB = (addB || 0) * kS;
  }
  let conv = base + addE + addH + addB;
  if (sc.capTotal && conv - addB > sc.capTotal) { conv = sc.capTotal + addB; R.notes.push('수능 반영점수 상한 적용'); }
  if (sc.baseScore && base != null) { const F = (stot - sc.baseScore) / stot; conv = sc.baseScore + F * base + (conv - base); }   // 기본점수가 있는 대학
  R.conv = conv; R.sel = sel; R.parts = { base, addE, addH };
  void mDen; return R;
}
