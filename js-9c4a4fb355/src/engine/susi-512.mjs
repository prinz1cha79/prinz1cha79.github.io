// 2027 수시 교과 산식(항목 512). 대학 입학처 모집요강 식 그대로이며, 요강에 없는 경우는 점수를 내지 않고 사유를 돌려준다.
const r = (x, d) => Math.round(x * 10 ** d + 1e-7) / 10 ** d;
const cut = (x, d) => Math.floor(x * 10 ** d + 1e-7) / 10 ** d;
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const wavg = (a, f) => sum(a, x => f(x) * x.credit) / sum(a, x => x.credit);
const hold = label => ({ status: 'need-input', label });

// 교과 이름 → 국·영·수·사·과·한(한국사)·기(그 밖). 표시가 없으면 ''.
export function subjectGroup(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  if (/^(외|제2외국어)$/.test(t)) return '외';
  if (t === '한문') return t;
  if (/^(한|한국사)$/.test(t)) return '한';
  if (/^국(어)?($|\()/.test(t)) return '국';
  if (/^영(어)?($|\()/.test(t)) return '영';
  if (/^수(학)?($|\()/.test(t)) return '수';
  if (/^(사|사회|역사|도덕)($|\()/.test(t)) return '사';
  if (/^과(학)?($|\()/.test(t)) return '과';
  if (['체육', '예술', '기타교과'].includes(t)) return t;
  return '기';
}
const COMMON = ['국어', '수학', '영어', '한국사', '통합사회', '통합과학', '과학탐구실험'];
function rows(naesin) {
  return ((naesin && naesin.subjects) || []).filter(x => x.credit > 0).map(x => {
    let g = subjectGroup(x.group);
    if (g === '사' && x.name === '한국사') g = '한';
    const named = x.name && !/^과목\d+$/.test(x.name);
    return { ...x, g, common: x.common != null ? x.common : named ? COMMON.includes(x.name) : undefined };
  });
}
const band = c => { const t = [96.1, 89.1, 77.1, 60.1, 40.1, 23.1, 11.1, 4.1]; const i = t.findIndex(v => c >= v - 1e-9); return i < 0 ? 9 : i + 1; };
const NEED_TAG = '줄 끝에 교과(국·영·수·사·과·한, 그 밖은 기)를 붙여 주세요. 예: 2,4,국';

// 상위 n개를 고를 때 동점 과목의 단위수에 따라 결과가 달라지는지 본다(요강에 동점 규정이 없으면 보류).
function topTie(list, n, key, score) {
  const pick = dir => list.slice().sort((a, b) => key(b) - key(a) || dir * (b.credit - a.credit)).slice(0, n);
  const big = score(pick(1)), small = score(pick(-1));
  return { value: big, ambiguous: Math.abs(big - small) > 1e-9 };
}

export function extra512(program, naesin, variant) {
  const g = program.gyogwa;
  if (g.method !== 'u512') return null;
  if (variant && (naesin?.subjects || []).some(x => !Number.isFinite(x.credit) || x.credit <= 0
    || (!/^[ABC]$/.test(x.achievement || '') && (!Number.isInteger(x.grade) || x.grade < 1 || x.grade > 9)))) {
    return hold('계산 보류 — 반영 교과의 모든 과목에 유효한 석차등급 또는 성취도와 이수단위를 입력해 주세요.');
  }
  const all = rows(naesin);
  const inc = x => !g.include || !x.g || g.include.includes(x.g);
  const L = all.filter(x => x.grade >= 1 && x.grade <= 9 && inc(x));
  const C = all.filter(x => /^[ABC]$/.test(x.achievement || '') && inc(x));
  const ok = (score, extra = '') => ({ status: 'ok', score, digits: Math.abs(score * 100 - Math.round(score * 100)) > 1e-6 ? 3 : 2, max: g.max, source: program.source, note: (extra ? extra + ' ' : '') + g.note });
  const needL = () => hold('과목별 등급·단위수 입력이 필요합니다(진로선택은 성취도 A·B·C)');
  const tagged = list => list.every(x => x.g);
  const P = x => g.points[x.grade], CP = x => g.careerPoints[x.achievement];
  if (variant === 'dju-all') {
    const graded = all.filter(x => Number.isInteger(x.grade) && x.grade >= 1 && x.grade <= 9);
    if (graded.some(x => !x.g || x.g === '기')) return hold('계산 보류 — 한의예과는 석차등급 전 과목을 입력하고 줄 끝에 체육·예술·기타교과를 구분해 주세요.');
    const selected = graded.filter(x => x.credit >= 1 && x.g !== '체육' && x.g !== '예술');
    if (!selected.length) return needL();
    return { ...ok(r(900 - (r(wavg(selected, x => x.grade), 2) - 1) * 10, 2)), note: '한의예과 교과중점: 체육·예술 제외, 1학점 이상 석차등급 전 과목. 출결과 학교폭력 감점은 별도입니다.' };
  }
  if (!L.length) return needL();

  if (['baek-top', 'hansung', 'eulji-all', 'anyang-top'].includes(g.kind)) {
    if (L.some(x => !Number.isInteger(x.grade))) return hold('계산 보류 — 석차등급은 1~9 정수로 입력해 주세요.');
    if (!tagged(L) || (g.kind === 'hansung' && !tagged(C))) return hold(NEED_TAG);
    const groups = ['국', '수', '영', '사', '과', '한'];
    const eligible = grades => L.filter(x => grades.includes(x.g));
    const ratioOK = x => Array.isArray(x.ratio) && x.ratio.length === 3
      && x.ratio.every(v => Number.isFinite(v) && v >= 0 && v <= 100) && Math.abs(sum(x.ratio, v => v) - 100) <= 0.5;

    if (g.kind === 'baek-top') {
      const pool = eligible(groups);
      const pad = Array.from({ length: Math.max(0, 15 - pool.length) }, () => ({ grade: 9, credit: 10 }));
      const main = topTie(pool.concat(pad), 15, x => -x.grade, xs => wavg(xs, x => x.grade));
      if (main.ambiguous) return hold('계산 보류 — 15과목 경계에서 같은 등급의 이수단위에 따라 점수가 달라집니다.');
      const careerPool = C.filter(x => !x.professional);
      if (careerPool.some(x => x.ratio && !ratioOK(x))) return hold('계산 보류 — 진로선택 성취도별 학생비율을 확인해 주세요.');
      const career = careerPool.filter(ratioOK).map(x => {
        const i = 'ABC'.indexOf(x.achievement);
        return [1, 2, 4][i] + sum(x.ratio.slice(0, i + 1), v => v) / 50;
      }).sort((a, b) => a - b).slice(0, 3);
      while (career.length < 3) career.push(6);
      const avg = cut(sum(career, v => v) / 3, 2);
      const points = [90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40][Math.min(10, Math.floor((avg - 1) * 2 + 1e-8))];
      const score = r(540 + (10 - main.value) * 30 + points, 2);
      const absent = naesin?.absent;
      if (!Number.isInteger(absent) || absent < 0) return ok(score, '전형총점 보류 — 미인정 결석일수가 필요합니다.');
      const attendance = [100, 85, 70, 55, 40][[0, 3, 8, 15, Infinity].findIndex(v => absent <= v)];
      return { ...ok(r(score + attendance, 2), `교과 ${score}점, 출결 ${attendance}점.`), max: 1000, scoreLabel: '학생부 반영 점수(교과·출결)' };
    }

    if (g.kind === 'hansung') {
      const group = x => x.g === '한' ? '사' : x.g;
      if (all.some(x => x.professional && !x.g)) return hold(NEED_TAG);
      if (g.top && !variant) return hold('계산 보류 — 교과우수 모집단위명을 입력해 주세요.');
      let fourth = variant;
      if (variant === '사회·과학') {
        const credits = k => sum(all.filter(x => group(x) === k), x => x.credit);
        if (credits('사') === credits('과')) return hold('계산 보류 — 사회·과학 이수단위가 같을 때의 반영교과 선택 근거가 없습니다.');
        fourth = credits('사') > credits('과') ? '사' : '과';
      }
      const include = g.top ? ['국', '수', '영', fourth] : groups;
      const graded = L.filter(x => include.includes(group(x)));
      const ungraded = all.filter(x => include.includes(group(x)) && !Number.isInteger(x.grade) && /^[ABCDE]$/.test(x.achievement || ''));
      const cmp = (a, b) => a.grade - b.grade || b.credit - a.credit;
      const main = g.top ? include.flatMap(k => graded.filter(x => group(x) === k).sort(cmp).slice(0, 3)) : graded;
      if (g.top && main.length < 12) return hold('계산 보류 — 반영교과별 석차등급 과목이 각 3개 이상 필요합니다.');
      if (!g.top && sum(graded.concat(ungraded), x => x.credit) < 80) return hold('계산 보류 — 지역균형은 반영교과 80단위 이상이 필요합니다.');
      if (!main.length) return needL();
      const achievementOrder = (a, b) => a.achievement.localeCompare(b.achievement) || b.credit - a.credit;
      const sorted = ungraded.sort(achievementOrder);
      const chosen = g.top ? sorted.slice(0, 3) : sorted;
      const boundary = g.top && chosen[2];
      const tied = boundary ? sorted.slice(3).filter(x => achievementOrder(x, boundary) === 0) : [];
      if (chosen.concat(tied).some(x => !x.professional && x.achievement !== 'A' && !ratioOK(x))) return hold('계산 보류 — 진로선택 B·C의 학생비율 입력이 필요합니다. 전문교과는 줄 끝에 전문을 붙여 주세요.');
      const cv = x => {
        if (x.professional) return [1, 2, 4, 6, 8]['ABCDE'.indexOf(x.achievement)];
        if (x.achievement === 'A') return 1;
        const ratio = x.achievement === 'B' ? x.ratio[1] + x.ratio[2] : x.ratio[2];
        return ratio > 89 ? 1 : ratio > 60 ? 2 : 4;
      };
      if (tied.length && new Set(chosen.filter(x => achievementOrder(x, boundary) === 0).concat(tied).map(cv)).size > 1) {
        return hold('계산 보류 — 진로선택 3과목 경계의 성취도와 단위가 같고 변환등급이 다릅니다.');
      }
      const applied = chosen.map(x => ({ ...x, grade: cv(x) }));
      return ok(r(wavg(main.concat(applied), P), 2));
    }

    const pool = eligible(g.kind === 'eulji-all' ? groups : g.deptGroups[variant] || []);
    if (g.kind === 'anyang-top' && !variant) return hold('계산 보류 — 아리학생부교과 모집단위명을 입력해 주세요.');
    if (!pool.length) return hold(NEED_TAG);
    if (g.kind === 'eulji-all') {
      const credits = sum(pool, x => x.credit);
      const score = r(wavg(pool, P) * (credits < 80 ? 0.94 : 1), 2);
      return ok(r(score * 10, 2), credits < 80 ? `반영 ${credits}단위, 점수표에 0.94 적용.` : `반영 ${credits}단위.`);
    }
    const limit = variant === '자유전공' ? 15 : 12;
    if (pool.length < limit) return hold(`계산 보류 — 반영과목이 ${limit}개 미만일 때의 산식이 요강에 없습니다.`);
    const top = topTie(pool, limit, P, xs => wavg(xs, P));
    if (top.ambiguous) return hold('계산 보류 — 상위 과목 경계에서 같은 등급의 이수단위에 따라 점수가 달라집니다.');
    return ok(r(top.value, 2));
  }

  if (g.kind === 'topn') {   // 교과 묶음별 상위 n과목 점수 평균(부족분은 missPoint) × 비율 → A, 진로선택 상위 n과목 → B. (A×aMul + B×bMul) × 이수단위 가중치. 설정은 모두 자료(g)에 있다
    const all9 = all.filter(x => x.grade >= 1 && x.grade <= 9), ach = all.filter(x => /^[ABC]$/.test(x.achievement || ''));
    if (!all9.length) return needL();
    if (!tagged(all9) || !tagged(ach)) return hold(NEED_TAG);
    const top = (list, n, miss) => { const v = list.sort((a, b) => b - a).slice(0, n); return (v.reduce((s, x) => s + x, 0) + miss * (n - v.length)) / n; };
    const d = g.digits ?? 3;
    const A = r(g.sets.reduce((s, m) => s + top(all9.filter(x => m.of.includes(x.g)).map(P), m.n, g.miss) * m.w, 0), d);
    const B = g.career ? r(top(ach.filter(x => g.career.of.includes(x.g)).map(CP), g.career.n, g.career.miss), d) : 0;
    let C = 1, note = '';
    if (g.credit) {
      const units = sum(all9.concat(ach).filter(x => g.credit.of.includes(x.g)), x => x.credit);
      C = units >= g.credit.min ? g.credit.hi : g.credit.lo; note = ` · 이수단위 ${units} → ×${C}`;
    }
    return ok(r((A * g.aMul + B * (g.bMul || 0) + (g.base || 0)) * C, d), `일반 ${A}${g.career ? ' · 진로 ' + B : ''}${note}.`);
  }
  if (g.kind === 'pool') {   // 교과 묶음별 상위 n과목 + 진로선택 상위 n과목을 모아 단위 가중 평균 → 기본점수 + 평균×배수. careerMode 'ratioGrade'는 성취도별 학생비율로 환산석차등급(교통대 요강 53쪽)
    const all9 = all.filter(x => x.grade >= 1 && x.grade <= 9), ach = all.filter(x => /^[ABC]$/.test(x.achievement || ''));
    if (!all9.length) return needL();
    if (!tagged(all9) || !tagged(ach)) return hold(NEED_TAG);
    const gradeTop = c => [4, 11, 23, 40, 60, 77, 89, 96, 100].findIndex(v => c <= v + 1e-9) + 1;
    let careerPt = x => g.careerPoints[x.achievement];
    if (g.careerMode === 'ratioGrade') {
      const pool = ach.filter(x => g.career.of.includes(x.g));
      if (pool.some(x => !Array.isArray(x.ratio) || x.ratio.length !== 3 || x.ratio.some(v => !(v >= 0)) || Math.abs(x.ratio[0] + x.ratio[1] + x.ratio[2] - 100) > 0.5)) return hold('진로선택 과목은 "성취도,단위수,A비율,B비율,C비율"(예: A,3,20,40,40)로 넣어야 계산됩니다(A 과목도 필요)');
      careerPt = x => { const [a, b] = x.ratio; const gr = x.achievement === 'A' ? 1 + a / 100 : x.achievement === 'B' ? gradeTop(a) + (a + b) / 100 : gradeTop(a + b) + 1; return 100 - (gr - 1) * g.careerStep; };
    }
    const run = dir => {
      const take = (list, pt, n) => list.map(x => ({ credit: x.credit, pt: pt(x) })).sort((a, b) => b.pt - a.pt || dir * (b.credit - a.credit)).slice(0, n);
      const got = g.sets.flatMap(m => take(all9.filter(x => m.of.includes(x.g)), P, m.n)).concat(g.career ? take(ach.filter(x => g.career.of.includes(x.g)), careerPt, g.career.n) : []);
      return got.length ? wavg(got, x => x.pt) : null;
    };
    const avg = run(1);
    if (avg == null) return hold(NEED_TAG);
    if (!g.tieByCredit && Math.abs(avg - run(-1)) > 1e-9) return hold('계산 보류 — 점수가 같은 과목의 단위수에 따라 결과가 달라집니다(요강에 선택 순서 없음)');
    let k = 1, note = '';
    if (g.bonus) { const units = sum(all9.concat(ach).filter(x => g.bonus.of.includes(x.g)), x => x.credit); if (units >= g.bonus.min) { k = 1 + g.bonus.rate; note = ` · 이수단위 ${units} → 가산 ${g.bonus.rate * 100}%`; } }
    const score = (g.base || 0) + avg * k * g.mult;
    return ok(r(Math.min(score, g.cap ?? Infinity), 2), `반영과목 평균 ${r(avg, 4)}${note}.`);
  }
  if (['dju', 'hsu', 'knu9', 'wsu'].includes(g.kind)) {   // 대전·호서·경남·우석(2027 수시 요강). 국·영·수·사·과·한국사 과목을 쓴다
    const G = x => x.g === '한' ? '사' : x.g, MAIN = ['국', '영', '수', '사', '과'];
    const all9 = all.filter(x => x.grade >= 1 && x.grade <= 9), ach = all.filter(x => /^[ABC]$/.test(x.achievement || ''));
    if (!all9.length) return needL();
    if (!tagged(all9) || !tagged(ach)) return hold(NEED_TAG);
    const L9 = all9.filter(x => MAIN.includes(G(x))), Cs = ach.filter(x => MAIN.includes(G(x)));
    if (!L9.length) return needL();
    const best = list => list.slice().sort((a, b) => a.grade - b.grade || b.credit - a.credit);
    if (g.kind === 'dju') {   // 교과군별 석차등급 상위 2과목(이수학점 2 이상, 부족분은 9등급 2학점) → 900-(A-1)×10
      const picked = ['국', '수', '영', '사'].map(k => {
        const own = best(L9.filter(x => x.credit >= 2 && (k === '사' ? ['사', '과'].includes(G(x)) : G(x) === k))).slice(0, 2);
        while (own.length < 2) own.push({ grade: 9, credit: 2, padded: true });
        return own;
      });
      const A = r(picked.reduce((s, m) => s + wavg(m, x => x.grade) * 0.25, 0), 2);
      const pad = picked.flat().filter(x => x.padded).length;
      const units = sum(all9.concat(ach).filter(x => ['국', '수', '영'].includes(x.g)), x => x.credit);
      return ok(r(900 - (A - 1) * 10, 2), `교과군 성적 합 ${A}${pad ? ` · 부족 ${pad}과목은 9등급` : ''}${units < 52 ? ` · 국·수·영 ${units}학점: 간호·물리치료·임상병리·응급구조·중등특수교육은 15점 감산(값에 미반영)` : ''}.`);
    }
    if (g.kind === 'hsu') {   // 석차등급 상위 12과목 + 진로선택 상위 3과목(환산등급)의 평균 → 구간 점수
      const conv = x => { const i = 'ABC'.indexOf(x.achievement); return r([1, 3, 5][i] + x.ratio[i] / 100, 2); };
      if (Cs.length && Cs.some(x => !Array.isArray(x.ratio) || x.ratio.length !== 3 || x.ratio.some(v => !(v >= 0)))) return hold('진로선택 과목은 "성취도,단위수,A비율,B비율,C비율"(예: A,3,40,30,30)로 넣어야 계산됩니다(A 과목도 필요)');
      if (Cs.length > 0 && Cs.length < 3) return hold('계산 보류 — 진로선택이 1~2과목인 경우의 처리가 요강에 없습니다');
      const need = Cs.length ? 12 : 15;
      if (L9.length < need) return hold(`계산 보류 — 석차등급 과목이 ${need}개 미만인 경우의 처리가 요강에 없습니다`);
      const s1 = sum(best(L9).slice(0, need), x => x.grade), s2 = sum(Cs.map(conv).sort((a, b) => a - b).slice(0, 3), x => x);
      const avg = r((s1 + r(s2, 2)) / 15, 2);
      const i = [1.99, 2.49, 3.49, 4.49, 5.49, 6.49, 7.49, 8.49, 8.99].findIndex(v => avg <= v + 1e-9);
      return ok([1000, 900, 800, 700, 600, 500, 400, 300, 200, 0][i < 0 ? 9 : i], `평균 석차등급 ${avg}.`);
    }
    if (g.kind === 'knu9') {   // 석차등급 과목 + 진로선택(최대 2과목, A=1·B=3·C=5등급) 중 점수 상위 10과목 → 720 + 180 × 합/(과목수×100)
      const pt = [100, 96, 89, 77, 60, 40, 23, 11, 0];
      const car = Cs.map(x => ({ A: 100, B: 89, C: 60 })[x.achievement]).sort((a, b) => b - a).slice(0, 2);
      const top = L9.map(x => pt[x.grade - 1]).concat(car).sort((a, b) => b - a).slice(0, 10);
      return ok(r(720 + 180 * r(sum(top, x => x) / (top.length * 100), 3), 2), `반영 ${top.length}과목.`);
    }
    // 약학·한약·한의예과는 반영 교과의 석차등급 전 과목을 사용한다.
    const useAll = variant === 'wsu-all';
    if (!useAll && L9.length < 10) return hold('계산 보류 — 석차등급 과목이 10개 미만인 경우의 처리가 요강에 없습니다');
    const top = useAll ? L9 : best(L9).slice(0, 10), avg = r(wavg(top, x => 105 - 5 * x.grade), 2);
    let plus, how;
    if (Cs.length) { plus = Math.max(...Cs.map(x => ({ A: 10, B: 6, C: 2 })[x.achievement])); how = `진로 가산 ${plus}`; }
    else {
      const band1 = Math.floor(wavg(top, x => x.grade) + 1e-9), band2 = Math.floor(wavg(L9, x => x.grade) + 1e-9);
      if (band1 !== band2) return hold('계산 보류 — 진로선택이 없는 경우 가산점에 쓰는 평균등급의 과목 범위가 요강에 없습니다');
      plus = 11 - band1; how = `진로 미이수 가산 ${plus}`;
    }
    const result = ok(r(360 + avg - 60 + plus, 2), `환산 평균 ${avg} · ${how}.`);
    if (useAll) result.note = `반영교과 석차등급 전 ${top.length}과목 · 환산 평균 ${avg} · ${how}. 학교폭력 감점은 별도입니다.`;
    return result;
  }
  if (g.kind === 'wavg9') {   // 석차등급 과목 점수의 단위 가중 평균 × wMain + 진로선택 평균 × wCareer. 진로가 없으면 일반과목 100%. 없는 교과는 9등급·정해진 단위로 채운다
    const all9 = all.filter(x => x.grade >= 1 && x.grade <= 9), ach = all.filter(x => /^[ABC]$/.test(x.achievement || ''));
    if (!all9.length) return needL();
    if (!tagged(all9) || !tagged(ach)) return hold(NEED_TAG);
    const gl = all9.filter(x => g.groups.includes(x.g)), car = ach.filter(x => g.groups.includes(x.g));
    if (!gl.length) return needL();
    const pad = Object.entries(g.fill || {}).filter(([k]) => !gl.concat(car).some(x => x.g === k || (k === '사' && x.g === '한'))).map(([k, credit]) => ({ g: k, credit, grade: 9 }));
    const main = wavg(gl.concat(pad), P), c = car.length ? wavg(car, CP) : null;
    const score = c == null ? main : main * g.wMain + c * (1 - g.wMain);
    return ok(r(score, 3), `일반 ${r(main, 3)}${c == null ? ' (진로선택 없음 → 100%)' : ' · 진로 ' + r(c, 3)}${pad.length ? ' · 없는 교과 ' + pad.map(x => x.g).join('·') + '는 9등급' : ''}.`);
  }
  if (g.kind === 'jj') {   // 전주대: 단위 합 10 이상 교과 중 평균등급이 좋은 3개 교과(3개 미만이면 전 과목) → 700+300×(10-평균)/9 + 진로선택 상위 3과목 가산
    const all9 = all.filter(x => x.grade >= 1 && x.grade <= 9), ach = all.filter(x => /^[ABC]$/.test(x.achievement || ''));
    if (!all9.length) return needL();
    if (!tagged(all9) || !tagged(ach)) return hold(NEED_TAG);
    const G = x => x.g === '한' ? '사' : x.g;
    const pick = countCareer => {
      const groups = ['국', '영', '수', '사', '과'].map(k => ({ list: all9.filter(x => G(x) === k), units: sum((countCareer ? all9.concat(ach) : all9).filter(x => G(x) === k), x => x.credit) }))
        .filter(m => m.list.length && m.units >= 10).map(m => ({ ...m, avg: wavg(m.list, x => x.grade) })).sort((a, b) => a.avg - b.avg);
      if (groups.length < 3) return [wavg(all9, x => x.grade)];
      const tied = groups.filter(m => Math.abs(m.avg - groups[2].avg) < 1e-9);
      const sure = groups.slice(0, 3).filter(m => Math.abs(m.avg - groups[2].avg) >= 1e-9);
      return tied.length > 3 - sure.length ? tied.map(t => wavg(sure.concat(tied.filter(x => x !== t).slice(0, 2 - sure.length), t).flatMap(m => m.list), x => x.grade)) : [wavg(groups.slice(0, 3).flatMap(m => m.list), x => x.grade)];
    };
    const cand = pick(false).concat(pick(true));
    if (cand.some(v => Math.abs(v - cand[0]) > 1e-9)) return hold('계산 보류 — 반영 교과를 고르는 기준(10단위에 진로선택 포함 여부·평균이 같은 교과)에 따라 결과가 달라집니다');
    const avg = cand[0];
    let bonus, note;
    if (ach.length) {
      const t = topTie(ach, 3, CP, v => r(wavg(v, CP), 2));
      if (t.ambiguous) return hold('계산 보류 — 성취도가 같은 진로선택 과목의 단위수에 따라 가산점이 달라집니다(요강에 선택 순서 없음)');
      bonus = t.value; note = `진로 가산 ${bonus}`;
    } else { bonus = g.noCareer[Math.min(6, Math.max(0, Math.floor(avg) - 1))]; note = `진로선택 미이수 비교내신 ${bonus}`; }
    return ok(r(g.base + g.real * (10 - avg) / 9 + bonus, 3), `반영 평균등급 ${r(avg, 3)} · ${note}.`);
  }
  if (g.kind === 'mok') {   // 목원대: 석차등급 상위 nMain과목 + 진로선택 상위 nCar과목(부족분 miss)의 환산점수 합 × 총점 ÷ 만점합
    const main = L.map(P).sort((a, b) => b - a).slice(0, g.nMain);
    if (main.length < g.nMain) return hold(`계산 보류 — 석차등급 과목이 ${g.nMain}개 미만인 경우의 처리가 요강에 없습니다`);
    const car = C.map(CP).sort((a, b) => b - a).slice(0, g.nCar), miss = g.nCar - car.length;
    const total = sum(main, x => x) + sum(car, x => x) + miss * g.miss;
    return ok(r(total * g.max / g.full, 2), `환산점수 합 ${total}${miss ? ` (진로선택 부족 ${miss}과목은 ${g.miss}점)` : ''}.`);
  }
  if (g.kind === 'ky') {   // 건양대: 교과 묶음별 상위 n과목(동점은 단위가 큰 과목)의 단위 가중 평균등급(둘째 자리) → 1000-(등급-1)×20
    const all9 = all.filter(x => x.grade >= 1 && x.grade <= 9);
    if (!all9.length) return needL();
    if (!tagged(all9)) return hold(NEED_TAG);
    const best = (list, n) => list.slice().sort((a, b) => a.grade - b.grade || b.credit - a.credit).slice(0, n);
    const picked = g.sets.flatMap(m => best(all9.filter(x => m.of.includes(x.g)), m.n));
    const need = sum(g.sets, m => m.n);
    if (picked.length < need) return hold(`계산 보류 — 반영과목 ${need}개를 채우지 못한 경우의 단위수 처리가 요강에 분명하지 않습니다`);
    const units = sum(picked, x => x.credit);
    if (g.minCredit && units < g.minCredit) return hold(`계산 보류 — 이수단위 합 ${units}(${g.minCredit} 미만)일 때의 등급 변환 방법이 요강에 분명하지 않습니다`);
    const avg = r(wavg(picked, x => x.grade), 2);
    return ok(r(g.max - (avg - 1) * g.step, 2), `평균등급 ${avg} (${need}과목).`);
  }
  if (g.kind === 'lin') {   // 평균 석차등급(둘째 자리) → 총점 - (등급-1)×step
    const avg = r(wavg(L, x => x.grade), 2);
    return ok(r(g.max - (avg - 1) * g.step, 2), `평균 석차등급 ${avg}.`);
  }
  if (g.kind === 'kj') {   // 국립공주대: 변환점수(8~0) 평균(둘째 자리)×50+500 + 진로선택 평균(A5·B3·C1). 반영 이수단위 100 미만이면 ×0.9
    const avg = r(wavg(L, P), 2), car = C.length ? r(sum(C, CP) / C.length, 2) : 0;
    const credits = sum(L.concat(C), x => x.credit), k = credits < g.minCredit ? 0.9 : 1;
    if (k < 1 && !tagged(L.concat(C))) return hold(NEED_TAG);
    return ok(r((avg * 50 + 500 + car) * k, 2), `변환점수 평균 ${avg} + 진로 가산 ${car}${k < 1 ? ` · 반영 이수단위 ${credits}(100 미만)라 ×0.9` : ''}.`);
  }
  if (g.kind === 'pk') {   // 국립부경대: 반영교과 평균등급(다섯째 자리 버림) - 진로 차감등급 → 등급별 점수표 사이를 직선 보간. 이수단위 60 미만이면 5점 삭감
    const all9 = all.filter(x => x.grade >= 1 && x.grade <= 9), ach = all.filter(x => /^[ABC]$/.test(x.achievement || ''));
    if (!tagged(all9) || !tagged(ach)) return hold(NEED_TAG);
    const inSet = x => g.groups.includes(x.g);
    const unsure = all9.filter(x => !inSet(x) && x.common === undefined && ['사', '과', '한'].includes(x.g));
    if (unsure.length) return hold('계산 보류 — 이 계열은 공통과목만 반영하는 교과가 있습니다. 과목명(통합사회·통합과학·한국사 등)을 함께 넣어 주세요');
    const gl = all9.filter(x => inSet(x) || x.common === true);
    if (!gl.length) return needL();
    const base = cut(wavg(gl, x => x.grade), 4), car = ach.filter(inSet);
    const pts = x => x.credit / 5 * { A: 2, B: 1.5, C: 1 }[x.achievement];
    const heavy = x => g.heavy && ['수', '과'].includes(x.g) && /기하|(Ⅱ|II)\s*$/.test(x.name || '');
    const unknown = x => g.heavy && ['수', '과'].includes(x.g) && (!x.name || /^과목\d+$/.test(x.name));
    const lo = r(sum(car, x => pts(x) * (heavy(x) ? 1.5 : 1)), 5), hi = r(sum(car, x => pts(x) * (heavy(x) || unknown(x) ? 1.5 : 1)), 5);
    const down = v => v >= g.cuts[0] - 1e-9 ? 0.2 : v >= g.cuts[1] - 1e-9 ? 0.1 : 0;
    if (down(lo) !== down(hi)) return hold('계산 보류 — 진로선택 가중치(기하·과학Ⅱ 1.5)에 따라 결과가 달라집니다. 진로선택 과목명을 넣어 주세요');
    const grade = Math.max(1, r(base - down(lo), 5)), i = Math.min(Math.floor(grade) - 1, 7), t = g.table;
    const credits = sum(gl, x => x.credit);
    const score = cut(t[i] - (grade - (i + 1)) * (t[i] - t[i + 1]) - (credits < 60 ? 5 : 0), 3);
    return ok(score, `반영등급 ${grade}(교과 ${base} - 진로 ${down(lo)})${credits < 60 ? ' · 이수단위 60 미만 5점 삭감' : ''}.`);
  }
  if (g.kind === 'hs') {   // 반영교과 과목의 배점 단위 가중 평균÷5×100 + 이수단위 합×0.05, 상한 100. choose 는 점수가 높은 교과.
    if (!tagged(L)) return hold(NEED_TAG);
    const member = k => x => k === '사' ? ['사', '한'].includes(x.g) : x.g === k;
    let best = null;
    const pickFrom = (i, chosen) => {
      if (i === g.choose.length) {
        const keys = g.fixed.concat(chosen);
        if (keys.some(k => !L.some(member(k)))) return;
        const a = L.filter(x => keys.some(k => member(k)(x))), v = r(Math.min(wavg(a, P) / 5 * 100 + sum(a, x => x.credit) * 0.05, g.max), 2);
        if (!best || v > best.v) best = { v, keys };
        return;
      }
      for (const k of g.choose[i]) pickFrom(i + 1, chosen.concat(k));
    };
    pickFrom(0, []);
    if (!best) return hold('계산 보류 — 반영교과에 석차등급 과목이 없는 교과가 있습니다. 요강에 처리 규정이 없습니다');
    return ok(best.v, `반영교과 ${best.keys.join('·')}.`);
  }
  if (g.kind === 'hl') {   // 교과별 평균 석차등급 → 상위 교과 가중 평균 → 1012.5-112.5×등급 + 진로 상위 3과목 평균, 상한 900
    if (!tagged(L) || !tagged(C)) return hold(NEED_TAG);
    const gr = k => { const a = L.filter(x => k === '사' ? ['사', '한'].includes(x.g) : x.g === k); return a.length ? r(wavg(a, x => x.grade), 5) : null; };
    const sg = [gr('사'), gr('과')].filter(v => v != null), sq = sg.length ? Math.min(...sg) : null;   // 사회·과학 중 우수한 한 교과
    const by = { 국: gr('국'), 영: gr('영'), 수: gr('수'), 탐: sq };
    const need = g.shape === 'nurse' ? ['국', '영', '수', '탐'] : g.shape === 'global' ? ['영'] : [];
    if (need.some(k => by[k] == null)) return hold('지원 자격 확인 — 반영교과 가운데 석차등급이 없는 교과가 있으면 요강상 불합격입니다');
    const others = keys => keys.map(k => by[k]).filter(v => v != null).sort((a, b) => a - b);
    let avg;
    if (g.shape === 'nurse') avg = by.국 * 0.2 + by.영 * 0.2 + by.수 * 0.4 + by.탐 * 0.2;
    else {
      const o = others(g.shape === 'global' ? ['국', '수', '탐'] : ['국', '영', '수', '탐']), n = g.shape === 'global' ? 2 : 3;
      if (o.length < n) return hold('지원 자격 확인 — 반영교과 가운데 석차등급이 없는 교과가 있으면 요강상 불합격입니다');
      avg = g.shape === 'global' ? by.영 * 0.5 + (o[0] + o[1]) * 0.25 : (o[0] + o[1] + o[2]) / 3;
    }
    const credits = sum(L.concat(C).filter(x => ['국', '수', '영', '사', '과', '한'].includes(x.g)), x => x.credit);
    if (credits < 40) return hold(`지원 자격 확인 — 반영교과 이수단위 합이 ${credits}입니다(40 이상 필요)`);
    avg = r(avg, 5);
    const car = C.length ? r(sum(C.map(CP).sort((a, b) => b - a).slice(0, 3), x => x) / 3, 5) : 0;
    return ok(r(Math.min(1012.5 - 112.5 * avg + car, 900), 2), `평균 석차등급 ${avg} + 진로 가산 ${car}.`);
  }
  if (g.kind === 'avg' && g.koMinCredit) {
    if (!tagged(L.concat(C))) return hold(NEED_TAG);
    const ko = sum(L.concat(C).filter(x => x.g === '국'), x => x.credit);
    if (ko < g.koMinCredit) return hold(`계산 보류 — 국어 이수단위 합이 ${ko}입니다. 요강의 "국어 교과 성적 90% 반영" 적용 방식이 분명하지 않아 점수를 내지 않습니다`);
  }
  if (g.kind === 'avg') {   // 등급점수(+진로 환산점수)의 단위 가중 평균 × 배율
    let cs = g.careerPoints ? C : [];
    if (g.careerTop) cs = cs.slice().sort((a, b) => CP(b) - CP(a) || b.credit - a.credit).slice(0, g.careerTop);
    const v = wavg(L.concat(cs), x => x.grade ? P(x) : CP(x));
    return ok(r(r(v, g.avgRound ?? 9) * (g.mult || 1), g.round ?? 2));
  }
  if (g.kind === 'split') {   // 석차등급 평균×(genMax/100) + 진로 성취도 평균×(careerMax/100). 진로가 없으면 석차등급만으로 총점
    if (g.needTag && !tagged(all.filter(x => x.grade >= 1 || /^[ABC]$/.test(x.achievement || '')))) return hold(NEED_TAG);
    const gen = wavg(L, P), car = C.length ? wavg(C, CP) : null;
    const v = car == null ? gen * (g.genMax + g.careerMax) / 100 : gen * g.genMax / 100 + car * g.careerMax / 100;
    return ok(r(v, g.round ?? 2), car == null ? '진로선택 성취도가 없어 석차등급 과목만 1,000점으로 환산.' : `석차등급 평균 ${r(gen, 2)} · 진로 평균 ${r(car, 2)}.`);
  }
  if (g.kind === 'kku') {   // 건국대(글로컬): 기준점수 단위 가중 평균×100. 반영 70단위 이하면 ×0.96 − (70 − 단위)×0.002. 광역계는 인문·자연 중 높은 값
    const ach = all.filter(x => !(x.grade >= 1) && /^[ABC]$/.test(x.achievement || '')), num = all.filter(x => x.grade >= 1 && x.grade <= 9);
    if (!tagged(num.concat(ach))) return hold(NEED_TAG);
    const vals = [];
    for (const set of g.sets) {
      const gl = num.filter(x => set.includes(x.g)), al = ach.filter(x => set.includes(x.g));
      if (al.some(x => x.achievement !== 'A')) return hold('계산 보류 — 석차등급이 없는 과목의 성취도 B·C는 성취도별 학생비율로 등급을 매기는데, 비율 입력이 없습니다');
      const list = gl.concat(al);
      if (!list.length) return needL();
      const credits = sum(list, x => x.credit), v = wavg(list, x => (x.grade ? P(x) : g.points[1])) * 100;
      vals.push({ v: credits <= 70 ? v * 0.96 - (70 - credits) * 0.002 : v, credits });
    }
    const best = vals.sort((a, b) => b.v - a.v)[0];
    return ok(r(best.v, 3), best.credits <= 70 ? `반영 ${best.credits}단위(70 이하)라 ×0.96 차감식을 적용.` : '');
  }
  if (g.kind === 'wise') {   // 동국대(WISE): 등급점수(진로는 성취도 점수) 단위 평균(셋째 자리 반올림, 100 상한)×10×이수단위 가중치
    const list = all.filter(x => (x.grade >= 1 && x.grade <= 9) || /^[ABC]$/.test(x.achievement || ''));
    if (!tagged(list)) return hold(NEED_TAG);
    const use = list.filter(x => g.groups.includes(x.g));
    if (use.length < g.minSubjects) return hold(`계산 보류 — 반영교과 과목이 ${use.length}개입니다(${g.minSubjects}과목 미만은 사정 제외)`);
    const val = x => (x.grade ? P(x) : CP(x));
    let extra = 0;
    for (const re of g.bonusNames || []) {
      const hit = use.filter(x => re === 'bio2' ? /생명과학\s*(Ⅱ|II)\s*$/.test(x.name || '') : /^화학\s*(Ⅱ|II)\s*$/.test(x.name || ''));
      if (hit.length) extra += Math.max(...hit.map(val)) * 0.05;
    }
    const credits = sum(use, x => x.credit), avg = Math.min(100, r((sum(use, x => val(x) * x.credit) + extra) / credits, 2));
    const k = credits >= 90 ? 1 : credits >= 60 ? 0.98 : 0.97;
    return ok(r(avg * 10 * k, 2), `등급점수 평균 ${avg} · 반영 ${credits}단위(가중치 ${k}).`);
  }
  if (g.kind === 'swu') {
    const credits = sum(L, x => x.credit);
    if (credits < g.minCredit) return hold(`지원 자격 확인 — 반영교과 석차등급 과목이 ${credits}학점입니다(${g.minCredit}학점 이상 필요)`);
    const top = C.map(CP).sort((a, b) => b - a).slice(0, 3), bonus = r(sum(top, x => x) / 3, 2);
    return ok(r(r(wavg(L, P), 2) + bonus, 2), `교과 평균 ${r(wavg(L, P), 2)} + 진로 가산 ${bonus}.`);
  }
  if (g.kind === 'duk') {
    const main = wavg(L, P);
    let car = C.length ? wavg(C, CP) : null, how = '';
    if (car == null) { car = main >= 100 - 1e-9 ? 99 : main >= 99 ? 97.9 : main >= 97 ? 95.7 : main >= 95 ? 93.5 : main >= 85 ? 88 : 0; how = `진로선택이 없어 요강 비교내신(CASE 1) ${car}점 적용.`; }
    return ok(r(main * 9 + car, 2), how);
  }
  if (g.kind === 'sku') {
    if (!tagged(L)) return hold(NEED_TAG);
    const credits = sum(L, x => x.credit);
    if (g.minCredit && credits < g.minCredit) return hold(`지원 자격 확인 — 반영교과 석차등급 과목이 ${credits}학점입니다(${g.minCredit}학점 이상 필요)`);
    const parts = [];
    for (const k of [['국'], ['영'], ['수'], ['사', '과', '한']]) {
      const a = L.filter(x => k.includes(x.g));
      if (!a.length || (!g.top && sum(a, x => x.credit) < 4)) { parts.push(0); continue; }
      if (!g.top) { parts.push(wavg(a, P)); continue; }
      const pick = topTie(a, g.top, x => -x.grade, l => wavg(l, P));
      if (pick.ambiguous) return hold(`계산 보류 — ${k.join('·')} 교과에서 ${g.top}번째 과목과 같은 등급의 과목들 단위수가 달라 점수가 갈립니다. 요강에 동점 과목 선택 규정이 없습니다`);
      parts.push(pick.value);
    }
    return ok(cut(sum(parts, v => v) * 0.25 * 10, 3));
  }
  if (g.kind === 'dd') {   // 교과별 단순 평균(단위 가중 없음)
    const have = L.concat(all.filter(x => x.grade >= 1 && x.grade <= 9 && !inc(x)));
    if (!tagged(have)) return hold(NEED_TAG);
    const mean = k => { const a = L.filter(x => k.includes(x.g)); return a.length ? sum(a, P) / a.length : null; };
    const req = g.required.map(k => mean(k === '사' ? ['사', '한'] : [k]));
    const opt = g.choose ? g.choose.map(k => mean(k === '사' ? ['사', '한'] : [k])).filter(v => v != null) : null;
    if (req.includes(null) || (opt && !opt.length)) return hold('지원 자격 확인 — 반영해야 할 교과에 과목이 없으면 요강상 부적격입니다');
    const v = req.concat(opt ? [Math.max(...opt)] : []);
    return ok(r(sum(v, x => x) / v.length * 10, 2));
  }
  if (g.kind === 'ssu') {
    if (!tagged(L) || !tagged(C)) return hold(NEED_TAG);
    let main = 0;
    for (const [k, w] of Object.entries(g.weights)) {
      const a = L.filter(x => k === '사' ? ['사', '한'].includes(x.g) : x.g === k);
      if (!a.length) return hold(`계산 보류 — ${k} 교과 석차등급 과목이 없습니다. 요강에 처리 규정이 없어 점수를 내지 않습니다`);
      main += cut(wavg(a, P), 5) * w / 100;
    }
    const cs = C.filter(x => Object.keys(g.weights).some(k => k === '사' ? ['사', '한'].includes(x.g) : x.g === k));
    if (!cs.length) return hold('계산 보류 — 반영교과 진로선택 과목이 없습니다. 요강에 처리 규정이 없어 점수를 내지 않습니다');
    const a = cut(cut(main, 5) * 8, 3), ratio = cs.length >= 3 ? 20 : cs.length === 2 ? 18 : 16;
    const b = cut(cut(wavg(cs, CP), 5) * 2 * ratio / 20, 3);
    return ok(cut(a + b, 3), `공통·일반선택 ${a} + 진로선택 ${b}.`);
  }
  if (g.kind === 'gachon') {
    const t2 = x => g.top[x.grade], all2 = wavg(L, t2);
    if (g.allSubjects) return ok(r(all2, 2));
    const one = wavg(L, P);
    if (L.length < 10) return ok(r(one, 2), `석차등급 과목이 10개 미만이라 유형1(전 과목)만 계산.`);
    const pick = topTie(L, 10, x => -x.grade, a => wavg(a, t2));
    if (pick.ambiguous && pick.value > one) return hold('계산 보류 — 10번째 과목과 같은 등급의 과목들 단위수가 달라 점수가 갈립니다. 요강에 동점 과목 선택 규정이 없습니다');
    return ok(r(Math.max(one, pick.value), 2), `유형1 ${r(one, 2)} · 유형2 ${r(pick.value, 2)} 중 높은 점수.`);
  }
  if (g.kind === 'inu') {
    const rest = all.filter(x => x.grade >= 1 && x.grade <= 9);
    if (!tagged(rest) || !tagged(C)) return hold(NEED_TAG);
    let total = 0, credits = 0;
    for (const [k, w] of Object.entries(g.weights)) {
      const member = x => k === '사' ? ['사', '한'].includes(x.g) : x.g === k;
      const a = L.filter(member), avg = a.length ? wavg(a, x => x.grade) : null;
      total += (avg == null ? g.bands.at(-1)[1] : g.bands.find(([hi]) => hi == null || r(avg, 6) < hi)[1]) * w / 100;
      credits += sum(a.concat(C.filter(member)), x => x.credit);
    }
    return ok(r(total + credits * g.bonus, 2), `교과 ${r(total, 2)} + 가산 ${r(credits * g.bonus, 2)}(반영교과 ${credits}학점).`);
  }
  if (g.kind === 'jbnu') {
    let v = wavg(L, P);
    if (C.length) {
      const pick = topTie(C, 3, CP, a => wavg(a, CP));
      if (pick.ambiguous) return hold('계산 보류 — 진로선택 상위 3과목이 동점인데 단위수가 달라 점수가 갈립니다. 요강에 동점 과목 선택 규정이 없습니다');
      v = v * 0.9 + pick.value * 0.1;
    }
    return ok(r(930 + 70 * v / 9.8, 2), C.length ? '' : '진로선택이 없어 공통·일반선택만 반영.');
  }
  if (g.kind === 'jnu') {
    const real = wavg(L, P) * 2.25;
    let car, how;
    if (C.length >= 3) { car = r(sum(C.map(CP).sort((a, b) => b - a).slice(0, 3), x => x) / 3, 3); how = `진로 상위 3과목 ${car}`; }
    else { car = Math.max(3, r(real * 0.06666, 2)); how = `진로 3과목 미만이라 비교내신 ${car}`; }
    return ok(r(660 + real + car, 2), `기본 660 + 등급과목 ${r(real, 2)} + ${how}.`);
  }
  if (g.kind === 'ratio') {   // 진로선택은 성취도 비율로 석차등급을 만들어 함께 평균
    const bad = C.filter(x => x.achievement !== 'A' && (!Array.isArray(x.ratio) || x.ratio.length !== 3 || x.ratio.some(v => !(v >= 0))));
    if (bad.length) return hold('진로선택 B·C 과목은 "성취도,단위수,A비율,B비율,C비율"(예: B,3,40,30,30)로 넣어야 계산됩니다');
    const conv = C.map(x => ({ ...x, grade: x.achievement === 'A' ? 1 : band(x.achievement === 'B' ? x.ratio[1] + x.ratio[2] : x.ratio[2]) }));
    let list = L.concat(conv);
    if (g.mergeSemesters) {   // 같은 이름의 과목을 두 학기에 이수하면 등급점수를 산술평균
      const m = new Map();
      list.forEach((x, i) => { const year = String(x.term || '').split('-')[0], named = x.name && !/^과목\d+$/.test(x.name); const key = named && year ? year + '|' + x.name : '#' + i; (m.get(key) || m.set(key, []).get(key)).push(x); });
      list = [...m.values()].map(a => ({ credit: sum(a, x => x.credit), pt: sum(a, P) / a.length }));
    } else list = list.map(x => ({ credit: x.credit, pt: P(x) }));
    return ok(r(wavg(list, x => x.pt) * (g.mult || 1) + (g.add || 0), 2));
  }
  if (g.kind === 'kangwon') {
    const main = r(wavg(L, P), 3);
    if (!C.length) return ok(main, '진로선택이 없어 공통·일반선택 100%.');
    const car = r(wavg(C, CP), 3);
    return ok(r(r(main * 0.9, 3) + r(car * 0.1, 3), 3));
  }
  if (g.kind === 'gnu') {
    if (!tagged(L) || !tagged(C)) return hold(NEED_TAG);
    const credits = sum(L, x => x.credit), base = sum(L, x => P(x) * x.credit) / Math.max(credits, 66);
    let bonus = 0;
    for (const k of [['국'], ['영'], ['수'], ['사', '한'], ['과']]) bonus += sum(C.filter(x => k.includes(x.g)).map(CP).sort((a, b) => b - a).slice(0, 3), x => x) / 3;
    bonus /= 5;
    return ok(r(850 + base + bonus, 2), `${credits < 66 ? `66학점에 모자란 ${66 - credits}학점은 9등급(0점) 처리. ` : ''}기본 850 + 등급과목 ${r(base, 5)} + 진로 가산 ${r(bonus, 5)}.`);
  }
  if (g.kind === 'jeju') {
    if (L.some(x => x.common === undefined)) return hold('석차등급 과목마다 "공통" 또는 "일선"(일반선택)을 붙여 주세요. 예: 2,4,국,공통 — 제주대는 반영비율이 다릅니다');
    const A = L.filter(x => x.common), B = L.filter(x => !x.common);
    const cs = C.slice().sort((a, b) => CP(b) - CP(a) || b.credit - a.credit).slice(0, 3);
    const av = a => r(wavg(a, x => x.grade ? P(x) : CP(x)), 1), part = (a, w) => r(av(a) * w, 1);
    let v;
    if (A.length && B.length && cs.length) v = part(A, 0.3) + part(B.concat(cs), 0.7);
    else if (!A.length && B.length && cs.length) v = part(B, 0.7) + part(cs, 0.3);
    else if (A.length && !B.length && cs.length) v = part(A, 0.7) + part(cs, 0.3);
    else if (A.length && B.length) v = part(A, 0.4) + part(B, 0.6);
    else v = av(L.concat(cs));
    return ok(r(v, 1));
  }
  if (g.kind === 'kgu') {
    let l = L, c = C;
    if (g.track) {
      const every = all.filter(x => (x.grade >= 1 && x.grade <= 9) || x.achievement);
      if (!tagged(every)) return hold(NEED_TAG);
      const other = g.track === '인문' ? '과' : '사';   // 반대 탐구교과는 공통(통합사회·통합과학)만 반영
      const keep = x => x.g !== other || x.common === true;
      l = L.filter(keep); c = C.filter(keep);
      if (!l.length) return needL();
    }
    const main = wavg(l, P), car = c.length ? wavg(c, CP) : main;
    return ok(r((main * 0.9 + car * 0.1) * 0.9, 2), c.length ? '' : '진로선택이 없어 공통·일반선택 평균을 대신 반영.');
  }
  return hold('계산 보류 — 알 수 없는 산식');
}
