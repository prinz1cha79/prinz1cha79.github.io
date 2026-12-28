// 내신 일괄 양식·내신 통계(분포·Z점수·학급평균 일람표)·인문/자연 기준분석·수능+학생부 조합 리포트.
// 순수 계산(화면·저장과 분리, 로컬 LLM 도구로도 호출). 학생은 가상(샘플)만. 합격 판단은 하지 않는다.
import { avgGradeKorea, applyNaesin, naesinSupport } from './naesin.mjs';
import { computeConversion } from './calc.mjs';
import { toCalcStudent } from './student.mjs';
export const NAESIN_COLUMNS = ['반', '번호', '이름', '학기', '교과', '과목', '구분', '등급', '단위수', '원점수', '과목평균', '표준편차'];   // 구분(공통·일반선택·진로선택)·원점수·과목평균·표준편차는 비워도 됨   // 교과(국어·영어·수학·사회·과학 …)는 비워도 됨(교과조합별 내신에만 쓰임)
export const naesinTemplateCsv = () => '\ufeff' + NAESIN_COLUMNS.join(',') + '\n';
const num = v => { const t = String(v ?? '').trim(); if (t === '') return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
// 과목 한 줄 = 한 행. 같은 학생의 여러 행을 모아 naesin.subjects 로 만든다(진로선택 과목은 넣지 않는다).
export function parseNaesinTable(text, students) {
  const lines = String(text).replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim()), by = new Map(), errors = [];
  if (!lines.length) return { patches: [], errors: ['내용이 없습니다'] };
  const d = lines[0].includes('\t') ? '\t' : ',', nh = h => h.replace(/\s+/g, ''), head = lines[0].split(d).map(h => nh(h.trim())), idx = c => head.indexOf(nh(c));
  const miss = ['반', '번호', '이름', '과목', '등급', '단위수'].filter(c => idx(c) < 0); if (miss.length) return { patches: [], errors: ['머리글에 없는 칸: ' + miss.join(', ')] };
  for (let i = 1; i < lines.length; i++) {
    const c = lines[i].split(d), g = k => (idx(k) >= 0 ? String(c[idx(k)] ?? '').trim() : ''), cls = num(g('반')), no = num(g('번호')), name = g('이름');
    const s = students.find(x => x.name === name && x.class === cls && x.no === no);
    if (!s) { errors.push(`${i + 1}번째 줄(${name || '이름 없음'}): 저장된 학생(반·번호·이름 같음)을 찾을 수 없습니다`); continue; }
    const grade = num(g('등급')), credit = num(g('단위수')), sub = g('과목');
    if (!sub) { errors.push(`${i + 1}번째 줄(${name}): 과목이 비었습니다`); continue; }
    if (!(grade >= 1 && grade <= 9)) { errors.push(`${i + 1}번째 줄(${name}): 등급은 1~9`); continue; }
    if (!(credit > 0 && credit <= 20)) { errors.push(`${i + 1}번째 줄(${name}): 단위수는 0보다 크고 20 이하`); continue; }
    const raw = num(g('원점수')), avg = num(g('과목평균')), sd = num(g('표준편차')), kind = g('구분');
    if ([raw, avg, sd].some(v => v !== null && Number.isNaN(v)) || (raw != null && !(raw >= 0 && raw <= 100)) || (sd != null && !(sd > 0))) { errors.push(`${i + 1}번째 줄(${name}): 원점수(0~100)·과목평균·표준편차(0보다 큼)가 올바르지 않습니다`); continue; }
    if (kind && !['공통', '일반선택', '진로선택'].includes(kind)) { errors.push(`${i + 1}번째 줄(${name}): 구분은 공통·일반선택·진로선택 중 하나`); continue; }
    (by.get(s.id) || by.set(s.id, []).get(s.id)).push({ name: sub, term: g('학기'), group: g('교과'), kind, grade, credit, raw, avg, sd });
  }
  return { patches: [...by].map(([id, subjects]) => ({ id, naesin: { subjects, avgGrade: avgGradeKorea(subjects) } })), errors };
}
const avgOf = s => (s.naesin && s.naesin.subjects && s.naesin.subjects.length ? avgGradeKorea(s.naesin.subjects) : s.naesin && s.naesin.avgGrade != null ? s.naesin.avgGrade : null);
// 내신 평균등급 분포·평균·표준편차·Z점수(Z가 낮을수록 학급 안에서 좋은 쪽)·학급평균 일람표
export function naesinStats(students) {
  const rows = students.map(s => ({ id: s.id, name: s.name, class: s.class, no: s.no, avg: avgOf(s) })).filter(r => r.avg != null);
  const n = rows.length, mean = n ? rows.reduce((a, r) => a + r.avg, 0) / n : null;
  const sd = n > 1 ? Math.sqrt(rows.reduce((a, r) => a + (r.avg - mean) ** 2, 0) / n) : 0;
  const dist = new Array(9).fill(0); for (const r of rows) dist[Math.min(9, Math.max(1, Math.round(r.avg))) - 1]++;
  rows.forEach(r => { r.z = sd ? (r.avg - mean) / sd : 0; }); const sorted = [...rows].sort((a, b) => a.avg - b.avg); let rk = 0, prev = null;
  sorted.forEach((r, i) => { if (r.avg !== prev) { rk = i + 1; prev = r.avg; } r.rank = rk; });
  const byClass = {}; for (const r of rows) (byClass[r.class] ||= []).push(r.avg);
  return { n, mean, sd, dist, ratio: dist.map(d => (n ? d / n * 100 : 0)), rows: sorted, classes: Object.entries(byClass).map(([c, v]) => ({ class: Number(c), n: v.length, mean: v.reduce((a, b) => a + b, 0) / v.length })).sort((a, b) => a.class - b.class), note: '평균등급은 입력한 과목별 등급·단위수 평균(없으면 직접 입력한 평균)입니다. Z점수가 낮을수록 같은 집단 안에서 평균등급이 좋습니다. 합격 판단 자료가 아닙니다.' };
}
// 인문/자연 기준분석: 탐구 두 과목이 모두 과학탐구면 자연, 모두 사회·한국사형이면 인문, 섞이면 '혼합'(기준에 넣지 않음)
const SCI = /(물리|화학|생명과학|지구과학)/;
export const trackOf = s => { const a = SCI.test(s.suneung.t1.sub), b = SCI.test(s.suneung.t2.sub); return a && b ? '자연' : !a && !b ? '인문' : '혼합'; };
export function trackAnalysis(students) {
  const out = { 인문: [], 자연: [], 혼합: [] };
  for (const s of students) { const u = s.suneung; out[trackOf(s)].push({ id: s.id, name: s.name, class: s.class, no: s.no, sum: u.ko.s + u.ma.s + u.t1.s + u.t2.s }); }
  const res = {}; for (const k of ['인문', '자연']) { const v = out[k].sort((a, b) => b.sum - a.sum), n = v.length, mean = n ? v.reduce((a, r) => a + r.sum, 0) / n : null; let rk = 0, prev = null; v.forEach((r, i) => { if (r.sum !== prev) { rk = i + 1; prev = r.sum; } r.rank = rk; r.pct = n ? rk / n * 100 : null; }); res[k] = { n, mean, rows: v }; }
  res.혼합 = { n: out.혼합.length, names: out.혼합.map(r => r.name) };
  res.note = '국어·수학·탐구 2과목 표준점수 합 기준. 같은 계열 학생끼리의 순위입니다(전국 순위가 아님). 합격 판단 자료가 아닙니다.';
  return res;
}
// 수능+학생부 조합 리포트: 내신 산식을 요강으로 확인한 모집단위만 수능 환산점 + 내신 점수 합계를 보여 준다(작년 컷 대비는 별도).
export function comboReport(student, units, dataset, naesinRules, { limit = 50, univ = '' } = {}) {
  const cs = toCalcStudent(student), rows = [];
  for (const u of units) {
    if (univ && !u.univ.includes(univ)) continue; if (!naesinSupport(u, naesinRules).supported) continue;
    const r = computeConversion(u, cs, dataset); if (r.status !== 'ok' && r.conv == null) { rows.push({ id: u.id, univ: u.univ, type: u.type, dept: u.dept, status: r.status, label: '수능 환산 보류' }); continue; }
    const a = applyNaesin(u, r.conv, student.naesin, naesinRules);
    rows.push({ id: u.id, univ: u.univ, type: u.type, dept: u.dept, conv: r.conv, status: a.status, naesin: a.naesin ?? null, total: a.total ?? null, label: a.label, source: a.source || u.source });
  }
  return { count: rows.length, rows: rows.slice(0, limit), note: '요강 산식을 확인한 대학만 계산합니다. 참고 정보이며 합격 가능성 판단이 아닙니다.' };
}
// 수시 교과 반영 점수: 요강으로 산식을 확인한 수시 전형(susi-rules.json 의 gyogwa)만 계산한다. 환산 총점이 아니라 '교과 점수'와 만점을 보여 준다.
import { susiNaesin } from './susi.mjs';
export function susiGyogwaReport(student, susiRules, { univ = '' } = {}) {
  const rows = [];
  for (const p of (susiRules && susiRules.programs) || []) {
    if (!p.gyogwa || (univ && !p.univ.includes(univ))) continue;
    const r = susiNaesin(susiRules, student.naesin || {}, p);
    rows.push({ id: p.id, univ: p.univ, type: p.type, status: r.status, score: r.score ?? null, max: r.max ?? p.gyogwa.max ?? null, label: r.label || '요강 확인(' + p.source.checkedAt + ')', note: r.note || '', source: r.source || p.source });
  }
  return { count: rows.length, rows, note: '요강으로 산식을 확인한 수시 전형의 교과 점수입니다. 참고 정보이며 합격 가능성 판단이 아닙니다.' };
}

// 화면 입력 줄 "학기,과목,등급,단위수[,교과]"(예: 1-1,국어,2,4)로 한 학생의 학기별 내신을 넣는다.
// 기존 과목은 그대로 두고 같은 학기·과목만 바꾼다. 오류가 있으면 patch 는 null(아무것도 저장하지 않음). 원본 학생 객체는 바꾸지 않는다.
export function applyTermLines(student, text) {
  const errors = [], add = [];
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim(); if (!line) return; const c = line.split(',').map(x => x.trim()), at = `${i + 1}번째 줄`;
    if (c.length < 4 || c.length > 5) { errors.push(`${at}: "학기,과목,등급,단위수[,교과]" 형식으로 넣으세요`); return; }
    const [term, name, g, u, group = ''] = c, grade = Number(g), credit = Number(u);
    if (!/^([1-3]-[12]|[1-3]학년\s*[12]학기)$/.test(term)) { errors.push(`${at}: 학기는 1-1~3-2 또는 "1학년 1학기" 형식으로 넣으세요(입력: ${term || '비어 있음'})`); return; } if (!name) { errors.push(`${at}: 과목이 비었습니다`); return; }
    if (!Number.isInteger(grade) || grade < 1 || grade > 9) { errors.push(`${at}: 등급은 1~9 정수`); return; }
    if (!(credit > 0 && credit <= 20)) { errors.push(`${at}: 단위수는 0보다 크고 20 이하`); return; }
    add.push({ name, term, group, kind: '', grade, credit, raw: null, avg: null, sd: null });
  });
  if (errors.length || !add.length) return { patch: null, errors: errors.length ? errors : ['넣을 줄이 없습니다'], added: 0 };
  const old = ((student.naesin && student.naesin.subjects) || []).filter(x => !add.some(a => a.term === x.term && a.name === x.name)), subjects = [...old, ...add];
  return { patch: { naesin: { ...(student.naesin || {}), subjects, avgGrade: avgGradeKorea(subjects) } }, errors: [], added: add.length };
}

// 교과 성적표 등급 칸: 석차등급이 없는 진로선택 줄은 성취도(A·B·C), 둘 다 없으면 빈 칸
export const gradeCell = x => (x.grade ?? x.achievement ?? '');
