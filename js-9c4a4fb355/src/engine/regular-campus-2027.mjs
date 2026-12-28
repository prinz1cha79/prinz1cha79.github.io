import { MA_SEL, TAM_SUB } from './student.mjs';

const normalize = value => String(value ?? '').normalize('NFKC').replace(/[\s·]/g, '');
const subjects = new Set(TAM_SUB.map(normalize));
const grade = value => Number.isInteger(value) && value >= 1 && value <= 9;
const hold = reason => ({status:'unsupported', conv:null, reasons:[reason], notes:[], warns:[]});
const average = values => values.reduce((sum,value)=>sum+value,0) / values.length;
const topTwo = values => [...values].sort((a,b)=>b-a).slice(0,2);

export function regularCampus(unit, student) {
  const rule = unit.scoring;
  if (rule.unsupported.length) return hold(rule.unsupported[0]);

  const absent = key => student.absentAreas?.includes(key) === true;
  const exam = (key, metric) => {
    const n = student[key]?.[metric];
    return !absent(key) && Number.isInteger(n) && n > 0 && n <= (metric === 'p' ? 100 : 200) ? n : null;
  };
  const metric = rule.use === '표' ? 's' : 'p';
  const ko = exam('ko',metric), ma = exam('ma',metric);
  const unreadable = '반영 영역의 성적표 값을 확인해 주세요. 빈칸과 미응시를 구분해야 합니다.';
  const en = !absent('en') && grade(student.en) ? rule.englishTable[student.en-1] : null;
  if (rule.requireHistory && (absent('hi') || !grade(student.hi))) {
    return hold('한국사 필수 응시와 성적표 등급을 확인해 주세요.');
  }
  const history = rule.historyTable?.[student.hi-1] ?? 0;

  const tam = [];
  const seen = new Set();
  for (const key of rule.tamCount ? ['t1','t2'] : []) {
    if (absent(key)) continue;
    const subject = normalize(student[key]?.sub);
    const value = exam(key,metric);
    if (value == null || !subjects.has(subject) || seen.has(subject)) {
      return hold('서로 다른 사탐·과탐 과목의 성적과 응시 여부를 확인해 주세요. 직탐은 별도 확인이 필요합니다.');
    }
    if (rule.branch === 'kentech' && !/^(물리|화학|생명|지구)/.test(subject)) {
      return hold('과학탐구 2과목이 필수입니다.');
    }
    seen.add(subject);
    tam.push(value);
  }
  const math = normalize(student.ma?.sel);
  const validMath = MA_SEL.some(name => normalize(name) === math);
  const advanced = validMath && math !== '확률과통계';
  let score;
  switch (rule.branch) {
    case 'flower':
      if ([ko,ma,en].includes(null) || !tam.length) return hold(unreadable);
      score = (Math.max(ko,ma)*.3 + en*.3 + tam.reduce((a,b)=>a+b,0)*.2)*5;
      break;
    case 'incheon-nursing':
      if ([ko,ma,en].includes(null) || tam.length !== 2 || !validMath) return hold(unreadable);
      score = (ko*.3 + ma*(advanced ? 1.05 : 1)*.3 + en*.2 + average(tam)*.2)*10 + history;
      break;
    case 'incheon-top':
      if ([ko,ma,en].includes(null) || tam.length !== 2) return hold(unreadable);
      score = average(topTwo([ko,ma,en,average(tam)])) * (rule.componentMax ? 2 : 10);
      if (!rule.componentMax) score += history;
      break;
    case 'changwon': {
      if ((ko == null && !absent('ko')) || (ma == null && !absent('ma')) || (en == null && !absent('en'))) return hold(unreadable);
      if (ko == null && ma == null && en == null && !tam.length) return hold('수능 응시 여부를 확인해 주세요.');
      const base = (value, points) => points*(.6+.004*(value ?? 0));
      score = base(ko,250) + base(ma,300) + (en ?? 112) + base(tam.length ? Math.max(...tam) : null,250);
      break;
    }
    case 'kentech':
      if ([ko,ma,en].includes(null) || tam.length !== 2) return hold(unreadable);
      if (!advanced) return hold('수학 미적분 또는 기하 성적이 필수입니다.');
      score = ko + ma + tam[0] + tam[1] + en + history;
      break;
    case 'methodist':
      if (ko == null || en == null || !tam.length) return hold(unreadable);
      score = (ko*.4 + en*.4 + Math.max(...tam)*.2)*8;
      break;
    case 'presbyterian': {
      if ([ko,ma,en].includes(null) || tam.length !== 2) return hold(unreadable);
      const selected = [ko,ma,en,average(tam)].sort((a,b)=>b-a).slice(0,3);
      score = selected.reduce((sum,value)=>sum+value,0);
      break;
    }
    case 'presbyterian-music':
      if (ko == null || en == null) return hold(unreadable);
      score = ko + en;
      break;
    default:
      return hold('확인된 산식이 없습니다.');
  }

  if (rule.branch.startsWith('incheon') && !rule.componentMax && score > rule.total + 1e-8) {
    return hold('가산 후 전형 배점을 초과합니다. 대학의 상한 적용 기준을 확인해 주세요.');
  }
  const value = Math.round((score + 1e-9)*100)/100;
  if (rule.componentMax != null) {
    return {...hold(rule.totalNote), component:{score:value,max:rule.componentMax}, notes:[rule.note]};
  }
  return {status:'ok', conv:value, reasons:[], notes:[rule.note], warns:[]};
}
