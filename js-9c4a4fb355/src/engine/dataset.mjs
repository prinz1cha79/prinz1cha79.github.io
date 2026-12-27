// 대학 자료(unit) 검사와 배포본 만들기. 배포본에는 공식 출처 자료만 넣는다.
const PRIVATE_MARKERS = /맥입시|입결검색기|배치표|A사|B사|C사|D사|E사|사설|진학사|유웨이|대구진협/;
export function validateUnit(u) {
  const e = []; const s = u.source || {};
  if (!s.kind) e.push('source.kind 없음'); if (!s.ref) e.push('source.ref(출처 주소·쪽) 없음');
  if (!s.checkedAt) e.push('source.checkedAt(확인일) 없음'); if (!s.version) e.push('source.version(버전) 없음');
  return e;
}
export function buildPublicBundle(units) {
  const out = []; let excluded = 0;
  for (const u of units) {
    if (!u.source || u.source.kind !== 'official') { excluded++; continue; }
    const errs = validateUnit(u); if (errs.length) throw new Error(`${u.id}: ${errs.join(', ')}`);
    if (PRIVATE_MARKERS.test(JSON.stringify(u.source))) throw new Error(`${u.id}: 개인용 자료 표지가 있어 배포본에 넣을 수 없습니다`);
    out.push(u);
  }
  return { units: out, excluded, builtAt: new Date().toISOString().slice(0, 10) };
}
