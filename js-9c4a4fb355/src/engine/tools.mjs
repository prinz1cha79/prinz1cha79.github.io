// 로컬 LLM(도구 호출 형식)이 같은 계산을 부르는 입구. 화면 없이 동작한다. 외부 전송 없음.
import { computeConversion } from './calc.mjs';
import { toCalcStudent } from './student.mjs';
import { classStats, rankList, choiStatus } from './stats.mjs';
import { search as findPrograms } from './finder.mjs';
import { cardOf } from './consult.mjs';
import { trendOf, classTrend } from './trend.mjs';
import { naesinStats, trackAnalysis, comboReport, susiGyogwaReport } from './report.mjs';
import { comboDistribution, totalRank, firstGradeStats, combinationGrades, computableUniversities } from './combo-stats.mjs';
import { termTrend, subjectVsCsat, binDistribution, customCsatRank } from './rank2.mjs';
import { susiRankList, naesinRankList, improvementSim, gradeGapDistribution, participation, applyTrends, neisBytes } from './rank-tools.mjs';
import { choiForStudent, predictGrade, ratioTable, parseApplications } from './susi-tools.mjs';
import { examPredict, csatMinCheck, gradeFromRank } from './predict.mjs';
import { programFor, evaluateChoi, checkApplications, findConflicts } from './susi.mjs';
// 학생 찾기: studentId, 또는 이름(+반·번호). 이름이 겹치면 후보를 돌려줘 고르게 한다.
export function resolveStudent(state, args) {
  const S = state.students, a = args || {};
  if (a.studentId != null && a.studentId !== '') { const s = S.find(x => x.id === String(a.studentId)); if (s) return { student: s }; }
  const nm = String(a.name ?? a.studentName ?? a.studentId ?? '').trim();
  if (!nm) return { error: '학생 id 또는 이름이 필요합니다' };
  let c = S.filter(x => x.name === nm); if (!c.length) c = S.filter(x => x.name.includes(nm));
  if (a.class != null) c = c.filter(x => x.class === Number(a.class)); if (a.no != null) c = c.filter(x => x.no === Number(a.no));
  if (c.length === 1) return { student: c[0] };
  if (!c.length) return { error: '학생을 찾을 수 없습니다' };
  return { error: '이름이 겹칩니다. 아래 후보 중 id를 골라 다시 호출하세요', candidates: c.slice(0, 10).map(x => ({ id: x.id, name: x.name, class: x.class, no: x.no })) };
}
// 대학알리미 공시 지표(경쟁률·충원율·등록률). 합격 커트라인이 아니다.
export function universityIndicators(alimi, q) {
  const recs = (alimi && alimi.records) || []; const k = String(q || '').replace(/\s/g, '');
  const rows = recs.filter(r => !k || r.univ.replace(/\s/g, '').includes(k) || k.includes(r.univ.replace(/대학교$/, '')));
  return { count: rows.length, note: '합격 커트라인이 아닙니다. 대학 전체 지표(' + (alimi && alimi.meta ? '공시년도 ' + alimi.meta.svyYr : '') + ')' + (rows.length ? '' : ' — 근거 없음(공시 자료에서 찾지 못함)'), rows: rows.slice(0, 30).map(r => ({ univ: r.univ, estb: r.estb, year: r.year, competition: r.competition, fillRate: r.fillRate, regRate: r.regRate, source: r.source })) };
}
export const toolSpecs = [
  { name: 'search_units', description: '대학·모집단위 자료를 검색한다(대학 이름, 학과 낱말, 전형 이름 일부).', input_schema: { type: 'object', properties: { univ: { type: 'string' }, dept: { type: 'string' }, type: { type: 'string' }, group: { type: 'string', enum: ['가', '나', '다', '군외'] } } } },
  { name: 'compute_conversion', description: '학생 한 명과 모집단위 하나의 대학별 환산점수를 계산한다. 계산 보류 자료는 숫자 대신 사유를 돌려준다.', input_schema: { type: 'object', properties: { studentId: { type: 'string', description: '학생 id 또는 이름' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' }, unitId: { type: 'number' } }, required: ['unitId'] } },
  { name: 'check_choi', description: '수시 전형의 수능최저학력기준 충족 여부를 판정한다(요강으로 확인한 대학만, 아니면 미지원).', input_schema: { type: 'object', properties: { studentId: { type: 'string', description: '학생 id 또는 이름' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' }, univ: { type: 'string' }, type: { type: 'string' }, dept: { type: 'string' } }, required: ['studentId', 'univ', 'type'] } },
  { name: 'check_applications', description: '수시 지원 목록의 횟수(6회)·같은 전형 중복을 점검한다.', input_schema: { type: 'object', properties: { applications: { type: 'array' } }, required: ['applications'] } },
  { name: 'find_conflicts', description: '수시 시험·면접 날짜가 겹치는 지원을 찾는다.', input_schema: { type: 'object', properties: { events: { type: 'array' } }, required: ['events'] } },
  { name: 'class_stats', description: '저장된 학생 전체의 영역별 평균·등급 분포·선택과목별 평균을 돌려준다(학급·학교 통계).', input_schema: { type: 'object', properties: {} } },
  { name: 'rank_list', description: '국수탐 표준점수 합으로 석차연명부를 만든다.', input_schema: { type: 'object', properties: {} } },
  { name: 'choi_students', description: '수시 전형의 수능최저를 충족하는 학생 명단(최저 충족 현황)을 돌려준다.', input_schema: { type: 'object', properties: { univ: { type: 'string' }, type: { type: 'string' }, dept: { type: 'string' }, college: { type: 'string' } }, required: ['univ', 'type'] } },
  { name: 'consult_card', description: '학생 한 명의 관심 대학·지원 결과·상담 기록(개인 상담표 내용)을 돌려준다. 읽기만 한다.', input_schema: { type: 'object', properties: { studentId: { type: 'string', description: '학생 id 또는 이름' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' } }, required: [] } },
  { name: 'find_programs', description: '2028 시행계획과 2027 요강 규칙에서 대학·전형 분류(학생부교과·종합·논술·체육·실기·기회균형·농어촌)로 찾는다. 자료 종류(시행계획은 요강이 아님)와 출처를 함께 돌려준다.', input_schema: { type: 'object', properties: { q: { type: 'string' }, category: { type: 'string' } } } },
  { name: 'student_trend', description: '학생 한 명의 학력평가·모의평가 회차별 성적과 영역별 등급 변화(마지막-처음, 음수면 향상)를 돌려준다. 읽기만 한다.', input_schema: { type: 'object', properties: { studentId: { type: 'string', description: '학생 id 또는 이름' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' } }, required: [] } },
  { name: 'class_trend', description: '저장된 학생 전체의 회차별 영역 평균 등급 추이를 돌려준다.', input_schema: { type: 'object', properties: {} } },
  { name: 'university_indicators', description: '대학알리미 공시 지표(정원내 신입생 경쟁률·신입생 충원율·입학전형 최종 등록률)를 대학 이름으로 조회한다. 합격 커트라인이 아니라 대학 전체 참고 지표다.', input_schema: { type: 'object', properties: { univ: { type: 'string' } }, required: [] } },
  { name: 'naesin_stats', description: '저장된 학생의 내신 평균등급 분포·평균·표준편차·Z점수·학급별 평균 일람표를 돌려준다.', input_schema: { type: 'object', properties: {} } },
  { name: 'track_analysis', description: '인문/자연 계열별 국수탐 표준점수 합 기준 평균·계열 내 순위를 돌려준다(탐구 과목으로 계열 구분).', input_schema: { type: 'object', properties: {} } },
  { name: 'combo_report', description: '학생 한 명의 수능 환산점+내신(교과) 점수 합계를, 내신 산식을 요강으로 확인한 모집단위만 돌려준다. 합격 판단이 아닌 참고 정보.', input_schema: { type: 'object', properties: { studentId: { type: 'string' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' }, univ: { type: 'string' } }, required: [] } },
  { name: 'susi_gyogwa', description: '학생 한 명의 수시 교과 반영 점수를, 요강으로 산식을 확인한 수시 전형(고려대 학교추천·경북대 등)만 돌려준다. 참고 정보이며 합격 판단이 아니다.', input_schema: { type: 'object', properties: { studentId: { type: 'string' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' }, univ: { type: 'string' } }, required: [] } },
  { name: 'susi_info', description: '수시 전형의 학생부종합 평가방법(서류·면접 평가요소와 배점)과 정시 이월 규칙을 요강 기준으로 돌려준다. 요강으로 확인한 전형만, 없으면 근거 없음. 합격 판단이 아니다.', input_schema: { type: 'object', properties: { univ: { type: 'string' }, type: { type: 'string' } }, required: [] } },
  { name: 'choi_programs', description: '학생 한 명이 요강으로 확인한 모든 수시 전형의 수능최저를 충족하는지(학생→대학) 돌려준다. 참고 정보이며 합격 판단이 아니다.', input_schema: { type: 'object', properties: { studentId: { type: 'string' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' }, univ: { type: 'string' }, dept: { type: 'string' }, college: { type: 'string' } }, required: [] } },
  { name: 'predict_grade', description: '중간·기말 원점수와 과목 평균·표준편차로 석차등급을 추정한다(정규분포 가정, 추정치).', input_schema: { type: 'object', properties: { score: { type: 'number' }, mean: { type: 'number' }, sd: { type: 'number' } }, required: ['score', 'mean', 'sd'] } },
  { name: 'ratio_table', description: '정시 공개 모집단위의 국·수·영·탐 반영영역 비율을 대학별로 보여 준다.', input_schema: { type: 'object', properties: { univ: { type: 'string' }, group: { type: 'string' } }, required: [] } },
  { name: 'combo_stats', description: '수능+내신 조합 분석: 내신×수능 등급 분포표, 종합 참고 석차, 영역별 1등급 인원을 돌려준다(저장된 가상 학생 전체).', input_schema: { type: 'object', properties: {}, required: [] } },
  { name: 'computable_universities', description: '학생 한 명의 점수가 계산되는 대학 목록(정시 모집단위 수·수시 교과 전형 수).', input_schema: { type: 'object', properties: { studentId: { type: 'string' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' } }, required: [] } },
  { name: 'susi_rank', description: '요강 산식을 확인한 수시 전형 하나에서 저장된 학생의 교과 점수 교내 석차(수시 석차연명부)를 돌려준다.', input_schema: { type: 'object', properties: { univ: { type: 'string' }, type: { type: 'string' } }, required: ['univ', 'type'] } },
  { name: 'naesin_rank', description: '내신 평균등급 석차연명부(교과 조합: 전과목·국영수·국영수사·국영수과·국영수사과, 단위수 반영 여부).', input_schema: { type: 'object', properties: { combo: { type: 'string' }, weighted: { type: 'boolean' } }, required: [] } },
  { name: 'improvement_sim', description: '학생 한 명의 과목 하나 등급이 한 단계 오를 때 내신 평균등급과 수시 교과 점수 변화를 계산한다(추정 시뮬레이션).', input_schema: { type: 'object', properties: { studentId: { type: 'string' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' } }, required: [] } },
  { name: 'grade_gap', description: '내신 평균등급(반올림)−수능 영역 등급 차이의 인원 분포(area: ko·ma·en·t1·t2).', input_schema: { type: 'object', properties: { area: { type: 'string' } }, required: [] } },
  { name: 'participation', description: '수능 선택과목(국어·수학·탐구)별 응시 현황.', input_schema: { type: 'object', properties: {}, required: [] } },
  { name: 'apply_trends', description: '이 학교(저장된 상담 기록)의 대학·전형·모집단위별 관심·지원 집계. 다른 학교 자료가 아니다.', input_schema: { type: 'object', properties: {}, required: [] } },
  { name: 'neis_bytes', description: '글의 글자 수와 나이스 방식 바이트 수(한글 3, 영문·숫자 1, 줄바꿈 2)를 계산한다.', input_schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'custom_rank', description: '맞춤형 수능 석차: 반영 영역(ko·ma·en·t1·t2), 점수 유형(s 표준·p 백분위·g 등급), 탐구 처리(sum·avg·top)로 교내 참고 석차.', input_schema: { type: 'object', properties: { areas: { type: 'array' }, metric: { type: 'string' }, tam: { type: 'string' } }, required: [] } },
  { name: 'subject_vs_csat', description: '교과(국어·수학·영어·사회·과학)별 내신 평균등급과 수능 영역 등급 비교(학급 평균).', input_schema: { type: 'object', properties: {}, required: [] } },
  { name: 'exam_grade', description: '석차와 응시인원으로 9등급/5등급을 계산하고 한 등급 위 석차 한계를 돌려준다.', input_schema: { type: 'object', properties: { subject: { type: 'string' }, rank: { type: 'number' }, n: { type: 'number' }, scheme: { type: 'number', enum: [9, 5] } }, required: ['rank', 'n'] } },
  { name: 'csat_min_check', description: '직접 입력한 수능 최저 규칙(상위 개수·등급 합·한국사)을 현재 학생들에 적용해 충족 여부를 돌려준다.', input_schema: { type: 'object', properties: { count: { type: 'number' }, sumMax: { type: 'number' }, hiMax: { type: 'number' }, tam: { type: 'string', enum: ['each', 'avg'] } }, required: ['count', 'sumMax'] } },
  { name: 'term_trend', description: '학생 한 명의 학기별 내신 평균등급 추이.', input_schema: { type: 'object', properties: { studentId: { type: 'string' }, name: { type: 'string' }, class: { type: 'number' }, no: { type: 'number' } }, required: [] } },
  { name: 'list_students', description: '저장된 학생(가명) 목록을 돌려준다. 점수는 돌려주지 않는다.', input_schema: { type: 'object', properties: {} } }
];
export function callTool(name, args, ctx) {
  const { state, units, dataset } = ctx;
  if (name === 'list_students') return { students: state.students.map(s => ({ id: s.id, name: s.name, class: s.class, no: s.no })) };
  if (name === 'search_units') {
    const hit = units.filter(u => (!args.univ || u.univ.includes(args.univ)) && (!args.dept || String(u.dept).includes(args.dept)) && (!args.type || String(u.type).includes(args.type)) && (!args.group || u.group === args.group));
    return { count: hit.length, units: hit.slice(0, 50).map(u => ({ id: u.id, univ: u.univ, group: u.group, type: u.type, dept: u.dept, source: u.source.kind })) };
  }
  if (name === 'compute_conversion') {
    const rs = resolveStudent(state, args); if (!rs.student) return rs; const s = rs.student;
    const u = units.find(x => String(x.id) === String(args.unitId)); if (!u) return { error: '모집단위를 찾을 수 없습니다' };
    const r = computeConversion(u, toCalcStudent(s), dataset);
    return { unitId: u.id, univ: u.univ, dept: u.dept, status: r.status, conv: r.conv, reasons: r.reasons, notes: r.notes, source: u.source };
  }
  if (name === 'check_choi') {
    const rs = resolveStudent(state, args); if (!rs.student) return rs; const s = rs.student;
    const p = programFor(ctx.susiRules || { programs: [] }, args); const r = evaluateChoi(p, toCalcStudent(s), args.dept || '', args.college || '');
    return { ...r, source: p ? p.source : null };
  }
  if (name === 'student_trend') { const rs = resolveStudent(state, args); if (!rs.student) return rs; const s = rs.student; const t = trendOf(ctx.exams || {}, s.id); return { exams: [...t], change: t.change, note: t.length ? '' : '입력된 학력평가 회차가 없습니다(근거 없음)' }; }
  if (name === 'class_trend') return { rows: classTrend(ctx.exams || {}, state.students) };
  if (name === 'university_indicators') return universityIndicators(ctx.alimi, args.univ);
  if (name === 'naesin_stats') return naesinStats(state.students);
  if (name === 'track_analysis') return trackAnalysis(state.students);
  if (name === 'combo_report') { const rs = resolveStudent(state, args); if (!rs.student) return rs; return comboReport(rs.student, units, dataset, ctx.naesinRules || { rules: [] }, { univ: args.univ || '' }); }
  if (name === 'susi_gyogwa') { const rs = resolveStudent(state, args); if (!rs.student) return rs; return susiGyogwaReport(rs.student, ctx.susiRules, { univ: args.univ || '' }); }
  if (name === 'susi_info') { const rows = ((ctx.susiRules && ctx.susiRules.programs) || []).filter(p => (p.evaluation || p.carryover) && (!args.univ || p.univ.includes(args.univ)) && (!args.type || p.type.includes(args.type))).map(p => ({ univ: p.univ, type: p.type, evaluation: p.evaluation || null, carryover: p.carryover || null })); return { count: rows.length, note: rows.length ? '참고 정보이며 합격 판단이 아닙니다.' : '근거 없음(요강으로 확인한 전형이 없습니다)', rows }; }
  if (name === 'choi_programs') { const rs = resolveStudent(state, args); if (!rs.student) return rs; return choiForStudent(rs.student, ctx.susiRules, { dept: args.dept || '', college: args.college || '', univ: args.univ || '' }); }
  if (name === 'predict_grade') return predictGrade(Number(args.score), Number(args.mean), Number(args.sd));
  if (name === 'ratio_table') { const r = ratioTable(units, args); return { ...r, rows: r.rows.slice(0, 60) }; }
  if (name === 'combo_stats') return { distribution: comboDistribution(state.students), total: totalRank(state.students), firstGrade: firstGradeStats(state.students) };
  if (name === 'computable_universities') { const rs = resolveStudent(state, args); if (!rs.student) return rs; return computableUniversities(rs.student, units, dataset, ctx.susiRules); }
  if (name === 'susi_rank') { const p = programFor(ctx.susiRules || { programs: [] }, args); if (!p || !p.gyogwa) return { error: '미지원 — 교과 산식을 요강으로 확인한 전형이 아닙니다' }; return { ...susiRankList(state.students, p, ctx.susiRules), source: p.source }; }
  if (name === 'naesin_rank') return naesinRankList(state.students, { combo: args.combo || '전과목', weighted: args.weighted !== false });
  if (name === 'improvement_sim') { const rs = resolveStudent(state, args); if (!rs.student) return rs; return improvementSim((rs.student.naesin && rs.student.naesin.subjects) || [], ctx.susiRules, ((ctx.susiRules && ctx.susiRules.programs) || []).filter(p => p.gyogwa)); }
  if (name === 'grade_gap') return gradeGapDistribution(state.students, args.area || 'ko');
  if (name === 'participation') return participation(state.students);
  if (name === 'apply_trends') return applyTrends(ctx.book || {});
  if (name === 'neis_bytes') return neisBytes(args.text);
  if (name === 'custom_rank') return customCsatRank(state.students, { areas: args.areas || ['ko', 'ma', 't1', 't2'], metric: args.metric || 's', tam: args.tam || 'sum' });
  if (name === 'subject_vs_csat') return { rows: subjectVsCsat(state.students) };
  if (name === 'exam_grade') { const p = examPredict([{ subject: args.subject || '과목', rank: args.rank, n: args.n }], args.scheme === 5 ? 5 : 9); return p.errors.length ? { error: p.errors[0] } : { ...p.rows[0], grade: gradeFromRank(args.rank, args.n, args.scheme === 5 ? 5 : 9) }; }
  if (name === 'csat_min_check') { const c = csatMinCheck((state && state.students) || [], { count: args.count, sumMax: args.sumMax, hiMax: args.hiMax ?? null, tam: args.tam || 'each' }); return { ok: c.ok, n: c.n, rows: c.rows.map(r => ({ name: r.name, ok: r.ok, reason: r.reason })), note: c.note }; }
  if (name === 'term_trend') { const rs = resolveStudent(state, args); if (!rs.student) return rs; return { rows: termTrend((rs.student.naesin && rs.student.naesin.subjects) || []) }; }
  if (name === 'class_stats') return classStats(state.students);
  if (name === 'rank_list') return { rows: rankList(state.students) };
  if (name === 'choi_students') { const p = programFor(ctx.susiRules || { programs: [] }, args); if (!p) return { error: '미지원 — 요강으로 확인한 전형이 아닙니다' }; return { ...choiStatus(p, state.students, args.dept || '', args.college || ''), source: p.source }; }
  if (name === 'consult_card') { const rs = resolveStudent(state, args); if (!rs.student) return rs; const s = rs.student; return cardOf(ctx.book || {}, s); }
  if (name === 'find_programs') { const rows = findPrograms({ susi2028: ctx.susi2028, susi: ctx.susiRules }, args); return { count: rows.length, note: rows.length ? '' : '근거 없음(공식 자료에서 찾지 못했습니다)', rows: rows.slice(0, 30) }; }
  if (name === 'check_applications') return checkApplications(ctx.susiRules, args.applications);
  if (name === 'find_conflicts') return { conflicts: findConflicts(ctx.susiRules, args.events) };
  return { error: '알 수 없는 도구: ' + name };
}
