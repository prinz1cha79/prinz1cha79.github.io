import { PACK, KONKUK, admissionFields, renderEvidence } from './rules.mjs';
export {PACK,KONKUK,briefSmallTalk,privateText} from './rules.mjs';

export const MODEL = Object.freeze({
  url:'https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-QAD-Q4_0.gguf',
  size:219312832, sha:'3d10b6ab8fc91a919534b9558e266255aca0bbc7f6d015963599aa9e74e05b1d',
  cache:'jincharo-student-offline-model-3d10b6ab',
});
export const fields = Object.freeze({
  minimum:'수능최저', seats:'모집인원', evaluation:'전형요소_반영비율'
});
const intake = /(?:내신|입시|입결|수능|최저학력|전형|경쟁률|합격|몇\s*명|모집\s*인원|지원\s*자격|탐구.{0,12}(?:반영|몇\s*과목)|전공\s*(?:선택|진입|배정)|(?:[가-힣]{2,}대(?:학교)?).{0,18}(?:갈\s*수|지원))/u;
const unsafeUnverified = /(?:수능\s*최저|최저학력|전형|입결|경쟁률|합격|모집\s*인원|내신|등급컷).{0,44}(?:\d|없어요|없습니다|보장)|https?:\/\/|\[출처[^\]]*\]/iu;
export function verifiedRoute(question, previousScope=null) {
  const q=question.normalize('NFKC').trim();
  const follow = /^(?:그\s*전형(?:은|의)?|그럼|그러면)\s*(?:(수능\s*최저|최저학력|모집\s*인원|반영\s*비율|전형요소)(?:는|가|이|을|를|도)?\s*(?:어떻게\s*돼(?:요)?|알려\s*줘(?:요)?|몇\s*명(?:이에요|이야)?|있나요|있어요|뭐(?:야|예요|에요)|은|는)?\s*|몇\s*명(?:을\s*뽑(?:아요|나요)|이야|이에요)?)[?!。 .]*$/u.exec(q);
  if (follow && previousScope===PACK.id) {
    const field=follow[1]??'모집인원';
    return {id:PACK.id,fields:[/최저/u.test(field)?fields.minimum:/인원/u.test(field)?fields.seats:fields.evaluation]};
  }
  const result=admissionFields(q);
  return result!==null?result:(intake.test(q)||previousScope&&/^(?:그럼|그러면|아까|그\s+쪽|거기)/u.test(q)?[]:null);
}
export const unsupportedModelClaim = output => unsafeUnverified.test(output.normalize('NFKC'));
const decode = text => Uint8Array.from(atob(text), c=>c.charCodeAt(0));
function signatureRaw(bytes) {
  if (bytes[0]!==0x30 || bytes[1]!==bytes.length-2 || bytes.length>74) throw Error('signature_shape');
  let pos=2;
  const out=new Uint8Array(64);
  for(let i=0;i<2;i++){
    if (bytes[pos++]!==2) throw Error('signature_shape');
    const len=bytes[pos++];
    if(!len||len>33||pos+len>bytes.length||bytes[pos]>=128||(len===33&&bytes[pos]!==0)) throw Error('signature_shape');
    const start=pos+(len===33?1:0);
    out.set(bytes.subarray(start,pos+len),i*32+32-(pos+len-start));
    pos+=len;
  }
  if(pos!==bytes.length) throw Error('signature_shape');
  return out;
}
export async function signedPack(id, envelope, spki) {
  if (![PACK.id,KONKUK.id].includes(id)||typeof envelope?.payload!=='string'||envelope.payload.length>11000||
      typeof envelope.signature!=='string'||envelope.signature.length>120) throw Error('pack_format');
  const payload=decode(envelope.payload);
  const key=await crypto.subtle.importKey('spki',decode(spki),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  if (!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,signatureRaw(decode(envelope.signature)),payload)) throw Error('pack_signature');
  const pack=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(payload));
  if (pack.id!==id||pack.version!==1||!pack.data) throw Error('pack_revision');
  return pack.data;
}
export function sources(source) {
  if(source?.packId===PACK.id)return [[PACK.url,'연세대 입학전형 시행계획 · '+source.detail]];
  if(source?.packId===KONKUK.id)return [[KONKUK.handbook,'건국대 재학생 안내 §11'],[KONKUK.guide,'건국대 학사팀 시행안내 §§3~5']];
  return [];
}
export function renderPack(route, data){
  return renderEvidence(route,data);
}
