// 학생 입력 스키마(수능·내신·학생부)와 검사. 화면과 분리.
export const STORAGE_KEY = 'jeongsi_ours_v1_sample';   // 원본 프로그램(jungsi2027_*)과 다른 키 — 서로의 저장값을 읽지 않는다
export const KO_SEL = ['화법과 작문', '언어와 매체'];
export const MA_SEL = ['확률과 통계', '미적분', '기하'];
export const TAM_SUB = ['생활과윤리', '윤리와사상', '한국지리', '세계지리', '동아시아사', '세계사', '경제', '정치와법', '사회·문화', '물리학I', '화학I', '생명과학I', '지구과학I', '물리학II', '화학II', '생명과학II', '지구과학II'];
export const L2_SUB = ['독일어I', '프랑스어I', '스페인어I', '중국어I', '일본어I', '러시아어I', '아랍어I', '베트남어I', '한문I'];
// 백분위 → 등급 (4·11·23·40·60·77·89·96%)
export const pctToGrade = p => p == null ? null : [96, 89, 77, 60, 40, 23, 11, 4, 0].findIndex(c => p >= c) + 1;
const isNum = v => typeof v === 'number' && Number.isFinite(v);

function checkArea(label, o, selList, selKey, errors, optional = false) {
  if (!o) { if (!optional) errors.push(`${label} 성적이 없습니다`); return null; }
  const out = { ...o };
  if (!out[selKey] || (selList && !selList.includes(out[selKey]))) errors.push(`${label} 선택과목이 올바르지 않습니다: ${out[selKey] ?? '(빈칸)'}`);
  if (!isNum(out.s) || out.s < 0 || out.s > 200) errors.push(`${label} 표준점수가 올바르지 않습니다`);
  if (!isNum(out.p) || out.p < 0 || out.p > 100) errors.push(`${label} 백분위는 0~100 이어야 합니다`);
  if (out.gradeInferred === false && (!Number.isInteger(out.g) || out.g < 1 || out.g > 9)) errors.push(`${label} 등급은 1~9 정수여야 합니다`);
  if (out.g == null && isNum(out.p)) {
    out.g = pctToGrade(out.p);
    out.gradeInferred = true;
  }
  return out;
}
export function validateStudent(input) {
  const errors = []; const s = structuredClone(input); const su = s.suneung || {};
  if (!s.name || !String(s.name).trim()) errors.push('이름(가명)이 없습니다');
  s.suneung = su;
  su.ko = checkArea('국어', su.ko, KO_SEL, 'sel', errors);
  su.ma = checkArea('수학', su.ma, MA_SEL, 'sel', errors);
  su.t1 = checkArea('탐구1', su.t1, TAM_SUB, 'sub', errors);
  su.t2 = checkArea('탐구2', su.t2, TAM_SUB, 'sub', errors);
  for (const [k, lab] of [['en', '영어'], ['hi', '한국사']]) if (!Number.isInteger(su[k]) || su[k] < 1 || su[k] > 9) errors.push(`${lab} 등급은 1~9 정수여야 합니다`);
  if (su.l2 && su.l2.g != null && !(su.l2.g >= 1 && su.l2.g <= 9)) errors.push('제2외국어/한문 등급은 1~9');
  if (s.naesin) {
    const a = s.naesin.avgGrade;
    if (a != null && !(isNum(a) && a >= 1 && a <= 9)) errors.push('내신 평균등급은 1~9 사이 숫자여야 합니다');
    for (const x of s.naesin.subjects || []) { if (!(x.grade >= 1 && x.grade <= 9) && !(x.professional ? /^[ABCDE]$/ : /^[ABC]$/).test(x.achievement || '')) errors.push(`내신 과목 등급 오류: ${x.name} (등급 1~9, 진로선택 A·B·C, 전문교과 A~E는 ‘전문’ 표시)`); else if (x.credit != null && !(x.credit > 0)) errors.push(`내신 과목 단위수 오류: ${x.name} (단위수는 0보다 큰 숫자)`); }
  }
  return { errors, student: s };
}
// 계산 함수에 넘기는 모양(영어·한국사는 등급 숫자)
export const toCalcStudent = s => ({ ko: s.suneung.ko, ma: s.suneung.ma, en: s.suneung.en, hi: s.suneung.hi, t1: s.suneung.t1, t2: s.suneung.t2, l2: s.suneung.l2 || null });
