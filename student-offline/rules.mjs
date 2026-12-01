// Shared source is the reviewed PC pack; never infer missing scopes or cite model text.
export const PACK = Object.freeze({
  id: 'adm-struct-2028-u0000149',
  path: '/counsel/adm-struct-2028-u0000149.json',
  digest: '72483d26295561278b5f3396e2fb26413e52df4229d27112e2d37c37f920072a',
  url: 'https://www2.yonsei.ac.kr/entrance/plan/2028_plan.pdf',
});
export const KONKUK = Object.freeze({
  id: 'major-placement-2026-konkuk-seoul',
  handbook: 'https://www.konkuk.ac.kr/sites/konkuk/down/konkuk_guide_students_2026.pdf#page=32',
  guide: 'https://www.konkuk.ac.kr/bbs/socialsciences/6149/1202289/download.do',
});
const anchors = Object.freeze({
  '수능최저': '인쇄 1·12쪽(PDF 5·16쪽)',
  '모집인원': '인쇄 5·11쪽(PDF 9·15쪽)',
  '전형요소_반영비율': '인쇄 1·11쪽(PDF 5·15쪽)',
});
const fold = text => text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '');
// Acknowledgements reflect what the student said, not a live weather reading.
// Full anchoring leaves questions, mixed topics and disclosures to normal routing.
export function briefSmallTalk(text) {
  const line = fold(text).trim().replace(/[.!~。！]+$/u, '').trim();
  if (/^(?:안녕(?:하세요)?|반가워(?:요)?)(?:\s+반가워요)?$/u.test(line)) return '안녕하세요! 반가워요.';
  if (/^(?:고마워(?:요)?|고맙습니다|감사해요|감사합니다)$/u.test(line)) return '천만에요. 도움이 됐다니 기뻐요.';
  const comment = line.replace(/^안녕(?:하세요)?[\s,.!~。！]+/u, '');
  if (/^(?:(?:오늘|요즘)(?:은|도)?\s*)?날씨(?:가|는|도)?\s*(?:(?:참|아주|정말|너무|진짜|꽤)\s*)?좋(?:다|네(?:요)?|아요|습니다|네요|군요)$/u.test(comment)) {
    return (comment === line ? '' : '안녕하세요! ') + '날씨 좋은 날엔 잠깐 밖에 나가 바람 쐬기도 좋죠. 🙂';
  }
  return null;
}
export const privateText = text => /(?<!\d)(?:(?:01[016789]|\+82[ .-]?1[016789])[ .-]?\d{3,4}[ .-]?\d{4}|\d{6}[ -]?[1-8]\d{6})(?!\d)|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:학번|주민등록번호|전화번호|주소|실명|이름)(?:은|는|이|가)?\s*[:=：]|(?:제|내)\s*(?:이름|학번|주소)(?:은|는|이|가)\s*\S/iu.test(fold(text));
const admission = /수능\s*최저|최저학력|모집요강|전형계획|시행계획|추천형|입시|입결|수시|정시|경쟁률|내신.{0,14}\d|합격.{0,6}(?:선|률|가능|할)|지원\s*자격|(?:대학교|대학).{0,12}(?:갈\s*수|지원)/u;
const unsupported = /미래\s*캠퍼스|원주|정시|학생부\s*종합|학종|논술|실기|특기자|지역인재|기회균형|농어촌|편입|최종|입결|합격|경쟁률|자격|졸업생|검정고시|비교|다른\s*(?:대학|캠퍼스|전형)|[가-힣]{2,}(?:학과|학부)|다른\s*학교/u;
export function admissionFields(text) {
  const q = fold(text);
  if (/자유전공|진리자유학부|무전공/u.test(q) && /전공\s*(?:배정|진입|선택)|(?:학과|전공).{0,10}선택/u.test(q)) {
    if ((q.match(/(?:19|20)\d\d/g) ?? []).every(year => year === '2026') && /2026\s*학번/u.test(q) &&
        /건국대(?:학교)?\s*서울(?:캠퍼스)?\s*KU\s*자유전공학부/iu.test(q) &&
        !/글로컬|충주|단과대학|다른\s*(?:대학|학번|전공)|비교|연세대|합격|지원\s*자격|수능|학과/u.test(q)) return { id: KONKUK.id };
    return [];
  }
  if (!admission.test(q)) return null;
  if (!(q.match(/(?:19|20)\d\d/g) ?? []).every(year => year === '2028') ||
      !/2028\s*학년도/u.test(q) || !/연세대(?:학교)?/u.test(q) || !/서울\s*캠퍼스/u.test(q) ||
      !/수시/u.test(q) || !/학생부\s*교과|교과\s*추천형/u.test(q) || unsupported.test(q) ||
      /(?:대학|대학교|[가-힣]{2,}대)\s*(?:와|과|랑|하고)\s*[가-힣]{2,}대/u.test(q)) return [];
  const fields = [];
  if (/수능\s*최저|최저학력/u.test(q)) fields.push('수능최저');
  if (/모집\s*(?:인원|규모)|몇\s*명/u.test(q)) fields.push('모집인원');
  if (/반영|평가\s*방법|선발\s*방법/u.test(q)) fields.push('전형요소_반영비율');
  return { id: PACK.id, fields: fields.length ? fields : Object.keys(anchors), asksException: /(?:최저|기준).{0,18}(?:없|면제|안\s*보|제외)/u.test(q) };
}
export async function reviewedAdmission(selection, bytes) {
  if (!selection || Array.isArray(selection) || bytes.byteLength > 8192) throw new Error('scope');
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    value => value.toString(16).padStart(2, '0')).join('');
  if (digest !== PACK.digest) throw new Error('digest');
  return renderEvidence(selection, JSON.parse(new TextDecoder().decode(bytes)));
}

export function renderEvidence(selection, pack) {
  if (selection.id === KONKUK.id) {
    if (pack.year !== 2026 || pack.campus !== '서울캠퍼스' || pack.track !== 'KU자유전공학부' ||
        pack.sources?.length !== 2 || pack.sources[0]?.source !== KONKUK.handbook ||
        pack.sources[1]?.source !== KONKUK.guide || typeof pack.text !== 'string' || !pack.text.trim()) throw new Error('scope');
    return { text: pack.text, source: { packId: KONKUK.id, detail: '2026학번 · 가이드북 §11 및 시행안내 §§3~5' } };
  }
  if (selection.id !== PACK.id) throw new Error('pack');
  const row = pack.rows[0];
  if (pack.year !== 2028 || pack.year_status !== '잠정' || pack.rows.length !== 1 ||
      pack.source.official_url !== PACK.url || row.캠퍼스 !== '서울캠퍼스' || row.모집시기 !== '수시' ||
      row.전형유형 !== '학생부교과' || row.전형 !== '추천형' || row.모집단위 !== null) throw new Error('scope');
  const fields = selection.fields.map(field => {
    if (!Object.hasOwn(anchors, field) || row[field].state !== '확정' || row[field].anchor !== anchors[field]) throw new Error('cell');
    return { title: field.replaceAll('_', ' '), value: row[field].value, anchor: row[field].anchor };
  });
  const intro = selection.asksException && selection.fields.includes('수능최저')
    ? '서울캠퍼스 수시 학생부교과 전형은 추천형 한 가지이고, 시행계획 기준으로 모든 모집단위에 수능최저가 적용돼요.\n\n'
    : '';
  return {
    text: intro + '2028학년도 연세대학교 서울캠퍼스 · 수시 학생부교과 추천형 시행계획(잠정)\n\n' +
      fields.map(row => row.title + ': ' + row.value).join('\n\n') +
      '\n\n지원 전 해당 연도 최종 모집요강을 확인하세요.',
    source: { packId: PACK.id, detail: [...new Set(fields.map(row => row.anchor))].join(' · ') },
  };
}
