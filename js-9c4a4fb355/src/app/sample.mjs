import { TEMPLATE_COLUMNS } from '../engine/io.mjs';
// 가상 학급(지어낸 값). 화면 없이 시험에서도 쓴다.
export function sampleClassText(n = 30) {   // 가상 학급(지어낸 값)
  const row = i => ['99', i, '가상학생' + i, i % 2 ? '언어와 매체' : '화법과 작문', 110 + i, 60 + i, '', i % 2 ? '미적분' : '확률과 통계', 112 + i, 62 + i, '', 1 + (i % 4), 1 + (i % 3), i % 2 ? '물리학I' : '사회·문화', 55 + (i % 10), 70 + (i / 2 | 0), '', i % 2 ? '화학I' : '생활과윤리', 54 + (i % 10), 68 + (i % 20), '', '', '', 2 + (i % 5) * 0.5, ''];
  return [TEMPLATE_COLUMNS.join('\t'), ...Array.from({ length: n }, (_, k) => row(k + 1).join('\t'))].join('\n');
}
