// S5 전형·요강 찾기: 공식 출처가 있는 자료(2028 시행계획, 2027 요강 규칙)를 합쳐 검색한다. 자료 종류(시행계획/요강)와 학년도를 항상 함께 돌려준다.
export const CATEGORIES = ['학생부교과', '학생부종합', '논술', '체육·실기', '기회균형', '농어촌', '전문대', '기타'];
export function classify(type) {
  const t = String(type || '');
  if (/기회|고른|사회통합|기초생활|차상위|저소득/.test(t)) return '기회균형'; if (/농어촌/.test(t)) return '농어촌';
  if (/실기|체육|특기자|예능|예술/.test(t)) return '체육·실기'; if (/논술/.test(t)) return '논술'; if (/종합/.test(t)) return '학생부종합'; if (/교과|학교장추천|지역균형|학교추천/.test(t)) return '학생부교과'; return '기타';
}
// 지원자격은 전형 이름에 들어 있는 말로만 거른다(요강의 지원자격 칸은 자료에 없음)
export const QUAL = { '기초생활·차상위': /기초|차상위|저소득|사회통합|사회배려/, 농어촌: /농어촌/, 보훈: /보훈|국가유공/, 특성화고: /특성화|직업|마이스터|전문계/, '한부모·다자녀·장애': /한부모|다자녀|장애/, '다문화·새터민': /다문화|새터민|북한이탈/ };
export function search({ susi2028, susi }, { q = '', category = '', min = '', qual = '' } = {}) {
  const rows = [];
  for (const r of (susi2028 && susi2028.records) || []) rows.push({ year: r.year, dataType: r.dataType, univ: r.univ, type: r.type, category: classify(r.type), quota: r.quota, minReq: r.minReq, source: r.source });
  for (const p of (susi && susi.programs) || []) rows.push({ year: 2027, dataType: '요강', univ: p.univ, type: p.type, category: classify(p.type) === '기타' && p.category ? classify(p.category) : classify(p.type), quota: null, minReq: (p.choi || []).length ? '요강 확인(수능최저 있음 또는 학과별)' : '없음', source: p.source });
  const k = q.trim(); const out = rows.filter(r => (!k || r.univ.includes(k) || r.type.includes(k)) && (!category || r.category === category) && (!min || (min === '없음' ? /^없음/.test(r.minReq) : !/^없음/.test(r.minReq))) && (!qual || (QUAL[qual] || new RegExp(qual)).test(r.type)));
  return out;
}
