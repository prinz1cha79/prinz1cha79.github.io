import { $, esc, studentPanel, loadBundle } from '../../app/shell.js'; import { choiForStudent } from '../../engine/susi-tools.mjs'; import { choiStatus } from '../../engine/stats.mjs';
let bundle = null, cur = '', dept = '', college = '', sel = '', mode = 'stu';
const LAB = { ok: ['충족', 'ok'], fail: ['미충족', 'err'], 'need-input': ['입력 필요', ''], unsupported: ['미지원', ''], none: ['최저 없음', 'ok'] };
function draw(st) {
  const S = st.students, out = $('#out'); if (!S.length) { out.innerHTML = '<div class="card">학생이 없습니다. 위에서 가상 학급을 넣어 보세요. (근거 없음)</div>'; return; }
  if (!S.find(s => s.id === cur)) cur = S[0].id; const rules = bundle ? bundle.susi : { programs: [] }, P = rules.programs || [];
  let body;
  if (mode === 'stu') { const r = choiForStudent(S.find(s => s.id === cur), rules, { dept, college });
    body = `<div class="row"><label>학생 <select id="cs">${S.map(s => `<option value="${esc(s.id)}" ${s.id === cur ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><label>학과 <input id="iD" value="${esc(dept)}" size="10"></label><label>단과대 <input id="iC" value="${esc(college)}" size="10"></label></div><div role="status">충족 ${r.ok}개 / 확인한 ${r.count}개 전형</div><div style="overflow-x:auto"><table><thead><tr><th>대학·전형</th><th>수능최저</th></tr></thead><tbody>${r.rows.map(x => `<tr><td>${esc(x.univ)} ${esc(x.type)}</td><td class="${(LAB[x.status] || [])[1] || ''}">${(LAB[x.status] || [x.status])[0]}${x.label ? ' · ' + esc(x.label) : ''}</td></tr>`).join('')}</tbody></table></div><div class="muted">${esc(r.note)}</div>`; }
  else { const p = P.find(x => x.id === sel), cs = p ? choiStatus(p, S, dept, college) : null;
    body = `<div class="row"><label>전형 <select id="sp"><option value="">고르기</option>${P.map(x => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.univ)} ${esc(x.type)}</option>`).join('')}</select></label><label>학과 <input id="iD" value="${esc(dept)}" size="10"></label><label>단과대 <input id="iC" value="${esc(college)}" size="10"></label></div>${cs ? `<div role="status">충족 <b class="ok">${cs.ok}</b>명 · 미충족 <b class="err">${cs.fail}</b>명 · 입력 필요 ${cs.need}명 · 미지원 ${cs.unsupported}명</div><div>충족 명단: ${esc(cs.okNames.join(', ') || '없음')}</div><div class="muted">미충족: ${esc(cs.failNames.join(', ') || '없음')}</div><div class="evi"><h4>자료 근거</h4>${esc(p.source.kind)} · 확인일 ${esc(p.source.checkedAt)} · ${esc(p.source.version)}</div>` : '<div class="muted">전형을 고르면 충족 학생 명단이 보입니다.</div>'}`; }
  out.innerHTML = `<div class="card"><h2>수능최저 충족 검색</h2><div class="row"><button id="m1" class="${mode === 'stu' ? 'pri' : ''}">학생 → 대학</button><button id="m2" class="${mode === 'prog' ? 'pri' : ''}">대학 → 학생</button></div>${body}</div>`;
  const rd = () => draw(st); $('#m1').onclick = () => { mode = 'stu'; rd(); }; $('#m2').onclick = () => { mode = 'prog'; rd(); };
  if ($('#cs')) $('#cs').onchange = e => { cur = e.target.value; rd(); }; if ($('#sp')) $('#sp').onchange = e => { sel = e.target.value; rd(); };
  $('#iD').onchange = e => { dept = e.target.value.trim(); rd(); }; $('#iC').onchange = e => { college = e.target.value.trim(); rd(); };
}
const panel = studentPanel($('#panel'), draw); loadBundle($('#lock')).then(b => { bundle = b; draw(panel.state); }); draw(panel.state);
