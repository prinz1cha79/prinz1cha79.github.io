import {guard,SYSTEM} from './guards.mjs';
import {createSafetySession} from './safety/session.mjs';
const stages={gpu:'GPU 접근 확인',model_init:'모델 초기화',download_config:'모델 설정 다운로드',download_manifest:'모델 파일 목록 다운로드',download_tokenizer:'토크나이저 다운로드',download_weights:'모델 파일 다운로드',download_wasm:'실행 WASM 다운로드',generation:'답변 생성'};
const errors={unsupported:['GPU-UNSUPPORTED','WebGPU 또는 shader-f16 미지원 · 지원 브라우저/GPU를 확인하세요.'],gpu_denied:['GPU-DENIED','브라우저가 앱의 GPU 접근을 허용하지 않았습니다.'],gpu_check:['GPU-CHECK','앱의 GPU 확인 단계에서 실패했습니다.'],worker_start:['WORKER-START','AI 작업 스레드를 시작하지 못했습니다.'],worker_bootstrap:['WORKER-BOOTSTRAP','AI 작업 파일을 불러오거나 실행하지 못했습니다.'],policy_blocked:['POLICY-BLOCKED','브라우저 보안 정책이 앱의 요청을 차단했습니다. 보안 정책을 임의로 완화하지 마세요.'],source_blocked:['SOURCE-BLOCKED','검토된 모델 출처 규칙에 맞지 않는 요청을 차단했습니다.'],download_network:['DOWNLOAD-NETWORK','모델 다운로드 연결에 실패했습니다. 네트워크·CORS·브라우저 정책 중 원인은 아직 확인되지 않았습니다.'],download_http:['DOWNLOAD-HTTP','모델 배포처가 다운로드 요청에 오류 상태를 반환했습니다.'],cache_write:['CACHE-WRITE','모델 캐시 저장에 실패했습니다. 저장 공간이나 브라우저 저장 정책을 확인하세요.'],model_init:['MODEL-INIT','모델 초기화에 실패했습니다. GPU 메모리·WASM·캐시·모델 호환성 중 원인은 아직 확인되지 않았습니다.'],generation:['GENERATION','답변 생성 단계에서 실패했습니다. 기존 출력은 미완성입니다.'],wasm_compile:['WASM-COMPILE','실행 WASM 컴파일에 실패했습니다. 브라우저 지원·실행 파일 호환성을 확인해야 합니다.'],wasm_link:['WASM-LINK','실행 WASM 연결에 실패했습니다. SDK와 실행 파일 호환성을 확인해야 합니다.'],wasm_runtime:['WASM-RUNTIME','실행 WASM 내부에서 오류가 발생했습니다.'],runtime:['UNKNOWN','준비 또는 생성 실패 · 원인을 아직 확인하지 못했습니다.']};
export class Trial {
 #safety; #ticket=null; #operation=null; #serial=0; #session=0;
 constructor(factory,changed=()=>{},timers={set:setTimeout,clear:clearTimeout}){
  Object.assign(this,{factory,changed,timers,phase:'idle',entries:[],history:[],epoch:0,notice:'비공개 검토 후보 · 안전 안내는 모델 준비 없이 확인할 수 있습니다. 전문가 검토 대기.'});
  this.#safety=createSafetySession({sessionId:'trial-'+this.#session});
 }
 emit(){this.changed(this);}
 display(display){this.entries.push({role:display.origin==='model_unvalidated'?'AI · 검증되지 않은 초안':'작성된 안내 · AI 생성 아님',text:display.text,state:display.origin==='model_unvalidated'?'complete':'guard',origin:display.origin,expertReview:display.expertReview});this.entries=this.entries.slice(-12);}
 release(){this.timers.clear(this.timer);this.timer=null;this.#operation=null;this.worker?.terminate();this.worker=null;this.epoch++;}
 cancelPending(){if(this.#ticket)this.#safety.cancel(this.#ticket);this.#ticket=null;this.question=null;}
 arm(operation,delay){this.timer=this.timers.set(()=>{if(this.#operation===operation)this.fail(operation.kind==='load'?'model_init':'generation');},delay);}
 start(model){
  if(this.phase!=='idle')return;this.release();const epoch=this.epoch;const operation={id:++this.#serial,kind:'load',seq:0};this.#operation=operation;this.phase='loading';this.notice='명시적으로 요청한 GPU·모델 준비 중 · 질문은 자동 대기열에 넣지 않습니다.';this.emit();
  try{this.worker=this.factory();this.worker.onmessage=({data})=>{if(epoch===this.epoch)this.receive(data);};this.worker.onerror=e=>{e.preventDefault?.();if(epoch===this.epoch&&this.#operation)this.fail('worker_bootstrap');};this.arm(operation,300000);this.worker.postMessage({type:'load',model,requestId:operation.id});}catch{this.fail('worker_start');}
 }
 receive(data){
  const op=this.#operation;
  if(!op||!data||data.requestId!==op.id||!Number.isSafeInteger(data.seq)||data.seq!==op.seq+1)return;
  const allowed=op.kind==='load'?['progress','ready','stage','error']:['chunk','done','stage','error'];
  if(!allowed.includes(data.type))return;op.seq=data.seq;
  if(data.type==='error'){this.fail(data.code,data.category,data.status);return;}
  if(data.type==='progress'){this.notice='모델 준비 '+Math.round(Math.max(0,Math.min(1,Number(data.progress)||0))*100)+'%';this.emit();return;}
  if(data.type==='ready'){this.timers.clear(this.timer);this.#operation=null;this.phase='ready';this.notice='비공개 모델 준비 완료 · 품질·전문가 검토 미통과';this.emit();return;}
  if(data.type==='stage'){if(Object.hasOwn(stages,data.stage)){this.notice='[BR-'+data.stage.toUpperCase().replaceAll('_','-')+'] '+stages[data.stage];this.emit();}return;}
  if(data.type==='chunk'){if(typeof data.text!=='string'||!this.#safety.appendModel(this.#ticket,data.text))this.fail('generation');return;}
  if(data.type==='done'){
   const result=this.#safety.finishModel(this.#ticket,data.reason);this.timers.clear(this.timer);this.#operation=null;this.#ticket=null;
   if(result.kind==='display'){
    this.display(result.display);
    if(result.display.origin==='model_unvalidated'&&data.reason==='stop'){this.history.push({role:'user',content:this.question},{role:'assistant',content:result.display.text});this.history=this.history.slice(-4);}
   }
   this.question=null;this.phase='ready';this.notice='전체 답변 검사 종료 · 휴리스틱 검사이며 전문 검토·정확성·안전성 승인이 아닙니다.';this.emit();
  }
 }
 // Boolean means clear the editor (true) or retain its current value (false), not model dispatch.
 ask(raw){
  if(typeof raw!=='string'||!raw.trim())return false;
  // Admission is synchronous and precedes all worker/GPU/model decisions.
  const decision=this.#safety.submitUser(raw);this.#ticket=null;
  const busy=['loading','generating'].includes(this.phase);
  if(busy){this.release();this.phase='idle';this.question=null;}
  if(decision.kind==='authored'){this.display(decision.display);this.notice='작성된 안전 안내 · 모델 호출 없음 · 전문가 검토 대기';this.emit();return true;}
  this.#ticket=decision.ticket;
  const question=raw.trim(),blocked=guard(question);
  if(blocked){this.cancelPending();this.display({origin:'authored_not_model',expertReview:'pending',text:blocked.text});this.notice='제한된 개인정보·입시 검사 안내 · 질문 원문은 모델에 전달하지 않았습니다.';this.emit();return true;}
  if(this.phase!=='ready'||question.length>600){const result=this.#safety.failModel(this.#ticket);this.#ticket=null;this.display(result.display);const retain=question.length<=600;this.notice=retain?'모델을 호출하지 않았습니다. 입력창의 질문은 남겨 두었습니다. 준비 후 직접 다시 보내세요. 자동 대기열·재시도 없음.':'모델을 호출하지 않았습니다. 질문을 600자 이내로 줄여 다시 입력하세요. 자동 대기열·재시도 없음.';this.emit();return !retain;}
  if(!this.#safety.beginModel(this.#ticket)){this.cancelPending();return false;}
  this.question=question;this.entries.push({role:'나',text:question,state:'user'});this.entries=this.entries.slice(-12);this.phase='generating';this.notice='전체 답변을 검사할 때까지 생성 내용을 표시하지 않습니다.';
  const op={id:++this.#serial,kind:'generate',seq:0};this.#operation=op;this.emit();
  try{this.arm(op,90000);this.worker.postMessage({type:'generate',requestId:op.id,messages:[{role:'system',content:SYSTEM},...this.history,{role:'user',content:question}]});}catch{this.fail('generation');}return true;
 }
 fail(code='runtime',category,status){if(this.#ticket){const result=this.#safety.failModel(this.#ticket);if(result.display)this.display(result.display);}this.cancelPending();this.release();this.phase='idle';const item=Object.hasOwn(errors,code)?errors[code]:errors.runtime;const source=['config','manifest','tokenizer','weights','wasm'].includes(category)?' · '+category:'';const http=code==='download_http'&&Number.isInteger(status)&&status>=100&&status<=599?' · HTTP '+status:'';this.notice='[BR-'+item[0]+']'+source+http+' '+item[1]+' 자동 재시도하지 않습니다.';this.emit();}
 stop(){this.cancelPending();this.release();this.phase='idle';this.notice='작업과 미완성 출력을 버렸습니다. 자동 재시도하지 않습니다.';this.emit();}
 reset(){this.cancelPending();this.release();this.#safety.reset('trial-'+(++this.#session));this.entries=[];this.history=[];this.phase='idle';this.notice='이 탭의 대화·입력·안전 맥락·작업을 비웠습니다. 모델 캐시는 삭제하지 않습니다.';this.emit();}
}