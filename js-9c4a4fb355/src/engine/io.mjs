// 일괄 입력(엑셀 양식·붙여넣기)·수정·삭제·백업/복원. 화면과 분리된 순수 함수(저장소 접근 없음).
import { validateStudent } from './student.mjs';
export const TEMPLATE_COLUMNS = ['반', '번호', '이름', '국어 선택과목', '국어 표준점수', '국어 백분위', '국어 등급', '수학 선택과목', '수학 표준점수', '수학 백분위', '수학 등급', '영어 등급', '한국사 등급', '탐구1 과목', '탐구1 표준점수', '탐구1 백분위', '탐구1 등급', '탐구2 과목', '탐구2 표준점수', '탐구2 백분위', '탐구2 등급', '제2외국어/한문 과목', '제2외국어/한문 등급', '내신 평균등급', '학생부 메모'];
export const BACKUP_VERSION = 1;
export const emptyState = () => ({ version: BACKUP_VERSION, students: [], seq: 0 });
export const templateCsv = () => '\ufeff' + TEMPLATE_COLUMNS.join(',') + '\n';

const num = v => { const t = String(v ?? '').trim(); if (t === '') return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
const norm = s => { const t = String(s ?? '').trim().replace(/Ⅰ/g, 'I').replace(/Ⅱ/g, 'II'); return t === '미응시' ? '' : t; };
function splitLine(line, d) {   // 따옴표를 지원하는 간단한 CSV/TSV 분리
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === d) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}
// 엑셀에서 복사한 글(탭)이나 CSV(쉼표)를 읽는다. 잘못된 줄은 errors 에 줄 번호와 이유를 적고 rows 에서 뺀다.
export function parseTable(text) {
  const lines = String(text).replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim() !== '');
  const rows = [], errors = []; if (!lines.length) return { rows, errors: ['내용이 없습니다'] };
  const d = lines[0].includes('\t') ? '\t' : ',';
  const head = splitLine(lines[0], d).map(h => h.trim()); const idx = {};
  // 다른 프로그램 양식의 머리글도 받아들인다: 띄어쓰기 무시, 성명·학급 같은 별칭
  const nh = h => String(h).replace(/\s+/g, ''), ALIAS = { 성명: '이름', 학급: '반', 학반: '반', 영어: '영어 등급', 한국사: '한국사 등급', 국어: '국어 선택과목', 수학: '수학 선택과목', 국표준: '국어 표준점수', 국백분위: '국어 백분위', 국등급: '국어 등급', 수표준: '수학 표준점수', 수백분위: '수학 백분위', 수등급: '수학 등급', 영등급: '영어 등급', 탐구1: '탐구1 과목', 탐구1표준: '탐구1 표준점수', 탐구2: '탐구2 과목', 탐구2표준: '탐구2 표준점수', 제2외: '제2외국어/한문 과목', 제2외등급: '제2외국어/한문 등급', 국어선택: '국어 선택과목', 수학선택: '수학 선택과목', 탐구1선택과목: '탐구1 과목', 탐구2선택과목: '탐구2 과목' };
  const key = h => ALIAS[nh(h)] ? nh(ALIAS[nh(h)]) : nh(h), hk = head.map(key);
  TEMPLATE_COLUMNS.forEach(c => { idx[c] = hk.indexOf(nh(c)); });
  const miss = TEMPLATE_COLUMNS.slice(0, 21).filter(c => idx[c] < 0); if (miss.length) return { rows, errors: ['머리글에 없는 칸: ' + miss.join(', ')] };
  for (let i = 1; i < lines.length; i++) {
    const c = splitLine(lines[i], d); const g = k => (idx[k] >= 0 ? c[idx[k]] : '');
    const nums = {}; let badNum = null;
    for (const k of TEMPLATE_COLUMNS) if (/점수|백분위|등급|^반$|^번호$/.test(k)) { const v = num(g(k)); nums[k] = v; if (Number.isNaN(v)) badNum = k; }
    const l2g = nums['제2외국어/한문 등급'];
    const stu = { name: String(g('이름')).trim(), class: nums['반'], no: nums['번호'],
      suneung: { ko: { sel: norm(g('국어 선택과목')), s: nums['국어 표준점수'], p: nums['국어 백분위'], g: nums['국어 등급'], gradeInferred: nums['국어 등급'] == null },
        ma: { sel: norm(g('수학 선택과목')), s: nums['수학 표준점수'], p: nums['수학 백분위'], g: nums['수학 등급'], gradeInferred: nums['수학 등급'] == null },
        en: nums['영어 등급'], hi: nums['한국사 등급'],
        t1: { sub: norm(g('탐구1 과목')), s: nums['탐구1 표준점수'], p: nums['탐구1 백분위'], g: nums['탐구1 등급'], gradeInferred: nums['탐구1 등급'] == null },
        t2: { sub: norm(g('탐구2 과목')), s: nums['탐구2 표준점수'], p: nums['탐구2 백분위'], g: nums['탐구2 등급'], gradeInferred: nums['탐구2 등급'] == null },
        l2: norm(g('제2외국어/한문 과목')) ? { sub: norm(g('제2외국어/한문 과목')), g: l2g } : null },
      naesin: { avgGrade: num(g('내신 평균등급')) }, hakgibu: { memo: String(g('학생부 메모') ?? '').trim() } };
    if (badNum) { errors.push(`${i + 1}번째 줄(${stu.name || '이름 없음'}): '${badNum}' 칸이 숫자가 아닙니다`); continue; }
    const v = validateStudent(stu);
    if (v.errors.length) { errors.push(`${i + 1}번째 줄(${stu.name || '이름 없음'}): ${v.errors.join('; ')}`); continue; }
    rows.push(v.student);
  }
  return { rows, errors };
}
const nextId = st => { st.seq = (st.seq || 0) + 1; return 'S' + String(st.seq).padStart(4, '0'); };
export function applyImport(state, students) {
  const st = structuredClone(state);
  for (const s of students) { const v = validateStudent(s); if (v.errors.length) throw new Error(v.errors.join('; ')); st.students.push({ ...v.student, id: nextId(st) }); }
  return st;
}
export function updateStudent(state, id, patch) {
  const st = structuredClone(state); const i = st.students.findIndex(s => s.id === id); if (i < 0) throw new Error('학생을 찾을 수 없습니다');
  const merged = { ...st.students[i], ...patch, id }; const v = validateStudent(merged); if (v.errors.length) throw new Error(v.errors.join('; '));
  st.students[i] = { ...v.student, id }; return st;
}
export function deleteStudents(state, ids) { const st = structuredClone(state); const set = new Set(ids); st.students = st.students.filter(s => !set.has(s.id)); return st; }
export const exportBackup = state => JSON.stringify({ kind: 'jeongsi-backup', ...state });
export function importBackup(text) {
  let o; try { o = JSON.parse(text); } catch { throw new Error('올바른 백업 파일이 아닙니다'); }
  if (!o || o.kind !== 'jeongsi-backup' || !Array.isArray(o.students)) throw new Error('올바른 백업 파일이 아닙니다(백업 형식 확인)');
  const st = { version: o.version || BACKUP_VERSION, students: [], seq: o.seq || 0 };
  for (const s of o.students) { const v = validateStudent(s); if (v.errors.length) throw new Error(`백업 안의 학생 "${s.name}" 오류: ${v.errors.join('; ')}`); st.students.push({ ...v.student, id: s.id }); }
  return st;
}
// 같은 엑셀을 두 번 넣어도 학생이 겹치지 않게: 반·번호·이름이 모두 같은 학생은 건너뛴다.
export function dedupeAgainst(state, rows) {
  const key = s => [s.class, s.no, s.name].join('|'); const have = new Set(state.students.map(key)); const fresh = [], skipped = [];
  for (const r of rows) { if (have.has(key(r))) skipped.push(r); else { have.add(key(r)); fresh.push(r); } }
  return { fresh, skipped };
}

// 반이동: 선택한 학생들의 반을 바꾼다(번호는 그대로). 새 반에 같은 번호가 이미 있으면 막는다. 원본 상태는 바꾸지 않는다
export function moveStudents(state, ids, toClass) {
  const c = Number(toClass); if (!Number.isInteger(c) || c < 1 || c > 99) throw new Error('이동할 반은 1~99 사이 정수여야 합니다');
  const st = structuredClone(state), set = new Set(ids);
  for (const id of set) if (!st.students.some(s => s.id === id)) throw new Error('학생을 찾을 수 없습니다: ' + id);
  for (const s of st.students) if (set.has(s.id)) s.class = c;
  const seen = new Map(); for (const s of st.students) { const k = s.class + '-' + s.no; if (s.no != null && s.no !== '' && seen.has(k)) throw new Error(`${s.class}반 ${s.no}번이 이미 있습니다(번호를 먼저 바꾸세요)`); seen.set(k, 1); }
  return st;
}
