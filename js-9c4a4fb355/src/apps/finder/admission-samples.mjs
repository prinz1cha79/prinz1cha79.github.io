import { mountSportsTarget } from './sports-target-view.mjs';
import { esc } from '../../app/shell.js';
import { selectOfficialRows } from '../results/official-sample.mjs';

const ssuGuide = 'https://admission.ssu.ac.kr/upload/SSU%282%29_26101911225.pdf';
const ditGuide = 'https://www.dit.ac.kr/ipsi/index.php?fn=file2&idx=12&mode=fd&pCode=jungsi00';
const ditClassification = 'https://m.academyinfo.go.kr/pubinfo/pubinfo0020/list.do?schlId=0000466';

export const admissionSamples = [
  ...[
    { unit: '스포츠학부', quota: 36, practical: '필수 · 실기 70% · 체력 4종목' },
    { unit: '예술창작학부(문예창작전공)', quota: 25, practical: '필수 · 실기 70% · 작문' },
  ].map(row => ({
    ...row, year: 2027, univ: '숭실대학교', sector: '일반대학', season: '정시(다)',
    type: '실기위주 일반전형', exam: 'required', url: ssuGuide + '#page=22',
    page: '숭실대 정시 모집요강 22쪽 · 실기위주 일반전형',
    requirements: ['고교 졸업(예정) 또는 법령상 동등 이상 학력', '2027학년도 수능 응시'],
  })),
  {
    year: 2027, univ: '동의과학대학교', sector: '전문대학', season: '정시',
    type: '수능전형', unit: '물리치료과(3년제)', quota: 4, exam: 'none',
    practical: '없음 · 수능 100%', url: ditGuide + '#page=2',
    page: '동의과학대 정시 모집요강 40쪽 모집인원 · 42쪽 지원자격',
    classification: ditClassification,
    requirements: ['고교 졸업(예정) 또는 검정고시 합격', '해당 학년도 수능 응시'],
  },
];

export function conditionStatus(values) {
  if (values.includes('no')) return '미충족';
  if (!values.length || values.some(value => value !== 'yes')) return '자료 부족';
  return '충족';
}

export function filterAdmissionSamples({ query, sector, exam }) {
  return selectOfficialRows(admissionSamples, { query }).filter(row =>
    (!sector || row.sector === sector) && (!exam || row.exam === exam));
}

export function mountAdmissionSamples(container) {
  container.innerHTML = `<h2>지원 자격·실기·전문대 탐색</h2>
    <p>2027학년도 공식 모집요강에서 확인한 3개 전형·모집단위 조합입니다. 자격 점검에는 가상 조건만 선택하세요. 서류·복수지원 제한 등은 대학 원문을 확인하세요.</p>
    <div class="row"><label>자격 샘플 검색 <input data-query placeholder="대학·전형·모집단위"></label>
    <label>대학 유형 <select data-sector><option value="">전체</option><option>일반대학</option><option>전문대학</option></select></label>
    <label>실기 필수 여부 <select data-exam><option value="">전체</option><option value="required">필수</option><option value="none">없음</option></select></label></div>
    <div data-options></div>`;
  const pick = name => container.querySelector(`[data-${name}]`);
  const render = () => {
    const rows = filterAdmissionSamples({ query: pick('query').value, sector: pick('sector').value, exam: pick('exam').value });
    pick('options').innerHTML = rows.map(row => `<article class="item">
      <h3>${esc(row.univ)} · ${esc(row.unit)}</h3>
      <p>${row.year}학년도 · ${esc(row.sector)} · ${esc(row.season)} · ${esc(row.type)} · 요강상 예정 ${row.quota}명 · 최종 인원 확인 자료 없음</p>
      <p>실기 ${esc(row.practical)}</p>
      <fieldset><legend>가상 지원자 조건</legend>
        ${row.requirements.map(label => `<label>${esc(label)} <select><option value="">미확인</option><option value="yes">해당</option><option value="no">해당 없음</option></select></label>`).join(' ')}
        <p role="status">표시된 자격 조건: 자료 부족</p></fieldset>
      <p><a href="${esc(row.url)}" target="_blank" rel="noopener noreferrer">${esc(row.page)}</a>
      ${row.classification ? ` · <a href="${esc(row.classification)}" target="_blank" rel="noopener noreferrer">대학알리미 학교 유형</a>` : ''}</p>
      ${row.unit === '스포츠학부' ? '<details data-sports-target></details>' : ''}
    </article>`).join('') || '<p role="status">이 조건의 공식 샘플이 없습니다.</p>';
    const sports = container.querySelector('[data-sports-target]');
    if (sports) mountSportsTarget(sports);
  };
  pick('query').addEventListener('input', render);
  for (const name of ['sector', 'exam']) pick(name).addEventListener('change', render);
  pick('options').addEventListener('change', event => {
    const group = event.target.closest('fieldset');
    if (!group) return;
    const choices = Array.from(group.querySelectorAll('select'), field => field.value);
    group.querySelector('[role="status"]').textContent = '표시된 자격 조건: ' + conditionStatus(choices);
  });
  render();
}
