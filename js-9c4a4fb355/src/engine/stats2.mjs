// 통계 보강: 시험별 등급 비율, 첫 시험 대비 백분위 상승·하락, 졸업생 자료의 전형 분류별·등급대별 통계, 진급·졸업 처리 계산
import { classify } from './finder.mjs'; import { csvOf } from './rank-tools.mjs';
const KEYS = [['국어', 'ko'], ['수학', 'ma'], ['탐구1', 't1'], ['탐구2', 't2']];
const examRecs = (book, students, exam) => students.map(s => (book[s.id] || []).find(r => r.exam === exam)).filter(Boolean);
export const examNames = (book, students) => [...new Set(students.flatMap(s => (book[s.id] || []).map(r => r.exam)))];
export function gradeRatioByExam(book, students, exam) {
  const recs = examRecs(book, students, exam), out = [];
  for (const [lab, k] of [...KEYS, ['영어', 'en']]) { const dist = new Array(9).fill(0); for (const r of recs) { const g = k === 'en' ? r.en : r[k].g; if (g >= 1 && g <= 9) dist[g - 1]++; } const n = dist.reduce((a, b) => a + b, 0); out.push({ area: lab, n, dist, ratio: dist.map(d => (n ? d / n * 100 : 0)) }); }
  return { exam, n: recs.length, areas: out };
}
export function pctShift(book, students, from, to, key = 'ko') {
  const A = new Map(examRecs(book, students, from).map(r => [r.studentId, r])), B = examRecs(book, students, to), bins = Array.from({ length: 10 }, (_, i) => ({ range: `${i * 10}~${i === 9 ? 100 : i * 10 + 9}`, n: 0, up: 0, down: 0, same: 0, sum: 0 }));
  for (const b of B) { const a = A.get(b.studentId); if (!a || a[key].p == null || b[key].p == null) continue; const e = bins[Math.min(9, Math.floor(a[key].p / 10))], d = b[key].p - a[key].p; e.n++; e.sum += d; if (d > 0) e.up++; else if (d < 0) e.down++; else e.same++; }
  return { from, to, key, bins: bins.map(e => ({ ...e, mean: e.n ? e.sum / e.n : null })), total: bins.reduce((a, e) => a + e.n, 0) };
}
export const shiftCsv = s => csvOf(['첫 시험 백분위 구간', '인원', '상승', '하락', '같음', '평균 변화'], s.bins.map(e => [e.range, e.n, e.up, e.down, e.same, e.mean == null ? '' : e.mean.toFixed(1)]));
const PASS = new Set(['합격', '등록']), band = g => Math.min(9, Math.max(1, Math.round(g)));
export function filterJinhak(rows, { year = '', univ = '', result = '' } = {}) { return rows.filter(r => (!year || String(r.year) === String(year)) && (!univ || r.univ.includes(univ)) && (!result || (result === '합격' ? PASS.has(r.result) : r.result === result))); }
export const blindName = (alias, mode) => (mode === 'blind' ? '○○○' : mode === 'surname' ? (alias || '').slice(0, 1) + '○○' : alias);
// 등급별 합격자 분포: 전형 분류(교과·종합·논술 등)와 계열(공통·인문·자연)별 지원·합격·합격률
export function jinhakDist(rows) {
  const res = {}; for (const tr of ['공통', '인문', '자연']) for (const cat of ['학생부교과', '학생부종합', '논술']) res[tr + '|' + cat] = Array.from({ length: 9 }, (_, i) => ({ grade: i + 1, total: 0, pass: 0 }));
  for (const r of rows) { if (r.naesin == null) continue; const cat = classify(r.type); if (!['학생부교과', '학생부종합', '논술'].includes(cat)) continue; for (const tr of ['공통', r.track]) { const t = res[tr + '|' + cat]; if (!t) continue; const e = t[band(r.naesin) - 1]; e.total++; if (PASS.has(r.result)) e.pass++; } }
  return res;
}
// 대학·전형별 통계: 등급대별 지원 많은 순 5위와 지원 대비 합격률
export function jinhakTop(rows, n = 5) {
  const out = Array.from({ length: 9 }, (_, i) => ({ grade: i + 1, items: [] })), by = new Map();
  for (const r of rows) { if (r.naesin == null) continue; const g = band(r.naesin), k = g + '|' + r.univ + '|' + r.type, e = by.get(k) || { g, univ: r.univ, type: r.type, total: 0, pass: 0 }; e.total++; if (PASS.has(r.result)) e.pass++; by.set(k, e); }
  for (const e of by.values()) out[e.g - 1].items.push({ univ: e.univ, type: e.type, total: e.total, pass: e.pass, rate: e.pass / e.total * 100 });
  for (const o of out) o.items = o.items.sort((a, b) => b.total - a.total || b.rate - a.rate || a.univ.localeCompare(b.univ)).slice(0, n); return out;
}
// 진급·졸업: 학년 올리기·졸업 표시 계획(실제 저장은 하지 않고 미리보기만, 학생을 지우지 않는다)
export function promotionPlan(students, { grade = 3 } = {}) { return students.map(s => ({ name: s.name, class: s.class, no: s.no, from: s.grade ?? grade, to: (s.grade ?? grade) >= 3 ? '졸업' : (s.grade ?? grade) + 1 })); }
