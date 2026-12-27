// S4 성적 추이: 학력평가·모의평가 여러 회차를 학생별로 쌓고 영역별 등급 변화와 학급 평균 추이를 계산한다. 순수 함수(저장은 화면 쪽).
const AREA = ['국어', '수학', '영어', '탐구1', '탐구2'];
export const EXAM_COLUMNS = ['시험명', '시행일', '반', '번호', '이름', '국어 표준점수', '국어 백분위', '국어 등급', '수학 표준점수', '수학 백분위', '수학 등급', '영어 등급', '탐구1 표준점수', '탐구1 백분위', '탐구1 등급', '탐구2 표준점수', '탐구2 백분위', '탐구2 등급'];
export const examTemplateCsv = () => '\ufeff' + EXAM_COLUMNS.join(',') + '\n';
const num = v => { const t = String(v ?? '').trim(); if (t === '') return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
export function parseExamTable(text, students) {
  const lines = String(text).replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim()); const rows = [], errors = []; if (!lines.length) return { rows, errors: ['내용이 없습니다'] };
  const d = lines[0].includes('\t') ? '\t' : ',', nh = h => h.replace(/\s+/g, ''), head = lines[0].split(d).map(h => nh(h.trim())), idx = c => head.indexOf(nh(c));
  const miss = EXAM_COLUMNS.slice(0, 5).filter(c => idx(c) < 0); if (miss.length) return { rows, errors: ['머리글에 없는 칸: ' + miss.join(', ')] };
  for (let i = 1; i < lines.length; i++) {
    const c = lines[i].split(d), g = k => (idx(k) >= 0 ? c[idx(k)] : ''), cls = num(g('반')), no = num(g('번호')), name = String(g('이름')).trim();
    const s = students.find(x => x.name === name && x.class === cls && x.no === no); if (!s) { errors.push(`${i + 1}번째 줄(${name || '이름 없음'}): 저장된 학생(반·번호·이름 같음)을 찾을 수 없습니다`); continue; }
    const v = k => num(g(k)); const bad = EXAM_COLUMNS.slice(5).find(k => Number.isNaN(v(k)));
    if (bad) { errors.push(`${i + 1}번째 줄(${name}): '${bad}' 칸이 숫자가 아닙니다`); continue; }
    const area = n => ({ s: v(n + ' 표준점수'), p: v(n + ' 백분위'), g: v(n + ' 등급') });
    const rec = { studentId: s.id, exam: String(g('시험명')).trim(), date: String(g('시행일')).trim(), ko: area('국어'), ma: area('수학'), en: v('영어 등급'), t1: area('탐구1'), t2: area('탐구2') };
    const probs = []; if (!rec.exam) probs.push('시험명이 비었습니다'); for (const [k, o] of [['국어', rec.ko], ['수학', rec.ma], ['탐구1', rec.t1], ['탐구2', rec.t2]]) { if (o.g != null && !(o.g >= 1 && o.g <= 9)) probs.push(`${k} 등급은 1~9`); if (o.p != null && !(o.p >= 0 && o.p <= 100)) probs.push(`${k} 백분위는 0~100`); if (o.s != null && !(o.s >= 0 && o.s <= 200)) probs.push(`${k} 표준점수는 0~200`); }
    if (rec.en != null && !(rec.en >= 1 && rec.en <= 9)) probs.push('영어 등급은 1~9'); if (probs.length) { errors.push(`${i + 1}번째 줄(${name}): ${probs.join('; ')}`); continue; }
    rows.push(rec);
  }
  return { rows, errors };
}
export function addExams(book, recs) { const b = structuredClone(book); for (const r of recs) { const l = (b[r.studentId] ||= []), i = l.findIndex(x => x.exam === r.exam); if (i >= 0) l[i] = r; else l.push(r); l.sort((a, c) => String(a.date).localeCompare(String(c.date))); } return b; }
const gOf = (r, k) => (k === '영어' ? r.en : ({ 국어: r.ko, 수학: r.ma, 탐구1: r.t1, 탐구2: r.t2 })[k].g);
export function trendOf(book, id) {
  const l = (book[id] || []).slice(); const out = l.slice(); out.change = {};
  if (l.length >= 2) for (const [k, key] of [['국어', 'ko'], ['수학', 'ma'], ['영어', 'en'], ['탐구1', 't1'], ['탐구2', 't2']]) { const a = gOf(l[0], k), z = gOf(l[l.length - 1], k); out.change[key] = a != null && z != null ? z - a : null; }
  return out;
}
export function classTrend(book, students) {
  const by = {}; for (const s of students) for (const r of book[s.id] || []) (by[r.exam] ||= { exam: r.exam, date: r.date, list: [] }).list.push(r);
  return Object.values(by).sort((a, c) => String(a.date).localeCompare(String(c.date))).map(e => { const mean = {}; for (const [k, key] of [['국어', 'ko'], ['수학', 'ma'], ['영어', 'en'], ['탐구1', 't1'], ['탐구2', 't2']]) { const v = e.list.map(r => gOf(r, k)).filter(x => x != null); mean[key] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; } return { exam: e.exam, date: e.date, n: e.list.length, mean }; });
}
