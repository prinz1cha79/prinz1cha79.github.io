import { MA_SEL, TAM_SUB } from './student.mjs';

const key = value => String(value ?? '').normalize('NFKC').replace(/[\s·ㆍ]/g, '');
const academic = new Set(TAM_SUB.map(key));
const isScience = item => /^(물리|화학|생명|지구)/.test(key(item.sub));
const grade = n => Number.isInteger(n) && n >= 1 && n <= 9;
const top = (scores, count) => [...scores].sort((a,b)=>b-a).slice(0,count);
const sum = scores => scores.reduce((a,b)=>a+b,0);
const weights = (scores, ratios) => sum(ratios.map((r,i)=>scores[i]*r));
const hold = reason => ({status:'unsupported',conv:null,reasons:[reason],notes:[],warns:[]});
const kayaPoints = [700,685,670,655,640,625,610,592.5,577.5];
const kayaFromPercentile = p => kayaPoints[[96,93,90,80,60,30,10,5,0].findIndex(min=>p>=min)];

export function regularDecember(unit, stu) {
  const s = unit.scoring;
  if (s.unsupported?.length) return hold(s.unsupported.join(' · '));
  const examKeys = s.inputs;
  const tam = examKeys.includes('t1') ? [stu.t1,stu.t2] : [];
  if (examKeys.some(k=>stu.absentAreas?.includes(k))) {
    return hold('공식 결시·미응시 처리에 필요한 입력이 확인되기 전에는 계산을 보류합니다.');
  }
  for (const k of examKeys) {
    if (k==='en'||k==='hi') {
      if (!grade(stu[k])) return hold('영어 또는 한국사 응시 여부와 성적표 등급을 확인해 주세요.');
      continue;
    }
    const value=stu[k]?.[s.metric];
    if (s.metric==='g' ? !grade(value)||stu[k].gradeInferred!==false
      : !Number.isFinite(value)||value<=0||value>(s.metric==='p'?100:200)) {
      return hold('반영 영역의 성적표 값이 필요합니다. 추정 등급과 출처 미확인 0점은 계산하지 않습니다.');
    }
  }
  if (tam.length && (tam.some(t=>!academic.has(key(t.sub)))||key(tam[0].sub)===key(tam[1].sub))) {
    return hold('서로 다른 사탐·과탐을 입력해 주세요. 직탐 및 미응시는 별도 확인이 필요합니다.');
  }

  const a=stu.ko?.[s.metric], b=stu.ma?.[s.metric];
  const en=s.englishTable?.[stu.en-1], hi=s.historyTable?.[stu.hi-1]??0;
  const ts=tam.map(t=>t[s.metric]);
  const best=Math.max(...ts);
  const score=calculate(s,stu,{a,b,en,hi,tam,ts,best});
  if (typeof score==='string') return hold(score);
  if (!Number.isFinite(score)) return hold('산식과 필요한 반영 요소를 확인해 주세요.');
  const digits=s.digits??2;
  const value=Math.round((score+1e-9)*10**digits)/10**digits;
  if (s.componentMax != null) return {...hold(s.totalNote),component:{score:value,max:s.componentMax},notes:[s.note]};
  return {status:'ok',conv:value,notes:[s.note],warns:[],reasons:[]};
}

function calculate(s,stu,{a,b,en,hi,tam,ts,best}) {
  switch(s.branch) {
    case 'chugye':
      return weights([a,en],s.ratios)*s.total/100;
    case 'knuh':
      return a+b+en+s.koreanHistoryPoints[stu.hi-1];
    case 'kaya':
      return sum(top([kayaFromPercentile(a)*.4,kayaFromPercentile(b)*.4,en],2))+kayaFromPercentile(best)*.1+s.koreanHistoryPoints[stu.hi-1];
    case 'jeju-intl':
      return weights([a,b,en,best],[.3,.3,.3,.1])*5.5+hi;
    case 'bible':
      return weights(s.mode==='nursing'?[a,b,en,best]:[s.mode==='ai'?b:a,en,best],
        s.mode==='nursing'?[.3,.3,.3,.1]:[.4,.3,.3])*7+hi;
    case 'csu':
      return s.mode==='music' ? (a+en)-s.historyDeduction[stu.hi-1]
        : weights([Math.max(a,b),en,sum(ts)/2],[.4,.3,.3])*9-s.historyDeduction[stu.hi-1];
    case 'yewon-art':
      return (80-(a-1)*1.2)+sum(ts.map(g=>40-(g-1)*.6))+(40-(stu.hi-1)*.6);
    case 'jesus': {
      const choice=key(stu.ma?.sel);
      if (!MA_SEL.some(x=>key(x)===choice)) return '수학 선택과목을 확인해 주세요.';
      const selected=ts.indexOf(best);
      const bonus=tam.map(x=>isScience(x)?1.03:1);
      const base=p=>600+4*p;
      const explored=ts.map((p,i)=>base(p)*bonus[i]);
      if (explored[selected]<Math.max(...explored) || ts[0]===ts[1]&&bonus[0]!==bonus[1]) {
        return '과탐 가산으로 반영 과목 선택이 달라집니다. 대학의 반영 순서를 확인해 주세요.';
      }
      const score=base(a)*.25+base(b)*.35*(choice==='확률과통계'?1:1.10)+base(en)*.25+explored[selected]*.15;
      return score>1000+1e-8 ? '가산 후 1,000점 상한 적용 기준을 확인해 주세요.' : score;
    }
  }
  return NaN;
}
