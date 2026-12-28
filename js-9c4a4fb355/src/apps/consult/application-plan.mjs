export const admissionRules2027 = 'https://www.kcue.or.kr/news/sub02/sub01.php?at=view&idx=2764313&pagenumber=3';
export const schoolGuides = {
  '숭실대': 'https://admission.ssu.ac.kr/upload/SSU%281%29_261012135010.pdf#page=12',
  '경북대': 'https://ipsi1.knu.ac.kr/upload_data/mojib/20261123182708_50.pdf#page=11',
  '동의과학대': 'https://www.dit.ac.kr/ipsi/index.php?fn=file2&idx=12&mode=fd&pCode=jungsi00#page=18',
  KAIST: 'https://admission.kaist.ac.kr/undergraduate/?p=1890',
};
const ssuWorkingDepartments = new Set(['금융경제학과', '국제무역학과', '디지털미디어학과']);
const groupNames = new Set(['가', '나', '다']);
const systems = new Set(['regular', 'education', 'industrial', 'junior']);
const acceptance = new Set(['initial', 'additional', 'initial-waived', 'additional-waived']);
const canonical = name => ({ '숭실대학교': '숭실대', '경북대학교': '경북대', '동의과학대학교': '동의과학대', '한국과학기술원': 'KAIST' }[name] ?? name);

export function classifyCandidate(row, units) {
  const name = canonical(row.univ);
  const group = String(row.group ?? '').replace(/군$/, '');
  const matched = units.some(unit =>
    canonical(unit.univ) === name && unit.type === row.type && unit.dept === row.dept &&
    unit.group === row.group && /2027/.test(unit.source?.version ?? '') && unit.source?.kind === 'official');
  if (row.season === '수시' || /이월\s*시/.test(row.dept ?? '')) return { name, group, kind: 'unknown' };
  if (name === '숭실대' && row.type === '특성화고등을졸업한재직자전형' &&
      ssuWorkingDepartments.has(row.dept) && (row.group === '군외' || row.group === '')) {
    return { name, group, kind: 'autonomous' };
  }
  if (name === '동의과학대' && row.dept === '물리치료과(3년제)' && row.type === '수능전형' && (row.group === '군외' || row.group === '')) {
    return { name, group, kind: 'junior' };
  }
  if (matched && name === 'KAIST') return { name, group, kind: 'special' };
  if (matched && ['숭실대', '경북대', '경북대(상주)'].includes(name) && groupNames.has(group)) {
    return { name: name === '경북대(상주)' ? '경북대' : name, group, kind: 'regular' };
  }
  return { name, group, kind: 'unknown' };
}

export function checkApplicationPlan(rows, previous) {
  const findings = [];
  if (!rows.length) return [{ type: 'empty', message: '점검할 정시 지원을 선택하세요.' }];
  for (const row of rows) {
    const name = row.label ?? row.name;
    if (row.kind === 'unknown') {
      findings.push({ type: 'unknown', message: `${name}: 2027학년도 모집군·학교 유형 또는 전형 근거가 부족합니다.` });
      continue;
    }
    if (row.kind === 'autonomous') {
      findings.push({ type: 'exception', message: `${name}: 요강에서 확인한 자율모집 전형입니다. 모집시기 간 제한 예외를 적용하며 전형 자체 요건은 별도 확인하세요.` });
      continue;
    }
    if (row.kind === 'special') {
      const comparable = systems.has(previous?.kind) || rows.some(other => systems.has(other.kind));
      findings.push({ type: comparable ? 'exception' : 'review', message: `${name}: 특별법 대학과 일반 대학 체계 간 복수지원 예외가 있습니다. 특별법 학교 자체·학교 간 제한은 별도 요강을 확인하세요.` });
      continue;
    }
    if (row.kind === 'industrial' || row.kind === 'junior') {
      findings.push({ type: 'exception', message: `${name}: 산업대학·전문대학은 가·나·다군 제한에서 제외됩니다. 학교별 정시 복수지원 요건을 확인하세요.` });
    }
    if (systems.has(row.kind) && (previous?.result !== 'none' || previous?.year !== '2027')) {
      if (previous?.year !== '2027' || !acceptance.has(previous?.result) || (!systems.has(previous?.kind) && previous?.kind !== 'special')) {
        findings.push({ type: 'unknown', message: `${name}: 해당 학년도 수시 결과와 합격 학교 유형·전형의 근거를 확인하세요.` });
      } else if (systems.has(previous.kind)) {
        findings.push({ type: 'restricted', message: `${name}: 2027학년도 수시 최초·충원 합격에 따른 정시 지원 제한 대상입니다. 등록 포기 여부와 관계없이 적용됩니다.` });
      } else {
        findings.push({ type: 'exception', message: `${name}: 확인된 수시 특별법 대학과 일반 대학 체계 간 복수지원 예외입니다.` });
      }
    }
  }
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i];
    if (a.kind !== 'regular' || !groupNames.has(a.group)) continue;
    for (const b of rows.slice(i + 1)) {
      if (b.kind !== 'regular' || a.group !== b.group) continue;
      const label = `${a.group}군 · ${a.label ?? a.name} / ${b.label ?? b.name}`;
      if (a.name !== b.name || (a.dept && a.dept === b.dept && canonical(a.univ) === canonical(b.univ))) {
        findings.push({ type: 'conflict', message: `${label}: 동일 모집군 지원 충돌입니다.` });
      } else {
        findings.push({ type: 'review', message: `${label}: 같은 대학의 서로 다른 모집단위입니다. 대학별 복수지원 요강을 별도 확인하세요.` });
      }
    }
  }
  return findings.length ? findings : [{ type: 'clear', message: '선택한 2027 지원에서 이 화면이 점검하는 충돌은 발견되지 않았습니다.' }];
}
