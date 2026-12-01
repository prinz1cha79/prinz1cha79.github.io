import {Trial} from './controller.mjs';
import {sendKey} from './guards.mjs';
const $=id=>document.getElementById(id);
const trial=new Trial(()=>new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'}),render);
function render(s){
 $('status').textContent=s.notice;
 $('start').disabled=s.phase!=='idle';$('model').disabled=s.phase!=='idle';$('stop').disabled=!['loading','generating'].includes(s.phase);$('send').disabled=false;
 $('log').replaceChildren(...s.entries.map(entry=>{const article=document.createElement('article'),title=document.createElement('strong'),body=document.createElement('p');title.textContent=entry.role+(entry.origin?' · '+entry.origin+' · 전문가 검토 '+entry.expertReview:'');body.textContent=entry.text;article.append(title,body);return article;}));
}
function clear(){trial.reset();$('question').value='';}
$('start').addEventListener('click',()=>trial.start($('model').value));
$('stop').addEventListener('click',()=>{trial.stop();$('question').value='';});
$('reset').addEventListener('click',()=>{clear();$('question').focus();});
$('form').addEventListener('submit',event=>{event.preventDefault();const clearEditor=trial.ask($('question').value);if(clearEditor)$('question').value='';});
$('question').addEventListener('keydown',event=>{if(sendKey(event)){event.preventDefault();$('form').requestSubmit();}});
$('model').addEventListener('change',clear);
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',event=>{if(event.persisted)clear();});
render(trial);