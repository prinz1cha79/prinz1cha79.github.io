import { mountApplicationPlan } from './application-plan-view.mjs';
import { $, esc, studentPanel, loadBundle, toCalcStudent } from '../../app/shell.js'; import { computeConversion } from '../../engine/calc.mjs';
import { emptyBook, addInterest, removeInterest, addLog, setResult, cardOf, cardHtml, bookJson, bookFrom, RESULTS } from '../../engine/consult.mjs';
const KEY = 'jeongsi_ours_consult_v1_sample'; let bundle = null, book = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || emptyBook(); } catch { return emptyBook(); } })(), cur = '', q = '', msg = '', stState = null;
const save = () => localStorage.setItem(KEY, JSON.stringify(book));
const dl = (n, t, ty) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: ty })); a.download = n; a.click(); };
function draw(st) {
  stState = st; const S = st.students, out = $('#out'); if (!S.length) { out.innerHTML = '<div class="card">학생이 없습니다. 위에서 가상 학급을 넣어 보세요. (근거 없음)</div>'; return; }
  if (!S.find(s => s.id === cur)) cur = S[0].id; const stu = S.find(s => s.id === cur), c = cardOf(book, stu), U = bundle ? bundle.units : [];
  const hit = q ? U.filter(u => u.univ.includes(q) || String(u.dept).includes(q)).slice(0, 15) : [];
  out.innerHTML = `<div class="card"><div class="row"><label>학생 <select id="cs">${S.map(s => `<option value="${s.id}" ${s.id === cur ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><button id="bPrint">개인 상담표 인쇄</button><button id="bBk">상담 기록 백업</button><label>불러오기 <input id="fBk" type="file" accept=".json"></label></div><div role="status" class="muted">${esc(msg)}</div></div>
  <div class="card"><h2>관심 대학 담기</h2><div class="row"><label>대학·학과 검색 <input id="qq" value="${esc(q)}" size="12" placeholder="예: 경북대"></label></div>
  ${q ? (hit.length ? hit.map((u, i) => `<div class="item"><span class="tag">${esc(u.group)}${u.group === '군외' ? '' : '군'}</span> ${esc(u.univ)} ${esc(u.type)} ${esc(u.dept)} <button class="add" data-i="${i}">담기</button></div>`).join('') : '<div class="muted">근거 없음(검색 결과가 없습니다)</div>') : '<div class="muted">대학 이름을 입력하면 후보가 보입니다.</div>'}</div>
  <div class="card"><h2>관심 대학·지원 결과 (${c.interest.length})</h2>${c.interest.map((x, i) => `<div class="item"><div>${esc(x.group)}${x.group === '군외' ? '' : '군'} ${esc(x.univ)} ${esc(x.type)} ${esc(x.dept)} · 환산(참고) ${x.conv == null ? '-' : Number(x.conv).toFixed(2)}</div><div class="row"><label>결과 <select class="res" data-i="${i}">${RESULTS.map(r => `<option ${r === x.result ? 'selected' : ''}>${r}</option>`).join('')}</select></label><button class="rm" data-i="${i}">빼기</button></div></div>`).join('') || '<div class="muted">담은 대학이 없습니다.</div>'}</div>
  <section id="application-plan" class="card"></section><div class="card"><h2>상담 기록</h2><div class="row"><input id="ld" type="date" value="${new Date().toISOString().slice(0, 10)}"><input id="lt" placeholder="상담 내용" size="28"><button class="pri" id="bLog">기록 추가</button></div>${c.log.map(x => `<div>${esc(x.date)} — ${esc(x.text)}</div>`).join('') || '<div class="muted">기록이 없습니다.</div>'}</div>`;
  mountApplicationPlan(out.querySelector('#application-plan'), c.interest, U);
  const rd = () => { save(); draw(stState); }, tryDo = f => { try { f(); msg = ''; } catch (e) { msg = e.message; } rd(); };
  $('#cs').onchange = e => { cur = e.target.value; rd(); }; $('#qq').oninput = e => { q = e.target.value; const p = e.target.selectionStart; draw(stState); const n = $('#qq'); n.focus(); n.setSelectionRange(p, p); };
  document.querySelectorAll('.add').forEach(b => b.onclick = () => { const u = hit[+b.dataset.i]; let conv = null; try { const r = computeConversion(u, toCalcStudent(stu), bundle.dataset); if (r.status === 'ok') conv = r.conv; } catch { /* 계산 보류 */ } tryDo(() => { book = addInterest(book, cur, { univ: u.univ, type: u.type, dept: u.dept, group: u.group, conv }); }); });
  document.querySelectorAll('.rm').forEach(b => b.onclick = () => tryDo(() => { book = removeInterest(book, cur, +b.dataset.i); }));
  document.querySelectorAll('.res').forEach(s => s.onchange = () => tryDo(() => { book = setResult(book, cur, +s.dataset.i, s.value); }));
  $('#bLog').onclick = () => tryDo(() => { book = addLog(book, cur, $('#ld').value, $('#lt').value); });
  $('#bPrint').onclick = () => { const w = window.open('', '_blank'); if (w) { w.document.write('<!DOCTYPE html><meta charset="utf-8"><title>개인 상담표</title>' + cardHtml(c)); w.document.close(); w.print(); } };
  $('#bBk').onclick = () => dl('상담기록_백업.json', bookJson(book), 'application/json');
  $('#fBk').onchange = e => e.target.files[0].text().then(t => tryDo(() => { book = bookFrom(t); }));
}
const panel = studentPanel($('#panel'), draw); loadBundle($('#lock')).then(b => { bundle = b; draw(panel.state); }); draw(panel.state);
