import { subjectGroup } from './susi-512.mjs';

const core = ['국','영','수','사','과'];
const sum = rows => rows.reduce((a,b) => a+b,0);
const round = (v,d=2) => Math.round((v+1e-9)*10**d)/10**d;
const count = v => Number.isInteger(v) && v>=0;
const group = (rows, tags) => rows.filter(x => tags.includes(x.group));
const top = (rows,n) => [...rows].sort((a,b)=>a.grade-b.grade).slice(0,n);
const units = rows => rows.length && rows.every(x=>Number.isInteger(x.credit)&&x.credit>0);
const weighted = (rows, value) => sum(rows.map(x=>x.credit*value(x)))/sum(rows.map(x=>x.credit));
const hold = reason => ({status:'need-input',ok:null,label:'계산 보류 — '+reason});
const lack = () => hold('지정 교과와 반영 과목 수를 확인해 주세요.');

export function finalistGyogwa(program,input,dept) {
  const {kind,max}=program.gyogwa;
  const result = (score, options={}) => ({status:'ok',score:round(score,options.digits??2),max,source:program.source,...options});
  const part = (score,max,note) => result(score,{max,scoreLabel:'교과 성분',note:'전형 총점 보류 — '+note});
  const rows=(input.subjects??[]).map(x=>({...x,group:x.name==='한국사'?'한':subjectGroup(x.group)}));
  if (!rows.length || rows.some(x=>!x.group || x.professional || (x.achievement==null
    ? !Number.isInteger(x.grade)||x.grade<1||x.grade>9 : !/^[ABC]$/.test(x.achievement)))) return hold('과목별 교과, 등급 및 교육과정을 확인해 주세요.');
  const full=['howon','uiduk','kdu','knue','gangseo','yongin'].includes(kind);
  if (full && rows.some(x=>x.term==='3-2') && typeof input.graduated!=='boolean') return hold('3학년 2학기 반영에 필요한 졸업 여부를 확인해 주세요.');
  const all=rows.filter(x=>x.term!=='3-2'||full&&input.graduated===true);
  const L=all.filter(x=>x.achievement==null), C=all.filter(x=>x.achievement!=null);
  const absent=input.absent;
  const pick=(tags,n,pad=false)=>{
    const selected=top(group(L,tags),n);
    while(pad&&selected.length<n) selected.push({grade:9});
    return selected;
  };

  switch(kind) {
    case 'skhu': {
      const selected=pick('국수',3,input.completeTranscript).concat(pick('영',2,input.completeTranscript),pick('사과한',3,input.completeTranscript));
      return selected.length===8 ? result(404+sum(selected.map(x=>[12,10,9,8,7,6,4,2,0][x.grade-1]))) : lack();
    }
    case 'u1': {
      const selected=top(group(L.concat(C.map(x=>({...x,grade:{A:2,B:4,C:6}[x.achievement]}))),core),9);
      return selected.length===9 ? result(sum(selected.map(x=>1040-40*x.grade))/9) : lack();
    }
    case 'stu': {
      const selected=pick('국수',3).concat(pick('영',3),pick('사과',3));
      if (selected.length!==9) return lack();
      const score=round(sum(selected.map(x=>[100,95,90,85,80,75,70,60,50][x.grade-1]))/9)*10;
      return /^(신학과|기독교교육과)$/.test(dept) ? part(score,1000,'필수 서류 합불을 확인해 주세요.') : result(score);
    }
    case 'howon': {
      const eligible=group(all,core);
      if (!input.completeTranscript) return hold('학기별 전체 지정 교과와 이수단위를 확인해 주세요.');
      const terms=input.graduated===true?['1-1','1-2','2-1','2-2','3-1','3-2']:['1-1','1-2','2-1','2-2','3-1'];
      if (!units(eligible)||eligible.some(x=>!terms.includes(x.term))||terms.some(t=>!eligible.some(x=>x.term===t))) return hold('학기별 교과와 이수단위를 확인해 주세요.');
      if (C.some(x=>x.raw!=null&&(!Number.isFinite(x.raw)||x.raw<0||x.raw>100))) return hold('원점수를 확인해 주세요.');
      const grade=x=>x.grade??(x.raw==null?{A:1,B:3,C:5}[x.achievement]:x.raw>=95?1:x.raw<60?9:20-Math.floor(x.raw/5));
      const band=Math.ceil(round(sum([0.3,0.4,0.3].map((w,i)=>w*weighted(eligible.filter(x=>x.term[0]===String(i+1)),grade))),1));
      if (dept==='간호학과') return part(770-70*band,700,'면접 점수가 필요합니다.');
      return result(1030-30*band);
    }
    case 'uiduk': {
      if (!input.completeTranscript||!units(L)) return hold('전 학년 전 교과의 등급·이수단위와 전체 성적표를 확인해 주세요.');
      const band=Math.ceil(Math.floor(weighted(L,x=>x.grade)*100+1e-9)/100);
      const score=840-40*band;
      if (!count(absent)) return part(score,800,'결석일수가 필요합니다.');
      return result(score+[200,190,180,170,160,150,140,130,120][[0,1,2,4,6,8,11,14,Infinity].findIndex(x=>absent<=x)]);
    }
    case 'kdu': {
      const chosen=top(group(L,[...core,'한']),8);
      if (chosen.length<8&&!input.completeTranscript) return lack();
      const score=540+20*Math.floor(sum(chosen.map(x=>10-x.grade))/4);
      if (!count(absent)) return part(score,900,'미인정 결석일수가 필요합니다.');
      return result(score+[100,80,60,40,20][[2,6,15,30,Infinity].findIndex(x=>absent<=x)]);
    }
    case 'songwon': {
      const art=/^(미용예술학과|스포츠지도학과)$/.test(dept);
      const selected=(art?['국','영']:['국','영','수']).map(tag=>pick(tag,2,input.completeTranscript));
      if (selected.some(x=>x.length!==2)) return lack();
      const points=art?[[375,373,370,369,368,367,366,363,360],[375,372,370,368,367,366,365,363,360]]
        : [[300,298,296,295,294,293,292,291,289],[263,261,259,258,258,257,257,255,253],[187,186,185,184,183,183,182,180,178]];
      const score=sum(selected.map((x,i)=>points[i][Math.floor((x[0].grade+x[1].grade)/2)-1]));
      return count(absent)?result(score+[250,248,246,245,244,243,242,241,240][Math.min(absent,8)])
        :part(score,750,'질병을 제외하고 지각·조퇴·결과를 환산한 결석일수가 필요합니다.');
    }
    case 'knue': {
      if (!input.completeTranscript||!units(all)) return hold('전 교과의 이수단위와 전체 성적표를 확인해 주세요.');
      if (C.some(x=>x.ratio?.length!==3||x.ratio.some(v=>!Number.isFinite(v)||v<0||v>100))) return hold('진로선택 성취도 분포비율이 필요합니다.');
      const points=[100,95,88,76,59,39,22,10,0];
      const score=round(weighted(all,x=>points[(x.grade??{A:1,B:2,C:3}[x.achievement])-1])*0.9);
      if (!count(absent)||!count(input.volunteerHours)) return part(score,90,'미인정 결석일수와 봉사시간이 필요합니다.');
      return result(score+([5,4,3][absent]??0)+(input.volunteerHours>=20?5:input.volunteerHours>=15?4:input.volunteerHours>=10?3:0));
    }
    case 'gangseo': {
      const food=dept==='식품영양학과', n=3;
      const groupPoints=tags=>{
        const chosen=pick(tags,n,input.completeTranscript);
        return chosen.length===n?sum(chosen.map(x=>[1000,980,960,940,920,900,800,700,600][x.grade-1])):null;
      };
      const best=(a,b)=>a==null||b==null?null:Math.max(a,b);
      const side=best(groupPoints('사한'),groupPoints('과'));
      const choices=food?[groupPoints('수'),best(groupPoints('국'),groupPoints('영')),side]
        :[groupPoints('영'),best(groupPoints('국'),groupPoints('수')),side];
      if (choices.includes(null)) return lack();
      if (C.length<3 && (C.length||!input.completeTranscript)) return hold('진로선택 3과목 또는 진로선택이 없는 전체 성적표를 확인해 주세요.');
      const bonus=sum(C.map(x=>({A:3,B:2,C:1}[x.achievement])).sort((a,b)=>b-a).slice(0,3))/3;
      return result(Math.floor(sum(choices)/(n*choices.length)*1000+1e-9)/1000+bonus,{digits:3,note:'진로선택 가산으로 기준 1,000점 초과 가능. 학교폭력 감점은 별도입니다.'});
    }
    case 'yongin': {
      if (!input.completeTranscript||C.length||L.some(x=>!/^([123])-[12]$/.test(x.term??'')||x.name==='과학탐구실험')) return hold('학년별 전체 교과와 진로·과학탐구실험 인정 과목명 및 원점수를 확인해 주세요.');
      const years=['1','2','3'].map(y=>L.filter(x=>x.term.startsWith(y)));
      if (years.some(x=>!x.length)) return hold('세 학년의 성적을 확인해 주세요.');
      const table=[500,475,450,425,400,375,275,150,0];
      const n=4;
      return result(sum(years.flatMap(year=>core.map(g=>pickYear(year,g)).sort((a,b)=>a-b).slice(0,n).map(g=>table[g-1])))/(3*n));
    }
  }
  return hold('전형 산식을 확인해 주세요.');
}

const pickYear=(year,tag)=>top(group(year,[tag]),1)[0]?.grade??9;
