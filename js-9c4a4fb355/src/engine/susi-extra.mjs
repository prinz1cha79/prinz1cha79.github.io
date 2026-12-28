// 수시 교과 산식 중 입력 항목이 더 필요한 전형(중앙·홍익·서강·한국외대). 입학처 2027 수시 모집요강 식 그대로이며 대학별 요강 예시·손계산으로 시험한다.
const r = (x, d) => Math.round(x * 10 ** d + 1e-9) / 10 ** d;
const hold = label => ({ status: 'need-input', label });
const parts = naesin => {
  const all = (naesin && naesin.subjects) || [];
  return { L: all.filter(x => x.grade >= 1 && x.grade <= 9 && x.credit > 0), C: all.filter(x => /^[ABC]$/.test(x.achievement || '') && x.credit > 0) };
};
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const ABSENT = [[1, 10], [3, 9.2], [5, 7.8], [7, 5.6], [9, 4.2], [Infinity, 3.4]];
export function extraGyogwa(program, naesin) {
  const g = program.gyogwa, m = g.method;
  if (!['cau-gyogwa', 'hongik-gyogwa', 'sogang-gyogwa', 'hufs-gyogwa'].includes(m)) return null;
  const { L, C } = parts(naesin), src = { source: program.source };
  if (m === 'cau-gyogwa') {
    if (!L.length || !C.length) return hold('계산 보류 — 공통·일반선택 등급과 진로선택 성취도(A·B·C) 입력이 모두 필요합니다(요강에 진로과목 미이수 처리 규정 없음, 입학처 확인 필요)');
    const A = r(sum(L, x => g.points[x.grade] * x.credit) / sum(L, x => x.credit), 4), B = r(sum(C, x => g.careerPoints[x.achievement]) / C.length, 4);
    const gy = (r(A * 0.9, 4) + r(B * 0.1, 4)) * 90, ab = naesin.absent;
    if (ab == null || ab === '' || !(Number(ab) >= 0)) return { status: 'ok', score: r(gy, 2), max: 900, ...src, note: '교과(900점 만점)만 계산, 미인정 결석일수가 없어 출결(최대 100점) 제외. ' + g.note };
    const d = Number(ab), at = ABSENT.find(([n]) => d <= n)[1] * 10;
    return { status: 'ok', score: r(gy + at, 2), max: 1000, ...src, note: `교과 ${r(gy, 2)} + 출결 ${at}(미인정 결석 ${d}일). ` + g.note };
  }
  if (m === 'hongik-gyogwa') {
    if (!L.length) return hold('과목별 등급·단위수 입력이 필요합니다(진로선택은 성취도 A·B·C로 입력)');
    const main = sum(L, x => g.points[x.grade] * x.credit) / sum(L, x => x.credit), cc = sum(C, x => x.credit);
    const car = cc ? sum(C, x => g.careerPoints[x.achievement] * x.credit) / cc : main * 0.09;
    const T = Math.min(100, sum(L, x => x.credit) + cc);
    return { status: 'ok', score: r((main * 0.9 + car) * (T / 1000 + 0.9), 2), max: 100, ...src, note: `반영교과 이수학점 ${T}(최대 100) 보정 포함. ` + g.note };
  }
  if (m === 'sogang-gyogwa') {
    if (!L.length) return hold('과목별 등급·단위수 입력이 필요합니다');
    const bad = C.filter(x => !Array.isArray(x.ratio) || x.ratio.length !== 3 || x.ratio.some(v => !(v >= 0)));
    if (!C.length) return hold('계산 보류 — 진로선택 과목(성취도 A·B·C)이 없습니다. 서강대 비율계산은 진로선택 줄마다 "성취도,단위수,A비율,B비율,C비율"(예: A,3,40,30,30)을 넣어야 계산됩니다');
    if (bad.length) return hold('계산 보류 — 모든 진로선택 줄에 성취비율을 넣어야 계산됩니다. 비율이 없는 줄: ' + bad.map(x => x.name || '진로선택').join('·') + ' → "성취도,단위수,A비율,B비율,C비율"(예: A,3,40,30,30)로 고쳐 주세요');
    const avg = r(sum(L, x => x.grade * x.credit) / sum(L, x => x.credit), 4), s1 = r((10 - avg) * 100, 2);
    const conv = x => { const i = 'ABC'.indexOf(x.achievement); return x.ratio[i] / 2 + sum(x.ratio.slice(i + 1), v => v); };
    const s2 = Math.min(100, r(sum(C, conv) / 2, 2));
    return { status: 'ok', score: r(s1 + s2, 2), max: 1000, ...src, note: `등급계산 ${s1} + 비율계산 ${s2}. ` + g.note };
  }
  // hufs-gyogwa: 등급 환산점수와 원점수 환산점수 중 상윗값
  if (!L.length && !C.length) return hold('과목별 등급·단위수 입력이 필요합니다(원점수·수학 표시는 선택)');
  const cut = (raw, t) => { const i = t.findIndex(v => raw >= v); return g.points[(i < 0 ? 9 : i + 1)]; };
  let num = 0;
  for (const x of L) { let p = g.points[x.grade]; if (x.raw != null && Number.isFinite(x.raw)) p = Math.max(p, cut(x.raw, x.math ? g.rawMath : g.rawOther)); num += p * x.credit; }
  for (const x of C) num += g.careerPoints[x.achievement] * x.credit;
  const v = Math.floor(num / sum(L.concat(C), x => x.credit) * 1e5 + 1e-6) / 1e5;
  return { status: 'ok', score: r(v, 2), max: 1000, ...src, note: g.note };
}
