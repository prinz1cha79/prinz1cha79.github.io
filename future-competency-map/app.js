'use strict';
const $ = (s) => document.querySelector(s);
const groups = {
  digital: {name:'AI · 디지털',symbol:'⌘',ids:['0002','0004','0005','0010','0012']},
  green: {name:'환경 · 에너지',symbol:'✳',ids:['0001','0003','0006','0013','0014']},
  society: {name:'사회 · 시민',symbol:'◎',ids:['0011','V01','V04']},
  life: {name:'산업 · 생활',symbol:'◇',ids:['0007','0008','0009','V03']},
  learning: {name:'학습 · 웰빙',symbol:'↗',ids:['0017','V02']}
};
const shortNames = {'0001':'미세플라스틱과 지속가능성','0002':'생성형 AI의 비판적·윤리적 활용','0003':'에너지 전환과 소재·기술','0004':'AI 윤리와 시민적 판단','0005':'정보보안과 데이터 프라이버시','0006':'스마트농업과 식량·환경','0007':'양자컴퓨팅 기초 이해','0008':'디지털 금융과 핀테크','0009':'디지털 제작과 3D 프린팅','0010':'산업·사회의 디지털 전환','0011':'소셜미디어와 미디어 리터러시','0012':'로봇과 자율주행 이해','0013':'기후변화와 건강·적응','0014':'지속가능성과 ESG','0017':'에듀테크와 AI 학습분석','V01':'허위정보 판별과 디지털 시민','V02':'디지털 웰빙과 정보과부하','V03':'금융 이해와 의사결정','V04':'다문화·상호문화 이해'};
const reviewNames = {pending:'검토 대기',accepted:'검토 수용',revised:'수정',rejected:'기각'};
const strengthNames = {strong:'강함',moderate:'중간',emerging:'초기 부상',weak:'약함',rejected:'기각'};
let data, filter='all', selected;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const idPart = c => c.card_id.split('-').at(-1);
const category = c => Object.entries(groups).find(([,g]) => g.ids.includes(idPart(c))) || ['other',{name:'기타',symbol:'○'}];
const title = c => shortNames[idPart(c)] || c.competency_name;
const number = n => Number(n).toLocaleString('ko-KR');
function safeUrl(value){try{const url=new URL(value);return ['https:','http:'].includes(url.protocol) && !url.username && !url.password ? esc(url.href) : null;}catch{return null;}}
function link(value,label){const url=safeUrl(value);return url?`<a href="${url}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`:`<span>${esc(label)}</span>`;}
const list = items => `<ul>${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;

async function load(){
  $('#load-error').hidden=true;
  try{
    const response=await fetch('data.json');if(!response.ok)throw new Error('snapshot unavailable');
    data=await response.json();
    if(!Array.isArray(data.cards)||!Array.isArray(data.candidates))throw new Error('invalid snapshot');
    $('#card-count').textContent=number(data.cards.length);
    $('#front-count').textContent=number(data.candidates.length);
    $('#standard-count').textContent=number(data.standard_count);
    $('#pending-count').textContent=number(data.cards.filter(c=>c.expert_review.status==='pending').length);
    $('#snapshot-date').textContent=`저장소 스냅샷 ${data.snapshot_date} · 실시간 수집 아님`;
    $('#front-total').textContent=`· ${data.candidates.length}개`;
    $('#fronts-body').innerHTML=data.candidates.map(f=>`<tr><td>${link('https://openalex.org/'+f.topic_id,f.candidate_front)}</td><td>${esc(f.field)}</td><td>${number(f.count_2015)}</td><td>${number(f.count_2024)}</td><td>${esc(f.carded||'미카드 후보')}</td></tr>`).join('');
    render();openFromHash();
  }catch(error){$('#load-error').hidden=false;$('#result-count').textContent='데이터 로딩 실패';}
}
function render(){
  if(!data)return;
  const query=$('#search').value.trim().toLocaleLowerCase('ko');
  let cards=data.cards.filter(c=>(filter==='all'||category(c)[0]===filter)&&[c.competency_name,c.definition,...c.curriculum_mapping.subject_areas,...c.teaching_content_candidates,...c.keywords].join(' ').toLocaleLowerCase('ko').includes(query));
  const sort=$('#sort').value;
  cards.sort((a,b)=>sort==='name'?title(a).localeCompare(title(b),'ko'):sort==='sources'?b.evidence_sources.length-a.evidence_sources.length:a.card_id.localeCompare(b.card_id));
  $('#result-count').textContent=`전체 ${data.cards.length}개 중 ${cards.length}개 역량 후보`;
  $('#cards').innerHTML=cards.length?cards.map(c=>{
    const [,g]=category(c);
    return `<button class="card" data-card="${esc(c.card_id)}" aria-label="${esc(title(c))} 상세 보기"><span class="card-top"><span class="card-category">${esc(g.name)}</span><span class="card-symbol" aria-hidden="true">${g.symbol}</span></span><h3>${esc(title(c))}</h3><p class="description">${esc(c.definition.replace(/\s*\(연구자 검토 전 초안 정의\)/g,''))}</p><span class="card-tags">${c.curriculum_mapping.subject_areas.slice(0,3).map(s=>`<span class="tag">${esc(s)} 연결 후보</span>`).join('')}</span><span class="card-bottom"><span>근거 ${c.evidence_sources.length}건</span><span class="card-status">◷ ${esc(reviewNames[c.expert_review.status])}</span><span class="arrow" aria-hidden="true">↗</span></span></button>`;
  }).join(''):'<div class="empty"><p>일치하는 역량 후보가 없습니다.</p><button id="reset-search">검색과 필터 초기화</button></div>';
}
function openCard(id){
  const c=data?.cards.find(c=>c.card_id===id);if(!c)return;
  selected=c;
  const isValues=idPart(c).startsWith('V');
  $('#detail-content').innerHTML=`<p class="eyebrow">${esc(c.card_id)} · ${esc(category(c)[1].name)}</p><h2 id="detail-title">${esc(c.competency_name)}</h2><p class="meta">${esc(reviewNames[c.expert_review.status])} · 근거 강도: ${esc(strengthNames[c.evidence_strength])} · 카드 갱신 ${esc(c.updated_at||c.created_at)}</p><p class="detail-definition">${esc(c.definition)}</p><p class="lens">${isValues?'도메인 상대 성장 렌즈 · 전역 절대 성장과 동일 지표로 비교하지 않습니다.':'전역 성장 렌즈 · 연구의 성장과 교육적 가치는 구별해 판단합니다.'}</p><div class="detail-section"><h3>학생들에게 가르칠 내용 후보</h3>${list(c.teaching_content_candidates)}<p class="detail-note">기존 카드에서 가져온 초안입니다. 학년·수업시수·발달 적합성은 전문가 검토가 필요합니다.</p></div><div class="detail-section"><h3>수업과 평가로 이어지는 질문</h3>${list(c.curriculum_mapping.assessment_implications||[])}<p class="detail-note">교과 연결 후보: ${esc(c.curriculum_mapping.subject_areas.join(' · '))}</p></div><div class="detail-section"><h3>관련 연구 신호</h3>${c.topics.map(t=>`<div class="topic-row"><strong>${link('https://openalex.org/'+t.topic_id,t.name)}</strong><span>${esc(t.field)} · ${esc(t.topic_id)}</span><p>2015년 ${number(t.count_2015)}편 → 2024년 ${number(t.count_2024)}편</p></div>`).join('')}<details><summary>카드에 기록된 신호 원문</summary>${list(c.related_signals)}</details></div><div class="detail-section"><h3>이 역량의 근거 출처</h3>${c.evidence_sources.map(s=>`<div class="detail-source">${link(s.url_or_id,s.source_name)}<small>${esc(s.publication_date||'발행일 미기재')} · ${esc(s.source_group)} · ${esc(s.evidence_role)}${s.institution?' · '+esc(s.institution):''}</small>${!safeUrl(s.url_or_id)?`<small>로컬 참조: ${esc(s.url_or_id)}</small>`:''}</div>`).join('')}<details><summary>관련 연구 프로파일의 대표 논문 ${c.papers.length}편</summary>${c.papers.map(p=>`<div class="detail-source">${link(p.doi||p.id,p.title)}<small>${esc(p.year)} · ${esc(p.id)}</small></div>`).join('')}</details><p class="detail-note">연구 프로파일의 대표 논문은 관련 지형을 보여줍니다. 모든 논문이 이 역량을 직접 검증한 것은 아닙니다. 원문은 출처 링크에서 확인하세요.</p></div><div class="detail-section"><h3>교육과정 연결 후보</h3><p class="detail-warning">기계적 표현 유사도에 따른 검색 결과입니다. 교육과정 부합 판정이 아닙니다. 기존 버튼 오류로 오염된 19개 판정은 폐기되어, 재검토가 필요합니다.</p>${c.standards.map(s=>`<div class="standard"><strong>${esc(s.code)} · ${esc(s.subject)}</strong><p>${esc(s.statement)}</p><small>${esc(s.school)} · 코사인 ${esc(s.cos)} (표현 유사도)</small></div>`).join('')}<p class="detail-note">자료: NCIC 2022 개정 · run ${esc(data.curriculum_run)} · 모델 BAAI/bge-m3 · analysis/curriculum_crosswalk.json</p></div><div class="detail-section"><h3>반론과 불확실성</h3>${list(c.counterarguments)}<h3>다음 검증에 필요한 것</h3>${list(c.validation_needs)}<p class="detail-note">${esc(c.expert_review.notes)}</p></div><div class="detail-buttons"><button id="download-card">이 카드 JSON 내려받기 ↓</button><button id="print-card">인쇄 / PDF 저장</button><button id="copy-link">카드 링크 복사</button></div><p id="copy-status" role="status"></p><p class="detail-note">원본 카드: ${esc(c.input_path)}<br>이 화면의 정보 묶음은 탐색용이며 프로토콜·근거 강도·검토 상태를 변경하지 않습니다.</p>`;
  if(!$('#detail').open)$('#detail').showModal();
  $('#detail').scrollTop=0;
}
function openFromHash(){const hash=decodeURIComponent(location.hash.slice(1));if(hash.startsWith('FCC-'))openCard(hash);else if($('#detail').open)$('#detail').close();}
$('#search').addEventListener('input',render);$('#sort').addEventListener('change',render);
$('.filters').addEventListener('click',e=>{const button=e.target.closest('[data-filter]');if(!button)return;filter=button.dataset.filter;document.querySelectorAll('[data-filter]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});render();});
$('#cards').addEventListener('click',e=>{const card=e.target.closest('[data-card]');if(card){location.hash=card.dataset.card;return;}if(e.target.id==='reset-search'){filter='all';$('#search').value='';document.querySelector('[data-filter="all"]').click();}});
$('#close-detail').addEventListener('click',()=>$('#detail').close());
$('#detail').addEventListener('close',()=>{if(location.hash.startsWith('#FCC-'))history.replaceState(null,'','#explore');});
window.addEventListener('hashchange',openFromHash);
$('#detail-content').addEventListener('click',async e=>{
  if(e.target.id==='print-card')window.print();
  if(e.target.id==='download-card'&&selected){const blob=new Blob([JSON.stringify(selected,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=selected.card_id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  if(e.target.id==='copy-link'){try{await navigator.clipboard.writeText(location.href);$('#copy-status').textContent='카드 링크를 복사했습니다.';}catch{$('#copy-status').textContent='주소 표시줄의 URL을 복사해주세요.';}}
});
$('#retry').addEventListener('click',load);
load();
