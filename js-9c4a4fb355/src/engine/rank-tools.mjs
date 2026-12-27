// 석차연명부·성적 예측·내보내기 보조(UNIV2026·대교협·쎈진학 화면 대응). 순수 함수, 가상 학생만, 합격 판단 아님.
import { susiNaesin } from './susi.mjs'; import { avgGradeKorea } from './naesin.mjs';
export const csvOf = (head, rows) => '\ufeff' + [head, ...rows].map(r => r.map(v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(',')).join('\n') + '\n';
const rank = (rows, key, desc, out = 'rank') => { const v = [...rows].sort((a, b) => desc ? b[key] - a[key] : a[key] - b[key]); let rk = 0, prev; v.forEach((r, i) => { if (r[key] !== prev) { rk = i + 1; prev = r[key]; } r[out] = rk; }); return rows; };
// 수시 석차연명부(교과환산점 석차산출): 요강 산식 확인 전형 하나에서 학생별 교과 점수와 교내 석차
export function susiRankList(students, program, rules) {
  const rows = [];
  for (const s of students) { const r = susiNaesin(rules, s.naesin || {}, program); if (r.status === 'ok') rows.push({ id: s.id, name: s.name, class: s.class, no: s.no, score: r.score }); }
  rank(rows, 'score', true); rows.sort((a, b) => a.rank - b.rank || (a.class - b.class) || (a.no - b.no));
  return { n: rows.length, skipped: students.length - rows.length, rows, max: program.gyogwa ? program.gyogwa.max : null, note: '요강 산식을 확인한 전형의 교과 점수 기준 교내 참고 석차입니다. 내신(과목별 등급·단위수) 입력이 없는 학생은 빠집니다. 합격 판단이 아닙니다.' };
}
// 내신 석차연명부: 교과 조합·단위수 반영 여부·소수 자리 설정으로 평균등급 석차(과목에 교과가 없으면 전과목만)
export const COMBO_GROUPS = { 전과목: null, 국영수: ['국어', '영어', '수학'], 국영수사: ['국어', '영어', '수학', '사회'], 국영수과: ['국어', '영어', '수학', '과학'], 국영수사과: ['국어', '영어', '수학', '사회', '과학'] };
export const zOf = x => (x.raw != null && x.avg != null && x.sd > 0 ? (x.raw - x.avg) / x.sd : null);
// 설정: combo(교과 조합), weighted(단위수), digits, metric('grade' 석차등급 | 'z' Z점수 단위수 가중 평균 | 'raw' 원점수 가중 평균), gradeWeights({1,2,3}: 학년별 반영 비율, 없으면 전 학년 동일), includeCareer(진로선택 포함, 기본 true)
export function naesinRankList(students, { combo = '전과목', weighted = true, digits = 2, metric = 'grade', gradeWeights = null, includeCareer = true } = {}) {
  const groups = COMBO_GROUPS[combo]; const rows = [];
  for (const s of students) {
    let L = ((s.naesin && s.naesin.subjects) || []).filter(x => x.grade >= 1 && x.grade <= 9 && x.credit > 0); if (groups) L = L.filter(x => groups.includes(x.group)); if (!includeCareer) L = L.filter(x => x.kind !== '진로선택');
    const val = x => (metric === 'z' ? zOf(x) : metric === 'raw' ? (x.raw ?? null) : x.grade); L = metric === 'grade' ? L : L.filter(x => val(x) != null);
    const wOf = x => { const yr = Number(String(x.term || '').slice(0, 1)); return (gradeWeights && gradeWeights[yr] != null ? gradeWeights[yr] : 1) * (weighted ? x.credit : 1); };
    let avg = null; if (L.length) { const den = L.reduce((a, x) => a + wOf(x), 0); avg = den > 0 ? L.reduce((a, x) => a + val(x) * wOf(x), 0) / den : null; }
    else if (!groups && metric === 'grade' && s.naesin && s.naesin.avgGrade != null) avg = s.naesin.avgGrade;
    if (avg != null) rows.push({ id: s.id, name: s.name, class: s.class, no: s.no, avg: Math.round(avg * 10 ** digits) / 10 ** digits, n: L.length });
  }
  rank(rows, 'avg', metric !== 'grade', 'rank'); rows.sort((a, b) => a.rank - b.rank || (a.class - b.class) || (a.no - b.no));
  return { n: rows.length, skipped: students.length - rows.length, rows, metric, note: '석차등급은 낮을수록 앞입니다. Z점수·원점수는 높을수록 앞이며 원점수·과목평균·표준편차가 입력된 과목만 계산하며 Z가 높을수록 평균보다 잘한 것입니다. 교과 조합은 과목의 교과 칸이 있어야 합니다. 합격 판단이 아닙니다.' };
}
// 내신 등급 향상 예측: 과목 하나의 등급을 목표까지 올렸을 때 전체 평균등급과(요강 산식 확인 전형의) 교과 점수 변화
export function improvementSim(subjects, rules, programs) {
  const L = (subjects || []).filter(x => x.grade >= 1 && x.grade <= 9 && x.credit > 0); if (!L.length) return { error: '과목별 등급·단위수 입력이 필요합니다' };
  const base = avgGradeKorea(L), rows = [];
  L.forEach((x, i) => { if (x.grade <= 1) return; const alt = L.map((y, j) => (j === i ? { ...y, grade: y.grade - 1 } : y)), avg = avgGradeKorea(alt);
    const diffs = (programs || []).map(p => { const a = susiNaesin(rules, { subjects: L }, p), b = susiNaesin(rules, { subjects: alt }, p); return a.status === 'ok' && b.status === 'ok' ? { univ: p.univ, type: p.type, delta: Math.round((b.score - a.score) * 100) / 100 } : null; }).filter(Boolean);
    rows.push({ index: i, name: x.name || `${i + 1}번째 과목`, from: x.grade, to: x.grade - 1, credit: x.credit, avg, delta: avg - base, scoreDeltas: diffs }); });
  rows.sort((a, b) => a.delta - b.delta); return { base, rows, note: '과목 하나의 등급이 한 단계 오를 때의 변화입니다(이수단위가 클수록 평균에 큰 영향). 추정 시뮬레이션이며 합격 판단이 아닙니다.' };
}
// 교과-수능 등급차 분포: 내신 평균등급(반올림)에서 수능 영역 등급을 뺀 값별 인원
export function gradeGapDistribution(students, area = 'ko') {
  const f = { ko: s => s.suneung.ko.g, ma: s => s.suneung.ma.g, en: s => s.suneung.en, t1: s => s.suneung.t1.g, t2: s => s.suneung.t2.g }[area], bins = {}; let n = 0;
  for (const s of students) { const a = s.naesin && s.naesin.avgGrade != null ? s.naesin.avgGrade : (s.naesin && s.naesin.subjects && s.naesin.subjects.length ? avgGradeKorea(s.naesin.subjects) : null), b = f(s); if (a == null || !(b >= 1)) continue; const d = Math.round(a) - b; bins[d] = (bins[d] || 0) + 1; n++; }
  return { n, bins: Object.keys(bins).map(Number).sort((a, b) => a - b).map(d => ({ gap: d, count: bins[d] })), note: '등급차 = 내신 평균등급(반올림) − 수능 영역 등급. 양수면 수능이 내신보다 좋은 쪽입니다.' };
}
// 영역별 응시 현황(선택과목별 인원)
export function participation(students) {
  const out = { 국어: {}, 수학: {}, 탐구: {} }; for (const s of students) { const u = s.suneung; out.국어[u.ko.sel || '미선택'] = (out.국어[u.ko.sel || '미선택'] || 0) + 1; out.수학[u.ma.sel || '미선택'] = (out.수학[u.ma.sel || '미선택'] || 0) + 1; for (const t of [u.t1, u.t2]) if (t && t.sub) out.탐구[t.sub] = (out.탐구[t.sub] || 0) + 1; }
  return { n: students.length, areas: Object.entries(out).map(([k, v]) => ({ area: k, rows: Object.entries(v).sort((a, b) => b[1] - a[1]).map(([sub, count]) => ({ sub, count })) })), note: '탐구는 탐구1·탐구2 응시 건수입니다.' };
}
// 수능/모의 영역별 등급컷: 등급별 표준점수 최저(그 등급 학생 중 가장 낮은 값) — 반 규모에서 계산한 참고값
export function gradeCuts(students) {
  const A = [['국어', s => s.suneung.ko], ['수학', s => s.suneung.ma], ['탐구1', s => s.suneung.t1], ['탐구2', s => s.suneung.t2]];
  return A.map(([k, f]) => { const cuts = new Array(9).fill(null); for (const s of students) { const o = f(s); if (o.g >= 1 && o.g <= 9 && o.s != null) cuts[o.g - 1] = cuts[o.g - 1] == null ? o.s : Math.min(cuts[o.g - 1], o.s); } return { area: k, cuts }; });
}
// 지원경향(우리 학교): 상담 기록(book)의 지원·관심 항목을 대학·전형·모집단위별로 센다
export function applyTrends(book, { season = '' } = {}) {
  const m = new Map(); for (const id of Object.keys(book || {})) for (const it of (book[id].interest || [])) { if (season && it.season && it.season !== season) continue; const k = [it.univ, it.type, it.dept].join('|'), e = m.get(k) || { univ: it.univ, type: it.type, dept: it.dept, interest: 0, applied: 0 }; e.interest++; if (it.result && it.result !== '미정') e.applied++; m.set(k, e); }
  return { rows: [...m.values()].sort((a, b) => b.applied - a.applied || b.interest - a.interest || a.univ.localeCompare(b.univ)), note: '이 브라우저에 저장된 상담 기록(가상 학생)만 집계합니다. 다른 학교 학생의 지원 현황이 아닙니다.' };
}
// 생활기록부 글자·바이트 점검(NEIS 방식: 한글 3바이트, 영문·숫자·기호·공백 1바이트, 줄바꿈 2바이트). 입력 글은 저장하지 않는다.
export function neisBytes(text) { let b = 0, chars = 0; for (const ch of String(text || '')) { chars++; b += ch === '\n' ? 2 : ch === '\r' ? 0 : ch.codePointAt(0) > 0x7f ? 3 : 1; } return { chars, bytes: b }; }
// 가상 내신 과목(시험용): 학생 번호로 결정되는 지어낸 값
export function sampleNaesinCsv(students) {
  const S = [['국어', '문학'], ['국어', '독서'], ['수학', '수학I'], ['수학', '수학II'], ['영어', '영어I'], ['사회', '통합사회'], ['과학', '통합과학'], ['사회', '한국사']], rows = [];
  students.forEach((s, k) => S.forEach(([g, n], j) => { const gr = 1 + ((k * 3 + j * 5) % 5); rows.push([s.class, s.no, s.name, '1-' + (1 + (j % 2)), g, n, '공통', gr, 3 + (j % 2), 95 - gr * 8, 70, 12]); }));
  return ['반,번호,이름,학기,교과,과목,구분,등급,단위수,원점수,과목평균,표준편차', ...rows.map(r => r.join(','))].join('\n');
}
