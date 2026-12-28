import { mountOfficialSample } from './official-view.mjs';
import { $, esc, loadBundle } from '../../app/shell.js';
let alimi = null;
const f = v => (v == null ? '-' : v);
function draw() {
  if (!alimi) { $('#out').innerHTML = '<div class="card">대학 공시 자료가 이 묶음에 없습니다. (근거 없음)</div>'; return; }
  const q = $('#q').value.replace(/\s/g, ''), s = $('#sort').value;
  let rows = alimi.records.filter(r => !q || r.univ.replace(/\s/g, '').includes(q));
  rows = [...rows].sort((a, b) => s === 'univ' ? a.univ.localeCompare(b.univ, 'ko') : s === 'competition' ? (b.competition ?? -1) - (a.competition ?? -1) : (a.fillRate ?? 999) - (b.fillRate ?? 999));
  const src = alimi.records[0] ? alimi.records[0].source : null;
  $('#out').innerHTML = `<div class="card"><h2>대학별 공시 지표 (${rows.length}곳)</h2><div style="overflow-x:auto"><table><thead><tr><th>대학</th><th>설립</th><th>공시년도</th><th>정원내 신입생 경쟁률(대 1)</th><th>신입생 충원율(%)</th><th>입학전형 최종 등록률(%)</th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r.univ)}</th><td>${esc(f(r.estb))}</td><td>${r.year}</td><td>${f(r.competition)}</td><td>${f(r.fillRate)}</td><td>${f(r.regRate)}</td></tr>`).join('')}</tbody></table></div>
  ${rows.length ? '' : '<div>검색 결과가 없습니다. (근거 없음)</div>'}<div class="evi"><h4>자료 근거</h4>${src ? `${esc(src.kind)} · 확인일 ${esc(src.checkedAt)} · ${esc(src.version)}<br><span class="muted">${esc(src.ref)}</span>` : ''}<br>이용허락범위: ${esc(alimi.meta.license)}</div><div class="muted">${esc(alimi.meta.notice)} 공시 수치는 대학이 보고한 값이며 해당 학년도·집계 기준은 대학알리미 원문에서 확인하세요.</div></div>`;
}
loadBundle($('#lock')).then(b => { if (!b) return; alimi = b.alimi || null; $('#meta').textContent = alimi ? `공시년도 ${alimi.meta.svyYr} · ${alimi.records.length}곳` : '자료 없음'; draw(); });
$('#q').oninput = draw; $('#sort').onchange = draw;

mountOfficialSample(document.querySelector('#official-sample'));
