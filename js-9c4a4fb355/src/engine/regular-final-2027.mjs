import { TAM_SUB } from './student.mjs';
import { subjectGroup } from './susi-512.mjs';

const key = x => String(x ?? '').normalize('NFKC').replace(/[\s·ㆍ]/g,'');
const academic = new Set(TAM_SUB.map(key));
const grade = value => Number.isInteger(value) && value >= 1 && value <= 9;
const recorded = row => grade(row?.g) && row.gradeInferred === false;
const round = (x,d=2) => Math.round((x+1e-9)*10**d)/10**d;
const sum = xs => xs.reduce((a,b)=>a+b,0);
const avg = xs => sum(xs)/xs.length;
const weighted = xs => sum(xs.map(x=>x.points*x.credit))/sum(xs.map(x=>x.credit));
const hold = reason => ({status:'unsupported',conv:null,reasons:[reason],notes:[],warns:[]});
const component = (score,max,label) => ({score:round(score),max,...(label ? {label} : {})});
const renderComponents = (rule, parts, reason=rule.totalNote) => ({
  ...hold(reason), component:parts[0], extraComponents:parts.slice(1),notes:[rule.note],
});
const done = (score,rule) => ({status:'ok',conv:round(score),reasons:[],notes:[rule.note],warns:[]});
const pointsMissing = '성적표에 기재된 반영 영역과 응시 여부를 확인해 주세요.';
const studentMissing = '반영 대상 전체 학생부 과목·등급·단위를 확인해 주세요.';
const core = ['국','수','영','사','과'];
const regularGroups = [...core,'한'];
const letters = ['A','B','C'];
const attendance = count => Number.isInteger(count) && count >= 0;
const formatSchool = (input, terms=false) => {
  if (input?.completeTranscript!==true || !input.subjects?.length) return null;
  if (input.subjects.some(x=>!x.group || !Number.isInteger(x.credit) || x.credit<1 ||
    (terms&&!/^[123]-[12]$/.test(x.term??'')) || (!grade(x.grade)&&!['A','B','C','D','E'].includes(x.achievement)))) return null;
  return input.subjects.map(x=>({...x,group:subjectGroup(x.group)}));
};

export function regularFinal(unit,stu,input) {
  const r=unit.scoring;
  const absent=id=>stu.absentAreas?.includes(id)===true;
  const area=(id,metric,zero=false)=>{
    if (absent(id)) return zero ? 0 : null;
    const x=stu[id];
    if (metric==='g') return recorded(x)?x.g:null;
    const n=x?.[metric];
    return Number.isFinite(n)&&n>0&&n<=(metric==='s'?200:100)?n:null;
  };
  const en=!absent('en')&&grade(stu.en)?r.englishTable[stu.en-1]:null;
  const hi=!absent('hi')&&grade(stu.hi)?r.historyTable?.[stu.hi-1]:null;
  const explore=(metric,allowOne=false,allowAbsent=false,allowVoc=false)=>{
    const out=[];
    const seen=new Set();
    for(const id of ['t1','t2']) {
      if(absent(id)&&allowOne) continue;
      if(absent(id)&&allowAbsent) { out.push({value:0,name:''}); continue; }
      const name=key(stu[id]?.sub),value=area(id,metric);
      if(value==null||seen.has(name)||(!academic.has(name)&&!(allowVoc&&/^직업탐구/.test(name)))) return null;
      seen.add(name);
      out.push({name,value});
    }
    return out;
  };

  switch(r.branch){
    case 'luther': {
      const k=area('ko','g',true), e=absent('en')?0:en, t=explore('g',true,false,true);
      if(k==null||e==null||!t) return hold(pointsMissing);
      const best=t.length?Math.min(...t.map(x=>x.value)):0;
      const csat=(k?130-k*10:0)+e+(best?r.englishTable[best-1]:0);
      const rows=formatSchool(input);
      const eligible=rows?.filter(x=>regularGroups.includes(x.group));
      if(!eligible||eligible.some(x=>x.professional||(!grade(x.grade)&&!letters.includes(x.achievement)))) {
        return renderComponents(r,[component(csat,600)],studentMissing);
      }
      const ranked=eligible.filter(x=>grade(x.grade)).map(x=>x.grade).sort((a,b)=>a-b);
      const career=eligible.filter(x=>!grade(x.grade)&&!x.achievementOnly).map(x=>[1,2,4][letters.indexOf(x.achievement)]).sort((a,b)=>a-b).slice(0,2);
      const selected=ranked.slice(0,6-career.length).concat(career);
      if(selected.length!==6) return renderComponents(r,[component(csat,600)],'루터대에 반영할 6과목이 필요합니다.');
      const idx=[1.5,1.9,2.4,2.9,3.4,4,4.7,5.4,6,6.5,7,7.5,8,8.5,9].findIndex(x=>round(avg(selected))<=x);
      return done(csat+400-20*idx,r);
    }
    case 'mokpo-catholic': {
      const k=area('ko','p'), m=area('ma','p'), t=explore('p');
      if(k==null||m==null||en==null||hi==null||!t) return hold(pointsMissing);
      const score=.4*(Math.max(k,m)+en+hi+Math.max(...t.map(x=>x.value))/2);
      if(score>100+1e-8) return hold('수능 환산 100점 초과 시 상한을 대학에 확인해 주세요.');
      return r.componentMax ? renderComponents(r,[component(score*.6,60)]) : done(score,r);
    }
    case 'marine-art': {
      const k=area('ko','s',true), t=explore('s',false,true), e=absent('en')?0:en;
      if(k==null||e==null||hi==null||!t) return hold(pointsMissing);
      if(hi!==0) return hold('예체능 한국사 가산을 600점 변환의 전후 어느 단계에 적용하는지 확인해 주세요.');
      return renderComponents(r,[component((k*1.5+e+sum(t.map(x=>x.value))*1.5)*.75,600)]);
    }
    case 'daejeon-catholic': {
      const t=explore('p'), k=area('ko','p'), m=area('ma','p');
      if(k==null||m==null||en==null||hi==null||!t) return hold(pointsMissing);
      if(r.minimum) {
        if(![stu.ko,stu.ma,stu.t1,stu.t2].every(recorded)) return hold('일반전형 수능최저 확인에 성적표 등급이 필요합니다.');
        const total=stu.ko.g+stu.ma.g+stu.en+avg([stu.t1.g,stu.t2.g]);
        if(total>6||stu.hi>3) return hold('일반전형 수능최저 4합 6 및 한국사 3등급 이내를 충족하지 않습니다.');
      }
      const bonus=.1*Math.max(0,...t.filter(x=>['생활과윤리','윤리와사상'].includes(x.name)).map(x=>x.value));
      if(bonus>0 && Math.max(...t.filter(x=>['생활과윤리','윤리와사상'].includes(x.name)).map(x=>x.value))+bonus>100) {
        return hold('윤리 가산으로 백분위 100을 넘는 경우의 상한을 확인해 주세요.');
      }
      const score=k*2.1+m*1.2+en+(sum(t.map(x=>x.value))+bonus)*.3+hi;
      const transcript=daejeonSchool(input);
      const parts=[component(score,600)];
      if(transcript!=null) parts.push(component(transcript,100,'교과 성분'));
      return renderComponents(r,parts,r.totalNote+(transcript==null?' 학생부 입력·원점수 또는 배점 구간을 확인해 주세요.':''));
    }
    case 'daejeon-theology':
    case 'kwangshin': {
      const k=area('ko','g',r.branch==='kwangshin');
      const e=absent('en')&&r.branch==='kwangshin'?0:en;
      if(k==null||e==null) return hold(pointsMissing);
      const parts=[component(((k?r.englishTable[k-1]:0)+e)/2,r.componentMax)];
      let reason=r.totalNote;
      if(r.branch==='kwangshin'&&r.componentMax===200&&!r.practical) {
        const rows=formatSchool(input,true)?.filter(x=>grade(x.grade));
        if(rows?.length) {
          const gradeAvg=weighted(rows.map(x=>({...x,points:x.grade})));
          if(grade(gradeAvg)) parts.push(component(550-50*gradeAvg,500,'교과 성분'));
          else reason+=' 소수 평균등급 환산은 보류합니다.';
        }
      }
      return renderComponents(r,parts,reason);
    }
    case 'calvin': {
      const t=r.tamCount?explore('g'):null, k=r.tamCount?(t?Math.min(...t.map(x=>x.value)):null):area('ko','g');
      if(k==null) return hold(pointsMissing);
      return renderComponents(r,[component(r.englishTable[k-1],40)]);
    }
    case 'yeongsan': {
      const rows=formatSchool(input,true)?.filter(x=>x.term!=='3-2'&&['국','영','사'].includes(x.group)&&grade(x.grade));
      if(!rows?.length) return hold(studentMissing);
      const table=[100,98,96,94,92,88,80,60,40];
      const score=weighted(rows.map(x=>({...x,points:table[x.grade-1]})))*4.8;
      if(!attendance(input.absent)||!attendance(input.volunteerHours)) {
        return renderComponents(r,[component(score,480,'교과 성분')],r.totalNote+' 출결과 봉사시간도 확인해 주세요.');
      }
      const attend=[60,58,56,53,50][[2,6,15,30,Infinity].findIndex(x=>input.absent<=x)];
      const volunteer=[40,45,50,55,60][[3,6,10,14,Infinity].findIndex(x=>input.volunteerHours<=x)];
      return renderComponents(r,[component(score+attend+volunteer,600,'학생부 성분(교과·출결·봉사)')]);
    }
    default:
      return hold('공식 산식 적용 범위를 확인해 주세요.');
  }
}

function daejeonSchool(input) {
  const rows=formatSchool(input);
  if(!rows) return null;
  const first=rows.filter(x=>grade(x.grade)&&!x.professional);
  if(first.some(x=>x.grade>5&&(!Number.isFinite(x.raw)||x.raw<0||x.raw>100))) return null;
  const rank=[100,96,89,77,60,40,23,11,0];
  const main=first.map(x=>({...x,points:rank[(x.grade>5&&x.raw>=70?5:x.grade)-1]}));
  const career=rows.filter(x=>!grade(x.grade)&&!x.achievementOnly&&core.includes(x.group)).map(x=>({
    ...x,points:x.professional?[100,96,89,77,60]['ABCDE'.indexOf(x.achievement)]:[100,89,60][letters.indexOf(x.achievement)]
  }));
  if(career.some(x=>!Number.isFinite(x.points))) return null;
  const best=(xs,n)=>xs.sort((a,b)=>b.points-a.points||b.credit-a.credit).slice(0,n);
  const selected=best(main.filter(x=>['국','수','영'].includes(x.group)),8)
    .concat(best(main.filter(x=>['사','한','과'].includes(x.group)),4),best(career,3));
  if(!selected.length) return null;
  const mean=round(weighted(selected));
  if(mean>11&&mean<11.04) return null;
  return [100,89,77,60,40,23,11,4,0][[96.01,89.01,77.01,60.01,40.01,23.01,11.04,4.01,0].findIndex(x=>mean>=x)];
}