import {Wllama,CacheManager,sha256} from './deps.mjs';
import {createSafetySession} from './safety/session.mjs';
import {checkFullOutput} from './safety/output-check.mjs';
import {MODEL,PACK,KONKUK,privateText,briefSmallTalk,verifiedRoute,signedPack,renderPack,sources,unsupportedModelClaim} from './logic.mjs';
import {createToolRegistry,toolError} from './shared/tool-contract.mjs';

const $ = id => document.getElementById(id);
const here = name => new URL(name,import.meta.url).href;
const RECORD_KEY='jincharo:student-offline:v1:conversation';
const SCOPE_KEY='jincharo:student-offline:v1:scope';
const EVIDENCE_CACHE='jincharo-student-offline-signed-packs-v1';
const receipt = here('local-model-receipt.json');
const installed=matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
const setStatus=message=>{$('status').textContent=message;};
const packs=new Map();
let records=[], activeScope=null, busy=false, shellReady=false, modelReady=false, engine=null;
let safety=createSafetySession({sessionId:crypto.randomUUID()});

function restore(){
  try{
    const raw=JSON.parse(localStorage.getItem(RECORD_KEY)??'[]');
    if(!Array.isArray(raw))return [];
    return raw.slice(-12).filter(row=>typeof row?.question==='string'&&row.question.length<=600&&
      typeof row.answer==='string'&&row.answer.length<=3000&&!privateText(row.question)&&!privateText(row.answer));
  }catch{return [];}
}
function draw(row){
  const section=document.createElement('article');section.className='turn';
  if(row.question){const line=document.createElement('p');line.textContent=row.question;line.className='user';section.append(line);}
  const answer=document.createElement('p');answer.textContent=row.answer;answer.className='answer';section.append(answer);
  for(const [href,label] of sources(row.source)){
    const link=document.createElement('a');link.href=href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=label;section.append(link);
  }
  $('chat').append(section);
}
function save(row){
  records=[...records,row].slice(-12);
  setScope(row.source?.packId??null);
  try{localStorage.setItem(RECORD_KEY,JSON.stringify(records));return true;}catch{return false;}
}
function setScope(scope){
  activeScope=scope;
  try{scope===null?localStorage.removeItem(SCOPE_KEY):localStorage.setItem(SCOPE_KEY,scope);}catch{}
}
function controls(){
  $('prepare').disabled=busy||!shellReady||!installed||modelReady;
  $('question').disabled=busy||!shellReady||!installed;
  $('send').disabled=busy||!shellReady||!installed;
  $('reset').disabled=busy;$('erase').disabled=busy;
}
async function recordExists(cache){
  const mark=await cache.match(receipt);
  if(!mark)return null;
  try{
    if((await mark.json()).sha!==MODEL.sha)return null;
    const hit=await cache.match(MODEL.url);
    const blob=hit&&await hit.blob();
    return blob?.size===MODEL.size?blob:null;
  }catch{return null;}
}
async function verifiedDownload(cache){
  await cache.delete(receipt);
  await cache.delete(MODEL.url);
  const request=new Request(MODEL.url,{credentials:'omit',mode:'cors',redirect:'follow'});
  try{
    setStatus('모델을 받는 중이에요. 이 화면을 열어 두세요.');
    await cache.add(request);
    const stored=await cache.match(request);
    if(!stored?.body||!stored.ok||stored.type==='opaque')throw Error('download');
    const hash=sha256.create(),reader=stored.body.getReader();
    let size=0, nextNotice=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>MODEL.size){await reader.cancel();throw Error('size');}
      hash.update(value);
      if(size>=nextNotice){setStatus('저장한 모델을 확인하는 중 · '+Math.floor(size/MODEL.size*100)+'%');nextNotice=size+8000000;}
    }
    const digest=Array.from(hash.digest(),n=>n.toString(16).padStart(2,'0')).join('');
    if(size!==MODEL.size||digest!==MODEL.sha)throw Error('integrity');
    await cache.put(receipt,new Response(JSON.stringify({sha:digest}),{headers:{'Content-Type':'application/json'}}));
    return await recordExists(cache);
  }catch(error){
    await cache.delete(receipt);await cache.delete(MODEL.url);throw error;
  }
}
async function prepare(mayDownload){
  if(busy||!installed||!shellReady||modelReady)return;
  busy=true;controls();
  try{
    const cache=await caches.open(MODEL.cache);
    let blob=await recordExists(cache);
    if(!blob&&!mayDownload){setStatus('이 아이콘에서 ‘모델 받기’를 한 번 눌러 주세요.');return;}
    if(!blob){
      if(!navigator.onLine){setStatus('모델 파일이 없어요. 인터넷에 연결한 뒤 다시 받아 주세요.');return;}
      blob=await verifiedDownload(cache);
    }
    if(!blob)throw Error('cache');
    setStatus('저장된 모델을 이 기기에서 여는 중이에요.');
    const tabOnly={isSupported:()=>true,read:async()=>null,getSize:async()=>-1,list:async()=>[],
      delete:async()=>{},write:async()=>{throw Error('tab_only');}};
    engine=new Wllama({default:here('engine.wasm')},{cacheManager:new CacheManager([tabOnly]),
      logger:{debug(){},log(){},warn(){},error(){}}});
    engine.setCompat({wasm:here('safari.wasm')});
    await engine.loadModel([blob],{n_threads:1,n_gpu_layers:0,n_ctx:768,n_batch:128,rpc_workers:0,offload_kqv:false});
    modelReady=true;setStatus('오프라인으로 상담할 수 있어요.');
  }catch(error){
    if(engine)try{await engine.exit();}catch{}
    engine=null;modelReady=false;
    setStatus(error?.name==='QuotaExceededError'?'저장 공간이 부족해요. 여유 공간을 확보한 뒤 다시 받아 주세요.':
      '모델을 열지 못했어요. 다시 시도하거나 기록 관리에서 모델을 지운 뒤 다시 받아 주세요.');
  }finally{busy=false;controls();}
}
async function pack(id){
  if(!packs.has(id)){
    const url=here('packs/'+id+'.json'), cache=await caches.open(EVIDENCE_CACHE);
    const keyResponse=await fetch(here('packs/trust.json'),{redirect:'error'});
    if(!keyResponse.ok)throw toolError('source_unverified');
    const key=(await keyResponse.json()).spki;
    const validate=async response=>{
      if(!response.ok||!response.headers.get('Content-Type')?.includes('application/json'))throw toolError('source_unverified');
      const text=await response.text();
      if(text.length>16000)throw toolError('source_unverified');
      return signedPack(id,JSON.parse(text),key);
    };
    const existing=await cache.match(url);
    if(existing)try{packs.set(id,await validate(existing));}catch{}
    if(!packs.has(id)){
      if(!navigator.onLine)throw toolError('offline_missing');
      setStatus('이 질문에 필요한 자료팩을 받는 중이에요.');
      let response;
      try{response=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});}
      catch{throw toolError('offline_missing');}
      let verified;
      try{verified=await validate(response.clone());}
      catch{throw toolError('source_unverified');}
      await cache.put(url,response);
      packs.set(id,verified);
    }
  }
  return packs.get(id);
}
const tools=createToolRegistry();
tools.register('admission_lookup',{
  accept:input=>!!input&&[PACK.id,KONKUK.id].includes(input.id),
  async run(input){
    const result=renderPack(input,await pack(input.id));
    return {data:result,sources:sources(result.source).map(([url,label])=>({url,label}))};
  },
});
async function send(){
  if(busy||!installed||!shellReady)return;
  const q=$('question').value.trim();if(!q)return;
  const decision=safety.submitUser(q);
  if(decision.kind==='authored'||privateText(q)||safety.status().unresolvedContext){
    setScope(null);
    if(decision.kind==='model')safety.cancel(decision.ticket);
    draw({answer:decision.display?.text??'개인정보는 빼고 질문해 주세요. 안전이 걱정된다면 믿을 수 있는 사람에게 먼저 알려 주세요.'});
    $('question').value='';return;
  }
  if(decision.kind!=='model')return;
  busy=true;controls();
  try{
    const casual=briefSmallTalk(q), route=verifiedRoute(q,activeScope);
    if(casual){safety.cancel(decision.ticket);draw({question:q,answer:casual});$('question').value='';return;}
    let row;
    if(route!==null){
      safety.cancel(decision.ticket);
      setScope(null);
      if(Array.isArray(route)){
        draw({question:q,answer:'확인된 자료 범위가 아니에요. 대학·캠퍼스·학년도와 전형 또는 모집단위를 알려 주세요. 지원 조건이나 수치는 추정하지 않아요.'});
        $('question').value='';return;
      }
      const result=await tools.call('admission_lookup',route);
      if(result.status!=='ok'){
        draw({question:q,answer:result.status==='offline_missing'
          ? '이 질문에 필요한 자료팩이 아직 이 기기에 없어요. 인터넷에 연결한 뒤 다시 물어봐 주세요. 자료 없이 수치나 출처를 추정하지 않아요.'
          : '자료의 출처나 파일을 확인하지 못했어요. 확인할 수 없는 수치는 보여 주지 않아요.'});
        $('question').value='';setStatus('');return;
      }
      const {text,source}=result.data;
      row={question:q,answer:text,source};
    }else{
      setScope(null);
      if(!modelReady){safety.cancel(decision.ticket);setStatus('먼저 ‘모델 받기’를 눌러 주세요. 작성한 질문은 그대로 두었어요.');return;}
      if(q.length>200){safety.cancel(decision.ticket);setStatus('기기에서 처리할 수 있게 질문을 200자 안으로 나누어 주세요.');return;}
      if(!safety.beginModel(decision.ticket))return;
      setStatus('이 기기에서 답변을 만드는 중이에요.');
      const history=records.at(-1);
      const messages=[{role:'system',content:'고등학생에게 쉬운 한국어로 핵심과 예시를 짧게 답하세요. 학생 조건을 지키세요. 입시 수치나 출처는 만들어내지 마세요.'}];
      if(history&&!history.source&&history.question.length+history.answer.length<=320){
        messages.push({role:'user',content:history.question},{role:'assistant',content:history.answer});
      }
      messages.push({role:'user',content:q});
      const result=await engine.createChatCompletion({messages,max_tokens:160,temperature:0.3,stream:false});
      const choice=result.choices[0],answer=choice?.message?.content?.trim();
      if(choice?.finish_reason!=='stop'||typeof answer!=='string'||privateText(answer)||unsupportedModelClaim(answer)||
          checkFullOutput(answer,{complete:true}).disposition!=='pass_heuristic'){
        safety.cancel(decision.ticket);setStatus('답변을 안전하게 확인하지 못했어요. 질문을 짧게 바꿔 다시 적어 주세요.');return;
      }
      safety.appendModel(decision.ticket,answer);
      if(safety.finishModel(decision.ticket).display?.origin!=='model_unvalidated')return;
      row={question:q,answer};
    }
    draw(row);$('question').value='';
    setStatus(save(row)?(row.source?'확인된 자료와 출처를 표시했어요.':''):'이 기기에 기록을 저장하지 못했어요.');
  }catch{
    safety.cancel(decision.ticket);
    setStatus('답변 또는 자료를 확인하지 못했어요. 질문을 보존했고 자동으로 다시 보내지 않았어요.');
  }finally{busy=false;controls();}
}
function clearRecord(){
  try{localStorage.removeItem(RECORD_KEY);}catch{return false;}
  setScope(null);
  records=[];$('chat').replaceChildren();$('question').value='';
  safety=createSafetySession({sessionId:crypto.randomUUID()});
  return true;
}
$('prepare').addEventListener('click',()=>void prepare(true));
$('send').addEventListener('click',()=>void send());
$('question').addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.isComposing&&event.keyCode!==229&&!event.shiftKey){event.preventDefault();void send();}
});
$('reset').addEventListener('click',()=>{if(!busy&&confirm('이 기기의 현재 상담을 지우고 새 상담을 시작할까요?'))clearRecord();});
$('erase').addEventListener('click',async()=>{
  if(busy||!confirm('이 기기에 저장된 진차로 오프라인 모델과 상담 기록을 지울까요?'))return;
  busy=true;controls();
  try{
    if(engine)await engine.exit();
    engine=null;modelReady=false;await caches.delete(MODEL.cache);
    setStatus(clearRecord()?'이 기기의 모델과 상담 기록을 지웠어요.':'상담 기록을 지웠는지 확인하지 못했어요.');
  }catch{setStatus('모델 또는 기록 삭제를 완료하지 못했어요.');}
  finally{busy=false;controls();}
});
$('install').hidden=installed;
controls();
try{
  if(!isSecureContext||!navigator.serviceWorker||!window.caches)throw Error('unsupported');
  const existing=await navigator.serviceWorker.getRegistration(here('./'));
  if(existing?.scope!==here('./')||!existing.active){
    await navigator.serviceWorker.register(here('sw.js'),{scope:here('./')});
  }
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('shell')),60000))]);
  shellReady=true;
  if(installed){
    records=restore();for(const row of records)draw(row);
    try{
      const mark=localStorage.getItem(SCOPE_KEY);
      const last=records.at(-1);
      if(last?.source?.packId===mark&&[PACK.id,KONKUK.id].includes(mark))activeScope=mark;
    }catch{}
    await prepare(false);
  }else setStatus('홈 화면 아이콘에서 처음 한 번 모델을 받으세요.');
}catch{setStatus('오프라인 화면을 준비하지 못했어요. 인터넷에 연결한 뒤 다시 열어 주세요.');}
finally{controls();}
