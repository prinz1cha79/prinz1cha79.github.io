import { subjectGroup } from './susi-512.mjs';

const round = (n, digits = 2) => Math.round((n + 1e-9) * 10 ** digits) / 10 ** digits;
const sum = a => a.reduce((total, x) => total + x, 0);
const weighted = (rows, point, weight = x => x.credit) => sum(rows.map(x => point(x) * weight(x))) / sum(rows.map(weight));
const hold = reason => ({ status: 'need-input', label: '계산 보류 — ' + reason });
const core = ['국', '수', '영'];
const main = [...core, '사', '과', '한'];
const byGrade = (a, b) => a.grade - b.grade || b.credit - a.credit;
const best = (rows, count, compare = byGrade) => rows.slice().sort(compare).slice(0, count);
const select = (rows, groups) => rows.filter(x => groups.includes(x.group));
const careerIndex = x => 'ABC'.indexOf(x.achievement);
const validTerm = x => /^[123]-[12]$/.test(x.term || '');
const asGrade = (rows, grades) => rows.map(x => ({ ...x, grade: grades[careerIndex(x)] }));

export function nextGyogwa(program, input, variant) {
  const g = program.gyogwa;
  if (g.method !== 'next-2027') return null;
  if (g.deptVariants && !variant) return hold('최종 요강에서 확인한 모집단위 또는 계열을 입력해 주세요.');
  let all = input?.subjects || [];
  if (!all.length || all.some(x => !Number.isFinite(x.credit) || x.credit <= 0
    || (x.achievement == null ? !Number.isInteger(x.grade) || x.grade < 1 || x.grade > 9 : !/^[ABC]$/.test(x.achievement)))) {
    return hold('과목별 석차등급 또는 성취도와 이수단위가 필요합니다.');
  }
  all = all.map(x => ({ ...x, group: x.name === '한국사' ? '한' : subjectGroup(x.group) }));
  if (all.some(x => !x.group)) return hold('과목별 교과를 확인해 주세요.');
  if (all.some(x => x.professional)) return hold('전문교과의 반영 여부를 대학에 확인해 주세요.');
  if (g.kind === 'hannam' || g.kind === 'tuk') {
    if (all.some(x => !validTerm(x))) return hold('포함 과목의 학기를 입력해 주세요. 예: 2,4,국,2-1');
    if (g.kind === 'tuk' && new Set(all.filter(x => x.achievement == null).map(x => x.term)).size < 3) {
      return hold('국내고 석차등급 과목이 3개 학기 이상 필요합니다.');
    }
  }
  if (!g.graduatesFull) all = all.filter(x => x.term !== '3-2');
  if (g.graduatesFull && input?.graduated !== true && all.some(x => x.term === '3-2')) {
    return hold('3학년 2학기가 포함돼 있습니다. 졸업 여부와 반영 학기를 확인해 주세요.');
  }
  const L = all.filter(x => x.achievement == null);
  const C = all.filter(x => x.achievement != null);
  const academic = select(L, main);
  const career = select(C, main);
  const points = x => g.points[x.grade - 1];
  const result = (score, digits = 2) => ({status:'ok', score:round(score,digits), digits, max:g.max, source:program.source, note:g.note});
  const absent = input?.absent;
  if (!academic.length) return hold('요강 반영교과의 석차등급 과목을 입력해 주세요.');

  if (g.kind === 'kangnam') {
    const selected = best(academic.concat(asGrade(career,[2,3,5])),20,(a,b)=>a.grade-b.grade || a.credit-b.credit);
    if (selected.length < 20) return hold('지역균형은 반영 가능한 20과목이 필요합니다.');
    return result(weighted(selected,points)*10);
  }

  if (g.kind === 'ks') {
    const converted = best(asGrade(career,[2,4,6]),2);
    const selected = g.regional ? best(academic.concat(converted),10) : [
      ...core.map(tag=>best(select(academic,[tag]),2)),
      best(select(academic,['사','과','한']),2),
      best(L.filter(x=>!main.includes(x.group)).concat(converted),2),
    ].flat();
    if (selected.length < 10 || (!g.regional && core.some(tag=>select(selected,[tag]).length<2))) {
      return hold('지정 교과의 반영 과목 수가 부족합니다.');
    }
    return result(sum(selected.map(points)));
  }

  if (g.kind === 'kunsan') {
    if (!Number.isInteger(absent) || absent < 0) return hold('미인정 결석일수를 입력해 주세요.');
    const groups = variant.split('').map(tag=>select(L,[tag]));
    if (groups.some(x=>!x.length)) return hold('계열별 지정 교과에 누락된 과목이 있습니다.');
    const grades=round(average(groups.map(x=>round(weighted(x,r=>r.grade)))));
    const selected=best(asGrade(select(C,variant.split('')),[1,2,3]),3);
    if (selected.length > 0 && selected.length < 3) return hold('진로선택 1~2과목의 가산 분모를 대학에 확인해 주세요.');
    const bonus=selected.length ? average(selected.map(x=>[5,3,1][x.grade-1])) : 0;
    return result(900-(grades-1)*10+round(100-Math.min(absent,30)/3)+bonus);
  }

  if (g.kind === 'scnu') {
    const graded=academic.filter(x=>x.group!=='한');
    if (!graded.length) return hold('반영되는 석차등급 과목을 입력해 주세요.');
    const grade=round(weighted(graded,x=>x.grade),3);
    const selected=best(asGrade(career.filter(x=>x.group!=='한'),[1,2,3]),3);
    const bonus=selected.length===3 ? sum(selected.map(x=>[.5,.3,.1][x.grade-1])) : [1.5,1.35,1.2,1.05,.9,.75,.6,.45,.3][Math.ceil(grade)-1];
    return result((9-grade)*37.5+bonus);
  }

  if (g.kind === 'kumoh') {
    const group = x => x.group==='한' ? '사' : x.group;
    const order = variant==='human' ? ['국','영','수','사','과'] : variant==='both' ? ['수','영','국','과','사'] : ['수','과','영','국','사'];
    const regular = variant==='human' ? [...core,'사'] : variant==='both' ? [...core,'과','사'] : [...core,'과'];
    const selected = regular.flatMap(tag=>best(academic.filter(x=>group(x)===tag),3));
    const chos = best(asGrade(career,[1,2,3]),3,(a,b)=>byGrade(a,b)||order.indexOf(group(a))-order.indexOf(group(b)));
    const weight = x => x.credit*(variant==='human' ? core.includes(group(x)) ? 1.1 : 1 : ['수','영','과'].includes(group(x)) ? 1.1 : 1);
    return result(weighted(selected.concat(chos),points,weight),3);
  }

  if (g.kind === 'deu') {
    const selected=best(academic.concat(best(asGrade(career,[1,3,5]),2)),12);
    if (selected.length<12) return hold('반영 가능한 상위 12과목이 필요합니다. 부족 과목은 별도 확인해 주세요.');
    return result(700+sum(selected.map(points)));
  }

  if (g.kind === 'tuk') {
    const other = variant==='human'
      ? sum(select(academic,['사']).map(x=>x.credit))>=sum(select(academic,['과']).map(x=>x.credit)) ? '사' : '과'
      : '과';
    const nonHistory=academic.filter(x=>x.group!=='한');
    const history=best(select(academic,['한']),1).map(x=>({...x,group:other}));
    const graded=[...nonHistory,...history];
    const groups=[...core,other];
    if (groups.some(tag=>!select(graded,[tag]).length)) return hold('계열별 반영교과의 석차등급 과목을 확인해 주세요.');
    const selected=groups.flatMap(tag=>best(select(graded,[tag]),4));
    const converted=groups.flatMap(tag=>best(asGrade(select(career,[tag]),[1,2,4]),2).map(x=>({...x,credit:1})));
    return result(round(weighted(selected.concat(converted),points),4)*5,4);
  }

  if (g.kind === 'kau') {
    const groups=core.map(tag=>[tag]).concat([variant==='eng'?['과']:['사','과','한']]);
    const selected=groups.map(tags=>best(select(academic,tags),5));
    if (selected.some(x=>x.length<(g.recommended?3:1))) return hold('교과별 반영 과목이 부족합니다.');
    const averagePoints=sum(selected.map(rows=>round(round(average(rows.map(points)),6)*.25,6)));
    const converted=best(asGrade(select(career,groups.flat()),[1,2,3]),3);
    return result(round(averagePoints*10,1)+sum(converted.map(x=>[2,1.5,1][x.grade-1])),1);
  }

  if (g.kind === 'hannam') {
    if (career.some(x=>!Number.isFinite(x.raw)||x.raw<0||x.raw>100||!Array.isArray(x.ratio)||x.ratio.length!==3
      ||x.ratio.some(n=>!Number.isFinite(n)||n<0||n>100)||Math.abs(sum(x.ratio)-100)>.5)) {
      return hold('진로선택은 과목별 원점수와 성취도별 학생비율이 필요합니다.');
    }
    const math=variant==='natural' ? best(select(academic,['수']),3) : [];
    const selected=math.concat(best(academic.filter(x=>!math.includes(x)),15-math.length));
    if (selected.length<15 || (variant==='natural' && math.length<3)) return hold('일반 과목 수 또는 자연계열 필수 수학 과목이 부족합니다.');
    const sorted=career.map(x=>({...x,grade:x.achievement==='A'?(x.ratio[0]<40?1:2):x.achievement==='B'?3:5}));
    const chosen=best(sorted,3,(a,b)=>careerIndex(a)-careerIndex(b)||b.credit-a.credit);
    const enough=sum(select(academic,core).map(x=>x.credit))>=56;
    return result(Math.min(500,weighted(selected.concat(chosen),points)+(enough?30:0)));
  }

  if (g.kind === 'hs') {
    const selected=best(academic,12);
    if(selected.length<12) return hold('학교생활기록부의 반영 가능한 석차등급 과목이 12개 이상 필요합니다.');
    return result(round(weighted(selected,points),3)*10);
  }
  return hold('이 전형은 학생부교과 산식 확인이 필요합니다.');
}

const average = rows => sum(rows)/rows.length;
