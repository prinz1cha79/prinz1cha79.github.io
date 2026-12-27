import { $, esc, studentPanel, loadBundle } from '../../app/shell.js'; import { classStats, rankList, choiStatus } from '../../engine/stats.mjs';
import { examTemplateCsv, parseExamTable, addExams, trendOf, classTrend } from '../../engine/trend.mjs';
const EK = 'jeongsi_ours_exams_v1_sample'; let exams = {}; try { exams = JSON.parse(localStorage.getItem(EK) || '{}'); } catch { exams = {}; }
let examMsg = '';
let bundle = null, college = '', dept = '', sel = '';
const bar = (r) => `<span style="display:inline-block;height:12px;width:${Math.round(r)}px;background:#0b3d91;vertical-align:middle" aria-hidden="true"></span> ${r.toFixed(0)}%`;
function draw(st) {
  const S = st.students, out = $('#out'); if (!S.length) { out.innerHTML = '<div class="card">학생이 없습니다. 위에서 가상 학급을 넣어 보세요. (근거 없음)</div>'; return; }
  const c = classStats(S), R = rankList(S), P = bundle ? bundle.susi.programs : [];
  const areaRows = Object.entries(c.areas).map(([k, a]) => `<tr><th scope="row">${k}</th><td>${a.mean == null ? '-' : a.mean.toFixed(1)}</td>${a.dist.map((d, i) => `<td title="${i + 1}등급 ${d}명">${d}</td>`).join('')}</tr>`).join('');
  const ch = k => Object.entries(c.choice[k]).map(([s, e]) => `${esc(s)} ${e.n}명 평균 ${e.mean.toFixed(1)}`).join(' / ');
  const p = P.find(x => x.id === sel), cs = p ? choiStatus(p, S, dept, college) : null;
  out.innerHTML = `<div class="card"><h2>영역별 평균·등급 분포 (${c.n}명)</h2><div style="overflow-x:auto"><table><thead><tr><th>영역</th><th>평균 표준점수</th>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<th>${i}등급</th>`).join('')}</tr></thead><tbody>${areaRows}</tbody></table></div>
  <div class="muted">영어·한국사는 표준점수가 없어 평균을 비워 둡니다. 숫자는 인원입니다.</div></div>
  <div class="card"><h2>국어 등급 비율</h2>${c.areas.국어.ratio.map((r, i) => `<div>${i + 1}등급 ${bar(r)}</div>`).join('')}</div>
  <div class="card"><h2>선택과목별 평균 (유불리 참고)</h2><div>국어: ${ch('국어') || '-'}</div><div>수학: ${ch('수학') || '-'}</div><div class="muted">표준점수 평균 차이는 선택 인원이 적으면 의미가 작습니다. 참고 정보이며 합격 판단이 아닙니다.</div></div>
  <div class="card"><h2>석차연명부 (국·수·탐 표준점수 합)</h2><ol>${R.slice(0, 40).map(r => `<li value="${r.rank}">${esc(r.name)} — ${r.sum}</li>`).join('')}</ol></div>
  <div class="card"><h2>수능최저 충족 현황 (요강으로 확인한 전형만)</h2><div class="row"><label>전형 <select id="selP"><option value="">고르기</option>${P.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.univ)} ${esc(x.type)}</option>`).join('')}</select></label><label>단과대 <input id="iC" value="${esc(college)}" size="10"></label><label>학과 <input id="iD" value="${esc(dept)}" size="10"></label></div>
  ${cs ? `<div role="status">충족 <b class="ok">${cs.ok}</b>명 · 미충족 <b class="err">${cs.fail}</b>명 · 입력 필요 ${cs.need}명 · 미지원 ${cs.unsupported}명</div><div class="muted">충족: ${esc(cs.okNames.join(', ') || '없음')}</div><div class="evi"><h4>자료 근거</h4>${esc(p.source.kind)} · 확인일 ${esc(p.source.checkedAt)} · ${esc(p.source.version)}<br><span class="muted">${esc(p.source.ref)} · ${esc(p.source.page)}</span></div>` : '<div class="muted">전형을 고르면 충족 학생 수와 명단이 보입니다.</div>'}</div>`;
  const ct = classTrend(exams, S), nm = id => (S.find(x => x.id === id) || {}).name || id;
  const tr = S.map(x => { const t = trendOf(exams, x.id); return t.length ? `<tr><th scope="row">${esc(x.name)}</th><td>${t.map(r => esc(r.exam)).join(' → ')}</td><td>${['ko', 'ma', 'en', 't1', 't2'].map((k, i) => `${['국', '수', '영', '탐1', '탐2'][i]} ${t.change[k] == null ? '-' : (t.change[k] > 0 ? '+' : '') + t.change[k]}`).join(' · ')}</td></tr>` : ''; }).join('');
  const ex = document.createElement('div'); ex.innerHTML = `<div class="card"><h2>학력평가·모의평가 성적 추이</h2><div class="row"><button id="bTpl">양식 내려받기(CSV)</button><label>양식 파일 올리기 <input id="fEx" type="file" accept=".csv,.tsv,.txt"></label></div><div class="muted">양식 머리글은 시험명·시행일·반·번호·이름 + 영역별 점수입니다. 반·번호·이름이 저장된 학생과 같아야 연결됩니다. 같은 시험·학생은 덮어씁니다.</div><div role="status">${esc(examMsg)}</div>
  ${ct.length ? `<h3>학급 평균 등급 추이</h3><table><thead><tr><th>시험</th><th>인원</th><th>국어</th><th>수학</th><th>영어</th><th>탐구1</th><th>탐구2</th></tr></thead><tbody>${ct.map(r => `<tr><td>${esc(r.exam)}</td><td>${r.n}</td>${['ko', 'ma', 'en', 't1', 't2'].map(k => `<td>${r.mean[k] == null ? '-' : r.mean[k].toFixed(1)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<div>입력된 회차가 없습니다. (근거 없음)</div>'}
  ${tr ? `<h3>학생별 등급 변화 (마지막−처음, 음수면 향상)</h3><table><tbody>${tr}</tbody></table>` : ''}</div>`; out.appendChild(ex);
  $('#bTpl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([examTemplateCsv()], { type: 'text/csv' })); a.download = '학력평가_입력양식.csv'; a.click(); };
  $('#fEx').onchange = async e => { const f = e.target.files[0]; if (!f) return; const r = parseExamTable(await f.text(), S); exams = addExams(exams, r.rows); localStorage.setItem(EK, JSON.stringify(exams)); examMsg = `${r.rows.length}건 저장` + (r.errors.length ? ` · 확인 필요 ${r.errors.length}건: ` + r.errors.slice(0, 5).join(' / ') : ''); draw(st); };
  const rd = () => draw(st); $('#selP').onchange = e => { sel = e.target.value; rd(); }; $('#iC').onchange = e => { college = e.target.value.trim(); rd(); }; $('#iD').onchange = e => { dept = e.target.value.trim(); rd(); };
}
const panel = studentPanel($('#panel'), draw);
loadBundle($('#lock')).then(b => { bundle = b; draw(panel.state); });
draw(panel.state);
window.__stats = { draw };
