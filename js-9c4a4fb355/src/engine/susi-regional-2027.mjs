import { subjectGroup } from './susi-512.mjs';

const core = ['국','영','수','사','과'];
const abcs = 'ABC';
const sum = values => values.reduce((a,b)=>a+b,0);
const mean = values => sum(values)/values.length;
const round = (n,d=2)=>Math.round((n+1e-9)*10**d)/10**d;
const isCount = n=>Number.isInteger(n)&&n>=0;
const filter = (rows,groups)=>rows.filter(x=>groups.includes(x.group));
const top = (rows,n)=>[...rows].sort((a,b)=>a.grade-b.grade).slice(0,n);
const assign = (rows,grades)=>rows.map(x=>({...x,grade:grades[abcs.indexOf(x.achievement)]}));
const hold = reason=>({status:'need-input',ok:null,label:'계산 보류 — '+reason});
const missing = ()=>hold('요강에서 요구하는 교과별 과목 수를 확인해 주세요.');
const band = (value,limits)=>limits.findIndex(n=>value<=n);

export function regionalGyogwa(program,input,dept) {
  const {kind,mode,max}=program.gyogwa;
  if (kind==='sw'&&program.type==='지역인재전형'&&input.regionEligible!==true) return hold('서원대 지역인재 지원 자격을 확인해 주세요.');
  const rows=(input.subjects??[]).map((x,index)=>({...x,index,group:x.name==='한국사'?'한':subjectGroup(x.group)}));
  if (!rows.length||rows.some(x=>!x.group||x.professional||(x.achievement==null
    ? !Number.isInteger(x.grade)||x.grade<1||x.grade>9 : !abcs.includes(x.achievement)||x.achievement.length!==1))) {
    return hold('교과군·석차등급·진로선택 과목 유형을 확인해 주세요. 전문교과는 별도 산식입니다.');
  }
  const termRequired=['kaya','kd','gju','kwu','sw','cdu','honam','cs','cup'].includes(kind);
  const allTermsForGraduate=['kaya','cdu','cs'].includes(kind);
  if (termRequired&&rows.some(x=>!/^([123])-[12]$/.test(x.term??''))) return hold('과목별 학기를 입력해 주세요.');
  if (allTermsForGraduate&&typeof input.graduated!=='boolean') return hold('반영 학기를 정하려면 졸업 여부를 확인해 주세요.');
  const all=rows.filter(x=>x.term!=='3-2'||(allTermsForGraduate&&input.graduated===true));
  const L=all.filter(x=>x.achievement==null), C=all.filter(x=>x.achievement!=null);
  const complete=input.completeTranscript===true;
  const select = (pool,n,pad=false)=>{
    const selected=top(pool,n);
    return pad ? selected.concat(Array.from({length:n-selected.length},()=>({grade:9}))) : selected;
  };
  const finish = (score,opts={})=>({status:'ok',score:round(score),max,source:program.source,...opts});
  const component = (score,limit,reason,label='교과 성분')=>finish(score,{
    max:limit,scoreLabel:label,note:'전형 총점 보류 — '+reason
  });
  const combine = (score,attendance,limit,why)=>{
    if (!Number.isFinite(attendance)) return {...component(score,limit,why),holdChoi:why};
    return mode==='interview' ? component(score+attendance,max,'면접 점수가 필요합니다.','학생부 성분(교과·출결)') : finish(score+attendance);
  };
  const distinct = (selected,groupCount)=>new Set(selected.map(x=>x.group)).size>=groupCount;
  const validUnits=items=>items.every(x=>Number.isInteger(x.credit)&&x.credit>0);
  const absent=input.absent;

  switch(kind) {
    case 'kaya': {
      const sides=['사','과','한',...(dept==='스포츠재활복지학과'?['체육']:[])];
      const sports=C.filter(x=>x.group==='체육'&&sides.includes('체육'));
      const career=assign(C.filter(x=>x.group!=='체육'),[1,3,5]);
      const groupA=filter(L,['국','영','수']), groupB=filter(L,sides).concat(assign(sports,[2,5,7]));
      const scores=[];
      for(let a=0;a<=2;a++){
        for(let b=0;b<=2-a;b++){
          const x=select(groupA.concat(top(filter(career,['국','영','수']),a)),6,complete);
          const y=select(groupB.concat(top(filter(career,sides),b)),2,complete);
          if(x.length===6&&y.length===2) scores.push(sum(x.concat(y).map(z=>125-3.125*(z.grade-1))));
        }
      }
      return scores.length ? finish(Math.max(...scores)) : missing();
    }
    case 'kd': {
      const terms=['1-1','1-2','2-1','2-2','3-1'];
      if(!complete) return hold('다섯 학기 전체 이수과목을 확인해 주세요.');
      if(C.some(x=>['체육','예술','기'].includes(x.group)&&!x.achievementOnly)) return hold('체육·예술·기타 과목의 진로선택 여부를 표시해 주세요.');
      const evaluated=L.concat(C.map(x=>({...x,grade:(x.achievementOnly?[2,4,6]:[1,3,5])[abcs.indexOf(x.achievement)]})));
      const byTerm=terms.map(term=>evaluated.filter(x=>x.term===term));
      if(byTerm.some(x=>!x.length)) return hold('다섯 학기에 각각 반영성적이 필요합니다.');
      const avg=mean(byTerm.map(x=>mean(x.map(y=>y.grade))));
      const g=Math.floor(avg+1e-9);
      if(round(avg)!==avg&&Math.floor(round(avg))!==g) return hold('학기 평균이 환산 급간 경계에 있어 소수점 처리 확인이 필요합니다.');
      const score=(mode==='sport'?250:900)-(g-1)*(mode==='sport'?3:6);
      const off=input.secondYearAbsent;
      if(!isCount(off)) return hold('고2 미인정 결석일수만 입력해 주세요. 지각·조퇴·결과를 제외합니다.');
      const at=band(off,[5,10,15,20,Infinity]);
      return mode==='sport' ? component(score+[50,48,46,45,44][at],300,'실기 700점이 필요합니다.','학생부 성분(교과·출결)')
        :finish(score+[100,97,94,91,88][at]);
    }
    case 'kiu': {
      const ranked=filter(L,core);
      let selected=top(ranked,9);
      if(selected.length!==9) return missing();
      if(!distinct(selected,3)){
        const tags=[...new Set(ranked.map(x=>x.group))];
        if(tags.length<3) return missing();
        const forced=top(tags.filter(g=>!selected.some(x=>x.group===g)).map(g=>top(filter(ranked,[g]),1)[0]),3-new Set(selected.map(x=>x.group)).size);
        const retained=top([...new Set(selected.map(x=>x.group))].map(g=>top(filter(selected,[g]),1)[0]).concat(forced),3);
        selected=retained.concat(top(ranked.filter(x=>!retained.includes(x)),6));
      }
      let career=top(assign(C,[1,2,3]),3);
      if(career.length!==3){
        if(career.length||!complete) return hold('진로선택이 없는 전체 성적표 또는 진로선택 3과목을 확인해 주세요.');
        career=[{grade:3},{grade:3},{grade:3}];
      }
      const g=Math.floor(round(mean(selected.concat(career).map(x=>x.grade))));
      const days=input.nonIllnessAbsent;
      const at=isCount(days)?band(days,[1,3,5,8,11,14,17,20,Infinity]):-1;
      return combine((360-18*(g-1))*(mode==='interview'?.7:1),at<0?NaN:(40-2*at)*(mode==='interview'?.7:1),mode==='interview'?252:360,'질병을 제외한 전 학년 결석일수가 필요합니다.');
    }
    case 'gju': {
      const lists=[['국'],['영'],['수'],['사','과','한']].map(tags=>select(filter(L,tags),4,complete));
      if(lists.some(x=>x.length!==4)) return missing();
      const g=round(mean(lists.flat().map(x=>x.grade)));
      const table=[900,800,750,700,650,600,550,500,450,400,350,300,250,200,150,100,0];
      const score=table[band(g,Array.from({length:17},(_,i)=>1+i*.5))];
      return combine(score,isCount(absent)?[100,80,50,0][band(absent,[0,2,5,Infinity])]:NaN,900,'무단·미인정 결석일수가 필요합니다.');
    }
    case 'kwu': {
      const eligible=filter(L,[...core,'한']);
      if(!complete||!eligible.length||!validUnits(eligible)) return hold('전체 반영 교과의 이수단위를 확인해 주세요.');
      const g=Math.floor(round(sum(eligible.map(x=>x.grade*x.credit))/sum(eligible.map(x=>x.credit))));
      const base=[280,275,270,265,260,255,250,245,241][g-1];
      const career=assign(filter(C,[...core,'한']),[1,2,3]);
      const bonus=round((sum(top(career,3).map(x=>4-x.grade))+Math.max(0,3-career.length))/3)+(sum(eligible.map(x=>x.credit))>=70?5:0);
      if(!isCount(absent)) return hold('고교 졸업 여부에 맞는 미인정 결석일수를 확인해 주세요.');
      if(typeof input.graduated!=='boolean') return hold('재학·졸업에 따라 출결 반영 기간이 달라집니다.');
      const attendance=[35,33,31,29,27][band(absent,[0,2,4,6,Infinity])];
      const score=Math.min(315,base+bonus+attendance);
      return mode==='interview'?component(score,315,'면접 135점이 필요합니다.','학생부 성분(교과·출결·가산)'):finish(score);
    }
    case 'sw': {
      const rows=L.concat(assign(C,[3,5,7]));
      const math=dept==='수학교육과';
      const selected=math?select(filter(rows,['수']),4,complete)
        : select(filter(rows,['국','수']),4,complete).concat(select(filter(rows,['영']),2,complete),select(filter(rows,['사','과']),2,complete));
      if(selected.length!==(math?4:8)) return missing();
      const points=[10,9.8,9.6,9.4,9.2,9,8.8,8.5,2];
      const practical=['체육교육과','음악교육과'].includes(dept);
      const teacher=['국어교육과','영어교육과','교육학과','윤리교육과','사회교육과','역사교육과','생물교육과','유아교육과','수학교육과'].includes(dept);
      const limit=program.type==='일반전형'?(practical?600:teacher?800:1000):1000;
      const score=round(mean(selected.map(x=>points[x.grade-1])))*limit/10;
      return limit<1000?component(score,limit,practical?'실기 400점이 필요합니다.':'면접 200점이 필요합니다.'):finish(score);
    }
    case 'cdu': {
      const regular=select(filter(L,[...core,'한']),10,complete);
      const career=top(assign(filter(C,core),[2,5,8]),2);
      if(regular.length!==10) return missing();
      if(!career.length&&complete&&!C.length){
        const alternate=top(filter(L,core).filter(x=>!regular.includes(x)),2);
        career.push(...alternate.map(x=>({...x,grade:x.grade<=3?2:x.grade<=6?5:8})));
      }
      if(career.length!==2) return hold('진로선택 2과목 또는 중복되지 않는 대체 과목을 확인해 주세요.');
      const g=round(mean(regular.concat(career).map(x=>x.grade)));
      const points=[1000,990,980,970,960,950,940,935,930,925,920,915,910,905,900,890,880];
      const index=Math.min(16,Math.floor((g-1)*2));
      return finish(points[index]);
    }
    case 'honam': {
      if(typeof input.graduated!=='boolean') return hold('호남대 출결 반영 기간을 정하려면 졸업 여부를 확인해 주세요.');
      const career=C.filter(x=>!x.achievementOnly);
      if(career.length<3) return hold('진로선택 상위 3과목의 성취도 및 과목 유형을 확인해 주세요.');
      const eligible=filter(L,core);
      if(!complete||!eligible.length||!validUnits(eligible)) return hold('공통·일반선택 전체 교과와 이수단위를 확인해 주세요.');
      const g=round(mean(eligible.map(x=>x.grade)));
      const i=band(g,[2.99,3.49,3.99,4.49,4.99,5.49,5.99,6.49,6.99,7.99,8.99,9]);
      const points=mode==='interview'?[50,45,40,35,30,26,23,20,15,10,5,0]:[80,75,70,60,55,50,45,40,30,20,10,0];
      const bonus=round(sum(top(assign(career,[1,2,3]),3).map(x=>4-x.grade))/3)+(sum(eligible.map(x=>x.credit))>=70?5:0);
      if(!isCount(absent)) return hold('무단·미인정 결석일수를 확인해 주세요.');
      const score=Math.min(max,points[i]+bonus+(mode==='interview'?[10,8,6,4,2,0]:[20,16,13,10,5,0])[Math.min(absent,5)]);
      return mode==='interview'?component(score,60,'면접 및 학과별 1단계 통과 여부가 필요합니다.','학생부 성분(교과·출결·가산)'):finish(score);
    }
    case 'cs': {
      const nursing=dept==='간호학과';
      const first=filter(L,core).filter(x=>x.term.startsWith('1'));
      const upper=filter(L,core).filter(x=>!x.term.startsWith('1'));
      const careers=assign(filter(C,core).filter(x=>!x.term.startsWith('1')),[1,3,5]);
      if(nursing&&C.some(x=>x.term.startsWith('1'))) return hold('간호학과 1학년 진로선택 과목의 반영을 확인해 주세요.');
      const early=nursing?first:top(first,3);
      const late=nursing?upper.concat(careers):top(upper.concat(top(careers,2)),5);
      if(nursing?(!complete||!early.length||!late.length):(early.length!==3||late.length!==5)) return hold('학년별 반영 전 과목 또는 상위 과목 수를 확인해 주세요.');
      const g=round(.3*mean(early.map(x=>x.grade))+.7*mean(late.map(x=>x.grade)));
      const i=band(g,[1.5,1.9,2.4,2.9,3.4,4,4.7,5.4,6,6.5,7,7.5,8,8.5,9]);
      const score=900-10*i;
      return combine(score*(mode==='interview'?.6:1),isCount(absent)?(100-2.5*Math.min(20,absent))*(mode==='interview'?.6:1):NaN,mode==='interview'?540:900,'지각·조퇴·결과를 환산한 미인정 결석일수가 필요합니다.');
    }
    case 'cup': {
      const majors=[['국'],['영'],['수'],['사','과','한']];
      const first=majors.map(tags=>select(filter(L,tags),2,complete));
      if(first.some(x=>x.length!==2)) return missing();
      const taken=new Set(first.flat().map(x=>x.index));
      const pool=L.concat(assign(C,[1,3,5])).filter(x=>!taken.has(x.index));
      const second=select(filter(pool,[...core,'한']),2,complete);
      const tail=select(pool.filter(x=>!second.some(y=>x.index===y.index)),2,complete);
      if(second.length!==2||tail.length!==2) return missing();
      const g=round(mean(first.flat().concat(second,tail).map(x=>x.grade)),3);
      return mode==='documents'?component(800-(g-1)*50,800,'서류 200점이 필요합니다.'):finish(1000-(g-1)*62.5);
    }
  }
  return hold('전형 산식을 확인해 주세요.');
}
