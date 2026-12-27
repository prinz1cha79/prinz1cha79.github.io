// 지원 가능성 참고 표시. 합격 판단이 아니라 '작년 컷 환산점 대비 이 학생 환산점의 차이'만 말한다.
export const DEFAULT_VERDICT = { thresholdsPct: [1, 0, -1], note: '참고용. 대학 발표 컷(공식 출처)이 있을 때만 사용. 합격 판단이 아닙니다.' };
export function verdictOf(conv, cut, full, opt = DEFAULT_VERDICT) {
  if (conv == null || cut == null || !full) return { label: '자료 없음', diffPct: null };
  const d = (conv - cut) / full * 100, [a, b, c] = opt.thresholdsPct;
  return { label: d >= a ? '안정' : d >= b ? '적정' : d >= c ? '소신' : '상향', diffPct: Math.round(d * 100) / 100 };
}
