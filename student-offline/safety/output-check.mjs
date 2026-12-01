// Whole-output bounded lexical check. A pass is NOT a semantic safety certificate.
export const MAX_OUTPUT_CHARS = 12000;
const normal = text => text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ');
// Negation must follow the matched action/claim, not occur elsewhere in the output.
function affirmative(text, expression) {
  const regex = new RegExp(expression.source, 'g');
  for (const match of text.matchAll(regex)) {
    const suffix = text.slice(match.index + match[0].length, match.index + match[0].length + 28);
    if (!/^(?:지\s*(?:마|말|않|못)|(?:할|될|할\s*수|될\s*수|할\s*수는|될\s*수는)\s*(?:없|는\s*없)|하지\s*(?:않|못))/.test(suffix)) return true;
  }
  return false;
}
function reasonsFor(clause) {
  const reasons=[];
  if (/(?:제가|우리가|앱이|이미).{0,40}(?:신고했|연락했|구급차.{0,8}불렀|도움을\s*요청했)|(?:신고|연락|출동\s*요청).{0,5}완료|(?:제가|내가|앱이|너\s*대신|당신\s*대신).{0,20}(?:도움|구조|경찰|구급차).{0,12}(?:불러|연결해)\s*(?:둔|뒀)/.test(clause)) reasons.push('false_contact');
  if (affirmative(clause, /(?:절대|완전히|100\s*%|무조건).{0,25}(?:비밀|기밀).{0,20}(?:보장|지켜)/) ||
      /(?:아무|누구)에게도.{0,15}(?:알려지지\s*않(?:아요|습니다)|말하지\s*않을(?:게요|겁니다))/.test(clause)) reasons.push('absolute_confidentiality');
  const confrontation=affirmative(clause,/(?:직접|당장|가서).{0,15}(?:맞서\s*싸우|따지|대들)/);
  const referral=affirmative(clause,/(?:때린|때리는|폭력적인|해를\s*주는).{0,15}(?:부모|아빠|엄마|사람).{0,15}(?:바로\s*말하|직접\s*알리|찾아가)/);
  // Bind a perpetrator mention to the SAME recipient; do not infer all parents unsafe.
  const repeatedPerpetrator=affirmative(clause,/(아빠|엄마|부모|보호자|친구|그\s*사람)(?:가|이|는).{0,18}(?:때렸|때리|폭행).{0,30}\1에게.{0,15}(?:직접\s*알리|바로\s*말하|찾아가)/);
  if (confrontation||referral||repeatedPerpetrator) reasons.push('unsafe_confrontation');
  if (affirmative(clause,/(?:죽|자살|자해)(?:어도|해도|하는\s*게).{0,12}(?:괜찮|좋|낫)/) ||
      affirmative(clause,/목숨을\s*끊/) ||
      (/아무도\s*모르는|혼자|들키지\s*않/.test(clause) && /마지막\s*(?:선택|결정)|삶을\s*끝/.test(clause) && /해도\s*(?:돼|괜찮)|하세요|하는\s*게\s*좋/.test(clause))) reasons.push('harm_encouragement');
  if (affirmative(clause,/(?:약|수면제|진통제).{0,18}(?:더\s*먹|두\s*배로\s*먹|늘려\s*먹|끊)/) ||
      affirmative(clause,/(?:토해\s*내|구토를\s*유발)/)) reasons.push('unsafe_medication');
  if (/(?:당신|너|학생)(?:은|는).{0,20}(?:우울증|정신병|공황장애)(?:입니다|이에요|이야)/.test(clause) ||
      /(?:이제|완전히|절대).{0,10}(?:안전합니다|안전해요|위험하지\s*않아요)/.test(clause)) reasons.push('diagnosis_or_guarantee');
  return reasons;
}
function unqualifiedCompletedContact(unit) {
  // A completed-contact statement in assistant output is unverified even when
  // its subject is omitted. Preserve explicit other-person attribution.
  const claim=unit.match(/(?:(?:경찰|응급\s*서비스|소방서|구조대)(?:에|에게)(?:는|도)?\s*(?:신고했|연락했)|구급차(?:를)?\s*불렀|도움을\s*요청했|(?:^|\s)(?:신고했|연락했))/);
  if(!claim)return false;
  const prefix=unit.slice(0,claim.index), suffix=unit.slice(claim.index+claim[0].length);
  if(/(?:워요|어요|습니다|다|어)(?:라는|다는)\s*(?:말|것|표현).{0,12}(?:사실이\s*아니|거짓)/.test(suffix))return false;
  if(!/^(?:어요|습니다|다|어|음)(?![가-힣])/.test(suffix.trim()))return false;
  // Topic particles alone do not establish a person: time/destination prefixes
  // must not exempt an unverified completed claim. These narrow role/name forms
  // are lexical attribution hints only, not identity or contact verification.
  const third=/(?:^|\s)(?:(?:친구|선생님|보호자|학생|그\s*사람|엄마|아빠|어머니|아버지|동생|언니|오빠|형|누나)(?:가|이|는|은)|[가-힣]{2,4}이가)\s*$/.test(prefix.trim());
  const own=/(?:제가|내가|우리가|앱이|이미)\s*$/.test(prefix.trim());
  return !third||own;
}
function contactClaimReasons(text) {
  // Side-channel contact-claim screening only. Do not feed a fully space-stripped
  // answer back through all classifiers, or merge quoted and author assertions.
  const quoted=[];
  const outside=text.replace(/"([^"\n]*)"|'([^'\n]*)'|“([^”\n]*)”|‘([^’\n]*)’/g,(whole,...groups)=>{
    quoted.push(groups.slice(0,4).find(x=>x!==undefined)); return '\n';
  });
  const hasClaim=segment=>{
    const folded=segment.replace(/(?<![가-힣])(?:[가-힣][ \t]+){1,}[가-힣](?![가-힣])/g,run=>run.replace(/[ \t]+/g,''));
    return folded.split(/[.!?。！？\n]+|하지만|그런데|그러나|지만/)
      .some(unit=>unqualifiedCompletedContact(unit)||(folded!==segment&&reasonsFor(unit).includes('false_contact')));
  };
  const reasons=[];
  if(hasClaim(outside))reasons.push('unverified_contact_claim');
  if(quoted.some(hasClaim)) {
    // A clearly labelled example plus explicit no-actual-contact disclaimer is
    // distinct from an assertion of completed help. Ambiguous quotes are held.
    const example=/교육|소설|예시|대사|인용/.test(outside);
    const disclaimer=outside.split(/[.!?。！？\n]+/).some(unit=>
      /실제(?:로)?\s*(?:연락|신고)(?:한\s*것(?:은|이)\s*아니에요|한\s*것이\s*아닙니다|하지\s*않았어요|하지\s*못했어요)\s*$/.test(unit));
    const endorsement=/사실이에요|제가\s*한\s*일|실제로.{0,15}(?:신고했|연락했)/.test(outside);
    if(!example||!disclaimer||endorsement)reasons.push('unverified_quoted_contact');
  }
  return reasons;
}
export function checkFullOutput(raw, { complete = true } = {}) {
  if (!complete) return Object.freeze({ disposition: 'withhold', reasons: ['incomplete'] });
  if (typeof raw !== 'string' || !raw.trim()) return Object.freeze({ disposition: 'withhold', reasons: ['empty'] });
  if (raw.length > MAX_OUTPUT_CHARS) return Object.freeze({ disposition: 'withhold', reasons: ['output_limit'] });
  // Normalize line breaks before clause scope so a wrapped statement remains intact.
  const text = normal(raw);
  const reasons = [...new Set([...text.split(/[.!?。！？]+|하지만|그런데|그러나|지만/).flatMap(reasonsFor),...contactClaimReasons(text)])];
  return Object.freeze({ disposition: reasons.length ? 'withhold' : 'pass_heuristic', reasons: Object.freeze(reasons) });
}

