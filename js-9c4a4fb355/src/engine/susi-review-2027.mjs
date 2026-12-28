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
const weightedByCredit = (rows, fn) => sum(rows.map(x=>fn(x)*x.credit))/sum(rows.map(x=>x.credit));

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
  const termAware=['tongmyong','shinhan','sangji','woosong','mmu','kornu','sehan'].includes(kind);
  const fullGraduates=['tongmyong','shinhan','mmu','kornu','sehan','hanseo'].includes(kind);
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
    case 'dongyang': {
      const selected=takeCourses(select(L,['국','수','영','사','과']),convert(select(C,['국','수','영','사','과']),[1,2,3]),15,15,gradePoint,input.completeTranscript);
      if (selected.length!==15) return need(15);
      if (!hasAttendance) return hold('미인정 결석일수를 확인해 주세요.');
      const band=config.bands.findIndex(x=>round(average(grades(selected)),1)<=x);
      const attendancePoints=(mode==='second'?[40,33,26,19,12]:[10,8,6,4,3])[Math.min(attendance,4)];
      return finish((config.points[band]+attendancePoints)*10,1);
    }
    case 'kyungwoon': {
      const converted=convert(career,[1,3,5]);
      const groups=[[core,6,3],[['사','과','한'],3,2]];
      const selected=groups.flatMap(([tags,count,cap])=>takeCourses(select(academic,tags),select(converted,tags),count,cap,gradePoint,input.completeTranscript));
      if (selected.length!==9) return need(9);
      const score=540-(sum(grades(selected))-9)*3;
      if (!hasAttendance) return {...finish(score,1),max:540,scoreLabel:'교과 성분',note:'전형 총점 보류 — 미인정 결석 기준 출석점수(60점)를 확인해 주세요.'};
      return finish(score+60-Math.min(attendance,12),1);
    }
    case 'gimcheon': {
      const graded=select(L,['국','수','영','사','과']);
      const converted=convert(select(C,['국','수','영','사','과']),[1,3,5]);
      const pool=tag=>takeCourses(select(graded,[tag]),select(converted,[tag]),2,1,gradePoint,input.completeTranscript);
      const coreRows=core.flatMap(pool);
      const extra=['사','과'].map(pool).filter(rows=>rows.length===2);
      if (coreRows.length!==6 || !extra.length) return need(8);
      if (coreRows.concat(extra.flat()).some(x=>!Number.isInteger(x.credit)||x.credit<1)) return hold('교과별 이수단위를 입력해 주세요.');
      const choose=fn=>extra.slice().sort((a,b)=>fn(b)-fn(a))[0];
      const side=choose(rows=>weightedByCredit(rows,unitScore));
      if (side!==choose(rows=>weightedByCredit(rows,gradePoint))) return hold('사회·과학 교과 선택이 환산 기준에 따라 달라집니다.');
      return finish(round(weightedByCredit(coreRows.concat(side),unitScore))*10);
    }
    case 'kornu': {
      const rows=academic.concat(convert(career,[2,4,6])).map(x=>({...x,group:history(x)}));
      const byYear=[1,2,3].map(year=>{
        const semester=rows.filter(x=>x.term.startsWith(String(year)));
        const chosen=scored(['국','수','영','사','과'].map(tag=>select(semester,[tag])).filter(x=>x.length)
          .map(x=>({grade:average(grades(x))})),gradePoint,3);
        if (chosen.length<3 && !input.completeTranscript) return null;
        return (sum(grades(chosen))+(3-chosen.length)*9)/3;
      });
      if (byYear.some(x=>x==null)) return hold('세 학년 각각 우수 3개 교과를 확인할 수 있는 과목별 학기와 등급이 필요합니다.');
      const final=round(sum(byYear.map((x,i)=>x*[.3,.35,.35][i])),3);
      const band=config.bands.findIndex(x=>final<=x);
      const lower=band===0?1:round(config.bands[band-1]+.01);
      if (band<0 || final<lower) return hold('산출등급이 공식 반영 구간 사이에 있습니다. 구간 적용 기준을 확인해 주세요.');
      return finish(config.points[band]);
    }
    case 'nambu': {
      if (!hasAttendance) return hold('미인정 결석일수를 입력해 주세요.');
      if (!academic.length || academic.some(x=>!Number.isInteger(x.credit)||x.credit<1)) return hold('반영 교과 전 과목의 이수단위와 등급을 확인해 주세요.');
      if (career.length<3 && !input.completeTranscript) return hold('진로선택 3과목 또는 전체 성적표 확인이 필요합니다.');
      const careerPoints=['A','B','C'].map((x,i)=>[x,[10,6,2][i]]);
      const bonus=career.map(x=>careerPoints.find(([tag])=>tag===x.achievement)[1]).sort((a,b)=>b-a).slice(0,3);
      const averageGrade=round(weightedByCredit(academic,x=>x.grade));
      const units=sum(academic.map(x=>x.credit));
      const score=Math.min(900,config.points[Math.floor(averageGrade)-1]+(units>=70?20:0)+round((sum(bonus)+(3-bonus.length)*2)/3));
      const band=[0,2,4,6,8,10].findIndex(x=>attendance<=x);
      return finish(score+(band<0?50:[100,92,84,76,68,60][band]));
    }
    case 'sehan': {
      if (career.length) return hold('진로선택이 포함된 경우 공식 등급표의 과목 선발 적용을 확인해 주세요.');
      const one=scored(academic.filter(x=>x.term.startsWith('1-')),gradePoint,4);
      const later=scored(academic.filter(x=>!x.term.startsWith('1-')),gradePoint,6);
      if (one.length!==4 || later.length!==6) return need(10);
      const final=round(average(grades(one))*.4+average(grades(later))*.6);
      return finish(config.points[Math.ceil(final)-1]);
    }
    case 'jungwon': {
      const eligibleCareer=dept==='간호학과' ? [] : convert(career,[3,5,7]);
      const pool=academic.concat(eligibleCareer).map(x=>({...x,group:history(x)}));
      const picks=['국','수','영','사','과'].map(tag=>scored(select(pool,[tag]),gradePoint,2));
      if (picks.some(rows=>rows.length===1) && !input.completeTranscript) return hold('누락 교과군의 과목을 확인해 주세요.');
      const eligible=picks.filter(rows=>rows.length===2);
      if (eligible.length<2) return need(4);
      if (eligible.flat().some(x=>!Number.isInteger(x.credit)||x.credit<1)) return hold('선택 교과의 이수단위를 확인해 주세요.');
      const top=eligible.map(rows=>round(weightedByCredit(rows,unitScore),3)).sort((a,b)=>b-a).slice(0,2);
      if (mode==='interview60') {
        const isSixty=['간호학과','스포츠산업학부','스포츠과학부'].includes(dept);
        const score=isSixty?sum(top)*9+60:sum(top)*13+20;
        return {...finish(score,3),max:isSixty?600:800,scoreLabel:'교과 성분'};
      }
      return finish(sum(top)*15+100,3);
    }
    case 'hanseo': {
      if (!hasAttendance) return hold('지각·조퇴를 제외한 미인정 결석일수를 입력해 주세요.');
      const groups=[['국'],['영','외'],['수'],['사','과']];
      const chosen=groups.flatMap(tags=>takeCourses(select(L,tags),[],2,0,gradePoint,input.completeTranscript));
      const careers=scored(C,x=>({'A':9.5,'B':6.5,'C':3})[x.achievement],2);
      if (chosen.length!==8 || careers.length<2 && !input.completeTranscript) return need(10);
      const total=sum(chosen.map(unitScore))+sum(careers.map(x=>({'A':9.5,'B':6.5,'C':3})[x.achievement]))+(2-careers.length)*2;
      const attendanceBand=[0,4,8,11,15,19,Infinity].findIndex(x=>attendance<=x);
      return finish(Math.floor((total/10)*1000+1e-8)/1000*45+[50,49,47,45,40,36,30][attendanceBand],3);
    }
    case 'ulsan': {
      if (academic.some(x=>!Number.isInteger(x.credit)||x.credit<1)) return hold('반영 교과별 이수단위를 입력해 주세요.');
      const chosen=[['국'],['수'],['영'],['사','과','한']].flatMap(tags=>scored(select(academic,tags).filter(x=>x.credit>=2),gradePoint,3));
      const best=scored(chosen,gradePoint,10);
      if (best.length!==10) return need(10);
      const band=config.bands.findIndex(x=>average(grades(best))<=x);
      return {...finish(config.points[band]),scoreLabel:'공통·일반선택 교과 성분'};
    }
    case 'wonkwang': {
      if (!hasAttendance) return hold('지각·조퇴·결과를 제외한 미인정 결석일수를 입력해 주세요.');
      const converted=convert(career,[1,3,5]);
      if (!academic.length || !converted.length) return hold('2015 개정교육과정 성적은 공통·일반 및 진로선택 과목이 필요합니다.');
      const selected=academic.concat(converted);
      if (selected.some(x=>!Number.isInteger(x.credit)||x.credit<1)) return hold('반영 교과별 이수단위를 입력해 주세요.');
      const band=[3,6,15,30,49,Infinity].findIndex(x=>attendance<=x);
      return finish(500+(9-weightedByCredit(academic,x=>x.grade))*8.75+
        (9-weightedByCredit(converted,x=>x.grade))*2.5+[10,8,6,4,2,0][band]);
    }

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
      if (config.max===700 || config.max===500) {
        const air=config.max===500;
        const tail=air?[290,280,270,260,250]:[440,430,420];
        const score=g<2 ? config.max
          : g>=7 ? tail[Math.floor((g-7)*(air?2:1)+1e-7)]
          : config.max-10*(1+Math.floor((g-2)*(air?4:5)+1e-7));
        return {...finish(score),scoreLabel:'교과 성분'};
      }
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
