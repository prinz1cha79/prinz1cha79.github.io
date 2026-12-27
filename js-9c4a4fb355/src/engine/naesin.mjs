// 내신(교과) 반영 산식 — 대학 공식 요강 원문으로 확인한 대학만 계산하고 나머지는 '미지원'.
// 산식은 코드, 대학별 값·출처(주소·쪽수·확인일·버전)는 data/public/naesin-rules.json 에 둔다.
const POINTS = { 1: 100, 2: 98, 3: 94, 4: 86, 5: 70, 6: 55, 7: 40, 8: 20, 9: 0 };
// 고려대 요강: 교과평균등급점수 = (a_n − a_{n+1})(n+1−x) + a_{n+1}, n = x 이하 최대 자연수. 반영 점수 = 점수 + 100
export function gyogwaScoreKorea(x, pts = POINTS, addBase = 100) {
  if (x >= 9) return (pts[9] ?? 0) + addBase;
  const n = Math.max(1, Math.floor(x)), an = pts[n], an1 = pts[n + 1] ?? 0;
  return (an - an1) * (n + 1 - x) + an1 + addBase;
}
// 소인수(12명 이하) 과목 조정: 석차등급 − 조정점수 (요강 17쪽 표)
const ADJ = [[1, 1, { 5: 4 }], [2, 2, { 4: 3, 6: 3 }], [3, 4, { 3: 2, 4: 2, 5: 2, 6: 2, 7: 2 }], [5, 12, { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1 }]];
export function adjustedGrade(grade, enrolled) {
  if (!enrolled) return grade; const row = ADJ.find(([lo, hi]) => enrolled >= lo && enrolled <= hi); return row && row[2][grade] ? grade - row[2][grade] : grade;
}
const CUTS = [4.0, 11.0, 23.0, 40.0, 60.0, 77.0, 89.0, 96.0];   // 성취도 비율 → 석차등급 기준(요강 표)
const gradeOfRatio = r => { const i = CUTS.findIndex(c => r <= c); return i < 0 ? 9 : i + 1; };
export function convertedGradeFromAchievement(level, ratio) {
  if (level === 'A') return 1;
  if (level === 'B') return gradeOfRatio(ratio.A) + (ratio.A + ratio.B) / 100;
  return gradeOfRatio(ratio.A + ratio.B) + (ratio.A + ratio.B + ratio.C) / 100;
}
export function avgGradeKorea(subjects) {
  let num = 0, den = 0;
  for (const s of subjects) { if (s.achievement ? !s.ratio : !(s.grade >= 1 && s.grade <= 9)) continue; const g = s.achievement ? convertedGradeFromAchievement(s.achievement, s.ratio) : adjustedGrade(s.grade, s.enrolled); num += g * s.credit; den += s.credit; }
  return den ? num / den : null;
}
export function naesinSupport(unit, rules) {
  const r = (rules.rules || []).find(x => unit.univ === x.univ && String(unit.type || '').includes(x.typeIncludes));
  return r ? { supported: true, rule: r, label: '요강 확인(' + r.source.checkedAt + ')' } : { supported: false, label: '미지원 — 요강으로 확인한 대학이 아닙니다' };
}
// 수능 환산점(conv)에 내신 점수를 더한다. naesin 은 {avgGrade} 또는 {subjects:[...]}
export function applyNaesin(unit, conv, naesin, rules) {
  const sup = naesinSupport(unit, rules); if (!sup.supported) return { status: 'unsupported', label: sup.label };
  const x = naesin && naesin.avgGrade != null ? naesin.avgGrade : naesin && naesin.subjects && naesin.subjects.length ? avgGradeKorea(naesin.subjects) : null;
  if (x == null || conv == null) return { status: 'need-input', label: '내신 평균등급(또는 과목별 성적) 입력이 필요합니다' };
  const sc = gyogwaScoreKorea(x, Object.fromEntries(Object.entries(sup.rule.points).map(([k, v]) => [+k, v])), sup.rule.addBase);
  return { status: 'ok', avg: x, naesin: sc, total: conv + sc, source: sup.rule.source, label: sup.label };
}
