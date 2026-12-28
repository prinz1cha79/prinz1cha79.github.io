import { sportsEvents, sportsPoints, sportsTarget } from './sports-target.mjs';

const guide = 'https://admission.ssu.ac.kr/upload/SSU%281%29_261012135010.pdf';
export function mountSportsTarget(box) {
  box.innerHTML = `<summary>숭실대 스포츠학부 · 남은 실기 한 종목 계산</summary>
  <p>2027학년도 정시 다군 실기위주 일반전형. 가상 목표와 점수만 넣으세요. 실기 700점과 수능 300점, 감점을 합산합니다. 표시값은 입력한 총점에 필요한 배점이며, 실제 합격 여부를 예측하지 않습니다.</p>
  <p><a href="${guide}#page=22">자격·과락·결시 22~23쪽</a> · <a href="${guide}#page=25">종목 실시요령 25~28쪽</a> · <a href="${guide}#page=29">남자 배점표 29쪽</a> · <a href="${guide}#page=30">여자 배점표 30쪽</a> · <a href="${guide}#page=45">수능 환산·감점 45~47쪽</a></p>
  <label>적용 평가기준표 <select name="table"><option value="">선택</option><option value="male">남자표(29쪽)</option><option value="female">여자표(30쪽)</option></select></label>
  <label>남은 실기 종목 <select name="remaining"><option value="">선택</option>${sportsEvents.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
  <label>2027학년도 감점 반영 비실기 점수 확인 <select name="year"><option value="">미확인</option><option value="2027">2027학년도 확인</option></select></label>
  <label>가상 목표 총점 <input name="target" type="number" min="0" max="1000" step="any"></label>
  <label>감점 반영 비실기 점수 <input name="nonPractical" type="number" min="-9" max="300" step="any"></label>
  <label>가상 자격과 부적격 여부 확인 <select name="eligibility"><option value="">미확인</option><option value="yes">자격 확인·부적격 사유 없음</option><option value="no">요강상 부적격</option></select></label>
  <label>가상 실기 응시 상태 <select name="attendance"><option value="">미확인</option><option value="normal">정상 응시 가정</option><option value="absent">결시</option><option value="left">중도퇴실</option><option value="zero">실기 총점 0점</option></select></label>
  <div data-fixed></div><p data-output role="status"></p>`;

  const field = name => box.querySelector(`[name="${name}"]`);
  const fixedBox = box.querySelector('[data-fixed]');
  const output = box.querySelector('[data-output]');
  const draw = () => {
    const inputs = Object.fromEntries(['table', 'remaining', 'year', 'target', 'nonPractical', 'eligibility', 'attendance'].map(name => [name, field(name).value]));
    inputs.fixed = Object.fromEntries(Array.from(fixedBox.querySelectorAll('select'), input => [input.name, input.value]));
    const result = sportsTarget(inputs);
    const messages = {
      blocked: '요강상 부적격·결시·중도퇴실 또는 실기 총점 0점은 점수 계산 대상에서 제외됩니다.',
      unconfirmed: '자료 부족 · 자격, 응시 상태, 2027학년도 비실기 점수 확인이 필요합니다.',
      'no-table': '자료 부족 · 공식 평가기준표와 남은 종목을 선택하세요.',
      missing: '자료 부족 · 목표·비실기 점수와 확정 세 종목 배점을 입력하세요.',
      invalid: '입력 범위를 확인하세요.',
      impossible: `도달 불가 · 산술 하한 ${result.required}점이 종목 만점 175점을 초과합니다.`,
      ok: `산술 하한 ${result.required}점 → 공식 배점 ${result.point}점 · ${result.event} ${result.range} (${result.unit}). ${result.required <= 0 ? '산술 목표는 이미 넘겼거나 같아도 남은 종목의 유효 기록이 필요합니다.' : ''}`,
    };
    output.textContent = messages[result.status];
  };
  const buildFixed = () => {
    const remaining = field('remaining').value;
    fixedBox.innerHTML = remaining ? sportsEvents.filter(([id]) => id !== remaining).map(([id, label]) =>
      `<label>${label} 확정 배점 <select name="${id}"><option value="">미확인</option><option value="0">0점 (종목 실격)</option>${sportsPoints.map(p => `<option value="${p}">${p}점</option>`).join('')}</select></label>`).join(' ') : '';
    draw();
  };
  field('remaining').addEventListener('change', buildFixed);
  field('table').addEventListener('change', buildFixed);
  box.addEventListener('input', draw);
  box.addEventListener('change', draw);
  buildFixed();
}
