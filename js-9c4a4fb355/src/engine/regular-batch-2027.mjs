import { TAM_SUB } from './student.mjs';

const normalize = s => String(s || '').normalize('NFKC').replace(/[\s·ㆍ]/g, '');
const science = t => /^(물리|화학|생명|지구)/.test(t.sub);
const valid = t => TAM_SUB.some(s => normalize(s) === normalize(t?.sub));
const grade = n => Number.isInteger(n) && n >= 1 && n <= 9;
const round = (n, places = 2) => Math.round((n + 1e-9) * 10 ** places) / 10 ** places;
const sum = a => a.reduce((s, n) => s + n, 0);
const average = a => sum(a) / a.length;
const top = (a, n) => a.map((v, i) => ({ v, i })).sort((x, y) => y.v - x.v || x.i - y.i).slice(0, n);
const hold = reason => ({ status: 'unsupported', conv: null, notes: [], warns: [], reasons: [reason] });

export function regularBatch(unit, stu, ds) {
  const sc = unit.scoring;
  if (sc.unsupported.length) return hold(sc.unsupported[0]);
  if (!grade(stu.hi) || !grade(stu.en)) return hold('한국사 응시 여부와 영어 등급을 확인해 주세요.');
  const t = [stu.t1, stu.t2].filter(valid);
  const duplicate = t.length === 2 && normalize(t[0].sub) === normalize(t[1].sub);
  if (duplicate || !t.length || (sc.tamCount === 2 && t.length !== 2)) return hold('요강에서 인정하는 서로 다른 탐구 과목과 성적이 필요합니다.');
  if ([stu.t1, stu.t2].some(x => x?.sub && !valid(x))) return hold('입력된 탐구 종류의 반영 규정을 확인해 주세요.');
  const p = [stu.ko?.p, stu.ma?.p, ...t.map(x => x.p)];
  const s = [stu.ko?.s, stu.ma?.s, ...t.map(x => x.s)];
  const values = sc.use === '표' ? s : p;
  if (sc.use !== '등급' && values.some(n => !Number.isFinite(n) || n <= 0 || n > (sc.use === '표' ? 200 : 100))) return hold('반영 영역의 실제 성적과 미응시 여부를 확인해 주세요.');
  const eng = sc.englishTable[stu.en - 1];
  const history = sc.historyTable[stu.hi - 1];
  const mathBonus = ['미적분', '기하'].includes(normalize(stu.ma?.sel));
  const mathKnown = mathBonus || normalize(stu.ma?.sel) === '확률과통계';
  if (sc.math && !mathKnown) return hold('수학 선택과목을 입력해 주세요.');
  const finish = (value, parts = {}) => ({ status: 'ok', conv: round(value, sc.digits || 2), notes: [sc.note], warns: [], reasons: [], parts });
  const pct = [p[0], p[1], eng, Math.max(...p.slice(2))];

  switch (sc.branch) {
    case 'koreatech': {
      const score = weights => sum(weights.map((w, i) => w * (i === 1 && sc.math && mathBonus ? pct[i] * 1.1 : pct[i])));
      const a = score(sc.weights);
      const b = sc.alt ? score(sc.alt) : a;
      return finish(Math.max(a, b) + history, sc.alt ? { A: round(a), B: round(b) } : {});
    }
    case 'teacher': {
      const target = sc.scienceMajor;
      const tm = t.map(x => x.p * (science(x) && target ? (target === '*' || normalize(x.sub).startsWith(target) ? 1.1 : 1.05) : 1));
      if (sc.language && normalize(stu.l2?.sub) && sc.language.includes(normalize(stu.l2.sub))) {
        if (!grade(stu.l2.g)) return hold('제2외국어·한문 등급을 입력해 주세요.');
        tm.push(sc.englishTable[stu.l2.g - 1]);
      }
      const areas = [pct[0], pct[1] * (sc.math && mathBonus ? 1.1 : 1), eng, average(top(tm, 2).map(x => x.v))];
      return finish(sum(areas.map((x, i) => x * sc.weights[i])));
    }
    case 'marine': {
      const areas = [s[0] * sc.weights[0], s[1] * sc.weights[1], eng, sum(s.slice(2)) * sc.weights[3]];
      if (sc.math && normalize(stu.ma?.sel) === '미적분') areas[1] *= 1 + sc.math;
      if (sc.sci && t.every(science)) areas[3] *= 1.1;
      return finish(sum(areas) + history);
    }
    case 'kumoh': {
      const boosted = pct.slice();
      if (sc.math && mathBonus) boosted[1] *= 1.15;
      if (sc.ranked) return finish(sum(top(boosted, 3).map(({ v }, i) => round(v * [0.45, 0.35, 0.2][i], 3))) + history);
      return finish(sum(top(boosted, 3).map(({ i }) => round(pct[i] * 0.3333, 3) + (i === 1 && sc.math && mathBonus ? round(pct[1] * 0.3333 * 0.15, 3) : 0))) + history);
    }
    case 'kunsan': {
      const tam = average(p.slice(2));
      const v = sc.art ? [Math.max(pct[0], pct[1]), 0, eng, tam] : [pct[0], pct[1], eng, tam];
      return finish(sum(v.map((x, i) => x * sc.weights[i] * 10)) + history + (sc.sci ? tam * t.filter(science).length * 0.05 : 0));
    }
    case 'suncheon': {
      if (sc.pharm) {
        if (!mathBonus || !t.every(science)) return hold('약학과는 미적분·기하 및 과탐 두 과목이 필요합니다.');
        return finish(pct[1] + average(p.slice(2)) + Math.max(pct[0], eng));
      }
      const tam = average(t.map(x => x.p + (sc.sci && science(x) ? 5 : 0)));
      const area = [pct[0], pct[1] + (mathBonus ? 5 : 0), eng, tam];
      return finish(sum(sc.fixed.map(i => area[i])) + sum(top(area.filter((_, i) => !sc.fixed.includes(i)), 3 - sc.fixed.length).map(x => x.v)));
    }
    case 'dongeui': {
      let tam = sum(s.slice(2));
      if (sc.med) {
        if (mathBonus !== (sc.med === 'natural')) return hold('한의예과 모집 구분에 맞는 수학 선택과목이 필요합니다.');
        const table = ds?.tamConv?.deu2027;
        const points = t.map(x => table?.soc?.[x.p]);
        if (points.some(x => x == null)) return hold('2027 한의예과 변환표에 있는 탐구 백분위가 필요합니다.');
        tam = sum(points);
      }
      return finish(s[0] + s[1] * (sc.math && !sc.med && mathBonus ? 1.1 : 1) + eng + tam);
    }
    case 'sunmoon': {
      if (sc.use === '등급') {
        const grades = [stu.ko?.g, stu.ma?.g, stu.en, ...t.map(x => x.g)];
        if ([stu.ko, stu.ma, ...t].some(x => x?.gradeInferred !== false) || !grades.every(grade)) return hold('국어·수학·영어·탐구 실제 등급이 필요합니다.');
        return finish(sum(top(grades.slice(0, 3).map(g => sc.englishTable[g - 1]).concat(Math.max(...grades.slice(3).map(g => sc.englishTable[g - 1]))), 2).map(x => x.v)) + history);
      }
      return finish(sum(top(pct, 3).map(x => x.v)) * 3.33 + history);
    }
    case 'hanseo': {
      const adjusted = [pct[0], pct[1] * (mathBonus ? 1.1 : 1), eng];
      const before = top(pct.slice(0, 3), 2).map(x => x.i).sort().join();
      const after = top(adjusted, 2).map(x => x.i).sort().join();
      if (!sc.flight && before !== after) return hold('수학 가산 전후 선택 영역이 달라집니다. 가산 적용 순서는 입학처 확인이 필요합니다.');
      return finish(sc.flight ? sum([...adjusted, pct[3]].map((x, i) => x * [0.2, 0.3, 0.3, 0.2][i]))
        : sum(top(adjusted, 2).map(x => x.v)) * 0.35 + pct[3] * 0.3);
    }
    case 'dhu':
      return finish(600 + 4 * sum(pct.map((x, i) => x * [0.3, 0.3, 0.2, 0.2][i])) + history);
    default:
      return hold('공식 산식 적용 범위를 확인해 주세요.');
  }
}
