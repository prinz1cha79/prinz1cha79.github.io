import { subjectGroup } from './susi-512.mjs';
import { TAM_SUB } from './student.mjs';

const core=['국','수','영','사','과'];
const academic=[...core,'한'];
const validGrade=g=>Number.isInteger(g)&&g>=1&&g<=9;
const gradeOrder=(a,b)=>a.grade-b.grade||b.credit-a.credit;
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const avg=xs=>sum(xs)/xs.length;
const weighted=(rows,points)=>sum(rows.map(x=>points[x.grade-1]*x.credit))/sum(rows.map(x=>x.credit));
const band=(grade,table)=>table['ABC'.indexOf(grade)];
const round=(value,digits)=>Math.round((value+1e-9)*10**digits)/10**digits;
const hold=reason=>({status:'need-input',ok:null,label:'계산 보류 — '+reason});
const missing='반영 학년의 교과 및 과목별 성적을 확인해 주세요.';
const graduation='졸업 여부를 확인해 주세요.';
const years=['1','2','3'];

const educationKinds=new Set(['seoul-edu','gyeongin-edu','gwangju-edu']);
const educationPoints=[8,7,6,5,4,3,2,1,0];
const gwangjuPoints=[100,95,90,85,80,75,70,40,0];
const eduAchievement=['A','B','C','D','E'];
const terms=['1-1','1-2','2-1','2-2','3-1','3-2'];

function educationGyogwa(program,input) {
  const rule=program.gyogwa;
  if (typeof input.graduated!=='boolean') return hold(graduation);
  const seoul=rule.kind==='seoul-edu';
  if (seoul&&input.graduated) return hold('학교장추천은 해당 학년도 국내 고교 졸업예정자 전형입니다.');
  if (input.completeTranscript!==true) return hold('반영 대상 전 과목 입력 여부를 확인해 주세요.');
  const included=terms.slice(0,input.graduated?6:5);
  const supplied=input.subjects??[];
  if (supplied.some(x=>!terms.includes(x.term))) return hold('과목별 학기를 확인해 주세요.');
  const rows=supplied.filter(x=>included.includes(x.term));
  if (rows.some(x=>!Number.isInteger(x.credit)||x.credit<1||
      (!validGrade(x.grade)&&(!eduAchievement.includes(x.achievement)||(['D','E'].includes(x.achievement)&&!x.professional))))) {
    return hold('석차등급 또는 성취도, 이수단위 및 5단계 성취평가 구분을 확인해 주세요.');
  }
  if (included.some(term=>!rows.some(x=>x.term===term))) return hold('해당 반영 학기의 교과 성적을 확인해 주세요.');
  if (seoul&&rows.some(x=>x.professional&&!x.achievementOnly)) return hold('전문교과가 진로선택인지 별도 성취평가 과목인지 확인해 주세요.');
  const gwangju=rule.kind==='gwangju-edu';
  const values=gwangju?gwangjuPoints:educationPoints;
  const achievement=gwangju?[95,85,75,40,0]:[8,6,4,2,0];
  const point=x=>validGrade(x.grade)?values[x.grade-1]:achievement[eduAchievement.indexOf(x.achievement)];
  const average=xs=>sum(xs.map(x=>point(x)*x.credit))/sum(xs.map(x=>x.credit));
  let score;
  if (seoul) {
    const isCareer=x=>!validGrade(x.grade)&&!x.achievementOnly;
    const main=rows.filter(x=>!isCareer(x)), career=rows.filter(isCareer);
    if (!main.length||!career.length) return hold('비진로 교과와 진로선택 양쪽의 성적이 필요합니다.');
    score=round(500+25*average(main),4)+round(80+2.5*average(career),4);
  } else {
    score=gwangju?average(rows):(600+50*average(rows))*.7;
  }
  return {status:'ok',score:round(score,rule.digits),max:rule.max,digits:rule.digits,source:program.source,
    scoreLabel:gwangju?'교과 산출 척도':'교과 성분',note:'전형 총점 보류 — '+rule.component};
}

export function verifiedGyogwa(program,input,dept) {
  const rule=program.gyogwa;
  if (educationKinds.has(rule.kind)) return educationGyogwa(program,input);
  if (rule.hold) return hold(rule.hold);
  if (rule.graduateTerms&&typeof input.graduated!=='boolean') return hold(graduation);
  if (input.completeTranscript!==true) return hold('반영 대상 전체 과목이 입력되었는지 확인해 주세요.');
  const supplied=input.subjects??[];
  if (!supplied.length||supplied.some(x=>!x.group||!Number.isInteger(x.credit)||x.credit<1||!/^([123])-[12]$/.test(x.term??'')||
      (x.achievement ? !['A','B','C'].includes(x.achievement) : !validGrade(x.grade)))) return hold('과목별 교과군·등급·이수단위·학기를 확인해 주세요.');
  const rows=supplied.filter(x=>x.term!=='3-2'||(rule.graduateTerms&&input.graduated)).map(x=>({...x,group:subjectGroup(x.group)}));
  if (rows.some(x=>x.professional)) return hold('전문교과 귀속과 변환 기준을 확인해 주세요.');
  const graded=rows.filter(x=>!x.achievement), career=rows.filter(x=>x.achievement&&!x.achievementOnly);
  const on=(list,groups)=>list.filter(x=>groups.includes(x.group));
  const byYear=(list,n)=>years.map(year=>list.filter(x=>x.term.startsWith(year)).sort(gradeOrder).slice(0,n));
  const asGrade=(list,table)=>list.map(x=>({...x,grade:band(x.achievement,table)}));
  const max=rule.max;
  const finish=(score,extra={})=>({
    status:'ok',score:round(score,rule.digits??2),max,digits:rule.digits,source:program.source,
    scoreLabel:rule.component?'교과 성분':'전형 환산점수',
    note:rule.component?'전형 총점 보류 — '+rule.component:rule.note,
    ...extra
  });

  switch(rule.kind) {
    case 'handong': {
      const main=on(graded,academic).sort(gradeOrder).slice(0,10);
      const c=on(asGrade(career,[1,2,3]),academic).sort(gradeOrder).slice(0,3);
      if (!main.length) return hold(missing);
      const base=avg(main.map(x=>[100,96,89,77,60,40,23,11,0][x.grade-1]));
      return finish(c.length ? 8*base+2*avg(c.map(x=>[100,90,80][x.grade-1])) : 10*base);
    }
    case 'flower': {
      const pool=on(graded.concat(asGrade(career,[2,4,6])),academic);
      const points=[10,9,8,7,6,5,4,3,1];
      if (dept==='간호학과') {
        const groups=byYear(pool,3);
        const credits=sum(groups.flat().map(x=>x.credit));
        if (groups.some(xs=>xs.length!==3)||credits<27) return hold('간호 학년별 3과목 및 27단위 미만 보정에 필요한 근거를 확인해 주세요.');
        return finish(sum(groups.map((xs,i)=>weighted(xs,points)*[20,15,15][i]))*max/500);
      }
      if (pool.length<8) return hold('자율전공 교과 상위 8과목을 확인해 주세요.');
      return finish(weighted(pool.sort(gradeOrder).slice(0,8),points)*max/10);
    }
    case 'jesus': {
      if (!Number.isInteger(input.absent)||input.absent<0) return hold('미인정 지각·조퇴·결과 합계 3회당 1일을 포함한 결석일수를 입력해 주세요.');
      const main=on(graded,core);
      const eligible=rows.filter(x=>!x.achievement||x.achievementOnly);
      if (!main.length || !eligible.length) return hold(missing);
      const ambiguous=career.some(x=>['체육','예술'].includes(x.group));
      if (ambiguous) return hold('체육·예술의 성취평가와 진로선택을 구분해 주세요.');
      const credits=xs=>sum(xs.map(x=>x.credit));
      const fallback=2*credits(main)<credits(eligible);
      if (fallback!==(2*credits(main)<credits(rows))) return hold('진로선택이 총 이수단위에 포함되는지에 따라 50% 적용 결과가 달라집니다.');
      const pool=fallback?graded.concat(asGrade(on(rows.filter(x=>x.achievement&&x.achievementOnly),['체육','예술']),[2,5,8])):main;
      if (fallback&&eligible.length!==pool.length) return hold('50% 미만 전과목 반영에 필요한 성취평가 유형을 확인해 주세요.');
      const score=840+60*weighted(pool,[9.8,8.8,7.8,6.8,5.8,4.8,3.8,2.8,0])/9.8;
      const deduction=[2,6,15,30,Infinity].findIndex(limit=>input.absent<=limit);
      return finish(round(score,3)+100-deduction);
    }
    case 'incheon': {
      const counts=dept==='자유전공'?6:8;
      const groups=byYear(on(graded,academic),counts);
      if (groups.slice(0,2).some(xs=>!xs.length)) return hold(missing);
      const weights=groups[2].length?[.2,.4,.4]:[.4,.6,0];
      const normal=sum(groups.map((xs,i)=>xs.length?weighted(xs,[100,98,96,94,92,90,70,40,0])*weights[i]:0));
      const c=on(asGrade(career,[1,2,3]),core).sort(gradeOrder).slice(0,2);
      const bonus=c.length===2?avg(c.map(x=>[1.5,1,.5][x.grade-1])):0;
      const score=normal*max/100+bonus;
      if (score>max+1e-8) return hold('진로 가산 후 교과 배점을 초과하여 상한 규정을 확인해야 합니다.');
      return finish(score);
    }
    case 'changwon': {
      const c=asGrade(career,[1,4,7]).sort((a,b)=>a.grade-b.grade||(a.grade===1?b.credit-a.credit:a.credit-b.credit)).slice(0,3);
      const pool=graded.concat(c);
      if (!pool.length) return hold(missing);
      return finish(weighted(pool,[600,594,588,582,570,558,546,542,540]));
    }
    case 'presbyterian': {
      const mapped=[];
      for (const x of on(career,core)) {
        if (!Array.isArray(x.ratio)||x.ratio.length!==3||x.ratio.some(v=>!Number.isFinite(v)||v<0)||Math.abs(sum(x.ratio)-100)>.051) return hold('진로선택 A·B·C 성취도별 분포비율이 필요합니다.');
        const [a,b]=x.ratio;
        const toGrade=p=>[4,11,23,40,60,77,89,96,100].findIndex(l=>p<=l)+1;
        const g=x.achievement==='A'?2+a/100:x.achievement==='B'?toGrade(a)+(a+b)/100:toGrade(a+b)+1;
        if (!validGrade(Math.ceil(g))) return hold('진로 환산 등급 범위를 확인해 주세요.');
        mapped.push({...x,grade:Math.ceil(g)});
      }
      const pool=on(graded,core).concat(mapped);
      const groups=years.map(y=>['국','영','수','탐'].map(k=>pool.filter(x=>x.term.startsWith(y)&&(k==='탐'?['사','과'].includes(x.group):k===x.group)).sort(gradeOrder)[0]));
      if (groups.flat().some(x=>!x)) return hold('각 학년의 국어·영어·수학·사회 또는 과학 반영 과목이 필요합니다.');
      return finish(sum(groups.map((xs,i)=>avg(xs.map(x=>640-32*(x.grade-1)))*[.2,.4,.4][i])));
    }
    case 'bible': {
      const available=on(graded,core);
      const selected=dept==='간호학과'?available:['국','수','영','탐'].flatMap(k=>available.filter(x=>k==='탐'?['사','과'].includes(x.group):x.group===k).sort(gradeOrder).slice(0,2));
      if (!selected.length||(dept!=='간호학과'&&selected.length!==8)) return hold('반영 과목 누락과 부족 과목의 단위 처리를 확인해 주세요.');
      const mean=round(weighted(selected,[1,2,3,4,5,6,7,8,9]),2);
      if (!validGrade(mean)) return hold('소수 평점의 교과 점수 구간과 공식 예시의 반올림을 확인해 주세요.');
      return finish((max===800?[800,796,792,788,784,779,774,768,760]:[700,696,692,688,684,679,674,668,658])[mean-1]);
    }
    default:
      return hold('확인된 산식이 없습니다.');
  }
}

const subjectKey=s=>String(s??'').normalize('NFKC').replace(/[\s·]/g,'');
const permitted=new Set(TAM_SUB.map(subjectKey));

export function verifiedChoi(program,stu,dept) {
  const rule=program.gyogwa;
  if (rule.hold) return hold(rule.hold);
  if (!rule.min || (rule.min==='bible'&&dept!=='간호학과')) return {status:'none',ok:true,label:'수능최저학력기준 없음(요강 확인)'};
  const entries=[stu.ko,stu.ma,stu.t1,stu.t2];
  const names=entries.slice(2).map(t=>subjectKey(t?.sub));
  if (!validGrade(stu.en)||entries.some(x=>!validGrade(x?.g)||x.gradeInferred===true)||
      names.some(n=>!permitted.has(n))||names[0]===names[1]) return hold('성적표 등급과 서로 다른 사탐·과탐 두 과목을 확인해 주세요.');
  if (rule.min==='seoul-edu'||rule.min==='gyeongin-edu') {
    if (!validGrade(stu.hi)||stu.absentAreas?.some(k=>['ko','ma','en','hi','t1','t2'].includes(k))) return hold('필수 응시 영역과 한국사 성적표 등급을 확인해 주세요.');
    const seoul=rule.min==='seoul-edu';
    const tam=seoul?(stu.t1.g+stu.t2.g)/2:Math.min(stu.t1.g,stu.t2.g);
    const grades=[stu.ko.g,stu.ma.g,stu.en,tam].sort((a,b)=>a-b);
    const total=sum(grades.slice(0,seoul?2:4));
    const ok=total<=(seoul?6:14)&&(!seoul||stu.hi<=4);
    return {status:'ok',ok,label:(seoul?'2':'4')+'영역 합 '+total+' (기준 '+(seoul?6:14)+') · 한국사 '+stu.hi+'등급 — '+(ok?'충족':'미충족')};
  }
  const math=subjectKey(stu.ma.sel);
  if(rule.min==='jesus'&&!['확률과통계','미적분','기하'].includes(math)) return hold('수학 선택과목을 확인해 주세요.');
  const rest=[stu.ko.g,stu.en,Math.min(stu.t1.g,stu.t2.g)].sort((a,b)=>a-b);
  const raw=Math.min(rest[0]+rest[1],rest[0]+stu.ma.g);
  const threshold={handong:7,jesus:10,bible:6}[rule.min];
  const bonus=rule.min==='jesus'&&math!=='확률과통계'?1:0;
  const adjusted=Math.min(rest[0]+rest[1],rest[0]+stu.ma.g-bonus);
  const single=rule.min==='handong'&&Math.min(rest[0],stu.ma.g)===1;
  const ok=single||adjusted<=threshold;
  const info=single?'1등급 영역 충족':bonus?'수학 가산 가능 조합 적용 후 비교 합 '+adjusted:'2영역 합 '+raw;
  return {status:'ok',ok,label:info+' (기준 '+threshold+') — '+(ok?'충족':'미충족')};
}