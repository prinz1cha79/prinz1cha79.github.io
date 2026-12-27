import { $, esc, loadBundle } from '../../app/shell.js';
let bundle = null, q = '';
function draw() {
  const out = $('#out'), P = ((bundle && bundle.susi.programs) || []).filter(p => (p.evaluation || p.carryover) && (!q || (p.univ + p.type).includes(q)));
  const tbl = (rows) => `<div style="overflow-x:auto"><table><thead><tr><th>평가 요소</th><th>배점</th><th>세부</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r[0])}</td><td>${r[1]}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></div>`;
  out.innerHTML = `<div class="card"><h2>종합전형 평가방법·이월 안내</h2><label>대학·전형 검색 <input id="q" value="${esc(q)}" size="12"></label><div class="muted">요강으로 확인한 전형만 나옵니다. 참고 정보이며 합격 판단이 아닙니다. 대학별 이월 인원 수는 공식 공지가 있는 경우에만 넣습니다.</div></div>` +
    (P.length ? P.map(p => `<div class="card"><h3>${esc(p.univ)} ${esc(p.type)}</h3>${p.evaluation ? `<h4>서류평가</h4>${tbl(p.evaluation.doc)}<h4>면접평가</h4>${tbl(p.evaluation.interview)}<div class="muted">${esc(p.evaluation.note)}</div><div class="evi"><h4>자료 근거</h4>${esc(p.evaluation.source.kind)} · ${esc(p.evaluation.source.page)} · 확인일 ${esc(p.evaluation.source.checkedAt)}</div>` : ''}${p.carryover ? `<div><b>이월</b> ${esc(p.carryover.rule)}</div>` : ''}</div>`).join('') : '<div class="card">조건에 맞는 전형이 없습니다. (근거 없음)</div>');
  $('#q').onchange = e => { q = e.target.value.trim(); draw(); };
}
loadBundle($('#lock')).then(b => { bundle = b; draw(); }); draw();
