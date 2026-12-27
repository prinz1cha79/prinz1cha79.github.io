import { $, esc } from '../../app/shell.js'; import { examPredict, parseExamText, examCsv } from '../../engine/predict.mjs';
const KEY = 'jeongsi_ours_exam_v1_sample'; let text = localStorage.getItem(KEY) || '', scheme = 9;
const dl = (n, t) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv' })); a.download = n; a.click(); };
function draw() {
  const t = parseExamText(text), p = examPredict(t.rows, scheme), errs = t.errors.concat(p.errors);
  $('#out').innerHTML = `<div class="card"><h2>시험 점수 입력</h2><label>한 줄에 한 과목: 과목,받은점수,석차,응시인원,평균,표준편차(,1등급컷,…,8등급컷 원점수 — 있을 때만)<textarea id="ta" rows="6" style="width:100%">${esc(text)}</textarea></label>
  <div class="row"><label>등급제 <select id="sc"><option value="9" ${scheme === 9 ? 'selected' : ''}>9등급(상대평가)</option><option value="5" ${scheme === 5 ? 'selected' : ''}>5등급</option></select></label><button class="pri" id="go">계산</button><button id="ex">가상 예시</button>${p.rows.length ? '<button id="bC">CSV 저장</button><button id="bP">인쇄</button>' : ''}</div>${errs.map(e => `<div class="err">${esc(e)}</div>`).join('')}${p.rows.some(r => r.n < 25) ? '<div class="muted">응시인원이 25명보다 적은 과목이 있습니다. 석차 한 칸 차이로 등급이 크게 달라질 수 있어 참고만 하세요(예: 1명 중 1위는 석차 백분율 100%라 9등급으로 계산됩니다).</div>' : ''}</div>
  <div class="card"><h2>예상 등급과 한 등급 올리는 조건</h2>${p.rows.length ? `<div style="overflow-x:auto"><table><thead><tr><th>과목</th><th>점수</th><th>석차/인원</th><th>석차%</th><th>예상 등급</th><th>한 등급 위 석차 한계</th><th>줄여야 할 석차</th><th>필요 점수</th><th>Z</th></tr></thead><tbody>${p.rows.map(r => `<tr><td>${esc(r.subject)}</td><td>${r.raw ?? ''}</td><td>${r.rank}/${r.n}</td><td>${r.pct.toFixed(1)}</td><td><b>${r.grade}</b></td><td>${r.upRank ?? (r.grade === 1 ? '최상위' : '')}</td><td>${r.rankGap ?? ''}</td><td>${r.needScore ?? ''}</td><td>${r.z == null ? '' : r.z.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="muted">과목을 입력하세요.</div>'}<div class="muted">${esc(p.note)} 5등급제는 누적 10·34·66·90% 기준입니다. 필요 점수는 석차 간격이 아니라 입력한 등급컷으로만 계산하며, 컷이 없으면 비웁니다.</div></div>`;
  $('#go').onclick = () => { text = $('#ta').value; localStorage.setItem(KEY, text); draw(); }; $('#sc').onchange = e => { scheme = Number(e.target.value); text = $('#ta').value; draw(); };
  $('#ex').onclick = () => { text = '국어,80,12,100,70,10,95,90,85,80,75,70,65,60\n수학,70,30,100,60,12\n영어,92,4,100,75,9'; localStorage.setItem(KEY, text); draw(); };
  if ($('#bC')) { $('#bC').onclick = () => dl('등급예측.csv', examCsv(p)); $('#bP').onclick = () => window.print(); }
}
draw();
