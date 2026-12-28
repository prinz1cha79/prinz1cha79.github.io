const resultSource = {
  url: 'https://www.adiga.kr/ucp/cls/uni/classUnivAdmssPopup.do?pagination.currentPage=8&ruCd=X&searchSyr=2026&slcnTypeCd=05&unvCd=0000143',
  location: '대입정보포털 어디가 · 숭실대학교 2026학년도 입시결과 · 정시(다) 일반전형 행',
};
const guideSource = {
  url: 'https://admission.ssu.ac.kr/upload/SSU%281%29_261012135010.pdf#page=11',
  location: '숭실대 2027학년도 정시모집요강 11쪽 · 모집단위별 모집인원 · 다군 일반(정원 내)',
};
const scheduleSource = {
  url: 'https://admission.ssu.ac.kr/upload/SSU%281%29_261012135010.pdf#page=12',
  location: '숭실대 2027학년도 정시모집요강 12쪽 · 원서접수 및 전형일정 · 수능위주 일반전형 다군',
};

const knuNotice = 'https://ipsi1.knu.ac.kr/notice/view.php?r=FxlcTxxJVkBHAHIcEBQAEDx3OjkmKmRWDyIACkhVWA';
const knuWorkbook = 'https://ipsi1.knu.ac.kr/_common/new_download_file.php?file_no=';
const knuGuide = 'https://ipsi1.knu.ac.kr/upload_data/mojib/20261123182708_50.pdf';

const knuEconomics = {
  univ: '경북대학교', season: '정시(나)', type: '일반학생전형', unit: '경제통상학부',
};
const knuResult = {
  ...knuEconomics, year: 2026,
  university: {
    final: 28, applied: 132, competition: 4.7, registered: 29, filled: 10, lastOffer: 12,
    score70: 667.09, max: 1000, sum70: 245, mean70: 81.67,
    source: { url: knuWorkbook + '5161&menu=boardfile', location: '경북대 갱신 입결 · 11.정시(일반학생) 시트 33행' },
    correction: { url: knuWorkbook + '5163&menu=boardfile', location: '2026-11-25 정정표 · Sheet1 4·5행 헤더, 11행 경제통상학부' },
    notice: { url: knuNotice, location: '경북대 입학처 2026 입결 공지 · 수정사항' },
    previous: { recruitment: 29, competition: 4.6, lastOffer: 11 },
  },
  portal: {
    initial: 27, final: 29, applied: 128, competition: 4.7, registered: 28, filled: 15, lastOffer: 22,
    score70: 659.12, max: 1000, sum70: 240,
    source: {
      url: 'https://www.adiga.kr/ucp/uvt/uni/univDetailSelection.do?menuId=PCUVTINF2000&searchSyr=2026&unvCd=0000005',
      location: '대입정보포털 어디가 · 2026 전형평가기준 및 결과공개 · 정시모집 경제통상학부 행',
    },
  },
};
export const officialSample = {
  results: [...[
    { year: 2026, unit: '기계공학부', initial: 29, carry: 3, final: 32, competition: 6.75, filled: 32, score50: 909.75, score70: 909.05, percentile50: 88, percentile70: 88 },
    { year: 2026, unit: '화학공학과', initial: 21, carry: 4, final: 25, competition: 5.88, filled: 19, score50: 908.53, score70: 907.88, percentile50: 86, percentile70: 86 },
    { year: 2026, unit: '전기공학부', initial: 40, carry: 1, final: 41, competition: 5.49, filled: 41, score50: 910.61, score70: 909.74, percentile50: 88, percentile70: 88 },
  ].map(row => ({
    ...row, univ: '숭실대학교', season: '정시(다)', type: '수능(일반전형)',
    max: 1000, source: resultSource,
  })), knuResult],
  schedules: [{
    year: 2027, univ: '숭실대학교', season: '정시(다)', type: '수능위주 일반전형(정원 내)', unit: '화학공학과',
    initial: 23, carry: null, final: null, correction: null, guideSource, scheduleSource,
    application: '2027-01-04 10:00 ~ 2027-01-07 18:00',
    documents: '2027-01-04 10:00 ~ 2027-01-08 17:00',
    exam: '해당 없음',
    announcement: '2027-02-05',
    additional: '충원합격자 발표 대상',
  }, {
    ...knuEconomics, year: 2027, initial: 27, carry: null, final: null,
    guideSource: { url: knuGuide + '#page=11', location: '경북대 2027 정시요강 11쪽 · 나군 일반 모집인원' },
    scheduleSource: { url: knuGuide + '#page=10', location: '경북대 2027 정시요강 10쪽 · 가·나군 일정' },
    correction: {
      url: knuGuide + '#page=64', location: '경북대 2027 정시요강 64쪽 · 2026-11-23 2차 정정',
      detail: '가·나군 원서접수 마감이 2027-01-06 18:00에서 2027-01-07 18:00으로 연장',
    },
    application: '2027-01-04 09:00 ~ 2027-01-07 18:00',
    documents: '2027-01-04 09:00 ~ 2027-01-07 18:00',
    exam: '해당 없음',
    announcement: '2027-02-05 16:00',
    additional: '2027-02-15 09:00부터 차수별 발표',
  }],
};

export function selectOfficialRows(rows, { query = '', year = '' } = {}) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return rows.filter(row => {
    const searchable = [row.univ, row.univ.replace(/대학교$/, '대'), row.season, row.type, row.unit].join(' ').toLowerCase();
    return (!year || String(row.year) === year) && terms.every(term => searchable.includes(term));
  });
}
