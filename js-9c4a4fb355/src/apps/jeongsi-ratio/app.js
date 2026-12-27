import { $, esc, loadBundle } from '../../app/shell.js'; import { ratioTable } from '../../engine/susi-tools.mjs';
let bundle = null, univ = '', group = '';
function draw() {
  const out = $('#out'), r = bundle ? ratioTable(bundle.units, { univ, group }) : { count: 0, rows: [], note: '자료를 아직 불러오지 않았습니다.' };
  out.innerHTML = `<div class="card"><h2>정시 반영영역비율</h2><div class="row"><label>대학 <input id="u" value="${esc(univ)}" size="10"></label><label>군 <select id="g"><option value="">전체</option>${['가', '나', '다'].map(x => `<option ${x === group ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div><div role="status">${r.count}개 모집단위${r.count > 150 ? ` (앞 150개만 표시 — 대학·군으로 좁혀 보세요)` : ""}</div><div style="overflow-x:auto"><table><thead><tr><th>대학·군·전형·모집단위</th><th>국어</th><th>수학</th><th>영어</th><th>탐구</th><th>한국사</th></tr></thead><tbody>${r.rows.slice(0, 150).map(x => `<tr><td>${esc(x.univ)} ${esc(x.group)} ${esc(x.type)} ${esc(x.dept)}</td>${[x.ko, x.ma, x.en, x.ta, x.hi].map(v => `<td>${v == null ? '-' : v}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="muted">${esc(r.note)} 비율은 %이며 영어·한국사는 가산·등급 환산 방식이 다를 수 있어 정시 환산 앱에서 확인하세요.</div></div>`;
  $('#u').onchange = e => { univ = e.target.value.trim(); draw(); }; $('#g').onchange = e => { group = e.target.value; draw(); };
}
loadBundle($('#lock')).then(b => { bundle = b; draw(); }); draw();
