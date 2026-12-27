import { $, esc, loadBundle } from '../../app/shell.js'; import { checkApplications, findConflicts } from '../../engine/susi.mjs'; import { parseApplications } from '../../engine/susi-tools.mjs';
const KEY = 'jeongsi_ours_apps_v1_sample'; let bundle = null, text = localStorage.getItem(KEY) || '';
function draw() {
  const out = $('#out'), { apps, errors } = parseApplications(text), rules = bundle ? bundle.susi : null;
  const chk = rules && apps.length ? checkApplications(rules, apps) : null, cf = rules && apps.length ? findConflicts(rules, apps.map(a => ({ univ: a.univ, type: a.type }))) : [];
  out.innerHTML = `<div class="card"><h2>수시 지원 목록</h2><label>한 줄에 하나: 대학,전형,모집단위(,종류) — 예: 고려대,학교추천,가상학과<textarea id="ta" rows="6" style="width:100%">${esc(text)}</textarea></label><div class="row"><button class="pri" id="go">점검</button><button id="ex">예시 넣기</button></div>${errors.length ? `<div class="err">${errors.map(esc).join('<br>')}</div>` : ''}</div>
  <div class="card"><h2>지원 횟수·중복 (6회 제한)</h2>${chk ? `<div role="status">${chk.counted}회 / ${chk.max}회 ${chk.ok ? '<b class="ok">문제 없음</b>' : '<b class="err">확인 필요</b>'}</div>${[...new Set(chk.problems)].map(p => `<div class="err">${esc(p)}${chk.problems.filter(x => x === p).length > 1 ? ` (${chk.problems.filter(x => x === p).length}건)` : ''}</div>`).join('')}<div class="evi"><h4>자료 근거</h4>${esc(chk.source.kind)} · ${esc(chk.source.version || '')} · 확인일 ${esc(chk.source.checkedAt || '')}</div>` : '<div class="muted">목록을 넣고 점검을 누르세요(자료를 먼저 불러와야 합니다).</div>'}</div>
  <div class="card"><h2>시험·면접 날짜 겹침</h2>${apps.length ? (cf.length ? cf.map(c => `<div class="err">${esc(c.date)} · ${esc(c.a)} ↔ ${esc(c.b)}${c.sameTime ? ' (같은 시각)' : ''}<div class="muted">${esc(c.note)}</div></div>`).join('') : '<div>겹치는 날짜가 없습니다(요강으로 날짜를 확인한 전형만 비교합니다. 근거 없는 전형은 비교에서 빠집니다).</div>') : '<div class="muted">목록이 비어 있습니다.</div>'}</div>`;
  $('#go').onclick = () => { text = $('#ta').value; localStorage.setItem(KEY, text); draw(); };
  $('#ex').onclick = () => { text = '고려대,학교추천,가상학과\n경북대,교과우수자,가상학부\n계명대,학생부교과(일반전형),가상학과'; localStorage.setItem(KEY, text); draw(); };
}
loadBundle($('#lock')).then(b => { bundle = b; draw(); }); draw();
