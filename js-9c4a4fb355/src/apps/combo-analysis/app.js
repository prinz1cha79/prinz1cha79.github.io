import { $, esc, studentPanel, loadBundle } from '../../app/shell.js'; import { comboDistribution, totalRank, firstGradeStats, combinationGrades, computableUniversities } from '../../engine/combo-stats.mjs';
let bundle = null, cur = '';
function draw(st) {
  const S = st.students, out = $('#out'); if (!S.length) { out.innerHTML = '<div class="card">학생이 없습니다. 위에서 가상 학급을 넣어 보세요. (근거 없음)</div>'; return; }
  if (!S.find(s => s.id === cur)) cur = S[0].id; const stu = S.find(s => s.id === cur), d = comboDistribution(S), tr = totalRank(S), fg = firstGradeStats(S), cg = combinationGrades((stu.naesin && stu.naesin.subjects) || []);
  const cu = bundle ? computableUniversities(stu, bundle.units, bundle.dataset, bundle.susi) : null;
  out.innerHTML = `<div class="card"><h2>수능+내신 등급 분포표 (${d.n}명)</h2><div style="overflow-x:auto"><table><thead><tr><th>수능＼내신</th>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<th>${i}</th>`).join('')}</tr></thead><tbody>${d.matrix.map((r, i) => `<tr><th scope="row">${i + 1}등급</th>${r.map(v => `<td>${v || ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="muted">${esc(d.note)}</div></div>
  <div class="card"><h2>종합 참고 석차</h2>${tr.n ? `<div style="overflow-x:auto"><table><thead><tr><th>석차</th><th>이름</th><th>수능 석차</th><th>내신 석차</th></tr></thead><tbody>${tr.rows.slice(0, 30).map(r => `<tr><td>${r.rank}</td><td>${esc(r.name)}</td><td>${r.csatRank}</td><td>${r.naesinRank}</td></tr>`).join('')}</tbody></table></div>` : '<div>내신이 입력된 학생이 없습니다. (근거 없음)</div>'}<div class="muted">${esc(tr.note)}</div></div>
  <div class="card"><h2>1등급 전용 통계</h2><table><tbody>${fg.areas.map(a => `<tr><th scope="row">${a.area}</th><td>${a.count}명</td><td>${esc(a.names.join(', '))}</td></tr>`).join('')}</tbody></table></div>
  <div class="card"><h2>학생별 분석</h2><label>학생 <select id="cs">${S.map(s => `<option value="${esc(s.id)}" ${s.id === cur ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
  <h3>교과조합별 내신등급</h3><table><tbody>${Object.entries(cg).map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v ? v.avg.toFixed(2) + ' (' + v.n + '과목)' : '-'}</td></tr>`).join('')}</tbody></table><div class="muted">과목에 교과가 적혀 있어야 계산됩니다(내신 양식의 '교과' 칸: 국어·영어·수학·사회·과학).</div>
  <h3>점수산출 가능 대학</h3>${cu ? `<div style="overflow-x:auto"><table><thead><tr><th>대학</th><th>정시 환산 가능</th><th>수시 교과 점수</th></tr></thead><tbody>${cu.rows.map(r => `<tr><td>${esc(r.univ)}</td><td>${r.jeongsi}/${r.jeongsiTotal}</td><td>${r.susi}</td></tr>`).join('')}</tbody></table></div><div class="muted">${esc(cu.note)}</div>` : '<div class="muted">자료를 먼저 불러오세요.</div>'}</div>`;
  $('#cs').onchange = e => { cur = e.target.value; draw(st); };
}
const panel = studentPanel($('#panel'), draw); loadBundle($('#lock')).then(b => { bundle = b; draw(panel.state); }); draw(panel.state);
