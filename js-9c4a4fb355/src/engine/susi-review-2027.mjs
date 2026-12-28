import { subjectGroup } from './susi-512.mjs';

const core = ['국','수','영'];
const main = [...core,'사','과','한'];
const sum = xs => xs.reduce((a,b)=>a+b,0);
const round = (n,d=2) => Math.round((n+1e-9)*10**d)/10**d;
const average = xs => sum(xs)/xs.length;
const scored = (rows, fn, count) => [...rows].sort((a,b)=>fn(b)-fn(a) || (b.credit ?? 0)-(a.credit ?? 0)).slice(0,count);
const select = (rows,groups) => rows.filter(x=>groups.includes(x.group));
const convert = (rows,grades) => rows.map(x=>({...x,grade:grades['ABC'.indexOf(x.achievement)]}));
const hold = reason => ({status:'need-input',label:'계산 보류 — '+reason});
const grades = xs => xs.map(x=>x.grade);
const history = x => x.group === '한' ? '사' : x.group;
const gradePoint = x => -x.grade;

function takeCourses(academic, career, count, cap, fn, complete, fallback) {
  const selected=scored(academic.concat(scored(career,fn,cap)),fn,count);
  if (selected.length >= count || !complete) return selected;
  return selected.concat(Array.from({length:count-selected.length},()=>({grade:9,credit:1,synthetic:true,points:fallback})));
}

function withCoreQuota(academic,career,count,quota,groups,fn) {
  const choices=[];
  for (let careers=0; careers<=2; careers++) {
    const fixedA=scored(select(academic,groups),fn,quota-careers);
    const fixedC=scored(select(career,groups),fn,careers);
    if (fixedA.length!==quota-careers || fixedC.length!==careers) continue;
    const fixed=fixedA.concat(fixedC);
    const pool=academic.filter(r=>!fixed.includes(r)).concat(scored(career.filter(r=>!fixed.includes(r)),fn,2-careers));
    const result=fixed.concat(scored(pool,fn,count-quota));
    if (result.length===count) choices.push(result);
  }
  return choices.sort((a,b)=>sum(b.map(fn))-sum(a.map(fn)))[0];
}

export function reviewGyogwa(program,input,dept) {
  const config=program.gyogwa;
  if (config.method!=='review-2027') return null;
  const {kind,mode}=config;
  const termAware=['tongmyong','shinhan','sangji','woosong','mmu'].includes(kind);
  const fullGraduates=['tongmyong','shinhan','mmu'].includes(kind);
  const subjects=(input.subjects ?? []).map(x=>({...x,group:x.name==='한국사'?'한':subjectGroup(x.group)}));
  if (!subjects.length || subjects.some(x=>!x.group || (x.achievement==null ? !Number.isInteger(x.grade) || x.grade<1 || x.grade>9 : !/^[ABC]$/.test(x.achievement)))) return hold('교과와 석차등급 또는 진로선택 성취도를 확인해 주세요.');
  if (subjects.some(x=>x.professional)) return hold('전문교과 또는 특성화고의 별도 산식은 확인이 필요합니다.');
  if (termAware && subjects.some(x=>!/^([123])-[12]$/.test(x.term ?? ''))) return hold('과목별 학기를 입력해 주세요. 예: 2,4,국,2-1');
  if (fullGraduates && input.graduated !== true && subjects.some(x=>x.term==='3-2')) return hold('3학년 2학기 반영 여부를 확인하려면 졸업 여부가 필요합니다.');
  const all=subjects.filter(x=>x.term!=='3-2' || fullGraduates && input.graduated===true);
  const L=all.filter(x=>x.achievement==null), C=all.filter(x=>x.achievement!=null);
  const academic=select(L,main), career=select(C,main);
  const attendance=input.absent;
  const hasAttendance=Number.isInteger(attendance) && attendance>=0;
  const finish=(n,digits=2)=>({status:'ok',score:round(n,digits),digits,max:config.max,source:program.source,note:config.note});
  const need = n => hold('반영 과목 '+n+'개의 입력이 필요합니다. 과목 부족 보정은 전체 성적표가 확인된 경우만 적용합니다.');
  const unitScore = x => config.points[x.grade-1];

  switch (kind) {
    case 'mmu': {
      const weights=config.deptWeights[dept];
      if (!weights) return hold('건강진단 또는 모집단위별 교과·수능 기준을 확인해 주세요.');
      if (typeof input.graduated!=='boolean') return hold('출결 산정 기간을 정하려면 졸업 여부가 필요합니다.');
      if (!hasAttendance) return hold('결과·지각·조퇴를 합산 환산한 미인정 결석일수가 필요합니다.');
      const groups=[['국'],['수'],['영'],['과','사','한']].map(tags=>select(academic,tags));
      if (groups.some(rows=>!rows.length) && !input.completeTranscript) return hold('국어·수학·영어·과학/사회 교과군을 확인해 주세요.');
      if (academic.some(x=>!Number.isInteger(x.credit) || x.credit<1)) return hold('석차등급 과목의 이수단위를 확인해 주세요.');
      const components=groups.map(rows=>{
        const grade=rows.length ? round(sum(rows.map(x=>x.grade*x.credit))/sum(rows.map(x=>x.credit))) : 9;
        return round(900*(1-(grade-1)/8));
      });
      const days=input.graduated ? 120 : 100;
      return finish(sum(components.map((value,i)=>value*weights[i]))+round(100*(1-Math.min(attendance,days)/days)));
    }
    case 'daejin': {
      const chosen=takeCourses(academic,convert(career,[1,2,4]),18,8,gradePoint,input.completeTranscript);
      if (chosen.length!==18) return need(18);
      if (chosen.some(x=>!Number.isInteger(x.credit) || x.credit<1)) return hold('반영 과목별 이수단위를 확인해 주세요.');
      const grade=sum(chosen.map(x=>x.grade*x.credit))/sum(chosen.map(x=>x.credit));
      const thousand=Math.round(grade*1000);
      if (Math.abs(grade*1000-thousand)>1e-7) return hold('평균등급을 30단계 표에 대입할 때의 소수점 처리 기준을 확인해 주세요.');
      const band=config.bands.findIndex(value=>thousand<=value);
      return { ...finish(config.points[band]*7), scoreLabel:'교과 성분 (700점 기준)' };
    }

    case 'silla': {
      const chosen=takeCourses(academic,convert(C,[1,3,5]),10,3,unitScore,input.completeTranscript,84);
      if (chosen.length!==10) return need(10);
      return finish(sum(chosen.map(x=>x.points ?? unitScore(x))),1);
    }
    case 'inje': {
      if (C.some(x=>!['체육','예술'].includes(x.group))) return hold('진로선택 반영 한도가 요강의 변경표와 산식 본문에서 달라 확인이 필요합니다.');
      const common=core.flatMap(g=>scored(select(L,[g]),gradePoint,2));
      const others=scored(L.filter(x=>!core.includes(x.group) && !['체육','예술'].includes(x.group)),gradePoint,4);
      if (common.length!==6 || others.length!==4) return need(10);
      return finish(100-(sum(grades(common.concat(others)))-10)*0.65);
    }
    case 'hyupsung': {
      if (C.length) return hold('진로선택 대체 과목의 교과군 귀속을 확인해 주세요.');
      if (academic.some(x=>!Number.isInteger(x.credit) || x.credit<1)) return hold('과목별 이수단위를 확인해 주세요.');
      const eligible=academic.filter(x=>x.credit>=2);
      const chosen=[[['국','수'],5],[['영'],4],[['사','과','한'],5]]
        .flatMap(([groups,n])=>scored(select(eligible,groups),unitScore,n));
      if (chosen.length!==14) return need(14);
      return finish(average(chosen.map(unitScore)));
    }
    case 'namseoul': {
      const regular=scored(academic,unitScore,12);
      const careerCourses=scored(convert(career,[1,3,5]),unitScore,3);
      if (regular.length!==12 || careerCourses.length!==3) return hold('공통·일반선택 12과목과 진로선택 3과목을 확인해 주세요. 부족 과목의 최저점 처리는 별도입니다.');
      return { ...finish(average(regular.concat(careerCourses).map(unitScore))*9), scoreLabel:'교과 성분 (900점 기준)' };
    }
    case 'dhu': {
      const careerCourses=scored(convert(select(C,['국','수','영','사','과']),[1,2,3]),unitScore,3)
        .map(x=>({...x,credit:2}));
      const regular=[...academic].sort((a,b)=>a.grade-b.grade || a.credit-b.credit).slice(0,12-careerCourses.length);
      if (regular.length+careerCourses.length!==12) return need(12);
      if (regular.some(x=>!Number.isInteger(x.credit) || x.credit<1)) return hold('공통·일반선택 과목의 이수단위를 확인해 주세요.');
      const chosen=regular.concat(careerCourses);
      return { ...finish(900+sum(chosen.map(x=>unitScore(x)*x.credit))/sum(chosen.map(x=>x.credit))),
        scoreLabel:'교과 환산 성분 (100% 환산 기준)' };
    }

    case 'busan': {
      const allowed=[...main,'외'];
      const chos=withCoreQuota(select(L,allowed),convert(select(C,allowed),[1,3,5]),10,3,core,unitScore);
      return chos ? finish(sum(chos.map(unitScore))) : need(10);
    }
    case 'tongmyong': {
      const chos=withCoreQuota(academic,convert(career,[1,3,5]),8,3,core,unitScore);
      if (!chos) return need(8);
      return finish(Math.floor(average(chos.map(unitScore))*1e4+1e-7)/1e4,4);
    }
    case 'pyeongtaek': {
      const count=mode==='recommend'?3:9, cap=mode==='recommend'?1:3;
      const chosen=takeCourses(academic,convert(career,[1,2,4]),count,cap,gradePoint,input.completeTranscript);
      if (chosen.length<count) return need(count);
      const gradeBand=Math.floor(Math.floor(average(grades(chosen))*100+1e-7)/100);
      return finish(config.points[gradeBand-1]);
    }
    case 'joongbu': {
      const chosen=takeCourses(academic,convert(career,[2,4,6]),10,10,gradePoint,input.completeTranscript);
      if (chosen.length<10) return need(10);
      const g=round(average(grades(chosen)),1);
      if (g<2) return finish(1000);
      if (g>=7) return finish(config.points[Math.floor(g)-7]);
      return finish(980-20*Math.floor((g-2)*5+1e-7));
    }
    case 'shinhan': {
      if (new Set(academic.map(x=>x.term)).size<3) return hold('학교생활기록부가 있는 3개 이상 학기를 확인해 주세요.');
      const gc = x=>x.achievement ? [99,96,82]['ABC'.indexOf(x.achievement)] : unitScore(x);
      const base=takeCourses(academic,[],10,0,gc,input.completeTranscript);
      const withCareer=takeCourses(academic,career,10,2,gc,false);
      if (withCareer.filter(x=>x.achievement).length===1 && sum(withCareer.map(gc))>sum(base.map(gc))) return hold('진로선택 1과목만 선택될 때 10과목 구성 해석이 필요합니다.');
      if (base.length<10 && (withCareer.length<10 || withCareer.filter(x=>x.achievement).length!==2)) return need(10);
      const b=base.length===10 ? sum(base.map(gc)) : 0;
      const alt=withCareer.length===10 && withCareer.filter(x=>x.achievement).length!==1 ? sum(withCareer.map(gc)) : 0;
      return finish(Math.max(b,alt),4);
    }
    case 'semyung': {
      const medical=dept.includes('한의예'), nursing=dept.includes('간호');
      const allScored=select(L,[...main,'기','외','한문']);
      let selected;
      if (medical) {
        selected=scored(core.flatMap(tag=>scored(select(academic,[tag]),gradePoint,6)),gradePoint,15)
          .concat(scored(['사','과'].flatMap(tag=>scored(academic.filter(x=>history(x)===tag),gradePoint,3)),gradePoint,5));
      } else if (nursing) {
        selected=core.flatMap(tag=>takeCourses(select(academic,[tag]),[],4,0,gradePoint,input.completeTranscript))
          .concat(takeCourses(select(academic,['사','과','한']),[],3,0,gradePoint,input.completeTranscript));
        if (selected.length<15) return need(15);
      } else {
        selected=takeCourses(allScored,[],10,0,gradePoint,input.completeTranscript);
        if (selected.length<10) return need(10);
      }
      return selected.length ? finish(1100-100*round(average(grades(selected))),1) : need(1);
    }
    case 'sunmoon': {
      const chosen=takeCourses(academic,[],12,0,gradePoint,input.completeTranscript);
      if (chosen.length<12) return need(12);
      const pcs=x=>[9.5,7.5,5.5]['ABC'.indexOf(x.achievement)];
      const added=scored(C,pcs,3);
      if (added.length!==3) return hold('진로선택 3과목 미만의 분모와 현 교육과정 적용 조건 확인이 필요합니다.');
      return finish((sum(chosen.map(unitScore))+sum(added.map(pcs)))/15*100);
    }
    case 'sangji': {
      if (!hasAttendance) return hold('미인정 결석일수와 지각·조퇴·결과 환산분을 확인해 주세요.');
      const medical=dept.includes('한의예'), quota=medical?5:2, target=medical?15:10;
      const picked=[];
      for (const term of ['1-1','1-2','2-1','2-2','3-1']) {
        const candidates=academic.filter(x=>x.term===term);
        const unique=['국','수','영','사','과'].flatMap(tag=>scored(candidates.filter(x=>history(x)===tag),gradePoint,1));
        picked.push(...scored(unique,gradePoint,quota));
      }
      const chosen=picked.concat(scored(convert(career,[1,3,6]),gradePoint,3));
      if (chosen.length<target || chosen.some(x=>!Number.isFinite(x.credit)||x.credit<=0)) return hold('학기별 과목과 이수단위가 부족합니다.');
      const grade=round(sum(chosen.map(x=>x.grade*x.credit))/sum(chosen.map(x=>x.credit)));
      const penalty=attendance<=3?0:attendance<=6?5:attendance<=10?10:attendance<=19?15:25;
      return finish((grade===9 ? 0 : (105-5*grade)*10)-penalty);
    }
    case 'cku': {
      if (!hasAttendance) return hold('미인정 결석일수를 확인해 주세요.');
      const medical=/의예|의학과|간호/.test(dept);
      if (medical && !input.completeTranscript) return hold('의학·간호는 지정 교과의 전체 과목을 반영하므로 입력 범위 확인이 필요합니다.');
      const gradeset=medical ? [...core,'과'] : main;
      const ordinary=select(academic,gradeset), converted=convert(select(career,gradeset),[1,2,4]);
      const limit=medical ? ordinary.length+converted.length : 12;
      const chosen=takeCourses(ordinary,converted,limit,medical?Infinity:2,gradePoint,false);
      if ((!medical && chosen.length<12 && !input.completeTranscript) || !chosen.length || chosen.some(x=>!Number.isFinite(x.credit)||x.credit<=0)) return hold('반영 과목과 과목별 이수단위가 필요합니다.');
      const avg=sum(chosen.map(x=>x.grade*x.credit))/sum(chosen.map(x=>x.credit));
      const attendancePoints=attendance<=3?100:attendance<=5?97:attendance<=10?94:attendance<=15?91:attendance<=20?88:attendance<=25?85:80;
      return finish(630+((9-avg)/8)*270+attendancePoints);
    }
    case 'woosong': {
      if (!hasAttendance) return hold('미인정 결석일수를 확인해 주세요.');
      if (all.some(x=>!Number.isFinite(x.credit)||x.credit<=0)) return hold('가산 이수단위 확인을 위해 전체 교과 이수단위를 입력해 주세요.');
      const categorized = x=>x.group==='한문' ? '국' : x.group==='외' ? '영' : history(x);
      const group=gs=>L.filter(x=>gs.includes(categorized(x)));
      const fixed=[['국'],['수','영'],['사','과']].flatMap(groups=>scored(group(groups),gradePoint,2));
      if (fixed.length!==6) return hold('국어, 수학·영어, 사회·과학군에서 각각 2개 과목이 필요합니다.');
      const best=scored(group(['국','수','영','사','과']).filter(x=>!fixed.includes(x)),gradePoint,6);
      if (best.length!==6) return need(12);
      const termCredits=sum(all.filter(x=>core.includes(x.group)).map(x=>x.credit));
      const caValues=x=>[3,1.5,.5]['ABC'.indexOf(x.achievement)];
      const careerAdd=4+sum(scored(C.filter(x=>['국','수','영','사','과'].includes(categorized(x))),caValues,2).map(caValues));
      const g=round(average(grades(fixed.concat(best))));
      const points=900-(g-1)*20-60+(termCredits>=50?50:0)+careerAdd;
      return finish(points+Math.max(0,100-Math.max(0,attendance-3)*3),1);
    }
    default:
      return hold('전형 산식 근거를 확인해 주세요.');
  }
}
