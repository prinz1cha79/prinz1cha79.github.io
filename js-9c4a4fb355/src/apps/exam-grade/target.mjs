import { CUM, examPredict, parseExamText } from '../../engine/predict.mjs';

export function predictTarget(text, scheme, target) {
  const parsed = parseExamText(text);
  const errors = [...parsed.errors];
  const rows = parsed.rows.filter(row => {
    const values = [row.raw, row.avg, row.sd, ...(row.cuts ?? [])];
    if (!Number.isSafeInteger(row.rank) || !Number.isSafeInteger(row.n) ||
        values.some(value => value != null && (!Number.isFinite(value) || value < 0))) {
      errors.push(`${row.subject}: 석차와 응시인원은 정수, 점수와 등급컷은 0 이상의 유한한 숫자여야 합니다.`);
      return false;
    }
    return true;
  });
  const prediction = examPredict(rows, scheme);
  const validTarget = Number.isInteger(target) && target >= 1 && target <= CUM[scheme].length;
  const bySubject = rows.filter(row => row.subject && row.n >= 1 && row.rank >= 1 && row.rank <= row.n);
  return {
    ...prediction,
    errors: errors.concat(prediction.errors, validTarget ? [] : ['등급제에 맞는 목표 등급을 선택하세요.']),
    rows: prediction.rows.map((row, index) => {
      const cut = validTarget ? bySubject[index].cuts?.[target - 1] : null;
      const met = validTarget && row.grade <= target;
      const points = met ? 0 : cut == null || row.raw == null ? null : Math.max(0, cut - row.raw);
      return { ...row, targetCut: cut ?? null, targetMet: met, targetPoints: points };
    }),
  };
}
