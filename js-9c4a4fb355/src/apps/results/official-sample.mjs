const resultSource = {
  url: 'https://www.adiga.kr/ucp/cls/uni/classUnivAdmssPopup.do?pagination.currentPage=8&ruCd=X&searchSyr=2026&slcnTypeCd=05&unvCd=0000143',
  location: '대입정보포털 어디가 · 숭실대학교 2026학년도 입시결과 · 정시(다) 일반전형 행',
};
const guideSource = {
  url: 'https://admission.ssu.ac.kr/upload/SSU%281%29_261012134914.pdf#page=11',
  location: '숭실대 2027학년도 정시모집요강 11쪽 · 모집단위별 모집인원 · 다군 일반(정원 내)',
};
const scheduleSource = {
  url: 'https://admission.ssu.ac.kr/upload/SSU%282%29_26101911225.pdf#page=12',
  location: '숭실대 2027학년도 정시모집요강 12쪽 · 원서접수 및 전형일정 · 수능위주 일반전형 다군',
};

export const officialSample = {
  results: [
    { year: 2026, unit: '기계공학부', initial: 29, carry: 3, final: 32, competition: 6.75, filled: 32, score50: 909.75, score70: 909.05, percentile50: 88, percentile70: 88 },
    { year: 2026, unit: '화학공학과', initial: 21, carry: 4, final: 25, competition: 5.88, filled: 19, score50: 908.53, score70: 907.88, percentile50: 86, percentile70: 86 },
    { year: 2026, unit: '전기공학부', initial: 40, carry: 1, final: 41, competition: 5.49, filled: 41, score50: 910.61, score70: 909.74, percentile50: 88, percentile70: 88 },
  ].map(row => ({
    ...row, univ: '숭실대학교', season: '정시(다)', type: '수능(일반전형)',
    max: 1000, source: resultSource,
  })),
  schedules: [{
    year: 2027, univ: '숭실대학교', season: '정시(다)', type: '수능위주 일반전형(정원 내)', unit: '화학공학과',
    initial: 23, carry: null, final: null, correction: null, guideSource, scheduleSource,
    application: '2027-01-04 10:00 ~ 2027-01-07 18:00',
    documents: '2027-01-04 10:00 ~ 2027-01-08 17:00',
    exam: '해당 없음',
    announcement: '2027-02-05',
    additional: '충원합격자 발표 대상',
  }],
};

export function selectOfficialRows(rows, { query = '', year = '' } = {}) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return rows.filter(row => {
    const searchable = [row.univ, row.univ.replace(/대학교$/, '대'), row.season, row.type, row.unit].join(' ').toLowerCase();
    return (!year || String(row.year) === year) && terms.every(term => searchable.includes(term));
  });
}
