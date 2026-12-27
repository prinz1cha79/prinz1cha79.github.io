// S4 학급·학교 통계: 순수 계산(화면과 분리, 로컬 LLM 도구로도 호출). 학생은 src/engine/student.mjs 형식.
import { evaluateChoi } from './susi.mjs'; import { toCalcStudent } from './student.mjs';
const AREAS = [['국어', s => s.suneung.ko], ['수학', s => s.suneung.ma], ['탐구1', s => s.suneung.t1], ['탐구2', s => s.suneung.t2]];
const gradeOf = x => (x && typeof x === 'object' ? x.g : x);
export function classStats(students) {
  const n = students.length, areas = {}, choice = { 국어: {}, 수학: {} }, cumulative = {};
  const put = (name, arr, scoreOf, gradeFn) => {
    const dist = new Array(9).fill(0), ss = []; for (const s of arr) { const g = gradeFn(s); if (g >= 1 && g <= 9) dist[g - 1]++; const sc = scoreOf(s); if (sc != null && !Number.isNaN(sc)) ss.push(sc); }
    const tot = dist.reduce((a, b) => a + b, 0); areas[name] = { n: tot, mean: ss.length ? ss.reduce((a, b) => a + b, 0) / ss.length : null, dist, ratio: dist.map(d => (tot ? d / tot * 100 : 0)) };
    return ss;
  };
  for (const [name, f] of AREAS) { const ss = put(name, students, s => f(s).s, s => f(s).g); if (name === '국어' || name === '수학') cumulative[name] = [...new Set(ss)].sort((a, b) => b - a).map(v => { const c = ss.filter(x => x >= v).length; return { s: v, n: c, pct: c / ss.length * 100 }; }); }
  put('영어', students, () => null, s => s.suneung.en); put('한국사', students, () => null, s => s.suneung.hi);
  for (const [name, f] of [['국어', s => s.suneung.ko], ['수학', s => s.suneung.ma]]) for (const s of students) { const o = f(s), k = o.sel || '미선택'; const e = (choice[name][k] ||= { n: 0, sum: 0 }); e.n++; e.sum += o.s || 0; }
  for (const m of Object.values(choice)) for (const e of Object.values(m)) { e.mean = e.n ? e.sum / e.n : null; delete e.sum; }
  return { n, areas, choice, cumulative };
}
export function rankList(students) {
  const rows = students.map(s => ({ id: s.id, name: s.name, class: s.class, no: s.no, sum: (s.suneung.ko.s || 0) + (s.suneung.ma.s || 0) + (s.suneung.t1.s || 0) + (s.suneung.t2.s || 0) })).sort((a, b) => b.sum - a.sum);
  let prev = null, rk = 0; rows.forEach((r, i) => { if (r.sum !== prev) { rk = i + 1; prev = r.sum; } r.rank = rk; }); return rows;
}
export function choiStatus(program, students, dept = '', college = '') {
  const out = { ok: 0, fail: 0, need: 0, unsupported: 0, okNames: [], failNames: [], needNames: [] };
  for (const s of students) { const r = evaluateChoi(program, toCalcStudent(s), dept, college);
    if (r.status === 'unsupported') out.unsupported++; else if (r.ok === true) { out.ok++; out.okNames.push(s.name); } else if (r.ok === false) { out.fail++; out.failNames.push(s.name); } else if (r.status === 'need-input') { out.need++; out.needNames.push(s.name); } else { out.ok++; out.okNames.push(s.name); } }
  return out;
}
