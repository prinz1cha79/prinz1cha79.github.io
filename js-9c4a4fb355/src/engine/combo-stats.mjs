// 수능+내신 조합 분석(UNIV2026 '수능+학생부' 메뉴에 해당하는 부분): 분포표·종합 석차·1등급 통계·교과조합별 내신·계산 가능 대학. 가상 학생만, 합격 판단 아님.
import { avgGradeKorea } from './naesin.mjs'; import { computeConversion } from './calc.mjs'; import { toCalcStudent } from './student.mjs'; import { susiNaesin } from './susi.mjs';
const naesinAvg = s => (s.naesin && s.naesin.subjects && s.naesin.subjects.length ? avgGradeKorea(s.naesin.subjects) : s.naesin && s.naesin.avgGrade != null ? s.naesin.avgGrade : null);
const csatGrade = s => { const g = [s.suneung.ko.g, s.suneung.ma.g, s.suneung.t1.g, s.suneung.t2.g].filter(x => x >= 1 && x <= 9); return g.length ? g.reduce((a, b) => a + b, 0) / g.length : null; };
const rankDesc = (rows, key, out) => { const v = [...rows].sort((a, b) => b[key] - a[key]); let rk = 0, prev = null; v.forEach((r, i) => { if (r[key] !== prev) { rk = i + 1; prev = r[key]; } r[out] = rk; }); };
// 내신 평균등급(가로) × 수능 국수탐 평균등급(세로) 인원 분포표(둘 다 반올림해 1~9)
export function comboDistribution(students) {
  const m = Array.from({ length: 9 }, () => new Array(9).fill(0)); let n = 0;
  for (const s of students) { const a = naesinAvg(s), b = csatGrade(s); if (a == null || b == null) continue; m[Math.min(9, Math.max(1, Math.round(b))) - 1][Math.min(9, Math.max(1, Math.round(a))) - 1]++; n++; }
  return { n, matrix: m, note: '가로=내신 평균등급, 세로=수능 국어·수학·탐구1·탐구2 4개 영역의 평균등급(둘 다 반올림, 영어·한국사 제외). 입력된 학생만 셉니다.' };
}
// 종합 석차: 수능 표준점수 합 석차와 내신 평균등급 석차를 더한 값이 작은 순(동점은 같은 석차). 참고용이며 대학 산식이 아니다.
export function totalRank(students) {
  const rows = students.map(s => ({ id: s.id, name: s.name, class: s.class, no: s.no, sum: s.suneung.ko.s + s.suneung.ma.s + s.suneung.t1.s + s.suneung.t2.s, avg: naesinAvg(s) })).filter(r => r.avg != null);
  rows.forEach(r => { r.neg = -r.avg; }); rankDesc(rows, 'sum', 'csatRank'); rankDesc(rows, 'neg', 'naesinRank'); rows.forEach(r => { r.score = r.csatRank + r.naesinRank; }); rows.forEach(r => { r.neg2 = -r.score; }); rankDesc(rows, 'neg2', 'rank');
  return { n: rows.length, rows: rows.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name)).map(({ neg, neg2, ...r }) => r), note: '수능 표준점수 합 석차 + 내신 평균등급 석차의 합 기준 참고 순위입니다. 대학별 반영 산식이 아닙니다.' };
}
// 1등급 전용: 영역별 1등급 인원과 학생 명단
export function firstGradeStats(students) {
  const A = [['국어', s => s.suneung.ko.g], ['수학', s => s.suneung.ma.g], ['영어', s => s.suneung.en], ['탐구1', s => s.suneung.t1.g], ['탐구2', s => s.suneung.t2.g]];
  return { n: students.length, areas: A.map(([k, f]) => { const hit = students.filter(s => f(s) === 1); return { area: k, count: hit.length, names: hit.map(s => s.name) }; }) };
}
// 교과조합별 내신등급: 과목에 교과(국어·영어·수학·사회·과학 등)가 있을 때 조합별 단위수 가중 평균등급
export const COMBOS = { '국영수': ['국어', '영어', '수학'], '국영수사': ['국어', '영어', '수학', '사회'], '국영수과': ['국어', '영어', '수학', '과학'], '국영수사과': ['국어', '영어', '수학', '사회', '과학'] };
export function combinationGrades(subjects) {
  const out = {}; const L = (subjects || []).filter(x => x.grade >= 1 && x.grade <= 9 && x.credit > 0);
  for (const [k, g] of Object.entries(COMBOS)) { const h = L.filter(x => g.includes(x.group)); out[k] = h.length ? { avg: h.reduce((a, s) => a + s.grade * s.credit, 0) / h.reduce((a, s) => a + s.credit, 0), n: h.length } : null; }
  const all = L.length ? { avg: L.reduce((a, s) => a + s.grade * s.credit, 0) / L.reduce((a, s) => a + s.credit, 0), n: L.length } : null; out['전과목'] = all;
  return out;
}
// 점수산출 가능 대학: 이 학생의 정시 환산이 계산되는 모집단위 수와 수시 교과 점수가 계산되는 전형 수(대학별)
export function computableUniversities(student, units, dataset, susiRules) {
  const cs = toCalcStudent(student), by = {};
  for (const u of units) { const r = computeConversion(u, cs, dataset); const e = (by[u.univ] ||= { univ: u.univ, jeongsi: 0, jeongsiTotal: 0, susi: 0 }); e.jeongsiTotal++; if (r.status === 'ok') e.jeongsi++; }
  for (const p of (susiRules && susiRules.programs) || []) { if (!p.gyogwa) continue; const r = susiNaesin(susiRules, student.naesin || {}, p); const e = (by[p.univ] ||= { univ: p.univ, jeongsi: 0, jeongsiTotal: 0, susi: 0 }); if (r.status === 'ok') e.susi++; }
  return { rows: Object.values(by).sort((a, b) => a.univ.localeCompare(b.univ)), note: '정시는 요강 산식으로 환산이 계산되는 모집단위 수, 수시는 교과 점수가 계산되는 전형 수입니다(내신 입력이 필요).' };
}
