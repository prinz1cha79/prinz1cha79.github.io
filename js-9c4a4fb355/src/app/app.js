import { STORAGE_KEY, KO_SEL, MA_SEL, TAM_SUB, toCalcStudent } from '../engine/student.mjs';
import { TEMPLATE_COLUMNS, templateCsv, parseTable, applyImport, dedupeAgainst, updateStudent, deleteStudents, exportBackup, importBackup, emptyState } from '../engine/io.mjs';
import { computeConversion } from '../engine/calc.mjs';
import { textFromFile } from './formimport.js'; import { senjinCsv, daegyoTsv } from '../engine/forms.mjs';
import { readXlsx, sheetToTsv } from '../engine/xlsx.mjs';
import { applyNaesin, naesinSupport } from '../engine/naesin.mjs';
import { programFor, evaluateChoi, checkApplications, findConflicts, susiNaesin, parseSubjectLines, subjectLineText } from '../engine/susi.mjs';
import { decryptJson } from '../engine/vault.mjs';
import { verdictOf } from '../engine/verdict.mjs';
import { searchUnits, setCarry, carryKey, finalQuota } from '../engine/predict.mjs';

const $ = s => document.querySelector(s), view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let state = (() => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || emptyState(); } catch { return emptyState(); } })();
const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
let susi2028 = { meta: {}, records: [] }, q2028 = '';
let susiRules = { programs: [], basic: { maxApplications: 6, exemptKinds: [] } }, results = [], apps = [], events = [];
let units = [], dataset = { mx: {}, bv: {} }, naesinRules = { rules: [] }, dataInfo = '자료를 아직 불러오지 않았습니다.', tab = 'stu', msg = '', curId = null;
const open = new Set();
const CK = 'jeongsi_ours_carry_v1';   // 모집인원·이월인원 직접 기록(요강 찾기 화면과 같은 저장소)
let book = {}; try { book = JSON.parse(localStorage.getItem(CK)) || {}; } catch { book = {}; }
function quotaHTML(u) {
  const row = searchUnits([u])[0], c = book[carryKey(row)] || {}, fin = finalQuota(c);
  const inp = (f, label) => `<label>${label} <input class="cq" data-id="${u.id}" data-f="${f}" size="4" inputmode="numeric" value="${esc(c[f] ?? '')}"></label>`;
  return `${row.memo ? `<div class="memo"><b>비고</b> ${esc(row.memo)}</div>` : ''}<div class="row quota">${inp('quota', '모집인원')}${inp('carry', '이월인원')}<span>최종 <b>${fin ?? '—'}</b></span><span class="err" role="alert" id="ce-${u.id}"></span></div>`;
}

async function loadData(url) {
  const [u, d] = await Promise.all([fetch(url + 'units.json').then(r => r.json()), fetch(url + 'dataset.json').then(r => r.json())]);
  units = u; dataset = d; const sup = u.filter(x => !(x.scoring.unsupported || []).length).length;
  dataInfo = `불러온 자료: 모집단위 ${u.length}개 (계산 가능 ${sup}개, 계산 보류 ${u.length - sup}개). 출처 종류: ${[...new Set(u.map(x => x.source.kind))].join(', ') || '없음'}. 버전 ${(d.meta || {}).version}`;
}
async function loadNaesin() { try { naesinRules = await fetch('../../data/public/naesin-rules.json').then(r => r.json()); } catch { naesinRules = { rules: [] }; } try { susiRules = await fetch('../../data/public/susi-rules.json').then(r => r.json()); } catch { /* 수시 규칙 없음 */ } try { susi2028 = await fetch('../../data/public/susi2028.json').then(r => r.json()); } catch { /* 2028 자료 없음 */ } }
function setTab(t) { tab = t; document.querySelectorAll('#tabs button').forEach(b => { b.classList.toggle('on', b.dataset.t === t); b.setAttribute('aria-current', b.dataset.t === t ? 'page' : 'false'); }); render(); }
$('#tabs').onclick = e => { if (e.target.dataset.t) setTab(e.target.dataset.t); };
function download(name, text, type = 'text/csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }

function renderStu() {
  view.innerHTML = `<div class="card"><h2>학생 한꺼번에 넣기</h2>
  <div class="row"><button id="bTpl">엑셀 양식(CSV) 받기</button><button id="bSj">쎈진학 머리글로 내보내기</button><button id="bDg">대교협 열 순서로 내보내기</button><label>채운 파일 올리기(.xlsx .csv) <input type="file" id="fUp" accept=".xlsx,.csv,.tsv,.txt"></label></div>
  <div class="muted">엑셀 표를 복사해 붙여넣어도 됩니다(첫 줄은 양식과 같은 머리글).</div>
  <textarea id="tPaste" aria-label="붙여넣기" placeholder="여기에 붙여넣기"></textarea>
  <div class="row"><button class="pri" id="bPaste">붙여넣은 내용 올리기</button><button id="bSample">샘플 학생 3명 넣기</button></div>
  <div id="msg" role="status" class="${msg.startsWith('오류') ? 'err' : 'ok'}">${esc(msg)}</div></div>
  <div class="card"><h2>저장된 학생 ${state.students.length}명</h2>
  <div class="row"><button id="bBk">백업 받기</button><label>백업 불러오기 <input type="file" id="fBk" accept=".json"></label><button id="bDel">선택 삭제</button><button id="bAll">전체 삭제</button></div>
  <div class="list">${state.students.length ? state.students.map(s => { const u = s.suneung, a = o => `${esc(o.sel || o.sub)} ${o.s}/${o.p}`; return `<div class="item"><div class="top"><label><input type="checkbox" class="ck" value="${s.id}" aria-label="${esc(s.name)} 선택"><span class="name">${esc(s.name)}</span></label><button class="ed" data-id="${s.id}">수정</button></div>
    <div class="muted">국어 ${a(u.ko)} · 수학 ${a(u.ma)} · 영어 ${u.en}등급 · 한국사 ${u.hi}등급<br>탐구 ${a(u.t1)}, ${a(u.t2)}${s.naesin && s.naesin.avgGrade != null ? ' · 내신 평균 ' + s.naesin.avgGrade : ''}</div></div>`; }).join('') : '<div class="muted">저장된 학생이 없습니다(근거 없음 — 샘플 학생을 넣어 주세요).</div>'}</div></div>
  <div class="card" id="edit" hidden></div>`;
  $('#bSj').onclick = () => download('쎈진학형_수능성적.csv', senjinCsv(state.students)); $('#bDg').onclick = () => { const y = window.prompt('학년도를 입력하세요(예: 2027). 양식 안내문과 같은지 확인하세요.', '2027'); if (y) download('대교협형_입력.tsv', daegyoTsv(state.students, y)); };
  $('#bTpl').onclick = () => download('정시_학생입력양식.csv', templateCsv());
  const doImport = text => { const t = parseTable(text), d = dedupeAgainst(state, t.rows); if (d.fresh.length) { state = applyImport(state, d.fresh); save(); } msg = (t.errors.length ? '오류 ' + t.errors.length + '건(해당 줄만 건너뜀): ' + t.errors.join(' / ') + ' — ' : '') + `${d.fresh.length}명 올림` + (d.skipped.length ? `, 이미 있는 ${d.skipped.length}명(반·번호·이름 같음)은 건너뜀` : ''); renderStu(); };
  $('#bPaste').onclick = () => doImport($('#tPaste').value);
  $('#fUp').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { doImport(await textFromFile(f)); } catch (x) { msg = '오류: ' + x.message; renderStu(); } };
  $('#bSample').onclick = () => doImport(sampleText());
  $('#bBk').onclick = () => download('정시_백업.json', exportBackup(state), 'application/json');
  $('#fBk').onchange = e => e.target.files[0].text().then(t => { try { state = importBackup(t); save(); msg = '백업을 불러왔습니다'; } catch (x) { msg = '오류: ' + x.message; } renderStu(); });
  const checked = () => [...document.querySelectorAll('.ck:checked')].map(x => x.value);
  $('#bDel').onclick = () => { const ids = checked(); if (ids.length && confirm(ids.length + '명을 삭제할까요?')) { state = deleteStudents(state, ids); save(); renderStu(); } };
  $('#bAll').onclick = () => { if (state.students.length && confirm('전체 삭제할까요?')) { state = deleteStudents(state, state.students.map(s => s.id)); save(); renderStu(); } };
  document.querySelectorAll('.ed').forEach(b => b.onclick = () => openEdit(b.dataset.id));
}
function openEdit(id) {
  const s = state.students.find(x => x.id === id), u = s.suneung, box = $('#edit'); box.hidden = false;
  const sel = (n, list, v) => `<select name="${n}" aria-label="${n}">${list.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  const inp = (n, v, w = 72) => `<input name="${n}" aria-label="${n}" type="number" step="any" value="${v ?? ''}" style="width:${w}px">`;
  box.innerHTML = `<h2>${esc(s.name)} 수정</h2><form id="fm"><div class="row"><label>영어 등급 ${inp('en', u.en, 64)}</label><label>한국사 등급 ${inp('hi', u.hi, 64)}</label><label>내신 평균등급 ${inp('avg', s.naesin && s.naesin.avgGrade, 72)}</label></div>
  ${[['국어', 'ko', KO_SEL, 'sel', u.ko], ['수학', 'ma', MA_SEL, 'sel', u.ma], ['탐구1', 't1', TAM_SUB, 'sub', u.t1], ['탐구2', 't2', TAM_SUB, 'sub', u.t2]].map(([lab, k, list, key, o]) => `<div class="row"><b style="min-width:52px">${lab}</b>${sel(k + '_' + key, list, o[key])}<label>표준 ${inp(k + '_s', o.s)}</label><label>백분위 ${inp(k + '_p', o.p)}</label><label>등급 ${inp(k + '_g', o.gradeInferred === false ? o.g : null, 60)}</label></div>`).join('')}
  <label>과목별 내신(한 줄에 한 과목: 등급,단위수 / 예: 2,4 · 진로선택은 A,3 · 서강 성취비율 A,3,40,30,30 · 외대 원점수 2,4,92 · 수학 과목은 끝에 수를 붙여 2,4,92,수 · 한성대 전문교과는 D,3,수,전문 · 경동대 체육·예술 등 성취평가는 A,3,체육,성취,2-1 · 일부 대학은 교과 표시 국·영·수·사·과·한·기 필요 예: 2,4,국 · 제주대는 공통/일선도 2,4,국,공통 · 수원대·배재대는 학기도 2,4,국,2-1 · 목포가톨릭대·영산선학대의 지정 과목명 예: 2,4,사,2-1,과목명=한국지리 · 배재대 제2외국어는 외, 한문은 한문 · 한남대 진로는 성취도·단위·A/B/C 비율·원점수·교과 예: A,3,35,35,30,91,국) — 수시 교과 환산용<textarea name="subs" rows="4" style="width:100%">${esc(((s.naesin && s.naesin.subjects) || []).map(subjectLineText).join('\n'))}</textarea></label>
  <label>고교 졸업 여부 ${sel('graduated', ['미입력', '졸업예정', '졸업'], s.naesin?.graduated === true ? '졸업' : s.naesin?.graduated === false ? '졸업예정' : '미입력')}</label>
  <label><input name="completeTranscript" type="checkbox" ${s.naesin?.completeTranscript ? 'checked' : ''}> 반영 대상 전체 교과 성적을 입력함</label>
  <label><input name="seowonRegionEligible" type="checkbox" ${s.naesin?.regionEligible ? 'checked' : ''}> 서원대 지역인재 지원 자격 확인</label>
  <label><input name="schoolViolenceClear" type="checkbox" ${s.naesin?.schoolViolenceClear ? 'checked' : ''}> 제주국제대·목포가톨릭대·금강대·부산장신대 학교폭력 조치 없음 확인</label>
  <label>봉사시간(한국교원대·영산선학대·목포가톨릭대) ${inp('volunteerHours', s.naesin?.volunteerHours, 64)}</label>
  <label>2학년 미인정 결석일수(경동대, 지각·조퇴·결과 제외) ${inp('secondYearAbsent', s.naesin?.secondYearAbsent, 64)}</label>
  <label>질병 제외 결석일수(경일대) ${inp('nonIllnessAbsent', s.naesin?.nonIllnessAbsent, 64)}</label>
  <label>미인정 결석일수(해당 대학 기준에 맞춰 입력 · 목포해양대·송원대·예수대·제주국제대·목포가톨릭대·총신대는 지각·조퇴·결과의 대학별 환산분 포함 · 영남신학대는 2학년과 3학년 1학기만 · 호남대는 졸업예정자 3-1까지, 졸업자 3학년 전체) ${inp('absent', s.naesin && s.naesin.absent, 64)}</label>
  <div class="row"><button class="pri">저장</button><span id="emsg" class="err" role="alert"></span></div></form>`;
  $('#fm').onsubmit = e => { e.preventDefault(); const f = new FormData(e.target), n = k => +f.get(k);
    const area = (k, choice) => {
      const value = { [choice]: f.get(k + '_' + choice), s: n(k + '_s'), p: n(k + '_p') };
      const entered = f.get(k + '_g');
      if (entered !== '') return { ...value, g: Number(entered), gradeInferred: false };
      const previous = u[k];
      if (previous.gradeInferred == null && previous.g != null && previous[choice] === value[choice] && previous.p === value.p && previous.s === value.s) {
        return { ...value, g: previous.g };
      }
      return { ...value, g: null, gradeInferred: true };
    };
    const su = { ko: area('ko', 'sel'), ma: area('ma', 'sel'), en: n('en'), hi: n('hi'), t1: area('t1', 'sub'), t2: area('t2', 'sub'), l2: u.l2 };
    const avg = f.get('avg') === '' ? null : n('avg');
    const optional = key => f.get(key) ? n(key) : null;
    const subjects = parseSubjectLines(String(f.get('subs') || ''));
    try { state = updateStudent(state, id, { suneung: su, naesin: { ...(s.naesin || {}), avgGrade: avg, subjects, secondYearAbsent: optional('secondYearAbsent'), nonIllnessAbsent: optional('nonIllnessAbsent'), regionEligible: f.has('seowonRegionEligible'), completeTranscript: f.has('completeTranscript'), schoolViolenceClear: f.has('schoolViolenceClear'), volunteerHours: f.get('volunteerHours') === '' ? null : n('volunteerHours'), graduated: f.get('graduated') === '미입력' ? undefined : f.get('graduated') === '졸업', absent: f.get('absent') === '' || f.get('absent') == null ? null : n('absent') } }); save(); msg = '수정했습니다'; renderStu(); } catch (x) { $('#emsg').textContent = x.message; } };
}
function sampleText() {
  const rows = [['99', '1', '샘플가1', '언어와 매체', 128, 92, '', '미적분', 131, 95, '', 2, 2, '생명과학I', 63, 90, '', '지구과학I', 60, 85, '', '', '', 2.1, ''],
    ['99', '2', '샘플가2', '화법과 작문', 125, 88, '', '확률과 통계', 122, 84, '', 1, 1, '생활과윤리', 60, 93, '', '사회·문화', 58, 86, '', '', '', 3.4, ''],
    ['99', '3', '샘플가3', '언어와 매체', 139, 100, '', '미적분', 135, 100, '', 2, 1, '화학II', 69, 96, '', '지구과학I', 61, 83, '', '', '', 1.5, '']];
  return TEMPLATE_COLUMNS.join('\t') + '\n' + rows.map(r => r.join('\t')).join('\n');
}
function itemHTML(u, s, stuObj) {
  const r = computeConversion(u, s, dataset, stuObj.naesin), nz = naesinSupport(u, naesinRules), key = 'u' + u.id;
  const combinedStudent = u.scoring.formula === 'regular-final-2027' && u.scoring.branch === 'luther';
  const na = nz.supported && !r.component && !combinedStudent ? applyNaesin(u, r.conv, stuObj.naesin, naesinRules) : null;
  const score = r.status === 'ok' ? `${r.conv.toFixed(u.scoring.digits || 2)}<span class="muted">${u.scoring.total != null ? ' / ' + u.scoring.total : ' (만점 없는 합산점)'}</span>` : '<span class="muted">계산 보류</span>';
  const nline = r.component || combinedStudent ? '' : nz.supported ? (na.status === 'ok' ? `<div>내신(교과) ${na.naesin.toFixed(2)}점 → 수능+내신 합계 <b>${na.total.toFixed(2)}</b></div>` : `<div class="muted">내신: ${esc(na.label)}</div>`) : `<div class="muted"><span class="tag hold">내신 미지원</span> 요강으로 확인한 대학만 계산합니다</div>`;
  const rec = results.find(x => x.univ === u.univ && String(u.dept).includes(String(x.dept).split(',')[0]));
  const lastY = rec && [...rec.years].reverse().find(y => y.convCut != null), vd = lastY && r.status === 'ok' && u.scoring.total != null && lastY.convCut > u.scoring.total * 0.5 ? verdictOf(r.conv, lastY.convCut, u.scoring.total) : null;
  const vline = vd && vd.diffPct != null ? `<div class="muted">작년(${lastY.year}) 대학 발표 컷과의 차이 ${vd.diffPct > 0 ? '+' : ''}${vd.diffPct}% (참고 표시 — 합격 판단 아님, 척도 확인 필요)</div>` : '';
  const src = u.source || {}, nsrc = nz.supported ? nz.rule.source : null;
  return `<div class="item"><div class="top"><div><span class="tag">${esc(u.group)}${['가','나','다'].includes(u.group) ? '군' : ''}</span><span class="name">${esc(u.univ)}</span> <span class="muted">${esc(u.type)}</span><br>${esc(String(u.dept).slice(0, 40))}</div><div class="score">${score}</div></div>
  ${r.component ? `<div>${esc(r.component.label || '수능 성분')} <b>${r.component.score.toFixed(u.scoring.digits ?? 2)} / ${r.component.max}</b>${u.scoring.historyTable && u.scoring.formula !== 'regular-final-2027' ? ' <span class="muted">(가산 전 만점 · 성분에는 한국사 가산 포함)</span>' : ''}</div>` : ''}
  ${(r.extraComponents || []).map(c => `<div>${esc(c.label)} <b>${c.score.toFixed(2)} / ${c.max}</b></div>`).join('')}
  ${r.status !== 'ok' ? `<div class="muted">사유: ${esc(r.reasons.join('; '))}</div>` : u.scoring.totalNote ? `<div class="muted">${esc(u.scoring.totalNote)}</div>` : ''}${nline}${vline}
  ${quotaHTML(u)}
  <button class="ev" data-k="${key}" aria-expanded="${open.has(key)}" aria-controls="p-${key}" style="margin-top:6px">근거 보기</button>
  <div id="p-${key}" ${open.has(key) ? '' : 'hidden'}>
   <div class="evi"><h4>자료 근거</h4>${esc(src.kind || '근거 없음')} · 확인일 ${esc(src.checkedAt || '없음')} · 버전 ${esc(src.version || '없음')}<br><span class="muted">${esc(src.ref || '출처 주소 없음')} ${esc(src.page || '')}</span>${nsrc ? `<br>내신 산식: ${esc(nsrc.ref)} · ${esc(nsrc.page)} · 확인일 ${esc(nsrc.checkedAt)}` : ''}</div>
   <div class="evi frame"><h4>상담 프레임 (합격 판단에 쓰지 않음)</h4>환산점은 대학 산식으로 계산한 참고 값입니다. 작년 컷·경쟁률·내신 반영은 지원 전에 대학 요강으로 직접 확인하세요.</div></div></div>`;
}
function renderRes() {
  if (!state.students.length) { view.innerHTML = '<div class="card">먼저 [학생]에서 샘플 학생을 넣어 주세요. (근거 없음)</div>'; return; }
  if (!curId || !state.students.find(s => s.id === curId)) curId = state.students[0].id;
  const f = window._f || { u: '', d: '', g: '' };
  view.innerHTML = `<div class="card"><div class="row"><label>학생 <select id="sSt">${state.students.map(s => `<option value="${s.id}" ${s.id === curId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
  <label>대학 <input id="fU" value="${esc(f.u)}" size="8"></label><label>학과 <input id="fD" value="${esc(f.d)}" size="10"></label>
  <label>군 <select id="fG"><option value="">전체</option>${['가', '나', '다', '군외'].map(g => `<option ${f.g === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label><button class="pri" id="bGo">찾기</button></div>
  <div class="muted">${esc(dataInfo)}<br>환산점은 참고용 추정치이며 합격 판단이 아닙니다.<br>모집인원·이월인원은 자료에 없습니다. 대학 공지를 보고 각 칸에 직접 적으면 최종 인원이 계산되고 이 브라우저에만 저장됩니다.</div></div><div id="rt" class="list"></div>`;
  const run = () => { window._f = { u: $('#fU').value.trim(), d: $('#fD').value.trim(), g: $('#fG').value }; curId = $('#sSt').value; const so = state.students.find(x => x.id === curId), s = toCalcStudent(so); const F = window._f;
    const hit = units.filter(u => (!F.u || u.univ.includes(F.u)) && (!F.d || String(u.dept).includes(F.d)) && (!F.g || u.group === F.g)); const shown = hit.slice(0, 60);
    $('#rt').innerHTML = !units.length ? '<div class="card">자료가 없습니다(근거 없음). [자료·도움말]에서 불러오세요.</div>' : `<div class="muted">${hit.length}개 중 ${shown.length}개 표시</div>` + shown.map(u => itemHTML(u, s, so)).join('');
    document.querySelectorAll('.cq').forEach(el => el.onchange = () => { const u = units.find(x => String(x.id) === el.dataset.id); try { book = setCarry(book, searchUnits([u])[0], el.dataset.f, el.value); localStorage.setItem(CK, JSON.stringify(book)); run(); } catch (e) { $('#ce-' + u.id).textContent = e.message; } });
    document.querySelectorAll('.ev').forEach(b => b.onclick = () => { const k = b.dataset.k, p = document.getElementById('p-' + k), o = b.getAttribute('aria-expanded') === 'true'; b.setAttribute('aria-expanded', String(!o)); p.hidden = o; o ? open.delete(k) : open.add(k); b.focus(); }); };
  $('#bGo').onclick = run; $('#sSt').onchange = run; run();
}
function renderDat() {
  const ns = naesinRules.rules || [];
  view.innerHTML = `<div class="card"><h2>대학 자료</h2><div>${esc(dataInfo)}</div><div class="row"><button id="bPriv">개인용 자료 불러오기(이 PC 로컬 서버)</button><button id="bPub">배포용(공식 출처) 자료 불러오기</button></div><div class="row"><label>비밀번호 <input id="pw" type="password" autocomplete="off"></label><button id="bVault">암호화된 자료 열기</button></div><div id="dm" role="status" class="muted"></div>
  <div class="muted">배포용 자료는 공식 출처가 확인된 값만 들어갑니다. 개인용 자료는 사설 배치표·입결 묶음이 섞여 있어 이 컴퓨터 밖으로 내보내지 않습니다.</div></div>
  <div class="card"><h2>내신 산식(공식 요강으로 확인한 대학)</h2>${ns.length ? ns.map(r => `<div class="evi"><h4>${esc(r.univ)} ${esc(r.typeIncludes)}</h4>${esc(r.source.ref)}<br>${esc(r.source.page)}<br>확인일 ${esc(r.source.checkedAt)} · ${esc(r.source.version)}<br><span class="muted">${esc(r.caution)}</span></div>`).join('') : '근거 없음'}<div class="muted">지원 대학 ${ns.length}곳. 그 밖의 대학은 "내신 미지원"으로 표시합니다.</div></div>
  <div class="card"><h2>도움말</h2><div class="muted">계산은 화면과 분리되어 있어(src/engine) 로컬 AI가 같은 계산을 도구로 부를 수 있습니다. 대학 자료는 JSON 파일을 새 판으로 바꾸기만 하면 갱신됩니다. 모든 자료에는 출처·확인일·버전이 있어야 합니다.</div></div>`;
  const go = (u, label) => loadData(u).then(async () => { if (u.includes('private')) { try { results = (await fetch(u + 'results.json').then(r => r.json())).records; } catch { results = []; } } renderDat(); $('#dm').textContent = label + ' 불러왔습니다'; }).catch(e => $('#dm').textContent = '실패: ' + e.message);
  $('#bVault').onclick = async () => { try { const sealed = await fetch('../../data/private/private-bundle.vault.json').then(r => r.json()); const b = await decryptJson(sealed, $('#pw').value); units = b.units; dataset = b.dataset; results = b.results || []; dataInfo = `암호화 자료를 열었습니다: 모집단위 ${units.length}개`; renderDat(); $('#dm').textContent = '열었습니다'; } catch (e) { $('#dm').textContent = '실패: ' + e.message; } };
  $('#bPriv').onclick = () => go('../../data/private/', '개인용 자료를'); $('#bPub').onclick = () => go('../../data/public/', '배포용 자료를');
}
function html2028() {
  const m = susi2028.meta || {}, R = susi2028.records || []; if (!R.length) return '';
  const q = q2028.trim(), hit = q ? R.filter(r => r.univ.includes(q) || r.type.includes(q)).slice(0, 40) : [];
  return `<div class="card"><h2>2028학년도 수시 분석 자료 <span class="tag">시행계획 · 요강 아님</span></h2>
  <div class="muted">${esc(m.notice || '')} (${m.univs}개 대학 · ${m.count}개 전형)</div>
  <div class="row"><label>대학·전형 검색 <input id="q28" value="${esc(q)}" size="12" placeholder="예: 경북대"></label></div>
  ${q ? (hit.length ? hit.map(r => `<div class="item"><div><span class="tag">${r.year}학년도 ${esc(r.dataType)}</span><span class="name">${esc(r.univ)} ${esc(r.type)}</span></div><div>모집인원 ${r.quota ?? esc(r.quotaRaw) } · 수능최저 ${esc(r.minReq)}</div><div class="evi"><h4>자료 근거</h4>${esc(r.source.ref)} · 확인일 ${esc(r.source.checkedAt)}<br><span class="muted">${esc(r.source.version)}</span></div></div>`).join('') : '<div class="muted">근거 없음(검색 결과가 없습니다)</div>') : '<div class="muted">대학 이름을 입력하면 보입니다.</div>'}</div>`;
}
function renderSusi() {
  if (!state.students.length) { view.innerHTML = '<div class="card">먼저 [학생]에서 샘플 학생을 넣어 주세요. (근거 없음)</div>'; return; }
  if (!curId || !state.students.find(s => s.id === curId)) curId = state.students[0].id;
  const so = state.students.find(s => s.id === curId), cs = toCalcStudent(so), P = susiRules.programs || [], dept = window._sd || '', col = window._sc || '';
  const rows = P.map(p => { const na = p.gyogwa ? susiNaesin(susiRules, so.naesin || {}, p, dept) : null;
    const ch = na?.holdChoi ? { ok: null, label: '확인 필요: ' + na.holdChoi }
      : (['finalists-2027','regional-2027','verified-2027'].includes(p.gyogwa?.method) || p.gyogwa?.method === 'next-2027' || (p.gyogwa?.method === 'batch-2027' && p.requireDept)) && na.status !== 'ok'
      ? { ok: null, label: na.label }
      : evaluateChoi(p, cs, dept, col, so.naesin);
    return `<div class="item"><div class="top"><div><span class="tag">${esc(p.category)}</span><span class="name">${esc(p.univ)} ${esc(p.type)}</span></div><button class="addapp" data-id="${p.id}">지원 목록에 담기</button></div>
    <div>수능최저: <b class="${ch.ok === true ? 'ok' : ch.ok === false ? 'err' : ''}">${esc(ch.label)}</b></div>
    ${na ? `<div>${esc(na.scoreLabel || '학생부(교과) 반영 점수')}: ${na.status === 'ok' ? `<b>${na.score.toFixed(na.digits || 2)}</b> / ${na.max}` : esc(na.label)}</div>${p.gyogwa.showNote && na.status === 'ok' && na.note ? `<div class="muted">${esc(na.note)}</div>` : ''}` : `<div class="muted">${esc(p.noGyogwaNote || '교과 점수 환산 없음(서류·논술 등 다른 평가 중심)')}</div>`}
    ${(p.exam || []).length ? `<div class="muted">시험·면접: ${p.exam.map(e => esc((e.track ? e.track + ' ' : '') + e.kind + ' ' + e.date + (e.time ? ' ' + e.time + '까지 입실' : ''))).join(' / ')}</div>` : ''}
    <div class="evi"><h4>자료 근거</h4>${esc(p.source.kind)} · 확인일 ${esc(p.source.checkedAt)} · ${esc(p.source.version)}<br><span class="muted">${esc(p.source.ref)} · ${esc(p.source.page)}</span></div></div>`; }).join('');
  const ck = checkApplications(susiRules, apps), cf = findConflicts(susiRules, apps.map(a => ({ univ: a.univ, type: a.type, track: a.track, dept: a.dept, manual: a.manual })));
  view.innerHTML = `<div class="card"><div class="row"><label>학생 <select id="sSt">${state.students.map(s => `<option value="${s.id}" ${s.id === curId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><label>모집단위 <input id="sDept" value="${esc(dept)}" size="10" placeholder="예: 경영학과"></label><label>단과대 <input id="sCol" value="${esc(col)}" size="10" placeholder="예: 인문대학"></label></div>
  <div class="muted">요강 원문으로 확인한 대학만 계산합니다(현재 ${new Set(P.map(p => p.univ)).size}곳). 그 밖의 대학은 <b>미지원</b>으로 표시합니다. 수능최저 충족 여부는 참고이며 합격 판단이 아닙니다.</div></div>
  <div class="list">${rows}<div class="item"><span class="tag hold">미지원</span> 전형별 지원 범위는 각 결과의 비고와 자료 근거를 확인해 주세요.</div></div>
  ${html2028()}<div class="card"><h2>내 수시 지원 목록 (${ck.counted}/${ck.max}회)</h2>
  ${apps.length ? apps.map((a, i) => `<div class="row"><span>${esc(a.univ)} ${esc(a.type)} ${esc(a.dept || '')}${a.manual ? ' (직접 입력 ' + esc(a.manual.date) + ')' : ''}</span><button class="rmapp" data-i="${i}">빼기</button></div>`).join('') : '<div class="muted">담은 지원이 없습니다.</div>'}
  <div class="${ck.ok ? 'ok' : 'err'}" role="status">${ck.ok ? '횟수·중복 점검 통과' : esc(ck.problems.join(' / '))}</div>
  <div class="muted">${esc(susiRules.basic.source ? susiRules.basic.source.page : '')}</div>
  ${cf.length ? cf.map(c => `<div class="err">겹침: ${esc(c.date)} ${esc(c.a)} ↔ ${esc(c.b)} — ${esc(c.note)}</div>`).join('') : '<div class="muted">확인된 날짜 겹침 없음(요강 일정이 있는 대학만 점검)</div>'}
  <h2 style="margin-top:10px">다른 대학 일정 직접 입력</h2><div class="row"><input id="mU" placeholder="대학" size="8"><input id="mT" placeholder="전형" size="8"><input id="mD" type="date"><input id="mH" placeholder="입실 시각(선택)" size="8"><button id="bMan">추가</button></div></div>`;
  if ($('#q28')) $('#q28').oninput = e => { q2028 = e.target.value; const p = e.target.selectionStart; renderSusi(); const n = $('#q28'); n.focus(); n.setSelectionRange(p, p); };
  $('#sSt').onchange = () => { curId = $('#sSt').value; renderSusi(); }; $('#sCol').onchange = () => { window._sc = $('#sCol').value.trim(); renderSusi(); }; $('#sDept').onchange = () => { window._sd = $('#sDept').value.trim(); renderSusi(); };
  document.querySelectorAll('.addapp').forEach(b => b.onclick = () => { const p = P.find(x => x.id === b.dataset.id); apps.push({ univ: p.univ, type: p.type, dept: window._sd || '', track: so.suneung.ma.sel === '확률과 통계' ? '인문' : '자연' }); renderSusi(); });
  document.querySelectorAll('.rmapp').forEach(b => b.onclick = () => { apps.splice(+b.dataset.i, 1); renderSusi(); });
  $('#bMan').onclick = () => { if ($('#mU').value && $('#mD').value) { apps.push({ univ: $('#mU').value, type: $('#mT').value || '면접', dept: '', manual: { date: $('#mD').value, time: $('#mH').value || null } }); renderSusi(); } };
}
function render() { ({ stu: renderStu, res: renderRes, susi: renderSusi, dat: renderDat })[tab](); }
window.__app = { setTab, get state() { return state; }, loadData };
// 배포본: 자료는 모두 암호화 파일(data/vault.json) 안에 있고, 비밀번호를 넣어야 불러온다. (개발용 사본에서는 data/public 이 있어 이 단계가 없다)
async function checkLock() {
  try { const r = await fetch('../../data/public/units.json'); if (r.ok) { try { await loadData('../../data/public/'); } catch { /* 수동으로 불러오기 */ } return; } } catch { /* 배포본 */ }
  let sealed = null; try { const r = await fetch('../../data/vault.json'); if (r.ok) sealed = await r.json(); } catch { /* 없음 */ }
  const box = $('#lock'); if (!sealed) { box.innerHTML = '<div class="card err">자료 파일을 찾을 수 없습니다.</div>'; return; }
  box.innerHTML = `<div class="card"><h2>🔒 자료 잠금</h2><div class="muted">대학 자료는 암호화되어 있습니다. 비밀번호를 넣어야 불러옵니다. (학생 입력은 비밀번호 없이도 가능, 이 브라우저에만 저장)</div><div class="row"><label>비밀번호 <input id="lpw" type="password" autocomplete="off"></label><button id="lbtn">열기</button><span id="lmsg" role="alert" class="err"></span></div></div>`;
  $('#lbtn').onclick = async () => { try { const b = await decryptJson(sealed, $('#lpw').value); units = b.units; dataset = b.dataset; naesinRules = b.naesin || { rules: [] }; susiRules = b.susi || susiRules; susi2028 = b.susi2028 || susi2028;
      dataInfo = `암호화 자료를 열었습니다: 모집단위 ${units.length}개`; box.innerHTML = ''; render(); } catch (e) { $('#lmsg').textContent = e.message; } };
}
loadNaesin().then(checkLock).then(render);
