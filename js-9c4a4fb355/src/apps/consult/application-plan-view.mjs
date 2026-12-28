import { esc } from '../../app/shell.js';
import { admissionRules2027, schoolGuides, classifyCandidate, checkApplicationPlan } from './application-plan.mjs';

export function mountApplicationPlan(box, interests, units) {
  const rows = interests.filter(row => row.season !== '수시').map(row => ({
    ...row, ...classifyCandidate(row, units),
    label: [row.univ, row.dept, row.type].filter(Boolean).join(' · '),
  }));
  box.innerHTML = `<h2>2027학년도 정시 지원 점검</h2>
    <p>이번 점검에 포함할 지원만 선택하세요. 선택과 수시 결과 입력은 화면에서만 사용합니다.</p>
    <fieldset><legend>정시 지원으로 명시</legend>
    ${rows.map((row, index) => `<p><label><input type="checkbox" data-plan-index="${index}"> ${esc(row.label)} (${esc(row.group || '군 미확인')})</label></p>`).join('') || '<p>관심 대학을 담으면 선택할 수 있습니다.</p>'}
    </fieldset>
    <label>2027학년도 수시 결과 <select data-result><option value="">미확인</option><option value="none">최초·충원 합격 없음 확인</option>
    <option value="initial">최초 합격</option><option value="additional">충원 합격</option>
    <option value="initial-waived">최초 합격 후 등록 포기</option><option value="additional-waived">충원 합격 후 등록 포기</option></select></label>
    <label>수시 합격 학교·전형의 확인된 유형 <select data-kind><option value="">미확인</option><option value="regular">일반대학 일반 적용 전형</option><option value="education">교육대학 일반 적용 전형</option>
    <option value="industrial">산업대학 일반 적용 전형</option><option value="junior">전문대학 일반 적용 전형</option>
    <option value="special">특별법 대학</option></select></label>
    <p class="muted">학교·전형 유형은 해당 대학 공식 요강에서 확인한 때만 선택하세요. 수시 자율모집 예외 전형이나 분류가 불명확하면 미확인으로 두세요.</p>
    <div data-findings role="status"></div>
    <p class="evi"><a href="${admissionRules2027}" target="_blank" rel="noopener noreferrer">대교협 2027학년도 기본사항 2026-07-31 개정본 · 본문 41~44쪽</a>
    ${Object.entries(schoolGuides).map(([name, url]) => ` · <a href="${url}" target="_blank" rel="noopener noreferrer">${esc(name)} 입학처 안내</a>`).join('')}</p>`;
  const result = box.querySelector('[data-result]');
  const kind = box.querySelector('[data-kind]');
  const output = box.querySelector('[data-findings]');
  const draw = () => {
    const chosen = Array.from(box.querySelectorAll('[data-plan-index]:checked'), field => rows[Number(field.dataset.planIndex)]);
    const findings = checkApplicationPlan(chosen, { year: '2027', result: result.value, kind: kind.value });
    output.innerHTML = findings.map(item => `<p>${esc(item.message)}</p>`).join('');
  };
  box.addEventListener('change', draw);
  draw();
}
