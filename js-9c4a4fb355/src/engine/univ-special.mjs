// 대학 전용 산식(요강 산출식을 그대로 옮긴 것). 숫자는 이 함수만 만든다.
import { pctConvert, ssuConvert, skkuConvert, ericaConvert, kusConvert, kkumedConvert, wsumConvert } from './jeongsi-pct.mjs';
const isSci = s => /물리|화학|생명|지구/.test(s || '');
const r3 = v => Math.round((v + 1e-9) * 1000) / 1000;
// 홍익대 서울(수능우수자전형): 수능 반영점수 = Σ(영역별 반영비율 × 점수) + 한국사 가산.
// 국어·수학은 표준점수, 탐구는 선택한 2과목 표준점수의 합, 영어는 등급 환산점수. 자연계열은 수학(미적분·기하) 3%, 과학탐구 과목 3% 가산(표준점수에 곱함).
// 미술계열은 (국어, 수학, 탐구) 중 높은 2개 영역을 각 40%, 영어 20%.
export function hongikConvert(unit, stu) {
  const sc = unit.scoring, ra = sc.ratio, br = sc.bonusRules || {}, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const calcM = /미적|기하/.test(stu.ma.sel || ''), mb = calcM ? ((br.math || {})['미적분'] || 0) : 0;
  const sub = t => (t.s || 0) * (1 + (isSci(t.sub) && br.sci ? (br.sci.I || 0) : 0));
  const v = { 국: stu.ko.s || 0, 수: (stu.ma.s || 0) * (1 + mb), 탐: sub(stu.t1) + sub(stu.t2) };
  const eng = (sc.englishTable || [])[stu.en - 1], hist = (sc.historyTable || [])[stu.hi - 1];
  if (eng == null || hist == null) return { ...R, status: 'unsupported', reasons: ['영어·한국사 등급이 필요합니다'] };
  let sum;
  if (/국수\s*택\s*1/.test(sc.area || '')) { const k = v.국 >= v.수 ? '국' : '수'; sum = v[k] * ra.ko / 100 + v.탐 * ra.ta / 100 + eng * ra.en / 100; R.sel = [k, '탐', '영']; }
  else if (/택\s*2/.test(sc.area || '')) { const top = Object.entries({ 국: v.국, 수: v.수, 탐: v.탐 }).sort((a, b) => b[1] - a[1]).slice(0, 2); sum = top.reduce((a, [, x]) => a + x * ra.ko / 100, 0) + eng * ra.en / 100; R.sel = top.map(x => x[0]); }
  else { sum = v.국 * ra.ko / 100 + v.수 * ra.ma / 100 + v.탐 * ra.ta / 100 + eng * ra.en / 100; R.sel = ['국', '수', '탐', '영']; }
  R.conv = r3(sum + hist); R.parts = { base: sum, addH: hist }; R.notes.push('홍익대 산식: 탐구는 2과목 표준점수 합, 영어·한국사는 환산표'); return R;
}
// 서강대(나·다군 수능): A형=국어×1.1+수학×1.3, B형=국어×1.3+수학×1.1, 탐구=(탐구1+탐구2 자체 변환표준점수)×0.6,
// 영어·한국사는 등급 가산. A·B 중 높은 값을 소수 둘째 자리까지(요강 34~35쪽). 변환표준점수는 입학처 2026-12-24 공지 표(백분위 기준).
const r2 = v => Math.round((v + 1e-9) * 100) / 100;
export function sogangConvert(unit, stu, ds, h) {
  const sc = unit.scoring, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const b = ds && ds.bv && ds.bv[sc.bv && sc.bv.key];
  if (!b) return { ...R, status: 'unsupported', reasons: ['서강대 탐구 변환표준점수 표가 자료에 없어 계산하지 않습니다'] };
  const eng = (sc.englishTable || [])[stu.en - 1], hist = (sc.historyTable || [])[stu.hi - 1];
  if (eng == null || hist == null) return { ...R, status: 'unsupported', reasons: ['영어·한국사 등급이 필요합니다'] };
  const bv = t => { const x = h.bvLookup(b, t.p); return x.v; };
  const b1 = bv(stu.t1), b2 = bv(stu.t2);
  if (b1 == null || b2 == null) return { ...R, status: 'unsupported', reasons: ['탐구 백분위가 필요합니다'] };
  const tam = (b1 + b2) * 0.6, ko = stu.ko.s || 0, ma = stu.ma.s || 0;
  const A = ko * 1.1 + ma * 1.3 + tam + eng + hist, B = ko * 1.3 + ma * 1.1 + tam + eng + hist;
  R.conv = r2(Math.max(A, B)); R.sel = [A >= B ? 'A형(수학 1.3)' : 'B형(국어 1.3)'];
  R.parts = { A: r2(A), B: r2(B), tam: r2(tam), eng, hist }; R.notes.push('서강대 산식: A·B형 중 높은 값, 탐구는 자체 변환표준점수'); return R;
}
// 경희대(서울·국제) 인문·사회·자연계열(요강 41~43쪽): Y = 국어 표준점수×비율 + 수학 표준점수×비율 + (탐구1+탐구2 본교 백분위변환표준점수)×비율,
// 자연계열 과탐 응시자는 과목당 4점을 변환표준점수에 가산(자유전공학부 제외). 수능 반영점수 = (Y÷2)×(수능 반영 총점÷100) + 영어 환산(감점) + 한국사 환산(감점).
export function khuConvert(unit, stu, ds, h) {
  const sc = unit.scoring, ra = sc.ratio, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const b = ds && ds.bv && ds.bv[sc.bv && sc.bv.key];
  if (!b) return { ...R, status: 'unsupported', reasons: ['경희대 탐구 변환표준점수 표가 자료에 없어 계산하지 않습니다'] };
  const eng = (sc.englishTable || [])[stu.en - 1], hist = (sc.historyTable || [])[stu.hi - 1];
  if (eng == null || hist == null) return { ...R, status: 'unsupported', reasons: ['영어·한국사 등급이 필요합니다'] };
  const k = (sc.bonusRules && sc.bonusRules.khuSci) || 0;
  const bv = t => { const x = h.bvLookup(b, t.p); return x.v == null ? null : x.v + (isSci(t.sub) ? k : 0); };
  const b1 = bv(stu.t1), b2 = bv(stu.t2);
  if (b1 == null || b2 == null) return { ...R, status: 'unsupported', reasons: ['탐구 백분위가 필요합니다'] };
  const Y = (stu.ko.s || 0) * ra.ko / 100 + (stu.ma.s || 0) * ra.ma / 100 + (b1 + b2) * ra.ta / 100;
  R.conv = r3(Y / 2 * (sc.total / 100) + eng + hist); R.parts = { Y: r3(Y), eng, hist }; R.notes.push('경희대 산식: (Y÷2)×(총점÷100)+영어·한국사 감점, 탐구는 본교 변환표준점수' + (k ? ', 과탐 과목당 4점 가산' : '')); return R;
}
// 연세대(서울) 일반전형 '가'군 수능 반영점수(950점 환산, 학생부 점수 별도). 유형 Ⅰ(인문): 국어×3/2+수학+영어+탐구2과목 변환점수 합(사탐 과목당 3% 가산),
// 유형 Ⅱ(자연): 국어+수학×3/2+영어+탐구 합×3/2(과탐 과목당 3% 가산), 유형 Ⅲ(통합): 국어+수학+영어+탐구 평균. 각각 ×(950/800, 950/900, 950/600) − 한국사 감점, 소수 다섯째 자리 반올림.
const r4 = v => Math.round((v + 1e-9) * 10000) / 10000;
export function yonseiConvert(unit, stu, ds, h) {
  const sc = unit.scoring, y = sc.yv, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const b = ds && ds.bv && ds.bv[sc.bv && sc.bv.key];
  if (!b) return { ...R, status: 'unsupported', reasons: ['연세대 탐구 통합변환점수표가 자료에 없어 계산하지 않습니다'] };
  const eng = (sc.englishTable || [])[stu.en - 1], hist = (sc.historyTable || [])[stu.hi - 1];
  if (eng == null || hist == null) return { ...R, status: 'unsupported', reasons: ['영어·한국사 등급이 필요합니다'] };
  const bonus = t => y.bonus === 'sci' ? (isSci(t.sub) ? 1.03 : 1) : y.bonus === 'soc' ? (isSci(t.sub) ? 1 : 1.03) : 1;
  const bv = t => { const x = h.bvLookup(b, t.p); return x.v == null ? null : x.v * bonus(t); };
  const b1 = bv(stu.t1), b2 = bv(stu.t2);
  if (b1 == null || b2 == null) return { ...R, status: 'unsupported', reasons: ['탐구 백분위가 필요합니다'] };
  const ko = stu.ko.s || 0, ma = stu.ma.s || 0, t = b1 + b2;
  const sum = y.type === 'I' ? ko * 1.5 + ma + eng + t : y.type === 'II' ? ko + ma * 1.5 + eng + t * 1.5 : ko + ma + eng + t / 2;
  R.conv = r4(sum * y.mult - hist); R.parts = { sum: r4(sum), eng, hist };
  R.notes.push('연세대 수능 반영점수(' + (sc.total || 950) + '점 환산). 학생부 점수(교과 최대 50점)는 포함하지 않음'); return R;
}
// 충북대: 영역별 [기본점수(800×비율) + (취득 표준점수/전국 최고 표준점수)×실질반영점수(200×비율)], 탐구 2과목은 표준점수 합/최고점 합, 영어는 [기본 + 등급점수×실질/10]. 총점 소수 셋째 자리에서 반올림.
export function chungbukConvert(unit, stu, ds) {
  const sc = unit.scoring, ra = sc.ratio, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const mx = (ds && ds.mx) || {}, nm = s => String(s || '').replace(/\s|·|ㆍ/g, '').replace(/Ⅰ/g, 'I').replace(/Ⅱ/g, 'II');
  const mK = mx['국어'], mM = mx['수학'], m1 = mx[nm(stu.t1.sub)], m2 = mx[nm(stu.t2.sub)], e = (sc.englishTable || [])[stu.en - 1];
  if (!(mK && mM && m1 && m2) || e == null) return { ...R, status: 'unsupported', reasons: ['전국 최고 표준점수(국어·수학·탐구 과목)와 영어 등급이 필요합니다'] };
  const v = { ko: (stu.ko.s || 0) / mK, ma: (stu.ma.s || 0) / mM, ta: ((stu.t1.s || 0) + (stu.t2.s || 0)) / (m1 + m2), en: e / 10 };
  R.conv = Math.round((800 + 2 * (ra.ko * v.ko + ra.ma * v.ma + ra.ta * v.ta + ra.en * v.en)) * 100 + 1e-9) / 100;
  R.notes.push('충북대 수능 반영점수(1,000점, 기본점수 800 포함). 한국사는 응시만 확인'); return R;
}
export const SPECIAL = { hongik: hongikConvert, sogang: sogangConvert, khu: khuConvert, yonsei: yonseiConvert, chungbuk: chungbukConvert, pct: pctConvert, ssu: ssuConvert, skku: skkuConvert, erica: ericaConvert, kus: kusConvert, kkumed: kkumedConvert, wsum: wsumConvert };
