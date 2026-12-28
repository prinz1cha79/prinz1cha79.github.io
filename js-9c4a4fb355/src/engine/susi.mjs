import { finalSchoolsGyogwa } from './susi-final-schools-2027.mjs';
import { verifiedGyogwa, verifiedChoi } from './susi-verified-2027.mjs';
import { regionalGyogwa } from './susi-regional-2027.mjs';
import { finalistGyogwa } from './susi-finalists-2027.mjs';
// 수시 지원 분석: 수능최저 충족 판정, 지원 횟수·중복 점검, 시험·면접 날짜 겹침, 학생부 교과 환산(요강으로 확인한 대학만).
import { adjustedGrade } from './naesin.mjs';
import { extraGyogwa } from './susi-extra.mjs';
import { extra512, subjectGroup } from './susi-512.mjs';
import { batchGyogwa } from './susi-batch-2027.mjs';
import { nextGyogwa } from './susi-next-2027.mjs';
import { reviewGyogwa } from './susi-review-2027.mjs';
import { TAM_SUB } from './student.mjs';
export function programFor(rules, { univ, type }) {
  return (rules.programs || []).find(p => p.univ === univ && p.type === type) || null;
}
const sumLowest = (arr, n) => arr.slice().sort((a, b) => a - b).slice(0, n).reduce((a, b) => a + b, 0);
const exactDept = text => String(text || '').normalize('NFKC').replace(/\s+/g,'');
const deptName = text => String(text || '').normalize('NFKC').replace(/\s+/g, '').replace(/\(.*\)$/, '');
const pending = label => ({ status: 'need-input', ok: null, label: '계산 보류 — ' + label });
const subjectKey = name => String(name || '').normalize('NFKC').replace(/[\s·]/g, '').toUpperCase();
const academicSubjects = new Set(TAM_SUB.map(subjectKey));
const scienceSubjects = new Set(TAM_SUB.filter(name => /^(물리|화학|생명|지구)/.test(name)).map(subjectKey));
const validGrade = grade => Number.isInteger(grade) && grade >= 1 && grade <= 9;
export function evaluateChoi(program, stu, dept = '', college = '', naesin = null) {
  if (!program) return { status: 'unsupported', label: '미지원 — 요강으로 확인한 전형이 아닙니다' };
  const target = program.gyogwa?.method === 'final-schools-2027' ? exactDept(dept) : deptName(dept);
  if (program.requireDept && !target) return pending('모집단위를 입력해 주세요.');
  if (program.gyogwa?.method === 'verified-2027') {
    if (!program.deptOnly.includes(target)) return pending('해당 전형의 모집단위를 확인해 주세요.');
    return verifiedChoi(program, stu, target);
  }
  if (program.gyogwa?.method === 'regional-2027') {
    if (program.gyogwa.holdDept?.some(name=>target.includes(name))) return pending(program.gyogwa.holdReason);
    if (program.gyogwa.deptScoped&&!program.deptOnly.includes(target)) return pending('전형별 모집단위와 지원 자격을 확인해 주세요.');
    if (program.gyogwa.kind==='sw'&&target==='수학교육과') {
      const raw=String(stu.ma?.sel??'').replace(/\s+/g,'');
      if (!validGrade(stu.ma?.g)||!['확률과통계','미적분','기하'].includes(raw)) return pending('수학 선택과목과 등급을 확인해 주세요.');
      const limit=raw==='확률과통계'?(program.type==='지역인재전형'?3:2):4;
      const ok=stu.ma.g<=limit;
      return {status:'ok',ok,label:raw+' '+stu.ma.g+'등급 (기준 '+limit+') — '+(ok?'충족':'미충족')};
    }
    if (program.choi?.some(r=>r.when?.deptExact?.includes(target)&&!r.none) &&
        (![stu.ko?.g,stu.ma?.g,stu.en].every(validGrade) ||
         ![stu.t1,stu.t2].every(t=>validGrade(t?.g)&&academicSubjects.has(subjectKey(t.sub))) ||
         subjectKey(stu.t1?.sub)===subjectKey(stu.t2?.sub))) return pending('수능 영역별 등급과 서로 다른 사탐·과탐 2과목을 확인해 주세요. 직탐·미응시는 별도입니다.');
  }
  if (program.gyogwa?.method === 'final-schools-2027') {
    if (!program.deptOnly.includes(target)) return pending('해당 전형의 모집단위를 확인해 주세요.');
    if (program.gyogwa.minimum) return dcathMinimum(program, stu, naesin);
  }
  if (program.gyogwa?.method === 'finalists-2027') {
    if (program.gyogwa.holdDept?.some(name => target.includes(name))) return pending(program.gyogwa.holdReason);
    if (program.gyogwa.deptScoped && !program.deptOnly.includes(target)) return pending('전형별 모집단위를 확인해 주세요.');
    if (program.gyogwa.kind === 'knue') return knueChoi(stu,target);
    if (program.gyogwa.kind === 'yongin' && ![stu.ko?.g,stu.ma?.g,stu.en].every(validGrade)) return pending('국어·수학·영어 등급을 확인해 주세요.');
  }
  if (program.deptOnly && !program.deptOnly.some(d => dept.includes(d)) && dept) return { status: 'unsupported', label: '미지원 — 이 모집단위는 요강 확인 대상이 아닙니다' };
  if (!program.choi || !program.choi.length) return { status: 'none', ok: true, label: '수능최저학력기준 없음(요강 확인)' };
  const needCollege = program.choi.some(r => r.when && r.when.collegeOnly);
  const rule = program.choi.find(r => { const w = r.when || {}; if (w.deptExact) return w.deptExact.includes(target); if (w.deptOnly) return dept && w.deptOnly.some(d => dept.includes(d)); if (w.collegeOnly) return college && w.collegeOnly.some(c => college.includes(c)); if (w.deptExclude) return !w.deptExclude.some(d => dept.includes(d)); return true; });
  if (!rule) {
    if (needCollege && !college) return { status: 'need-input', ok: null, label: '입력 필요: 단과대(모집단위가 속한 대학)' };
    return { status: 'unsupported', label: '미지원 — 해당 모집단위 기준을 찾지 못했습니다' };
  }
  if (rule.hold) return { status: 'need-input', ok: null, label: '확인 필요: ' + rule.hold };
  if (rule.none) return { status: 'none', ok: true, label: '수능최저학력기준 없음(요강 확인)' };
  if (rule.mathSubjects) {
    const choice = String(stu.ma?.sel || '').replace(/\s+/g, '');
    if (choice === '확률과통계') return { status: 'ok', ok: false, label: '수학 미적분·기하 필수 → 미충족' };
    if (!rule.mathSubjects.includes(choice)) return pending('수학 선택과목(미적분·기하)을 입력해 주세요.');
  }
  const miss = []; const g = { 국: stu.ko && stu.ko.g, 수: stu.ma && stu.ma.g, 영: stu.en };
  let areas = rule.areas;
  const entries = [stu.t1, stu.t2];
  if (rule.holdVocational && entries.some(t => t?.sub?.startsWith('직업'))) return pending('직업탐구 등급을 확인할 수 있는 입력이 필요합니다.');
  let tams = entries.map(t => t?.g).filter(x => x != null);
  if (rule.tamGroup && !rule.skipTam) {
    const allowed = rule.tamGroup === 'science' ? scienceSubjects : academicSubjects;
    if (entries.some(t => t?.g != null && !academicSubjects.has(subjectKey(t.sub)) && !t.sub?.startsWith('직업'))) return pending('탐구 선택과목을 입력해 주세요.');
    const selected = entries.filter(t => allowed.has(subjectKey(t?.sub)));
    if (selected.some(t => !validGrade(t.g))) return pending('해당 탐구 과목의 등급을 입력해 주세요.');
    const count = rule.tamMode ? 2 : 1;
    const knownNoScience = rule.allowNoTam && !selected.length && entries.every(t => academicSubjects.has(subjectKey(t?.sub)) && validGrade(t.g))
      && new Set(entries.map(t => subjectKey(t.sub))).size === entries.length;
    if (knownNoScience) areas = areas.filter(a => a !== '탐');
    else if (!(rule.useL2 && count === 1 && validGrade(stu.l2?.g)) && new Set(selected.map(t => subjectKey(t.sub))).size < count) return pending(`${rule.tamGroup === 'science' ? '과학탐구' : '사회·과학탐구'} ${count}과목의 과목명과 등급을 확인해 주세요.`);
    if (rule.needBio && !selected.some(t => /^생명과학/.test(subjectKey(t.sub)))) return { status: 'ok', ok: false, label: '생명과학 Ⅰ·Ⅱ 중 1과목 필수 → 미충족' };
    tams = selected.map(t => t.g);
  }
  if (rule.useL2 && validGrade(stu.l2?.g)) tams.push(stu.l2.g);
  if (rule.tamMode) { g.탐 = tams.length >= 2 ? (rule.tamMode === 'avg' ? (tams[0] + tams[1]) / 2 : rule.tamMode === 'avg-round' ? Math.round((tams[0] + tams[1]) / 2 + 1e-9) : Math.floor((tams[0] + tams[1]) / 2)) : null; }
  else g.탐 = tams.length ? sumLowest(tams, rule.tamBest || 1) : null;
  if (rule.en12 && g.영 != null && g.영 <= 2) g.영 = 1;
  for (const a of areas) if (g[a] == null || (rule.tamGroup && a !== '탐' && !validGrade(g[a]))) miss.push(a);
  if (rule.hanguksaMax != null && (stu.hi == null || (rule.tamGroup && !validGrade(stu.hi)))) miss.push('한국사');
  if (miss.length) return { status: 'need-input', ok: null, label: '입력 필요: ' + miss.join(', ') };
  if ((rule.mathUp || rule.statUp) && areas.includes('수')) {
    const choice = String(stu.ma?.sel || '').replace(/\s+/g, '');
    if (!['미적분','기하','확률과통계'].includes(choice)) return pending('수학 선택과목을 입력해 주세요.');
    const rise = choice === '확률과통계' ? rule.statUp : rule.mathUp;
    g.수 = Math.max(1, g.수 - (rise || 0));
  }
  if (rule.statDown && /확/.test((stu.ma && stu.ma.sel) || '') && g.수 != null) g.수 += rule.statDown;   // 확률과 통계는 수학 등급을 낮춰 본다
  if (rule.any) {   // 여러 조건 중 하나라도 맞으면 충족
    const res = rule.any.map(a => { const m = a.must || []; const v = m.reduce((t, x) => t + g[x], 0) + sumLowest(a.areas.filter(x => !m.includes(x)).map(x => g[x]), a.pick - m.length); return { ...a, v, ok: v <= a.maxSum }; });
    const hit = res.find(x => x.ok) || res[0];
    return { status: 'ok', ok: hit.ok, sum: hit.v, maxSum: hit.maxSum, pick: hit.pick, hanguksa: stu.hi, hanguksaMax: null, detail: g,
      label: `${res.map(x => `${x.must.join('·')} 포함 ${x.pick}개 합 ${x.v}(기준 ${x.maxSum})`).join(' 또는 ')} → ${hit.ok ? '충족' : '미충족'}${rule.note ? ' · 참고: ' + rule.note : ''}` };
  }
  const must = rule.must || []; const rest = areas.filter(a => !must.includes(a)).map(a => g[a]);
  const sum = must.reduce((t, a) => t + g[a], 0) + sumLowest(rest, rule.pick - must.length);
  const sumOk = rule.eachMax != null ? sumLowest(rest, rule.pick - must.length) >= 0 && rest.slice().sort((a, b) => a - b).slice(0, rule.pick - must.length).every(v => v <= rule.eachMax) && must.every(a => g[a] <= rule.eachMax) : sum <= rule.maxSum, hOk = rule.hanguksaMax == null || stu.hi <= rule.hanguksaMax;
  const hTxt = rule.hanguksaMax != null ? ` · 한국사 ${stu.hi}등급 (기준 ${rule.hanguksaMax}등급 이내)`
    : rule.tamGroup ? '' : ' · 한국사 응시 필수';
  return { status: 'ok', ok: sumOk && hOk, sum, maxSum: rule.maxSum, pick: rule.pick, hanguksa: stu.hi, hanguksaMax: rule.hanguksaMax, detail: g,
    label: `${must.length ? must.join('·') + ' 포함 ' : ''}${areas.join('·')} 중 ${rule.pick}개 영역 ${rule.eachMax != null ? `각 ${rule.eachMax}등급 이내(등급 ${rest.slice().sort((a, b) => a - b).slice(0, rule.pick - must.length).join('·')})` : `등급 합 ${sum} (기준 ${rule.maxSum} 이내)`}${hTxt} → ${sumOk && hOk ? '충족' : '미충족'}${rule.note ? ' · 참고: ' + rule.note : ''}` };
}
export function checkApplications(rules, apps) {
  const b = rules.basic, ex = new Set(b.exemptKinds); const problems = [];
  const counted = apps.filter(a => !(a.kind && ex.has(a.kind))).length;
  const seen = new Map();
  for (const a of apps) { const k = a.univ + '|' + a.type; if (seen.has(k) && seen.get(k) !== a.dept) problems.push(`${a.univ} ${a.type}: 같은 전형에는 한 모집단위만 지원할 수 있습니다`); seen.set(k, a.dept); }
  if (counted > b.maxApplications) problems.push(`지원 횟수 ${counted}회 — ${b.maxApplications}회를 넘으면 ${b.maxApplications + 1}번째 지원서부터 무효입니다`);
  return { ok: problems.length === 0, counted, max: b.maxApplications, invalidFrom: counted > b.maxApplications ? b.maxApplications + 1 : null, problems, source: b.source };
}
function examOf(rules, ev) {
  if (ev.manual) return [{ ...ev.manual, kind: ev.type }];
  const p = programFor(rules, ev); if (!p) return null;
  let ex = p.exam || []; if (ev.track) { const t = ex.filter(e => !e.track || e.track === ev.track); ex = t; }
  return ex;
}
export function findConflicts(rules, events) {
  const list = [];
  events.forEach((ev, i) => { const ex = examOf(rules, ev); if (ex) ex.forEach(e => list.push({ i, ev, ...e })); });
  const out = [];
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const x = list[a], y = list[b]; if (x.i === y.i || x.date !== y.date) continue;
    out.push({ date: x.date, a: `${x.ev.univ} ${x.ev.type}`, b: `${y.ev.univ} ${y.ev.type}`, sameTime: !!(x.time && y.time && x.time === y.time), note: '같은 날 시험이 겹칩니다. 입실 시각·고사장을 대학 안내로 확인하세요' });
  }
  return out;
}
// 학교추천 교과 반영 점수 = 교과평균등급점수 × 0.9 (고려대 2027 수시 요강 13쪽)
export function susiNaesin(rules, naesin, program = programFor(rules, { univ: '고려대', type: '학교추천' }), dept = '') {
  if (!program || !program.gyogwa) return { status: 'unsupported', label: '미지원' };
  const target = program.gyogwa?.method === 'final-schools-2027' ? exactDept(dept) : deptName(dept);
  if (program.requireDept && !target) return pending('모집단위를 입력해 주세요.');
  if (program.gyogwa.holdDept?.some(name => target.includes(name))) return pending(program.gyogwa.holdReason);
  if (program.gyogwa.deptScoped && !program.deptOnly.some(name => target === name)) return pending('해당 전형의 모집단위를 확인해 주세요.');
  if (program.gyogwa.method === 'final-schools-2027') return finalSchoolsGyogwa(program, naesin ?? {}, target);
  if (program.gyogwa.method === 'finalists-2027') return finalistGyogwa(program, naesin ?? {}, target);
  if (program.gyogwa.method === 'verified-2027') return verifiedGyogwa(program, naesin ?? {}, target);
  if (program.gyogwa.method === 'regional-2027') return regionalGyogwa(program, naesin ?? {}, target);
  if (program.gyogwa.method === 'review-2027') return reviewGyogwa(program, naesin ?? {}, target);
  const scope = program.gyogwa.deptVariants;
  const exact = String(dept || '').normalize('NFKC').replace(/\s+/g, '');
  const variant = program.gyogwa.method === 'next-2027' && scope && Object.hasOwn(scope, exact)
    ? scope[exact]
    : scope?.[target];
  const ex = extraGyogwa(program, naesin) || extra512(program, naesin, variant) || batchGyogwa(program, naesin, variant) || nextGyogwa(program, naesin, variant); if (ex) return ex;
  if (program.gyogwa.method === 'point-avg') {
    const g = program.gyogwa, all = (naesin && naesin.subjects) || [];
    const L = all.filter(x => x.grade >= 1 && x.grade <= 9 && x.credit > 0);
    let C = g.careerPoints ? all.filter(x => g.careerPoints[x.achievement] != null && x.credit > 0).map(x => ({ p: g.careerPoints[x.achievement], c: x.credit })).sort((a, b) => b.p - a.p || b.c - a.c) : [];   // 진로선택(성취도 A·B·C) 요강 환산점수
    if (g.careerTop) C = C.slice(0, g.careerTop);
    const main = L.map(x => ({ p: g.points[x.grade], c: x.credit })), avg = a => a.reduce((s, x) => s + x.p * x.c, 0) / a.reduce((s, x) => s + x.c, 0);
    if (!main.length && (g.careerWeight || !C.length)) return { status: 'need-input', label: '과목별 등급·단위수 입력이 필요합니다' + (g.careerPoints ? '(진로선택은 성취도 A·B·C로 입력)' : '(진로선택 과목 제외)') };
    if (g.careerRequired && !C.length) return { status: 'need-input', label: '계산 보류 — 진로선택 과목(성취도 A·B·C) 입력이 없습니다. 요강에 진로과목 미이수 처리 규정이 없어 점수를 내지 않습니다(입학처 확인 필요)' };
    if (g.minGraded && L.length <= g.minGraded) return { status: 'ok', score: 0, max: g.max, source: program.source, note: `요강: 석차등급을 산출할 수 있는 반영과목이 ${g.minGraded}과목 이하이면 교과 0점 처리(입력된 석차등급 과목 ${L.length}개)` };
    const v = g.careerWeight ? (C.length && main.length ? avg(main) * (1 - g.careerWeight) + avg(C) * g.careerWeight : avg(main)) : avg(main.concat(C));
    let v2 = v;   // 명지대형: 반영교과 모든 이수과목(진로선택 포함) 이수단위 합×creditBonus 를 평균에 더하고 소수 넷째 자리 반올림 뒤 mult 배
    if (g.creditBonus) { const allC = L.reduce((a, x) => a + x.credit, 0) + all.filter(x => g.careerPoints && g.careerPoints[x.achievement] != null && x.credit > 0).reduce((a, x) => a + x.credit, 0); v2 = Math.round((v + g.creditBonus * allC) * 1000 + 1e-9) / 1000; }
    const sc = Math.round(v2 * (g.mult || 1) * 100 + 1e-9) / 100;
    return { status: 'ok', score: sc, max: program.gyogwa.max, source: program.source, note: g.note };
  }
  if (program.gyogwa.method === 'cu-gyogwa') {   // 대구가톨릭대: 상위 N과목 석차등급 환산점수 평균 × 전형유형별 승수(교과 가산점·진로선택·의예과·약학부 제외)
    const g = program.gyogwa, L = ((naesin && naesin.subjects) || []).filter(x => x.grade >= 1 && x.grade <= 9);
    if (!L.length) return { status: 'need-input', label: '과목별 등급 입력이 필요합니다(공통·일반선택 과목, 진로선택 제외)' };
    const pts = L.map(s => g.points[s.grade]).sort((a, b) => b - a).slice(0, g.topN), r2 = v => Math.round((v + 1e-9) * 100) / 100;
    const allNine = L.every(s => s.grade === 9), src = g.source || program.source;
    return { status: 'ok', score: allNine ? 0 : r2(pts.reduce((a, b) => a + b, 0) / pts.length * g.mult), max: g.max, source: src, note: `상위 ${g.topN}과목 평균×${g.mult}. 교과 가산점(최대 8점)·진로선택·의예과·약학부는 제외` };
  }
  if (program.gyogwa.method === 'yu-gyogwa') {   // 영남대: 교과성적(공통·일반선택 600+8×(11−전 학년 석차등급) + 진로선택 32+0.8×(11−환산등급)), 출결·서류평가는 제외
    const g = program.gyogwa, L = ((naesin && naesin.subjects) || []).filter(x => x.grade >= 1 && x.grade <= 9 && x.credit > 0);
    let x = L.length ? L.reduce((a, s) => a + s.grade * s.credit, 0) / L.reduce((a, s) => a + s.credit, 0) : naesin && naesin.avgGrade != null ? naesin.avgGrade : null;
    if (x == null) return { status: 'need-input', label: '내신 평균등급(또는 과목별 등급·단위수) 입력이 필요합니다' };
    x = Math.floor(x * 100 + 1e-9) / 100;   // 요강: 소수 셋째 자리에서 버림
    const r2 = v => Math.round((v + 1e-9) * 100) / 100, src = g.source || program.source;
    if (x >= 9) return { status: 'ok', avg: x, score: 0, max: g.max, source: src, note: '전 학년 석차등급 9등급: 교과성적 0점' };
    return { status: 'ok', avg: x, score: r2(g.base + g.slope * (11 - x) + g.careerBase + g.careerSlope * (11 - x)), max: g.max, source: src, note: '진로선택 성취도 입력이 없어 요강의 부족 과목 규칙(전 학년 석차등급 적용)으로 계산. 출결·서류평가 점수 제외' };
  }
  const LS = ((naesin && naesin.subjects) || []).filter(s => s.grade >= 1 && s.grade <= 9 && s.credit > 0);   // 과목별 입력이 있으면 단위수 가중 평균을 우선(화면에 넣은 과목과 점수가 어긋나지 않게)
  const x = LS.length ? LS.reduce((a, s) => a + s.grade * s.credit, 0) / LS.reduce((a, s) => a + s.credit, 0) : naesin && naesin.avgGrade != null ? naesin.avgGrade : null; if (x == null) return { status: 'need-input', label: '내신 평균등급 입력이 필요합니다' };
  const pts = Object.fromEntries(Object.entries(program.gyogwa.points).map(([k, v]) => [+k, v]));
  let s; if (x >= 9) s = 0; else { const n = Math.max(1, Math.floor(x)); s = (pts[n] - (pts[n + 1] ?? 0)) * (n + 1 - x) + (pts[n + 1] ?? 0); }
  return { status: 'ok', avg: x, score: s * program.gyogwa.multiplier, max: program.gyogwa.max, source: program.source };
}
void adjustedGrade;

// 과목별 내신 입력 줄("등급,단위수" 또는 진로선택 "A,단위수")을 과목 목록으로 바꾼다.
export function parseSubjectLines(text) {
  return String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map((l, i) => { const [g, c, ...rest] = l.split(/[,\t\s]+/); const credit = Number(c), name = '과목' + (i + 1);
    const tags = {}, nums = [];   // 뒤에 붙는 값: 숫자(원점수·성취비율), 교과(국·영·수·사·과·한·기), 공통/일선
    for (const t of rest) { if (t === '') continue; if (Number.isFinite(Number(t))) nums.push(Number(t)); else if (/^[123]-[12]$/.test(t)) tags.term = t; else if (t.startsWith('과목명=') && t.length>4) tags.name = t.slice(4).replaceAll('_',' '); else if (t === '공통') tags.common = true; else if (/^(일선|일반|선택)$/.test(t)) tags.common = false; else if (t === '전문') tags.professional = true; else if (t === '성취') tags.achievementOnly = true; else if (/^(m|math)$/i.test(t)) tags.math = true; else { const k = subjectGroup(t); if (k) tags.group = k; } }
    if (/^[ABC]$/i.test(g) || (tags.professional && /^[DE]$/i.test(g))) { const o = { name, achievement: g.toUpperCase(), credit, ...tags }; delete o.math; if (nums.length >= 3) o.ratio = nums.slice(0, 3); if (nums.length === 4) o.raw = nums[3]; return o; }
    const o = { name, grade: Number(g), credit, ...tags }; if (nums.length) o.raw = nums[0]; if (o.group === '수') o.math = true; return o; });
}
// 과목 한 줄 문자열(입력 줄과 같은 형식으로 되돌림)
export function subjectLineText(x) {
  const k = subjectGroup(x.group), tail = [...(k ? [k] : x.math ? ['수'] : []), ...(x.common === true ? ['공통'] : x.common === false ? ['일선'] : []), ...(x.professional ? ['전문'] : []), ...(x.achievementOnly ? ['성취'] : []), ...(x.term ? [x.term] : []), ...(x.name && !/^과목\d+$/.test(x.name) ? ['과목명='+x.name.replaceAll(' ','_')] : [])];
  return x.achievement ? [x.achievement, x.credit, ...(x.ratio || []), ...(x.ratio && x.raw != null ? [x.raw] : []), ...tail].join(',') : [x.grade, x.credit, ...(x.raw != null ? [x.raw] : []), ...tail].join(',');
}

function knueChoi(stu,dept) {
  const entries=[stu.t1,stu.t2];
  const names=entries.map(x=>subjectKey(x?.sub));
  const grades=[stu.ko?.g,stu.ma?.g,stu.en,stu.hi,...entries.map(x=>x?.g)];
  if (!grades.every(validGrade) || new Set(names).size!==2 || names.some(n=>!academicSubjects.has(n))) {
    return pending('국어·수학·영어·한국사와 서로 다른 사탐·과탐 두 과목의 이름과 등급을 확인해 주세요. 직탐은 별도 확인이 필요합니다.');
  }
  const majors={물리교육과:'물리학',화학교육과:'화학',생물교육과:'생명과학',지구과학교육과:'지구과학'};
  const allScience=['수학교육과','환경교육과'].includes(dept);
  const mathBonus=allScience||Object.hasOwn(majors,dept);
  const choice=String(stu.ma?.sel??'').replace(/\s+/g,'');
  if (mathBonus && !['미적분','기하','확률과통계'].includes(choice)) return pending('수학 선택과목을 확인해 주세요.');
  const scienceBonus=allScience ? names.every(n=>scienceSubjects.has(n)) : Boolean(majors[dept]&&names.some(n=>n.startsWith(majors[dept])));
  const adjustment=Number(mathBonus&&choice!=='확률과통계')+Number(scienceBonus);
  const total=grades[0]+grades[1]+grades[2]+(grades[4]+grades[5])/2-adjustment;
  return {status:'ok',ok:total<=12,sum:total,maxSum:12,pick:4,hanguksa:stu.hi,
    label:'국어·수학·영어·탐구 4합 '+total+' (기준 12, 가산 '+adjustment+') '+(total<=12?'충족':'미충족')};
}

function dcathMinimum(program, stu, naesin) {
  const kind=program.gyogwa.minimum;
  if (kind === 'school') {
    const component = naesin && finalSchoolsGyogwa(program,naesin,'신학과');
    if (component?.status!=='ok') return pending('성김대건전형A 교과환산 평균 5등급 이내 여부는 별도 확인해 주세요.');
    const ok = component.score>=240;
    return {status:'ok',ok,label:'교과 기준(수능 미사용): 환산등급 5등급 이내 '+(ok?'충족':'미충족')};
  }
  if (kind === 'none') return {status:'none',ok:true,label:'수능최저학력기준 없음(요강 확인)'};
  const entries=[stu.t1,stu.t2];
  const names=entries.map(t=>subjectKey(t?.sub));
  const grades=[stu.ko?.g,stu.ma?.g,stu.en,stu.hi,...entries.map(t=>t?.g)];
  if ([stu.ko,stu.ma,...entries].some(x=>x?.gradeInferred===true) || !grades.every(validGrade) ||
      new Set(names).size!==2 || names.some(name=>!academicSubjects.has(name))) {
    return pending('국어·수학·영어·한국사와 서로 다른 사탐·과탐 두 과목의 실제 수능 등급이 필요합니다.');
  }
  const tam=(grades[4]+grades[5])/2;
  const kim=kind==='kimB';
  const total=grades[0]+grades[1]+grades[2]+(kim?Math.floor(tam)+grades[3]:tam);
  const maxSum=kim?25:kind==='general'?6:18;
  const ok=total<=maxSum&&(kim||grades[3]<=3);
  const label=(kim?'5개':'4개')+' 영역 합 '+total+' (기준 '+maxSum+(kim?'':', 한국사 '+grades[3]+'/3등급')+') → '+(ok?'충족':'미충족');
  return {status:'ok',ok,sum:total,maxSum,label};
}
