// 계산 답변 = 도구 결과 그대로의 표 + 짧은 설명. 표는 도구 결과에서 코드가 만들고(모델이 숫자를 옮기지 않음),
// 모델의 설명 문장은 도구 결과에 없는 숫자가 든 문장을 버린다.
const f = v => (v == null ? '-' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100)) : String(v));
const tbl = (head, rows) => rows.length ? `| ${head.join(' | ')} |\n| ${head.map(() => '---').join(' | ')} |\n` + rows.map(r => `| ${r.map(f).join(' | ')} |`).join('\n') : '(해당 없음)';
const AK = { ko: '국어', ma: '수학', en: '영어', t1: '탐구1', t2: '탐구2' };
export function renderToolResult(name, r) {
  if (r == null) return '';
  if (r.error) return `**오류**: ${r.error}` + (r.candidates ? '\n' + tbl(['id', '이름', '반', '번호'], r.candidates.map(c => [c.id, c.name, c.class, c.no])) : '');
  if (name === 'list_students') return tbl(['id', '이름', '반', '번호'], r.students.map(s => [s.id, s.name, s.class, s.no]));
  if (name === 'class_stats') return `학생 ${r.n}명\n\n` + tbl(['영역', '평균 표준점수', '1등급', '2', '3', '4', '5', '6', '7', '8', '9'], Object.entries(r.areas).map(([k, a]) => [k, a.mean, ...a.dist]));
  if (name === 'rank_list') return tbl(['석차', '이름', '반', '번호', '국수탐 합'], r.rows.map(x => [x.rank, x.name, x.class, x.no, x.sum]));
  if (name === 'choi_students') return tbl(['구분', '인원', '명단'], [['충족', r.ok, (r.okNames || []).join(', ')], ['미충족', r.fail, (r.failNames || []).join(', ')], ['입력 필요', r.need, (r.needNames || []).join(', ')], ['미지원', r.unsupported, '']]) + (r.source ? `\n\n근거: ${r.source.kind} · ${r.source.page || ''} · 확인일 ${r.source.checkedAt}` : '');
  if (name === 'check_choi') return tbl(['항목', '값'], [['결과', r.label || r.status], ['합', r.sum], ['기준', r.maxSum]]) + (r.source ? `\n\n근거: ${r.source.kind} · ${r.source.page || ''} · 확인일 ${r.source.checkedAt}` : '');
  if (name === 'compute_conversion') return tbl(['항목', '값'], [['대학', r.univ], ['모집단위', r.dept], ['상태', r.status], ['환산점수', r.conv], ['사유', (r.reasons || []).join('; ')]]) + (r.source ? `\n\n근거: ${r.source.kind} · ${r.source.page || ''} · ${r.source.version || ''}` : '');
  if (name === 'consult_card') return `${r.student.name} (${r.student.class}반 ${r.student.no}번)\n\n관심 대학 ${r.interest.length}건, 상담 기록 ${r.log.length}건` + (r.interest.length ? '\n\n' + tbl(['관심 대학·전형', '결과'], r.interest.map(i => [[i.univ, i.type].filter(Boolean).join(' '), i.result || ''])) : '');
  if (name === 'student_trend') return r.exams.length ? tbl(['시험', '시행일', '국어 등급', '수학 등급', '영어', '탐구1', '탐구2'], r.exams.map(e => [e.exam, e.date, e.ko.g, e.ma.g, e.en, e.t1.g, e.t2.g])) + '\n\n등급 변화(마지막−처음, 음수면 향상): ' + Object.entries(r.change || {}).map(([k, v]) => `${AK[k]} ${f(v)}`).join(', ') : (r.note || '입력된 회차가 없습니다');
  if (name === 'class_trend') return tbl(['시험', '인원', '국어', '수학', '영어', '탐구1', '탐구2'], r.rows.map(x => [x.exam, x.n, x.mean.ko, x.mean.ma, x.mean.en, x.mean.t1, x.mean.t2]));
  if (name === 'find_programs') return (r.note ? r.note + '\n\n' : '') + tbl(['대학', '전형', '분류', '모집인원', '수능최저', '자료 종류'], (r.rows || []).slice(0, 30).map(x => [x.univ, x.type, x.category, x.quota, x.minReq, x.dataType || '요강']));
  if (name === 'university_indicators') return r.note + '\n\n' + tbl(['대학', '설립', '공시년도', '경쟁률(대 1)', '충원율(%)', '등록률(%)'], r.rows.map(x => [x.univ, x.estb, x.year, x.competition, x.fillRate, x.regRate])) + (r.rows[0] ? `\n\n출처: ${r.rows[0].source.ref} · 확인일 ${r.rows[0].source.checkedAt}` : '');
  if (name === 'search_units') return tbl(['id', '대학', '군', '전형', '모집단위'], (r.units || []).map(u => [u.id, u.univ, u.group, u.type, u.dept]));
  return '```\n' + JSON.stringify(r).slice(0, 1500) + '\n```';
}
const nums = t => (String(t).match(/\d+(?:\.\d+)?/g) || []).map(x => String(Number(x)));
export function guardExplanation(text, results, question = '') {
  const allowed = new Set([...nums(JSON.stringify(results)), ...nums(question)]);
  // 반올림 표시(소수 둘째 자리)도 허용
  const rounded = JSON.stringify(results).match(/\d+\.\d+/g) || []; for (const x of rounded) allowed.add(String(Math.round(Number(x) * 100) / 100));
  const sentences = String(text || '').split(/\n+|(?<=[.!?。다요])\s+/).map(x => x.trim()).filter(x => x && !/^[*\-•\d]+[.)]?\s/.test(x) && !x.includes('**') && !/[:：]$/.test(x));
  const keep = sentences.filter(s => nums(s).every(n => allowed.has(n))).slice(0, 3);
  return { text: keep.join(' '), dropped: sentences.length - keep.length };
}
export function composeAnswer(toolRuns, modelText, question = '') {
  const parts = toolRuns.map(r => renderToolResult(r.name, r.result)).filter(Boolean);
  const g = guardExplanation(modelText, toolRuns.map(r => r.result), question);
  return { content: parts.join('\n\n') + (g.text ? '\n\n설명: ' + g.text : ''), dropped: g.dropped };
}
