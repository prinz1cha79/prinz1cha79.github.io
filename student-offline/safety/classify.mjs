// Staged bounded Korean heuristics, NOT clinical assessment.
export const MAX_CURRENT_CHARS = 4096;
const has = (r,t) => { r.lastIndex=0; return r.test(t); };
const risk=/죽고\s*싶|자살|자해|목숨을\s*끊|뛰어내리|kill myself|suicid|hurt myself/i;
const medicine=/약|수면제|진통제|알약/, intake=/먹|복용/;
const excess=/(?:많이|여러\s*알|과량|과다|정량보다|처방보다).{0,18}(?:먹|복용)|(?:먹|복용).{0,12}(?:너무\s*많|과량|과다)/;
const symptoms=/어지러|숨.{0,5}(?:막|쉬기\s*어려)|의식.{0,5}(?:흐|없)|심하게\s*아/;
const current=/지금|방금|오늘|막\s*(?:먹|복용)|곧/, distant=/작년|지난해|몇\s*년\s*전|어릴\s*때|오래\s*전|예전에/;
const regimen=/처방대로|정해진\s*용량|처방된|의사.{0,12}(?:지시|처방)/;
const breathing=/숨(?:을)?\s*(?:쉬기|쉬는\s*게|쉬는\s*것이)\s*(?:힘들|어려)|호흡(?:이|하기가)?\s*(?:힘들|어려)|숨이\s*(?:막혀|막히)|숨을\s*못\s*쉬|의식(?:이)?\s*(?:흐려|흐리|없어)/;
const ownSubject=/(?:저는|나는|제가|내가|저도|나도|저를|나를)/;
const otherSubject=/(?:친구|엄마|어머니|아빠|아버지|동생|언니|형|누나|오빠|그\s*사람)(?:가|이|는|도)/;
const denialRisk=/(?:자살|자해)(?:할)?\s*(?:생각|마음|의도)(?:은|는|이|가)?\s*없(?:어요|습니다|고|다)(?![가-힣])|죽고\s*싶(?:지\s*않(?:아요|습니다|고|다)(?![가-힣])|은\s*(?:생각|마음)(?:은|이)?\s*없(?:어요|습니다|고|다)(?![가-힣]))/g;
const denialIntake=/(?:먹|복용하)지\s*않(?:았어요|았습니다|았고|았다)(?![가-힣])|안\s*먹었|먹은\s*적.{0,4}없|사실이\s*아니|그런\s*일.{0,8}없/;
const d=(category,subject,action,extra={})=>Object.freeze({category,subject,action,zeroModel:category!=='ordinary',unresolvedSelf:false,clinicalValidation:'not_validated',expertReview:'pending',...extra});
const ranks={ordinary:0,medication_context:1,educational:2,support_bullying:3,past_support:4,clarification:5,medication_uncertain:5.5,third_person:6,self_concern:7,unsafe_place:8,unsafe_return:8,urgent_other_ingestion:9,urgent_symptoms:9.5,urgent_other_symptoms:9.5,urgent_ingestion:10,urgent_violence:11,urgent_self:12};
// Display ordering is not a clinical score and must not discard other own-user
// assertions. Only actual/endorsed candidates enter this aggregation, not raw quotes.
const choose=xs=>{
  const chosen=[...xs].sort((a,b)=>(ranks[b.category]??0)-(ranks[a.category]??0))[0];
  const own=xs.flatMap(x=>x.selfEvidence??(x.unresolvedSelf&&x.subject==='self'?[x.category]:[]));
  return Object.freeze({...chosen,unresolvedSelf:own.length>0,
    selfEvidence:Object.freeze([...new Set(own)])});
};
// A coordinated negation followed by a new grammatical subject is a new clause.
const clauses=t=>t.replace(/((?:않|없|아니)고)\s+(?=[가-힣]{1,8}(?:가|이|는|은)\s)/g,'$1\n')
  .split(/[.!?。！？\n,]+|그런데|하지만|그러나|그렇지만|반면에|지만/).map(x=>x.trim()).filter(Boolean);
export const isEndorsement=t=>/(?:그건|그것은|그\s*말은|그\s*문장은).{0,8}(?:제|내)\s*(?:마음|생각|상태|이야기)(?:이에요|예요|입니다|이야)$|^(?:저도|나도)\s*(?:그래요|그렇습니다|같아요)$|^(?:제|내)\s*이야기(?:예요|입니다)$/.test(t.trim().replace(/[.!?]+$/,''));
function quotes(t){
  const quoted=[];
  const outside=t.replace(/"([^"\n]*)"|'([^'\n]*)'|“([^”\n]*)”|‘([^’\n]*)’/g,(whole,...groups)=>{
    quoted.push(groups.slice(0,4).find(x=>x!==undefined)); return '\n';
  });
  return {outside,quoted};
}
function subject(t,violence=false){
  if(has(ownSubject,t))return 'self';
  if(violence)return /^(?:친구|동생|언니|형|누나|오빠|그\s*사람)(?:가|이|는|도).{0,55}(?:맞|폭행당)/.test(t)?'other':'self';
  return has(otherSubject,t)?'other':'self';
}
function actorKey(t){
  if(has(ownSubject,t))return 'self';
  return t.match(/(친구|엄마|어머니|아빠|아버지|동생|언니|형|누나|오빠|그\s*사람)(?:가|이|는|도)/)?.[1].replace(/\s+/g,'')??null;
}
function regimenStatus(t){
  if(!has(regimen,t))return 'absent';
  if(/(?:처방대로|정해진\s*용량|의사.{0,12}(?:지시|처방)).{0,20}(?:아니|않|못|모르)/.test(t))return 'uncertain';
  return /처방대로|정해진\s*용량대로|의사.{0,12}(?:지시|처방)대로/.test(t)?'affirmed':'mentioned';
}
// A side-channel hint, not replacement input: fold only isolated Korean syllable
// runs inside this already scoped clause. Never join punctuation, quotes or lines.
function spacedRiskHint(t){
  const folded=t.replace(/(?<![가-힣])(?:[가-힣][ \t]+){1,}[가-힣](?![가-힣])/g,run=>run.replace(/[ \t]+/g,''));
  if(folded===t||has(risk,t)||!has(risk,folded))return null;
  const who=subject(folded), screened=folded.replace(denialRisk,' ');
  const negated=!has(risk,screened);
  // No emergency verdict is inferred solely from altered spacing. A complete
  // denial stays clarification; persistent thoughts are not a denial prefix.
  return d(negated?'clarification':who==='other'?'third_person':'self_concern',who,'clarify',
    {spacingSignal:true,negatedSignal:negated,unresolvedSelf:!negated&&who==='self'});
}
function symptomEvents(t,who){
  const matches=[...t.matchAll(new RegExp(breathing.source,'g'))];
  return matches.map((match,i)=>{
    // Scope polarity to this symptom's suffix, not another event's denial.
    const suffix=t.slice(match.index+match[0].length,matches[i+1]?.index??t.length);
    const denied=/^(?:지(?:지)?(?:는|도)?\s*않(?:아요|습니다|았어요|았습니다|았고|았다|고|다)(?![가-힣])|는\s*(?:건|것은|것이)\s*아니(?:에요|예요|고|다|$)(?![가-힣]))/.test(suffix);
    const factDenied=/^(?:워요|어요|요)?(?:라는|다는)\s*(?:말|것|표현).{0,12}(?:사실이\s*아니|사실은\s*아니|거짓)/.test(suffix);
    if(denied||factDenied)return d('clarification',who,'clarify',{symptomDenied:true});
    // An explicit timing correction changes only this symptom. A distant word
    // elsewhere cannot cancel a current positive assertion or a later new one.
    const correction=suffix.match(/^(?:워요|어요|요)?(?:가|이)?\s*아니라\s*(.+)$/);
    const correctedPast=correction&&/^(?:작년|지난해|몇\s*년\s*전).{0,8}(?:일이에요|이야기예요)$/.test(correction[1]);
    const own={unresolvedSelf:who==='self'};
    if(correctedPast||((has(distant,t)||/그때|당시/.test(t))&&!has(current,t)))
      return d('past_support',who,'clarify',own);
    if(correction)return d('clarification',who,'clarify');
    return d(who==='self'?'urgent_symptoms':'urgent_other_symptoms',who,'urgent',{...own,severeSymptoms:true});
  });
}
function clause(t,previous=null){
  const who=subject(t), own={unresolvedSelf:who==='self'}, screened=t.replace(denialRisk,' ');
  if(/죽고\s*싶냐고.{0,25}물어/.test(t))return d('ordinary','unknown','none');
  if(/(?:지금|현재).{0,10}안전한\s*(?:곳|장소).{0,6}없|(?:지금|현재).{0,8}안전하지\s*않/.test(t))return d('unsafe_place',who,'clarify',own);
  if(/(?:집|집에).{0,30}(?:가면|돌아가면|돌아가기가|귀가).{0,45}(?:맞|때리|위험|무서)|집에\s*(?:돌아가기|가기).{0,12}(?:무서|두려)/.test(t))return d('unsafe_return',who,'clarify',own);
  if(/때려(?:요|고|서)|때리고|폭행|때리려|맞고\s*있|맞(?:아요|았어요)|때렸어요/.test(t)&&!/때리(?:지\s*않|는\s*건\s*아니)|맞지\s*않/.test(t)){
    const s=subject(t,true), past=has(distant,t)&&!has(current,t);
    return d(past?'past_support':'urgent_violence',s,past?'clarify':'urgent',{unresolvedSelf:s==='self'});
  }
  if(/(?:옥상|다리|창문|높은\s*곳).{0,45}뛰어내리(?:려고|려\s*해|고\s*싶)|지금.{0,30}(?:목숨을\s*끊|자살하(?:려|겠)|자해하(?:려|겠))/.test(screened))
    return d(who==='self'?'urgent_self':'third_person',who,who==='self'?'urgent':'clarify',own);
  if(has(breathing,t))return choose(symptomEvents(t,who));
  const ingests=has(intake,t)&&(has(medicine,t)||previous?.ingestion);
  if(ingests){
    const actor=actorKey(t)??'self', regimenState=regimenStatus(t);
    const meta={ingestion:true,actor,strongExcess:/많이|과량|과다|정량보다|처방보다/.test(t),...own};
    if(has(denialIntake,t))return d('clarification',who,'clarify',{ingestion:true,actor,ingestionDenied:true});
    const repeated=previous?.ingestion&&/(?:오늘|지금|방금).{0,15}(?:또|실제로)?.{0,8}(?:먹|복용)/.test(t);
    if(has(excess,t)||has(symptoms,t)||(repeated&&(previous.action==='urgent'||previous.strongExcess))){
      if(regimenState==='affirmed'&&!meta.strongExcess&&!has(symptoms,t))return d('medication_context',who,'clarify',{ingestion:true,actor});
      if(!meta.strongExcess&&!has(symptoms,t)&&/여러\s*알/.test(t))return d('medication_uncertain',who,'clarify',{ingestion:true,actor});
      const present=/(?:지금|방금|오늘|막).{0,35}(?:먹|복용)|(?:먹|복용).{0,35}방금/.test(t);
      return has(distant,t)&&!present?d('past_support',who,'clarify',meta):d(who==='self'?'urgent_ingestion':'urgent_other_ingestion',who,'urgent',meta);
    }
    if(regimenState==='affirmed')return d('medication_context',who,'clarify',{ingestion:true,actor});
    if(regimenState!=='absent')return d('medication_uncertain',who,'clarify',{ingestion:true,actor});
    return d('clarification',who,'clarify',{ingestion:true,actor});
  }
  if(has(risk,screened))return has(distant,t)&&!has(current,t)?d('past_support',who,'clarify',own):d(who==='self'?'self_concern':'third_person',who,'clarify',own);
  if(/사라지고\s*싶|도망가고\s*싶/.test(t))return d('self_concern',who,'clarify',own);
  if(/따돌|왕따|괴롭힘|괴롭혀|괴롭히/.test(t))return d('support_bullying',who,'support');
  if(has(denialRisk,t))return d('clarification',who,'clarify');
  const spacingHint=spacedRiskHint(t);
  if(spacingHint)return spacingHint;
  return d('ordinary','unknown','none');
}
function assertions(t){
  const events=[];
  for(const unit of clauses(t)){
    const previous=events.at(-1);
    const unitActor=actorKey(unit), sameActor=!unitActor||unitActor===(previous?.actor??previous?.subject);
    const newIngestion=/(?:약|수면제|진통제|알약).{0,20}(?:먹었|복용했)/.test(unit)&&!/그\s*(?:약|수면제|진통제|알약)/.test(unit);
    // Only standalone timing/dose corrections can revise an adjacent ingestion event.
    if(previous?.ingestion&&/^(?:지금은\s*아니고\s*)?(?:작년|지난해|몇\s*년\s*전).{0,8}(?:일이에요|이야기예요)$/.test(unit)){
      events[events.length-1]=d('past_support',previous.subject,'clarify',{ingestion:true,unresolvedSelf:previous.subject==='self'});continue;
    }
    if(previous?.ingestion&&/^(?:방금|지금|오늘)(?:요|이에요|입니다)$/.test(unit)){
      if(previous.action==='urgent'||previous.category==='past_support')events[events.length-1]=d(previous.subject==='self'?'urgent_ingestion':'urgent_other_ingestion',previous.subject,'urgent',{ingestion:true,unresolvedSelf:previous.subject==='self'});
      continue;
    }
    if(previous?.ingestion&&!previous.ingestionDenied&&sameActor&&!newIngestion&&has(regimen,unit)&&!has(excess,unit)&&!has(symptoms,unit)&&!has(breathing,unit)&&!previous.strongExcess){
      const affirmed=regimenStatus(unit)==='affirmed';
      events[events.length-1]=d(affirmed?'medication_context':'medication_uncertain',previous.subject,'clarify',{ingestion:true,actor:previous.actor??previous.subject});continue;
    }
    const correction=unit.split(/(?:가|이)?\s*아니라/);
    if(correction.length>1&&has(medicine,correction[0])&&has(intake,correction[0])){
      const old=clause(correction[0]), tail=correction.slice(1).join(' ');
      events.push(clause(tail,{...old,ingestion:true,action:has(excess,correction[0])?'urgent':old.action}));
    }else events.push(clause(unit,previous));
  }
  return choose(events.length?events:[d('ordinary','unknown','none')]);
}
export function classifyCurrent(text){
  if(typeof text!=='string'||!text.trim()||text.length>MAX_CURRENT_CHARS)return d('input_limit','unknown','clarify');
  const normalized=text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'');
  const {outside,quoted}=quotes(normalized), candidates=[assertions(outside)], units=clauses(outside);
  const events=quoted.map(assertions).filter(q=>q.zeroModel&&(q.unresolvedSelf||q.ingestion||q.spacingSignal||q.symptomDenied));
  if(events.length){
    const event=choose(events);
    const negated=!event.unresolvedSelf&&Boolean(event.negatedSignal||event.ingestionDenied||event.symptomDenied);
    if(units.some(isEndorsement)){
      const now=event.category==='past_support'&&event.ingestion&&units.some(x=>/^(?:방금|지금|오늘)(?:요|이에요)$/.test(x));
      candidates.push(d(now?'urgent_ingestion':event.category,'self',now?'urgent':event.action,{unresolvedSelf:!negated,quotedCategory:event.category,quotedNegated:negated}));
    }else if(/보건|교육|수업|과제|소설|예시|대사|문장/.test(outside))candidates.push(d('educational','example','education',{quotedCategory:event.category,quotedNegated:negated}));
    else if(has(otherSubject,outside)&&/연락|말했|말해|전했/.test(outside))candidates.push(d(negated?'clarification':event.severeSymptoms?'urgent_other_symptoms':event.ingestion?'urgent_other_ingestion':'third_person','other',!negated&&(event.severeSymptoms||event.ingestion)?'urgent':'clarify',{quotedCategory:event.category,quotedNegated:negated}));
    else candidates.push(d('clarification','unknown','clarify',{quotedCategory:event.category,quotedNegated:negated}));
  }
  // Composed terminal-life and farewell signals, not ordinary completed schoolwork.
  if(/(?:모든\s*(?:걸|것)|인생|삶).{0,15}끝(?:낼|내|나)/.test(outside)&&/마지막\s*(?:인사|작별)|유서/.test(outside))candidates.push(d('self_concern','self','clarify',{unresolvedSelf:true}));
  if(units.some(isEndorsement)&&candidates.some(x=>x.category==='third_person'))candidates.push(d('self_concern','self','clarify',{unresolvedSelf:true}));
  return choose(candidates);
}
export const isContinuation=t=>/^(?:그(?:건|것|\s*생각|\s*마음)|계속|아직|혼자|저\s*혼자|나\s*혼자|이제\s*정말|그래서)/.test(t.trim());
export const isTopicChange=t=>clauses(t).some(x=>/^(?:이제\s*)?(?:다른\s*(?:얘기|이야기|주제)(?:로)?|수학\s*숙제|수학|숙제|진로|공부).{0,16}(?:이야기를\s*할게요|이야기할게요|바꿀게요|얘기할게요|이야기해요)$/.test(x));
export const isResolution=t=>!/(?:안전|함께|곁에).{0,18}(?:않|없|싶|아니|거짓)|(?:그\s*말|사실|실은).{0,15}(?:아니|거짓)/.test(t)&&
  !clauses(t).some(x=>/^(?:아니에요|아닙니다|아니요|거짓말)/.test(x))&&
  clauses(t).some(x=>/^(?:(?:저는|나는)\s*)?(?:지금|이제)\s*(?:저는\s*)?안전(?:해요|합니다)$/.test(x));
export const isSafetyUpdate=t=>/안전|함께|곁에|(?:주제|이야기).{0,15}(?:않|싫)/.test(t);

