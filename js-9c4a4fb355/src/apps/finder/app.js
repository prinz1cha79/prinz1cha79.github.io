import { $, esc, loadBundle } from '../../app/shell.js'; import { search, CATEGORIES } from '../../engine/finder.mjs';
let b = null, q = '', cat = '';
function draw() {
  const rows = b ? search({ susi2028: b.susi2028, susi: b.susi }, { q, category: cat }) : [], shown = rows.slice(0, 60);
  $('#out').innerHTML = `<div class="card"><div class="row"><label>대학·전형 <input id="q" value="${esc(q)}" size="12" placeholder="예: 경북대"></label><label>분류 <select id="c"><option value="">전체</option>${CATEGORIES.map(x => `<option ${x === cat ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div><div role="status" class="muted">${b ? `${rows.length}건` : '자료를 불러오는 중입니다'}${rows.length > 60 ? ' (60건만 표시)' : ''}</div></div>
  ${shown.map(r => `<div class="item"><div><span class="tag">${r.year}학년도 ${esc(r.dataType)}${r.dataType === '시행계획' ? ' · 요강 아님' : ''}</span> <span class="tag">${esc(r.category)}</span> <span class="name">${esc(r.univ)} ${esc(r.type)}</span></div><div>${r.quota != null ? '모집인원 ' + r.quota + ' · ' : ''}수능최저 ${esc(r.minReq)}</div><div class="evi"><h4>자료 근거</h4>${esc(r.source.ref)} · 확인일 ${esc(r.source.checkedAt)}${r.source.page ? '<br><span class="muted">' + esc(r.source.page) + '</span>' : ''}</div></div>`).join('') || (b ? `<div class="card muted">근거 없음 — 공식 자료에서 찾지 못했습니다.${cat === '전문대' ? ' 전문대는 공식 요강을 아직 확인하지 못해 자료가 없습니다.' : ''}</div>` : '')}`;
  $('#q').oninput = e => { q = e.target.value; const p = e.target.selectionStart; draw(); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); }; $('#c').onchange = e => { cat = e.target.value; draw(); };
}
draw(); loadBundle($('#lock')).then(x => { b = x; draw(); });
