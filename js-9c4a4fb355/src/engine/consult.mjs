// S6 상담 기록·지원 결과: 학생 id 별 관심 대학·상담 기록·지원 결과. 화면과 분리된 순수 함수(저장은 화면 쪽). 가상 학생만 쓴다.
export const RESULTS = ['미정', '지원함', '1차 합격', '합격', '불합격', '예비 1번', '예비 2번', '예비 3번', '예비 4번', '예비 5번', '등록', '포기'];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const emptyBook = () => ({});
const clone = b => structuredClone(b), slot = (b, id) => (b[id] ||= { interest: [], log: [] });
export function addInterest(book, id, it) {
  const b = clone(book), s = slot(b, id); if (s.interest.some(x => x.univ === it.univ && x.type === it.type && x.dept === it.dept && x.group === it.group)) return b;
  s.interest.push({ univ: it.univ, type: it.type, dept: it.dept, group: it.group || '', conv: it.conv ?? null, note: it.note || '', season: it.season || '', result: '미정' }); return b;
}
export function removeInterest(book, id, i) { const b = clone(book); slot(b, id).interest.splice(i, 1); return b; }
export function addLog(book, id, date, text) { if (!String(text || '').trim()) throw new Error('상담 내용을 적어 주세요'); const b = clone(book), s = slot(b, id); s.log.push({ date, text: String(text).trim() }); s.log.sort((a, c) => a.date.localeCompare(c.date)); return b; }
export function setResult(book, id, i, result) { if (!RESULTS.includes(result)) throw new Error('지원 결과 값이 올바르지 않습니다'); const b = clone(book), s = slot(b, id); if (!s.interest[i]) throw new Error('해당 관심 대학이 없습니다'); s.interest[i].result = result; return b; }
export const cardOf = (book, student) => ({ student: { name: student.name, class: student.class, no: student.no }, interest: (book[student.id] || { interest: [] }).interest, log: (book[student.id] || { log: [] }).log });
export function cardHtml(c) {
  const s = c.student; return `<h1>개인 상담표 — ${esc(s.name)} (${esc(s.class ?? '')}반 ${esc(s.no ?? '')}번)</h1><p>이 표의 숫자는 참고 정보이며 합격 판단이 아닙니다. (가상 학생 시험용)</p>
<h2>관심 대학</h2><table border="1" cellpadding="4"><tr><th>군</th><th>대학</th><th>전형</th><th>모집단위</th><th>환산(참고)</th><th>결과</th></tr>${c.interest.map(x => `<tr><td>${esc(x.group)}</td><td>${esc(x.univ)}</td><td>${esc(x.type)}</td><td>${esc(x.dept)}</td><td>${x.conv == null ? '-' : esc(Number(x.conv).toFixed(2))}</td><td>${esc(x.result)}</td></tr>`).join('') || '<tr><td colspan="6">없음</td></tr>'}</table>
<h2>상담 기록</h2><ul>${c.log.map(x => `<li>${esc(x.date)} — ${esc(x.text)}</li>`).join('') || '<li>없음</li>'}</ul>`;
}
export const bookJson = b => JSON.stringify({ kind: 'jeongsi-consult', book: b });
export function bookFrom(t) { let o; try { o = JSON.parse(t); } catch { throw new Error('올바른 상담 기록 파일이 아닙니다'); } if (!o || o.kind !== 'jeongsi-consult' || typeof o.book !== 'object') throw new Error('올바른 상담 기록 파일이 아닙니다'); return o.book; }
