// 다른 프로그램 일괄 입력 양식(쎈진학 수능성적 24열, 대교협 입력 시트)을 받아들이고 같은 머리글로 내보낸다. 순수 함수. 가상 학생만 쓴다.
export const SENJIN_COLUMNS = ['학년', '반', '번호', '이름', '한국사등급', '국어', '국표준', '국백분위', '국등급', '수학', '수표준', '수백분위', '수등급', '영등급', '탐구1', '탐구1표준', '탐구1백분위', '탐구1등급', '탐구2', '탐구2표준', '탐구2백분위', '탐구2등급', '제2외', '제2외등급'];
const v = x => (x == null ? '' : x);
export function senjinCsv(students, grade = 3) {
  const lines = students.map(s => { const u = s.suneung || {}, k = u.ko || {}, m = u.ma || {}, a = u.t1 || {}, b = u.t2 || {}, l = u.l2 || {};
    return [grade, s.class, s.no, s.name, u.hi, k.sel, k.s, k.p, k.g, m.sel, m.s, m.p, m.g, u.en, a.sub, a.s, a.p, a.g, b.sub, b.s, b.p, b.g, l.sub, l.g].map(v).join(','); });
  return '\ufeff' + SENJIN_COLUMNS.join(',') + '\n' + lines.join('\n') + (lines.length ? '\n' : '');
}
// 대교협 '입력' 시트의 위치(0부터): 학년도, 학년, 반, 번호, 이름 | 한국사 원점수·등급 | 국어 영역·원점수·표준·백분위·등급 | 수학 같음 | 영어 원점수·등급 | 탐구1·탐구2 과목명·원점수·표준·백분위·등급 | 제2외 과목명·원점수·등급
const SH = ['학년도', '학년', '반', '번호', '이름', '한국사 원점수', '한국사 등급', '국어 영역', '국어 원점수', '국어 표준점수', '국어 백분위', '국어 등급', '수학 영역', '수학 원점수', '수학 표준점수', '수학 백분위', '수학 등급', '영어 원점수', '영어 등급', '탐구1 과목명', '탐구1 원점수', '탐구1 표준점수', '탐구1 백분위', '탐구1 등급', '탐구2 과목명', '탐구2 원점수', '탐구2 표준점수', '탐구2 백분위', '탐구2 등급', '제2외국어 과목명', '제2외국어 원점수', '제2외국어 등급'];
export const DAEGYO_COLUMNS = SH;
const sv = x => String(x ?? '').trim();
// sheetRows: readXlsx 시트의 rows(배열의 배열). 학생이 적힌 줄만 골라 우리 표 양식 글로 바꾸고, 학년도 안내문과 줄의 학년도를 함께 돌려준다.
export function daegyoToTable(sheetRows) {
  const notice = (sheetRows.slice(0, 4).map(r => sv(r[0])).find(t => /학년도는/.test(t))) || '';
  const noticeYear = (notice.match(/(20\d\d)\s*학년도로/) || [])[1] || '';
  const body = sheetRows.filter(r => sv(r[4]) !== '' && /^\d+$/.test(sv(r[2])) && /^\d+$/.test(sv(r[3])));
  const years = [...new Set(body.map(r => sv(r[0])).filter(Boolean))];
  const head = ['반', '번호', '이름', '국어 선택과목', '국어 표준점수', '국어 백분위', '국어 등급', '수학 선택과목', '수학 표준점수', '수학 백분위', '수학 등급', '영어 등급', '한국사 등급', '탐구1 과목', '탐구1 표준점수', '탐구1 백분위', '탐구1 등급', '탐구2 과목', '탐구2 표준점수', '탐구2 백분위', '탐구2 등급', '제2외국어/한문 과목', '제2외국어/한문 등급'];
  const pick = r => [2, 3, 4, 7, 9, 10, 11, 12, 14, 15, 16, 18, 6, 19, 21, 22, 23, 24, 26, 27, 28, 29, 31].map(i => sv(r[i]).replace(/[\t\r\n]/g, ' '));
  return { notice, noticeYear, years, text: [head.join('\t'), ...body.map(r => pick(r).join('\t'))].join('\n'), count: body.length };
}
// 내보내기: 같은 위치의 줄(원점수는 비워 둠). year는 화면에서 사용자가 확인한 학년도.
export function daegyoRows(students, year, grade = 3) {
  return students.map(s => { const u = s.suneung || {}, k = u.ko || {}, m = u.ma || {}, a = u.t1 || {}, b = u.t2 || {}, l = u.l2 || {};
    return [year, grade, s.class, s.no, s.name, '', v(u.hi), v(k.sel), '', v(k.s), v(k.p), v(k.g), v(m.sel), '', v(m.s), v(m.p), v(m.g), '', v(u.en), v(a.sub), '', v(a.s), v(a.p), v(a.g), v(b.sub), '', v(b.s), v(b.p), v(b.g), v(l.sub), '', v(l.g)]; });
}
export const daegyoTsv = (students, year) => [SH.join('\t'), ...daegyoRows(students, year).map(r => r.join('\t'))].join('\n');
