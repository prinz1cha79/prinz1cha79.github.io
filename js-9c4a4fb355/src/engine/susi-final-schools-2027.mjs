import { subjectGroup } from './susi-512.mjs';

const regularTerms = ['1-1','1-2','2-1','2-2','3-1'];
const core = ['국','수','영','사','과'];
const mokpoNames = {
  국:['국어','국어Ⅰ','국어Ⅱ','국어생활','문학','문학Ⅰ','문학Ⅱ','독서','화법','작문','언어와 매체','화법과 작문'],
  수:['수학','수학Ⅰ','수학Ⅱ','수학10-가','수학10-나','미적분','확률과 통계','기하'],
  영:['영어','영어Ⅰ','영어Ⅱ','영어10-a','영어10-b','영어독해와 작문'],
  사:['사회','공통사회','국사','한국사','한국지리','세계지리','세계사','인간사회와 환경','한국지리Ⅰ','한국지리Ⅱ'],
  과:['과학','통합과학','지구과학Ⅰ','지구과학Ⅱ','물리학Ⅰ','물리학Ⅱ','화학Ⅰ','화학Ⅱ','생명과학Ⅰ','생명과학Ⅱ'],
  한:['국사','한국사','한국근현대사']
};
const sameName = (a,b) => a?.normalize('NFKC').replace(/\s+/g,'').toLowerCase() === b.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
const sum = values => values.reduce((a,b) => a+b,0);
const mean = values => sum(values)/values.length;
const round = value => Math.round((value+1e-9)*100)/100;
const validGrade = g => Number.isInteger(g) && g>=1 && g<=9;
const validCount = n => Number.isInteger(n) && n>=0;
const weighted = (rows, value) => sum(rows.map(x=>x.credit*value(x)))/sum(rows.map(x=>x.credit));
const validUnits = rows => rows.length && rows.every(x=>Number.isInteger(x.credit)&&x.credit>0);
const bands = (value, ends, points) => points[ends.findIndex(end=>value<=end)];
const best = (rows,n) => [...rows].sort((a,b)=>a.grade-b.grade).slice(0,n);
const hold = reason => ({status:'need-input',ok:null,label:'계산 보류 — '+reason});

export function finalSchoolsGyogwa(program,input,dept) {
  const {kind,max,note} = program.gyogwa;
  const result = (score, options={}) => ({status:'ok',score:round(score),max,source:program.source,...options});
  const component = (score, maximum=max, scoreLabel='교과 성분', reason=note) =>
    result(score,{max:maximum,scoreLabel,note:'전형 총점 보류 — '+reason});
  if (!input.completeTranscript) return hold('반영 대상 전체 성적표가 필요합니다.');
  const rows = (input.subjects??[]).map(x=>({...x,group:subjectGroup(x.group)}));
  if (!rows.length || rows.some(x=>x.achievement==null ? !validGrade(x.grade) : !/^[A-E]$/.test(x.achievement))) {
    return hold('과목별 석차등급과 성취도를 확인해 주세요.');
  }
  if (rows.some(x=>!/^([123])-[12]$/.test(x.term??''))) return hold('과목별 학기 입력이 필요합니다.');
  const full = ['geumgang','bpu','mokpo','luther','chongshin','knuh','dts','dcath'].includes(kind);
  if (full && typeof input.graduated!=='boolean') return hold('졸업 여부가 필요합니다.');
  const terms = full && input.graduated ? [...regularTerms,'3-2'] : regularTerms;
  const active = rows.filter(x=>terms.includes(x.term));
  const ranked = active.filter(x=>x.achievement==null);
  const career = active.filter(x=>x.achievement!=null);
  const dated = collection => terms.every(term=>collection.some(x=>x.term===term));
  const absent = input.absent;
  switch (kind) {
    case 'geumgang': {
      if (!dated(active)||!validUnits(active)||active.some(x=>x.professional||x.achievementOnly||
        (x.achievement!=null&&!/^[ABC]$/.test(x.achievement)))) return hold('전체 학기, 이수단위 및 진로선택 구분이 필요합니다.');
      const points=[100,99,96,93,90,85,80,70,60];
      const score=10*weighted(active,x=>x.achievement?{A:100,B:96,C:90}[x.achievement]:points[x.grade-1]);
      if (input.schoolViolenceClear!==true || program.gyogwa.qualification) return component(score);
      return result(score,{scoreLabel:'전형 환산점수'});
    }
    case 'bpu': {
      if (!dated(ranked)||!ranked.length||ranked.some(x=>x.grade!==ranked[0].grade)) return hold('복합 등급의 학년·과목 평균 및 환산 순서가 확인되지 않았습니다.');
      const score=1050-50*ranked[0].grade;
      if (input.schoolViolenceClear!==true || program.gyogwa.qualification) return component(score);
      return result(score,{scoreLabel:'전형 환산점수'});
    }
    case 'ytus': {
      const scope=ranked.filter(x=>['2-1','2-2','3-1'].includes(x.term));
      if (scope.some(x=>!x.group)) return hold('해당 학기별 교과 구분이 필요합니다.');
      const selected=['2-1','2-2','3-1'].map(term=>scope.filter(x=>x.term===term&&['국','영','사'].includes(x.group)));
      if (selected.some(year=>!['국','영','사'].every(x=>year.some(y=>y.group===x))) ||
          new Set(selected.flat().map(x=>x.grade)).size!==1) {
        return hold('2학년·3학년 1학기 배율과 단위 가중 해석이 모두 같은 점수인 조합만 계산합니다.');
      }
      const score=515-35*selected[0][0].grade;
      if (!validCount(absent)) return component(score,480);
      return component(score+bands(absent,[2,6,15,30,Infinity],[120,102.5,85,67.5,50]),600,'학생부 성분(교과·출석)');
    }
    case 'mokpo': {
      if (input.graduated || active.some(x=>!x.group) || career.length) return hold('졸업생 3학년 2학기 또는 성취도 유형과 인정과목 범위를 확인해 주세요.');
      const years = ['1','2','3'].map(y=>ranked.filter(x=>x.term.startsWith(y)));
      const first = years[0].filter(x=>[...core,'한'].includes(x.group));
      const upper = years.slice(1).map(year=>[
        ...year.filter(x=>['국','영'].includes(x.group)),
        ...best(year.filter(x=>['사','한','과'].includes(x.group)),1)
      ]);
      if (core.some(group=>!first.some(x=>x.group===group)) || upper.some(rows=>!['국','영'].every(g=>rows.some(x=>x.group===g))||!rows.some(x=>['사','한','과'].includes(x.group))) ||
        !dated(ranked) || ![first,...upper].every(validUnits)) return hold('1학년 지정교과 및 2·3학년 국어·영어와 사회/과학 인정과목이 필요합니다.');
      if (years.slice(1).some(year=>{
        const side=best(year.filter(x=>['사','한','과'].includes(x.group)),Infinity);
        return side.some(x=>x.grade===side[0]?.grade&&x.credit!==side[0]?.credit);
      })) return hold('사회/과학 최고등급 동점 과목의 선택 기준이 확인되지 않았습니다.');
      const relevant = [...first,...years.slice(1).flat().filter(x=>['국','영','사','한','과'].includes(x.group))];
      if (relevant.some(x=>!mokpoNames[x.group]?.some(name=>sameName(x.name,name)))) return hold('공식 목록의 인정 과목명을 확인해 주세요.');
      const score = sum([first,...upper].map(year=>round(3*weighted(year,x=>11-x.grade))));
      const social = dept==='사회복지학과';
      const extra = social ? input.volunteerHours : absent;
      if (!validCount(extra)) return component(score,90);
      const points = social ? bands(extra,[14,20,25,29,Infinity],[2,4,6,8,10]) : bands(extra,[2,6,15,30,Infinity],[10,8,6,4,2]);
      if (input.schoolViolenceClear!==true || program.gyogwa.qualification) return component(score+points,100,social?'학생부 성분(교과·봉사)':'학생부 성분(교과·출결)');
      return result(score+points,{scoreLabel:'전형 환산점수'});
    }
    case 'dcath': {
      if (active.some(x=>!x.group || x.professional || x.achievementOnly) ||
        ranked.some(x=>x.grade>5&&(!Number.isFinite(x.raw)||x.raw<0||x.raw>100)) ||
        career.some(x=>!core.includes(x.group)||!/^[ABC]$/.test(x.achievement))) return hold('지정 교과·원점수·성취도 단계 및 전문교과 여부를 확인해 주세요.');
      const rank = x=>x.grade>5&&x.raw>=70?5:x.grade;
      const common = ranked.map(x=>({...x,grade:rank(x)}));
      const primary = best(common.filter(x=>['국','수','영'].includes(x.group)),8);
      const secondary = best(common.filter(x=>['사','한','과'].includes(x.group)),4);
      const electives = best(career.map(x=>({...x,grade:{A:1,B:3,C:5}[x.achievement]})),3);
      if (primary.length!==8||secondary.length!==4||electives.length!==3||![primary,secondary,electives].every(validUnits)) return hold('일반선택 8+4과목과 진로선택 3과목의 이수단위를 확인해 주세요.');
      const tied = (pool,picks) => {
        const grade = picks.at(-1).grade;
        return pool.filter(x=>x.grade===grade).length>picks.filter(x=>x.grade===grade).length &&
          new Set(pool.filter(x=>x.grade===grade).map(x=>x.credit)).size>1;
      };
      if (tied(common.filter(x=>['국','수','영'].includes(x.group)),primary) ||
        tied(common.filter(x=>['사','한','과'].includes(x.group)),secondary) ||
        tied(career.map(x=>({...x,grade:{A:1,B:3,C:5}[x.achievement]})),electives)) return hold('선택 경계 동점 과목의 이수단위가 다릅니다.');
      const average = round(weighted([...primary,...secondary,...electives],x=>[100,96,89,77,60,40,23,11,0][x.grade-1]));
      return component(bands(average,[4,11,23,40,60,77,89,96,100],[0,.04,.11,.23,.4,.6,.77,.89,1])*max);
    }
    case 'jeju': {
      if (!dated(ranked) || !validUnits(ranked) || career.length) return hold('학기별 이수단위와 성취도 평가 척도를 확인해 주세요.');
      const points = [900,879.75,859.5,839.25,819,798.75,778.5,758.25,738];
      const score = round(sum(terms.map((term,i)=>[.1,.1,.2,.2,.4][i]*weighted(ranked.filter(x=>x.term===term),x=>points[x.grade-1]))));
      if (!validCount(absent)) return component(score,900);
      const total = score+bands(absent,[3,7,11,15,19,23,27,31,Infinity],[100,97.75,95.5,93.25,91,88.75,86.5,84.25,82]);
      if (input.schoolViolenceClear!==true || program.gyogwa.qualification) return component(total,1000,'학생부 성분(교과·출석)');
      return result(total,{scoreLabel:'전형 환산점수'});
    }
    case 'luther': {
      if (active.some(x=>!x.group || x.professional) || career.some(x=>x.achievementOnly || !/^[ABC]$/.test(x.achievement))) return hold('교과 및 진로선택 구분을 확인해 주세요.');
      const regular = best(ranked.filter(x=>[...core,'한'].includes(x.group)),6);
      const electives = best(career.filter(x=>core.includes(x.group)).map(x=>({...x,grade:{A:1,B:2,C:4}[x.achievement]})),2);
      const chosen = [...regular.slice(0,6-electives.length),...electives];
      if (chosen.length!==6) return hold('반영 과목 6개를 확인해 주세요.');
      const average = round(mean(chosen.map(x=>x.grade)));
      const ceilings = [1.5,1.9,2.4,2.9,3.4,4,4.7,5.4,6,6.5,7,7.5,8,8.5,9];
      return component(bands(average,ceilings,ceilings.map((_,i)=>600-20*i)));
    }
    case 'chongshin': {
      if (active.some(x=>!x.group) || !dated(ranked)) return hold('학기 및 지정 교과가 필요합니다.');
      const selected = terms.flatMap(term=>core.flatMap(group=>best(ranked.filter(x=>x.term===term&&x.group===group),1)));
      const electives = career.filter(x=>core.includes(x.group));
      if (!selected.length || electives.some(x=>x.achievementOnly||!/^[ABC]$/.test(x.achievement))) return hold('진로선택과 공통·일반 과목 구분을 확인해 주세요.');
      const points = electives.length ? [648,639,621,585,513,369,180,90,0] : [720,710,690,650,570,410,200,100,0];
      const score = mean(selected.map(x=>points[x.grade-1])) + (electives.length ? mean(electives.map(x=>({A:72,B:65,C:0}[x.achievement]))) : 0);
      if (!validCount(absent)) return component(score,720);
      return component(score+bands(absent,[2,6,15,30,Infinity],[80,64,46,28,0]),800,'학생부 성분(교과·출결)');
    }
    case 'knuh': {
      if (!dated(ranked)||!validUnits(ranked)) return hold('석차등급이 있는 전 과목의 학기와 이수단위가 필요합니다.');
      const average = weighted(ranked,x=>10-x.grade);
      const edges = Array.from({length:25},(_,i)=>9-i*.32);
      if (edges.slice(1).some(edge=>Math.abs(edge-average)<1e-9)) return hold('공식 환산표 구간이 중복되는 경계입니다.');
      return component(200-5*Math.min(24,Math.floor((9-average)/.32)),200,'공식 교과 환산 척도');
    }
    case 'kwangshin': {
      if (!dated(ranked)||!validUnits(ranked)) return hold('전 과목 학기별 등급과 이수단위가 필요합니다.');
      const average = weighted(ranked,x=>x.grade);
      if (!Number.isInteger(average)) return hold('공식 표의 소수 평균등급 적용 구간이 확인되지 않았습니다.');
      return component(640-40*average);
    }
    case 'youngsan': {
      const approved = {국:['국어','문학','독서','화법','작문','문법'],영:['영어','영어Ⅰ','영어Ⅱ','영어회화','공통영어'],사:['일반사회','한국지리','세계지리','세계사','동아시아사','윤리와 사상','경제','정치','사회문화','도덕','국사']};
      const eligible = ranked.filter(x=>Object.hasOwn(approved,x.group));
      if (ranked.some(x=>!x.group) || !validUnits(eligible) || eligible.some(x=>!approved[x.group].some(name=>sameName(x.name,name)))) return hold('학교 지정 반영 과목명과 이수단위를 확인해 주세요.');
      const score = weighted(eligible,x=>[100,98,96,94,92,88,80,60,40][x.grade-1])*4.8;
      if (!validCount(input.absent) || !validCount(input.volunteerHours)) return component(score,480);
      return component(score+bands(input.absent,[2,6,15,30,Infinity],[60,58,56,53,50])+bands(input.volunteerHours,[3,6,10,14,Infinity],[40,45,50,55,60]),600,'학생부 성분(교과·출결·봉사)');
    }
    case 'dts': {
      const eligible = ranked.filter(x=>['국','영','사'].includes(x.group)&&!x.professional);
      const years = ['1','2','3'].map(y=>eligible.filter(x=>x.term.startsWith(y)));
      const uniform = new Set(eligible.map(x=>x.grade));
      if (ranked.some(x=>!x.group)||years.some(y=>y.length<3)||uniform.size!==1) return hold('학년별 상위과목과 단위 적용 기준이 확인되지 않았습니다.');
      return component(612.5-12.5*eligible[0].grade);
    }
    case 'calvin': {
      const eligible = ranked.filter(x=>core.includes(x.group));
      if (career.length || ranked.some(x=>!x.group) || core.some(group=>!eligible.some(x=>x.group===group)) || eligible.some(x=>x.grade!==4)) {
        return hold('지정 1과목과 지정교과 평균 산식이 달라 해당 점수를 확인할 수 없습니다.');
      }
      return component(47.9);
    }
  }
  return hold('공식 교과 산식과 필요한 입력을 추가 확인해야 합니다.');
}
