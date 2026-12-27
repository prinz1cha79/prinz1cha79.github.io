// 로컬 LLM(도구 호출 형식)이 같은 계산을 부르는 입구. 화면 없이 동작한다. 외부 전송 없음.
import { computeConversion } from './calc.mjs';
import { toCalcStudent } from './student.mjs';
import { classStats, rankList, choiStatus } from './stats.mjs';
import { search as findPrograms } from './finder.mjs';
import { cardOf } from './consult.mjs';
import { trendOf, classTrend } from './trend.mjs';
import { programFor, evaluateChoi, checkApplications, findConflicts } from './susi.mjs';
export const toolSpecs = [
  { name: 'search_units', description: '대학·모집단위 자료를 검색한다(대학 이름, 학과 낱말, 전형 이름 일부).', input_schema: { type: 'object', properties: { univ: { type: 'string' }, dept: { type: 'string' }, type: { type: 'string' }, group: { type: 'string', enum: ['가', '나', '다', '군외'] } } } },
  { name: 'compute_conversion', description: '학생 한 명과 모집단위 하나의 대학별 환산점수를 계산한다. 계산 보류 자료는 숫자 대신 사유를 돌려준다.', input_schema: { type: 'object', properties: { studentId: { type: 'string' }, unitId: { type: 'number' } }, required: ['studentId', 'unitId'] } },
  { name: 'check_choi', description: '수시 전형의 수능최저학력기준 충족 여부를 판정한다(요강으로 확인한 대학만, 아니면 미지원).', input_schema: { type: 'object', properties: { studentId: { type: 'string' }, univ: { type: 'string' }, type: { type: 'string' }, dept: { type: 'string' } }, required: ['studentId', 'univ', 'type'] } },
  { name: 'check_applications', description: '수시 지원 목록의 횟수(6회)·같은 전형 중복을 점검한다.', input_schema: { type: 'object', properties: { applications: { type: 'array' } }, required: ['applications'] } },
  { name: 'find_conflicts', description: '수시 시험·면접 날짜가 겹치는 지원을 찾는다.', input_schema: { type: 'object', properties: { events: { type: 'array' } }, required: ['events'] } },
  { name: 'class_stats', description: '저장된 학생 전체의 영역별 평균·등급 분포·선택과목별 평균을 돌려준다(학급·학교 통계).', input_schema: { type: 'object', properties: {} } },
  { name: 'rank_list', description: '국수탐 표준점수 합으로 석차연명부를 만든다.', input_schema: { type: 'object', properties: {} } },
  { name: 'choi_students', description: '수시 전형의 수능최저를 충족하는 학생 명단(최저 충족 현황)을 돌려준다.', input_schema: { type: 'object', properties: { univ: { type: 'string' }, type: { type: 'string' }, dept: { type: 'string' }, college: { type: 'string' } }, required: ['univ', 'type'] } },
  { name: 'consult_card', description: '학생 한 명의 관심 대학·지원 결과·상담 기록(개인 상담표 내용)을 돌려준다. 읽기만 한다.', input_schema: { type: 'object', properties: { studentId: { type: 'string' } }, required: ['studentId'] } },
  { name: 'find_programs', description: '2028 시행계획과 2027 요강 규칙에서 대학·전형 분류(학생부교과·종합·논술·체육·실기·기회균형·농어촌)로 찾는다. 자료 종류(시행계획은 요강이 아님)와 출처를 함께 돌려준다.', input_schema: { type: 'object', properties: { q: { type: 'string' }, category: { type: 'string' } } } },
  { name: 'student_trend', description: '학생 한 명의 학력평가·모의평가 회차별 성적과 영역별 등급 변화(마지막-처음, 음수면 향상)를 돌려준다. 읽기만 한다.', input_schema: { type: 'object', properties: { studentId: { type: 'string' } }, required: ['studentId'] } },
  { name: 'class_trend', description: '저장된 학생 전체의 회차별 영역 평균 등급 추이를 돌려준다.', input_schema: { type: 'object', properties: {} } },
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
    const s = state.students.find(x => x.id === args.studentId); if (!s) return { error: '학생을 찾을 수 없습니다' };
    const u = units.find(x => String(x.id) === String(args.unitId)); if (!u) return { error: '모집단위를 찾을 수 없습니다' };
    const r = computeConversion(u, toCalcStudent(s), dataset);
    return { unitId: u.id, univ: u.univ, dept: u.dept, status: r.status, conv: r.conv, reasons: r.reasons, notes: r.notes, source: u.source };
  }
  if (name === 'check_choi') {
    const s = state.students.find(x => x.id === args.studentId); if (!s) return { error: '학생을 찾을 수 없습니다' };
    const p = programFor(ctx.susiRules || { programs: [] }, args); const r = evaluateChoi(p, toCalcStudent(s), args.dept || '', args.college || '');
    return { ...r, source: p ? p.source : null };
  }
  if (name === 'student_trend') { const s = state.students.find(x => x.id === args.studentId); if (!s) return { error: '학생을 찾을 수 없습니다' }; const t = trendOf(ctx.exams || {}, s.id); return { exams: [...t], change: t.change, note: t.length ? '' : '입력된 학력평가 회차가 없습니다(근거 없음)' }; }
  if (name === 'class_trend') return { rows: classTrend(ctx.exams || {}, state.students) };
  if (name === 'class_stats') return classStats(state.students);
  if (name === 'rank_list') return { rows: rankList(state.students) };
  if (name === 'choi_students') { const p = programFor(ctx.susiRules || { programs: [] }, args); if (!p) return { error: '미지원 — 요강으로 확인한 전형이 아닙니다' }; return { ...choiStatus(p, state.students, args.dept || '', args.college || ''), source: p.source }; }
  if (name === 'consult_card') { const s = state.students.find(x => x.id === args.studentId); if (!s) return { error: '학생을 찾을 수 없습니다' }; return cardOf(ctx.book || {}, s); }
  if (name === 'find_programs') { const rows = findPrograms({ susi2028: ctx.susi2028, susi: ctx.susiRules }, args); return { count: rows.length, note: rows.length ? '' : '근거 없음(공식 자료에서 찾지 못했습니다)', rows: rows.slice(0, 30) }; }
  if (name === 'check_applications') return checkApplications(ctx.susiRules, args.applications);
  if (name === 'find_conflicts') return { conflicts: findConflicts(ctx.susiRules, args.events) };
  return { error: '알 수 없는 도구: ' + name };
}
