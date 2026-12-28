import { subjectGroup } from './susi-512.mjs';

const round = (value, digits = 2) => Math.round((value + 1e-10) * 10 ** digits) / 10 ** digits;
const sum = values => values.reduce((total, value) => total + value, 0);
const credits = rows => sum(rows.map(row => row.credit));
const weighted = (rows, point) => sum(rows.map(row => point(row) * row.credit)) / credits(rows);
const best = (rows, n) => rows.slice().sort((a, b) => a.grade - b.grade || b.credit - a.credit).slice(0, n);
const core = ['국', '수', '영'];
const academic = [...core, '사', '과'];
const ABC = value => 'ABC'.indexOf(value);
const hold = reason => ({ status: 'need-input', label: '계산 보류 — ' + reason });

export function batchGyogwa(program, input, variant) {
  const g = program.gyogwa;
  if (g.method !== 'batch-2027') return null;
  if (g.deptVariants && !variant) return hold('요강에서 모집단위의 계열을 확인할 수 없습니다.');
  const supplied = input?.subjects || [];
  if (supplied.some(x => x.professional)) return hold('전문교과의 대학별 인정 범위를 확인해 주세요.');
  if (!['mokpo', 'koreatech', 'suwon', 'paichai'].includes(g.kind) && supplied.some(x => x.term === '3-2')) {
    return hold('3학년 2학기 과목을 제외해 주세요. 이 전형은 3학년 1학기까지 반영합니다.');
  }
  const rows = supplied.map(row => ({ ...row, group: row.name === '한국사' ? '한' : subjectGroup(row.group) }));
  if (!rows.length || rows.some(x => !x.group || !Number.isFinite(x.credit) || x.credit <= 0
    || (x.achievement == null ? !Number.isInteger(x.grade) || x.grade < 1 || x.grade > 9 : !/^[ABC]$/.test(x.achievement)))) {
    return hold('과목별 석차등급 또는 진로 성취도, 이수단위 및 교과를 입력해 주세요.');
  }
  const L = rows.filter(x => x.achievement == null);
  const C = rows.filter(x => x.achievement != null);
  const points = row => g.points[row.grade - 1];
  const select = (list, groups) => list.filter(x => groups.includes(x.group));
  const topCareer = (list, n) => list.slice().sort((a, b) => ABC(a.achievement) - ABC(b.achievement) || b.credit - a.credit).slice(0, n);
  const result = (score, digits = 2) => ({ status: 'ok', score: round(score, digits), digits, max: g.max, source: program.source, note: g.note });
  const missing = hold('반영 교과의 석차등급 과목과 이수단위를 확인해 주세요.');
  const absent = input?.absent;
  if (g.attendance && (!Number.isInteger(absent) || absent < 0)) {
    return hold('요강 기준 미인정 결석일수를 입력해 주세요. 지각·조퇴·결과 환산은 해당 대학 기준을 적용합니다.');
  }

  if (g.kind === 'paichai') {
    if (rows.some(x => !/^[123]-[12]$/.test(x.term || ''))) return hold('과목별 학기와 교과를 입력해 주세요(예: 2,4,국,2-1).');
    const eligible = rows.filter(x => x.term !== '3-2' && x.credit >= 2)
      .map(x => ({ ...x, grade: x.achievement ? [4, 5, 7][ABC(x.achievement)] : x.grade }));
    const pools = [select(eligible, core), select(eligible, ['한', '사', '과', '외', '한문'])];
    const groups = pools.map(pool => {
      const ordered = pool.slice().sort((a, b) => a.grade - b.grade || Number(b.term[0]) - Number(a.term[0]) || b.credit - a.credit);
      return ordered.slice(0, 5).concat(Array.from({ length: Math.max(0, 5 - ordered.length) }, () => ({ grade: 9, credit: 1, term: '1-1' })));
    });
    const bonus = sum(groups.flat().map(x => Number(x.term[0]) === 1 ? 0 : Number(x.term[0])));
    const total = sum(groups.map(group => round(weighted(group, points), 3) * 5)) + bonus;
    if (total > 1000) return hold('학년 가산 후 1,000점을 넘는 경우 상한 적용을 확인해 주세요.');
    return result(total, 3);
  }
  if (g.kind === 'chosun') {
    const graded = select(L, [...academic, '한']);
    if (!graded.length) return missing;
    const career = topCareer(select(C, [...academic, '한']), 3);
    return result(450 + round(weighted(graded, points), 4) + round(sum(career.map(x => [10, 8, 6][ABC(x.achievement)])) / 3, 4));
  }
  if (g.kind === 'donga') {
    const pools = core.map(tag => select(L, [tag])).concat([select(L, ['사', '과', '한'])]);
    const careers = core.map(tag => select(C, [tag])).concat([select(C, ['사', '과', '한'])]);
    const bestRows = pools.map((list, i) => best(list.concat(topCareer(careers[i], 1).map(x => ({ ...x, grade: 1 + 2 * ABC(x.achievement) }))), 3));
    if (bestRows.some(list => list.length < 3)) return hold('반영 교과별 3과목 미만에 적용하는 대체 규칙은 확인이 필요합니다.');
    return result(880 + sum(bestRows.flat().map(points)));
  }
  if (g.kind === 'daegu') {
    const eligible = [...academic, '한'];
    const career = topCareer(select(C, eligible), 3).map(x => ({ ...x, grade: 1 + ABC(x.achievement) }));
    const selected = best(select(L, eligible).concat(career), 12);
    if (selected.length < 12) return hold('반영 가능 과목이 12개 미만입니다. 부족 과목 및 예체능 계열 기준을 확인해 주세요.');
    const band = [0, 2, 5, 9, 14, 20, Infinity].findIndex(limit => absent <= limit);
    return result(round(weighted(selected, points) * 9, 5) + 100 - 10 * band);
  }
  if (g.kind === 'mokpo') {
    const other = [['사'], ['과']];
    if (core.some(group => !L.some(x => x.group === group)) || !select(L, ['사', '과']).length) return missing;
    const grade = Math.min(...other.filter(gs => select(L, gs).length).map(gs => weighted(select(L, [...core, ...gs]), x => x.grade)));
    const standard = round(809 + (9 - round(grade)) * 91 / 8);
    const attendance = round(90.4 + (1 - Math.min(absent, 21) / 21) * 9.6);
    const career = sum(topCareer(select(C, academic), 3).map(x => 5 - ABC(x.achievement))) / 3;
    return result(standard + attendance + career);
  }
  if (g.kind === 'sch') {
    const graded = select(L, [...academic, '한']);
    const groups = core.concat(['과']).map(tag => select(graded, [tag])).concat([select(graded, ['사', '한'])]);
    if (credits(graded) < 36 || groups.some(list => credits(list) < 5)) return hold('반영 석차등급은 5교과 각각 5학점 이상, 합계 36학점 이상이어야 합니다.');
    const standard = weighted(graded, points);
    const career = select(C, academic);
    const average = career.length ? weighted(career, x => [100, 96, 92][ABC(x.achievement)]) : standard;
    const bonus = average >= (career.length ? 98 : 96) ? 1 : average >= (career.length ? 94 : 89) ? 0.5 : 0;
    return result(Math.max(800, standard * 10 + bonus - 1), 3);
  }
  if (g.kind === 'koreatech') {
    const graded = select(L, [...core, variant]);
    if (!graded.length) return missing;
    const standard = round(weighted(graded, points));
    const career = topCareer(C.filter(x => !['체육', '예술'].includes(x.group)), 3);
    if (career.some(x => x.group === '기')) return hold('진로선택의 기타 과목은 체육·예술 여부를 구분해 주세요.');
    const bonus = round(standard * sum(career.map(x => 3 - ABC(x.achievement))) / 300);
    return result(standard + bonus);
  }
  if (g.kind === 'kmu') {
    const options = core.map(tag => select(L, [tag])).concat([select(L, variant === '사' ? ['사', '한'] : ['과'])]).filter(list => list.length);
    if (!options.length) return missing;
    const ranked = options.map(list => ({ list, avg: weighted(list, points) })).sort((a, b) => b.avg - a.avg);
    if (ranked.length > 3 && ranked[2].avg === ranked[3].avg && credits(ranked[2].list) !== credits(ranked[3].list)) {
      return hold('상위 3교과 경계에서 동점 교과의 단위수가 달라 환산 결과를 확정할 수 없습니다.');
    }
    const career = topCareer(select(C, academic), 3).map(x => ({ ...x, grade: 1 + ABC(x.achievement), credit: Math.min(x.credit, 3) }));
    return result(weighted(ranked.slice(0, 3).flatMap(x => x.list).concat(career), points) + Math.max(0, 20 - absent));
  }
  if (g.kind === 'suwon') {
    if (L.some(x => !/^[123]-[12]$/.test(x.term || ''))) return hold('각 석차등급 과목에 학기를 입력해 주세요(예: 2,4,국,2-1).');
    const eligible = select(L.filter(x => x.term !== '3-2'), [...core, variant]);
    if (new Set(eligible.map(x => x.term)).size < 3) return hold('반영 교과 성적을 산출할 수 있는 학기가 3개 이상이어야 합니다.');
    const scores = [...core, variant].map(group => {
      const pool = best(select(eligible, [group]), 5);
      return pool.length ? weighted(pool, points) : 0;
    }).sort((a, b) => b - a);
    return result(sum(scores.map((score, i) => score * [3, 3, 2.5, 1.5][i])));
  }
  return hold('선택 전형의 적용 산식을 확인해 주세요.');
}
