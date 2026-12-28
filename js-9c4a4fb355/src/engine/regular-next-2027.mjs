import { KO_SEL, L2_SUB, MA_SEL, TAM_SUB } from './student.mjs';

const norm = value => String(value ?? '').normalize('NFKC').replace(/[\s·ㆍ]/g, '');
const grade = g => Number.isInteger(g) && g >= 1 && g <= 9;
// 구형 화면은 빈 성적을 0으로 저장할 수 있으므로, 명시된 결시만 아래에서 0점으로 처리합니다.
const score = (n, max) => Number.isFinite(n) && n > 0 && n <= max;
const known = (list, value) => list.some(name => norm(name) === norm(value));
const vocational = ['성공적인 직업생활', '농업 기초 기술', '공업 일반', '상업 경제', '수산·해운 산업 기초', '인간 발달'];
const science = t => /^(물리|화학|생명|지구)/.test(t?.sub ?? '');
const ranks = values => [...values].sort((a, b) => b - a);
const avg = (a, b) => (a + b) / 2;
const weighted = (values, weights) => weights.reduce((sum, w, i) => sum + values[i] * w, 0);
const hold = reason => ({ status: 'unsupported', conv: null, notes: [], warns: [], reasons: [reason] });
const round = (n, digits) => Math.round((n + 1e-9) * 10 ** digits) / 10 ** digits;

export function regularNext(unit, stu) {
  const sc = unit.scoring;
  const { branch, mode } = sc;
  if (sc.unsupported?.length) return hold(sc.unsupported[0]);
  const markedAbsent = key => stu.absentAreas?.includes(key) === true;
  const absenceAllowed = ['seowon', 'semyung', 'sangji', 'pyeongtaek'].includes(branch);
  if (sc.historyRequired && (!grade(stu.hi) || markedAbsent('hi'))) return hold('요강상 필수인 한국사 응시 여부와 등급을 확인해 주세요.');
  if (sc.historyTable && !markedAbsent('hi') && !grade(stu.hi)) return hold('한국사 가산점에 필요한 실제 등급 또는 미응시 여부를 확인해 주세요.');

  const metric = sc.use === '표' ? 's' : sc.use === '등급' ? 'g' : 'p';
  const max = metric === 's' ? 200 : 100;
  const has = (area, value) => metric === 'g' ? grade(value) && area?.gradeInferred === false : score(value, max);
  const fields = branch === 'semyung' && !mode ? ['ko', 'ma', 't1', 't2'] : ['ko', 'ma', 'en', 't1', 't2'];
  if (branch === 'dongmyong' && fields.every(markedAbsent)) {
    return { status:'ok', conv:79, notes:[sc.note], warns:[], reasons:[] };
  }
  for (const key of fields) {
    if (markedAbsent(key)) {
      if (absenceAllowed) continue;
      return hold('이 전형의 미응시 영역 처리 또는 지원 요건을 먼저 확인해 주세요.');
    }
    const area = stu[key];
    if (key === 'en' ? !grade(area) : !has(area, area?.[metric])) {
      return hold(metric === 'g' ? '성적표의 실제 영역별 등급을 직접 입력해 주세요. 백분위 추정 등급은 사용할 수 없습니다.' : '반영 영역 성적 또는 명시적인 미응시 여부를 확인해 주세요.');
    }
  }
  if (['t1', 't2'].every(k => !markedAbsent(k)) && norm(stu.t1.sub) === norm(stu.t2.sub)) return hold('탐구 두 과목은 서로 달라야 합니다.');
  for (const key of ['t1', 't2']) {
    if (!markedAbsent(key) && !known(TAM_SUB, stu[key]?.sub) && !known(vocational, stu[key]?.sub)) return hold('탐구 과목 종류를 확인해 주세요.');
  }
  const isVoc = key => !markedAbsent(key) && known(vocational, stu[key]?.sub);
  const usesVoc = sc.voc === true;
  const value = key => markedAbsent(key) || !usesVoc && isVoc(key) ? 0 : stu[key]?.[metric];
  const k = value('ko'), m = value('ma'), a = value('t1'), b = value('t2');
  const t = Math.max(a, b), ta = avg(a, b);
  const eng = markedAbsent('en') ? 0 : sc.englishTable?.[stu.en - 1] ?? stu.en;
  const hi = markedAbsent('hi') ? 0 : sc.historyTable?.[stu.hi - 1] ?? 0;
  const best = ranks([k, m, eng, t]);
  const cal = known(MA_SEL.slice(1), stu.ma?.sel);
  const twoScience = ['t1','t2'].every(key => !markedAbsent(key) && science(stu[key]));
  const finish = conv => ({ status:'ok', conv:round(conv, sc.digits ?? 2), notes:[sc.note], warns:[], reasons:[] });
  const mathKnown = markedAbsent('ma') || known(MA_SEL, stu.ma?.sel);
  if (['semyung','woosong','sangji'].includes(branch) && ['medicine','nursing'].includes(mode) && !mathKnown) return hold('수학 선택과목을 확인해 주세요.');
  switch (branch) {
    case 'dongmyong':
      return finish(k + m + eng + t);
    case 'bufs': {
      const tam = [a,b];
      if (stu.l2?.sub || stu.l2?.g != null) {
        if (!known(L2_SUB, stu.l2.sub) || !grade(stu.l2.g)) return hold('제2외국어·한문 종목 및 실제 등급을 확인해 주세요.');
        tam.push(sc.languageTable[stu.l2.g - 1]);
      }
      if (tam.filter(n => n > 0).length < 2) return hold('사회·과학탐구 또는 제2외국어 대체를 포함해 인정되는 탐구 두 과목이 필요합니다.');
      const [x,y] = ranks(tam);
      return finish(k + m + eng + x + y);
    }
    case 'seowon':
      return finish(avg(best[0],best[1]) * sc.total/100);
    case 'semyung':
      if (mode) {
        const vocationalExam = isVoc('t1') || isVoc('t2');
        if (mode === 'medicine') {
          const adjusted = vocationalExam ? 0 : ta*(twoScience?1.05:1);
          return finish((weighted([k,m*(cal?1.05:1),adjusted],[.3,.3,.3]) + eng)*10);
        }
        return finish((weighted(ranks([k,m,vocationalExam ? 0 : t]),[.4,.4]) + eng)*10);
      }
      return finish(avg(...ranks([k,m,a,b]).slice(0,2))*10);
    case 'sangji':
      if (mode === 'medicine' && ['ko','ma','en','t1','t2'].some(key => markedAbsent(key) || isVoc(key))) return hold('한의예과의 네 영역 응시 및 탐구 두 과목을 확인해 주세요.');
      if (mode === 'medicine' && sc.medicineA && (!cal || !twoScience)) return hold('한의예과 A형은 미적분·기하 및 과탐 두 과목 응시가 필요합니다.');
      if (mode === 'nursing' && (['ko','ma','en'].some(markedAbsent) || t === 0)) return hold('간호학과 수능 응시 영역과 일반 탐구 성적을 확인해 주세요.');
      return finish(weighted([k,m,eng,mode === 'medicine' ? ta : t], mode === 'medicine' ? [.2,.4,.2,.2] : [.25,.35,.2,.2])*10 + hi);
    case 'pyeongtaek': {
      const table = sc.gradeTable;
      const [x,y,z] = ranks([table[k] ?? 0,table[m] ?? 0,table[eng] ?? 0,Math.max(table[stu.hi],table[a] ?? 0,table[b] ?? 0)]);
      return finish(x*35+y*35+z*30);
    }
    case 'joongbu': {
      const [x,y] = ranks([k,m,eng]);
      return finish(Math.floor(x*3.5)+Math.floor(y*3.5)+Math.floor(Math.max(t,hi)*3));
    }
    case 'shinhan': {
      if (isVoc('t1') || isVoc('t2')) return hold('신한대 직업탐구의 반영 범위를 확인해 주세요.');
      if (mode === 'ii') return finish(weighted(ranks([k,m,hi,eng,t]),[.55,.30,.15])*10);
      if (mode === 'iii') {
        const [x,y,z] = ranks([k,m,hi]);
        return finish(avg(avg(x,y),Math.max(z,eng,t))*10);
      }
      return finish(avg(Math.max(k,m),Math.max(Math.min(k,m),hi,eng,t))*10);
    }
    case 'cku':
      if (isVoc('t1') || isVoc('t2')) return hold('해당 모집단위는 사회·과학탐구 두 과목을 반영합니다.');
      if (mode === 'nursing') {
        return finish(weighted([k,m,eng,ta*(twoScience?1.05:1)],[.20,.30,.30,.20])*10+hi);
      }
      return finish(weighted(ranks([k,m,eng,ta]),[.40,.30,.30])*10+hi);
    case 'woosong': {
      if (mode !== 'nursing') return finish(weighted(best,[1.2,.8]));
      const raw = [k,m,eng,t];
      const eligibleTa = Math.max(...['t1','t2'].map(key => value(key)*(science(stu[key])?1.05:1)));
      const boosted = [k,m*(cal?1.05:1),eng,eligibleTa];
      const selected = xs => xs.map((v,i)=>({v,i})).sort((x,y)=>y.v-x.v||x.i-y.i).slice(0,2);
      const before = selected(raw), after = selected(boosted);
      if (before.some((x,i)=>x.i !== after[i].i) || eligibleTa > t && Math.max(a,b) !== Math.max(science(stu.t1)?a:0,science(stu.t2)?b:0)) return hold('간호학과 가산에 따라 반영 영역이나 탐구 과목 선택이 바뀌어 적용 순서 확인이 필요합니다.');
      const points = weighted(after.map(x=>x.v),[1.2,.8]);
      return finish(Math.min(200,points));
    }
    default:
      return hold('확인된 환산 규칙이 없습니다.');
  }
}
