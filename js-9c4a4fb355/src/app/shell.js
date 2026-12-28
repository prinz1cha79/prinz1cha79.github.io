// 위성앱 공통 틀: 학생 저장(같은 브라우저 저장소 공유), 학생 입력 패널(엑셀·붙여넣기·백업), 자료 불러오기(공개 폴더 또는 암호화 잠금). 모든 앱이 같이 쓴다.
import { STORAGE_KEY, toCalcStudent } from '../engine/student.mjs';
import { TEMPLATE_COLUMNS, templateCsv, parseTable, applyImport, dedupeAgainst, deleteStudents, moveStudents, exportBackup, importBackup, emptyState } from '../engine/io.mjs';
import { textFromFile } from './formimport.js'; import { senjinCsv, daegyoTsv } from '../engine/forms.mjs';
import { readXlsx, sheetToTsv } from '../engine/xlsx.mjs'; import { decryptJson } from '../engine/vault.mjs';
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const loadState = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || emptyState(); } catch { return emptyState(); } };
export const saveState = st => localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
export { toCalcStudent };
const download = (name, text, type = 'text/csv') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); };
import { sampleClassText } from './sample.mjs'; export { sampleClassText };
// 학생 입력 패널: 엑셀(.xlsx/.csv) 올리기·붙여넣기·가상 학급·백업·복원·전체 삭제. 바뀔 때마다 onChange(state) 호출
export function studentPanel(box, onChange) {
  let st = loadState(), msg = '';
  const draw = () => { box.innerHTML = `<div class="card"><h2>학생 불러오기 (가상 학생만)</h2><div class="row"><button id="spTpl">엑셀 양식 받기</button><button id="spSj" title="쎈진학 수능성적 입력양식과 같은 머리글">쎈진학 머리글로 내보내기</button><button id="spDg" title="대교협 입력 시트와 같은 열 순서">대교협 열 순서로 내보내기</button><label>채운 파일 올리기 <input id="spUp" type="file" accept=".xlsx,.csv,.tsv,.txt"></label><button id="spSample">가상 학급 30명 넣기</button></div>
    <textarea id="spPaste" placeholder="엑셀에서 복사해 붙여넣기(첫 줄은 양식과 같은 머리글)"></textarea><div class="row"><button class="pri" id="spGo">붙여넣은 내용 올리기</button><button id="spBk">백업 받기</button><label>백업 불러오기 <input id="spFb" type="file" accept=".json"></label><button id="spDel">전체 삭제</button></div>
    <div class="row"><label>반이동 학생(여러 명 선택) <select id="spMvS" multiple size="4">${st.students.map(x => `<option value="${esc(x.id)}">${esc((x.class ?? '') + '반 ' + (x.no ?? '') + '번 ' + x.name)}</option>`).join('')}</select></label><label>새 반 <input id="spMvC" type="number" min="1" max="99" style="width:5em"></label><button id="spMv">반 옮기기</button></div>\n    <div role="status" class="muted">저장된 학생 ${st.students.length}명 ${esc(msg)}</div><div class="muted">학생 한 명씩 고치려면 <a href="../../app/index.html">정시 환산 앱의 [학생] 탭</a>에서 고치세요(같은 저장소를 공유합니다).</div></div>`; wire(); };
  const commit = m => { saveState(st); msg = m; draw(); onChange(st); };
  const doImport = text => { const t = parseTable(text), d = dedupeAgainst(st, t.rows); if (d.fresh.length) st = applyImport(st, d.fresh);
    commit((t.errors.length ? `오류 ${t.errors.length}건(해당 줄만 건너뜀): ${t.errors.join(' / ')} — ` : '') + `${d.fresh.length}명 올림` + (d.skipped.length ? `, 이미 있는 ${d.skipped.length}명은 건너뜀` : '')); };
  function wire() {
    $('#spSj').onclick = () => download('쎈진학형_수능성적.csv', senjinCsv(st.students)); $('#spDg').onclick = () => { const y = window.prompt('학년도를 입력하세요(예: 2027). 양식 안내문과 같은지 확인하세요.', '2027'); if (y) download('대교협형_입력.tsv', daegyoTsv(st.students, y)); };
    $('#spTpl').onclick = () => download('학생입력양식.csv', templateCsv()); $('#spSample').onclick = () => doImport(sampleClassText()); $('#spGo').onclick = () => doImport($('#spPaste').value);
    $('#spUp').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { doImport(await textFromFile(f)); } catch (x) { msg = '오류: ' + x.message; draw(); } };
    $('#spMv').onclick = () => { try { const ids = [...$('#spMvS').selectedOptions].map(o => o.value); if (!ids.length) throw new Error('옮길 학생을 선택하세요'); st = moveStudents(st, ids, $('#spMvC').value); commit(ids.length + '명을 ' + $('#spMvC').value + '반으로 옮겼습니다'); } catch (x) { msg = '오류: ' + x.message; draw(); } };
    $('#spBk').onclick = () => download('백업.json', exportBackup(st), 'application/json');
    $('#spFb').onchange = e => e.target.files[0].text().then(t => { try { st = importBackup(t); commit('백업을 불러왔습니다'); } catch (x) { msg = '오류: ' + x.message; draw(); } });
    $('#spDel').onclick = () => { if (st.students.length && confirm('전체 삭제할까요?')) { st = deleteStudents(st, st.students.map(s => s.id)); commit('모두 삭제했습니다'); } };
  }
  draw(); return { get state() { return st; }, refresh() { st = loadState(); draw(); } };
}
// 자료 불러오기: 개발 사본은 data/public, 배포본은 암호화 파일(비밀번호 입력). 둘 다 같은 모양의 묶음을 돌려준다.
export async function loadBundle(lockBox, base = '../../../') {
  const get = async p => { const r = await fetch(base + p); if (!r.ok) throw new Error(p); return r.json(); };
  try { const [units, dataset, naesin, susi, susi2028] = await Promise.all(['units', 'dataset', 'naesin-rules', 'susi-rules', 'susi2028'].map(n => get(`data/public/${n}.json`))); const alimi = await get('data/public/alimi.json').catch(() => null); return { units, dataset, naesin, susi, susi2028, alimi }; } catch { /* 배포본 */ }
  let sealed; try { sealed = await get('data/vault.json'); } catch { lockBox.innerHTML = '<div class="card err">자료 파일을 찾을 수 없습니다.</div>'; return null; }
  return new Promise(res => { lockBox.innerHTML = `<div class="card"><h2>🔒 자료 잠금</h2><div class="muted">대학 자료는 암호화되어 있습니다. 비밀번호를 넣어야 불러옵니다.</div><div class="row"><label>비밀번호 <input id="lpw" type="password" autocomplete="off"></label><button id="lbtn">열기</button><span id="lmsg" class="err" role="alert"></span></div></div>`;
    $('#lbtn').onclick = async () => { try { const b = await decryptJson(sealed, $('#lpw').value); lockBox.innerHTML = ''; res(b); } catch (e) { $('#lmsg').textContent = e.message; } }; });
}

// 인쇄(PDF)에서는 입력칸을 숨기므로, 칸마다 '이름: 값' 글자를 따로 만들어 둔다(화면에서는 숨김, 인쇄에서만 보임)
function syncPrintValues() {
  document.querySelectorAll('#out label').forEach(l => {
    const c = l.querySelector('select, input'); if (!c) return; if (c.type === 'file') { l.classList.add('pvl'); return; } let txt;
    if (c.type === 'checkbox') txt = (c.checked ? '☑ ' : '☐ ') + l.textContent.trim();
    else { const v = c.tagName === 'SELECT' ? (c.selectedOptions[0] || {}).text : c.value, n = l.firstChild && l.firstChild.nodeType === 3 ? l.firstChild.textContent.trim() : ''; txt = n + ': ' + (v || '(비움)'); }
    let pv = l.nextElementSibling; if (!(pv && pv.classList.contains('pv'))) { pv = document.createElement('span'); pv.className = 'pv'; l.after(pv); }
    l.classList.add('pvl'); if (pv.textContent !== txt) pv.textContent = txt;
  });
}
if (typeof document !== 'undefined') {
  let busy = false; const run = () => { if (busy) return; busy = true; try { syncPrintValues(); } finally { busy = false; } };
  const start = () => { const o = document.querySelector('#out'); if (o) new MutationObserver(run).observe(o, { childList: true, subtree: true }); run(); document.addEventListener('input', run); document.addEventListener('change', run); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
}
