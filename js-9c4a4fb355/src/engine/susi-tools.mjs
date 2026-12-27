// 수시·정시 위성앱 보조 계산(화면과 분리, 로컬 LLM 도구로도 호출). 가상(샘플) 학생만. 합격 판단이 아니다.
import { evaluateChoi } from './susi.mjs'; import { toCalcStudent } from './student.mjs';
// 수시 지원 목록 글: 한 줄에 "대학,전형,모집단위[,종류]" (쉼표·탭)
export function parseApplications(text) {
  const apps = [], errors = [];
  String(text || '').split(/\r?\n/).forEach((l, i) => { if (!l.trim()) return; const c = l.split(/[,\t]/).map(x => x.trim()); if (c.length < 3 || !c[0] || !c[1] || !c[2]) { errors.push(`${i + 1}번째 줄: 대학,전형,모집단위 세 칸이 필요합니다`); return; } apps.push({ univ: c[0], type: c[1], dept: c[2], kind: c[3] || '' }); });
  return { apps, errors };
}
// 학생 → 대학: 요강으로 확인한 모든 수시 전형에서 이 학생의 수능최저 충족 여부
export function choiForStudent(student, rules, { dept = '', college = '', univ = '' } = {}) {
  const cs = toCalcStudent(student), rows = [];
  for (const p of (rules && rules.programs) || []) {
    if (univ && !p.univ.includes(univ)) continue;
    const r = evaluateChoi(p, cs, dept, college);
    rows.push({ id: p.id, univ: p.univ, type: p.type, status: r.status === 'unsupported' || r.status === 'need-input' ? r.status : r.ok === false ? 'fail' : r.ok === true ? 'ok' : r.status, label: r.label || '', source: p.source });
  }
  return { count: rows.length, ok: rows.filter(r => r.status === 'ok').length, rows, note: '요강으로 수능최저를 확인한 전형만 계산합니다(모집단위별 예외는 학과·단과대 입력으로 확인). 합격 판단이 아닙니다.' };
}
// 중간고사 등급 예측: 원점수·과목 평균·표준편차 → Z → 정규분포 가정 석차백분율 → 등급(4·11·23·40·60·77·89·96%). 추정치이며 실제 석차등급과 다를 수 있다.
const phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
export function predictGrade(score, mean, sd) {
  if (![score, mean, sd].every(Number.isFinite) || sd <= 0) return { error: '원점수·평균·표준편차(0보다 큼)가 필요합니다' };
  const z = (score - mean) / sd, topPct = (1 - phi(z)) * 100, cuts = [4, 11, 23, 40, 60, 77, 89, 96], i = cuts.findIndex(c => topPct <= c);
  return { z, topPct, grade: i < 0 ? 9 : i + 1, note: '정규분포 가정 추정치입니다. 실제 석차등급은 학교 석차로 정해집니다.' };
}
// 정시 반영영역비율: 공개 모집단위의 국·수·영·탐 반영 비율(%)을 대학별로 모아 본다.
export function ratioTable(units, { univ = '', group = '' } = {}) {
  const rows = units.filter(u => u.scoring && u.scoring.ratio && (!univ || u.univ.includes(univ)) && (!group || u.group === group)).map(u => { const r = u.scoring.ratio; return { id: u.id, univ: u.univ, group: u.group, type: u.type, dept: u.dept, ko: r.ko ?? null, ma: r.ma ?? r.maA ?? null, en: r.en ?? null, ta: r.ta ?? null, hi: r.hi ?? null, total: u.scoring.total ?? null, source: u.source }; });
  return { count: rows.length, rows, note: '요강으로 확인한 공개 모집단위의 반영 비율입니다(자료에 없는 대학은 나오지 않음).' };
}
