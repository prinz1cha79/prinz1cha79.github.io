import { MA_SEL, TAM_SUB } from './student.mjs';

const key = v => String(v ?? '').normalize('NFKC').replace(/[\s·ㆍ]/g,'');
const academic = new Set(TAM_SUB.map(key));
const science = a => /^(물리|화학|생명|지구)/.test(key(a?.sub));
const rank = a => [...a].sort((x,y)=>y-x);
const average = (a,b) => (a+b)/2;
const sum = a => a.reduce((x,y)=>x+y,0);
const weight = (a,w) => sum(w.map((v,i)=>v*a[i]));
const grade = n => Number.isInteger(n) && n>=1 && n<=9;
const valid = (value,max) => Number.isFinite(value) && value>0 && value<=max;
const hold = reason => ({status:'unsupported',conv:null,notes:[],warns:[],reasons:[reason]});
const round = (v,d) => Math.round((v+1e-9)*10**d)/10**d;

export function regularFollow(unit, stu) {
  const s=unit.scoring;
  if (s.componentMax != null && !s.unsupported?.length) {
    const result=auditRegularComponent(unit,stu);
    if (result.status!=='ok') return result;
    return {...hold(s.totalNote),component:{score:result.conv,max:s.componentMax}};
  }
  if (s.unsupported?.length) return hold(s.unsupported.join(' · '));
  return auditRegularComponent(unit,stu);
}

// Spreadsheet-style component reconciliation for documented formulas. Production
// callers must use regularFollow to enforce the full-score and admissions holds.
export function auditRegularComponent(unit,stu) {
  const s=unit.scoring;
  const { branch,mode }=s;
  const metric = s.use==='표'?'s':s.use==='등급'?'g':'p';
  const noTam = branch==='songwon' && mode!=='nursing';
  const metricKeys=noTam?['ko','ma']:['ko','ma','t1','t2'];
  const examKeys=['en',...metricKeys];
  if (examKeys.some(k=>stu.absentAreas?.includes(k))) return hold('현재 입력에서 결시 조합을 판정할 수 없습니다. 요강의 결시 처리를 별도로 확인해 주세요.');
  if (s.requireHistory && (!grade(stu.hi) || stu.absentAreas?.includes('hi'))) return hold('한국사 응시 여부와 성적을 확인해 주세요.');
  if (!grade(stu.en)) return hold('영어 등급을 확인해 주세요.');
  for (const k of metricKeys) {
    const v=stu[k]?.[metric];
    const good=metric==='g' ? grade(v)&&stu[k].gradeInferred===false : valid(v,metric==='s'?200:100);
    if (!good) return hold(metric==='g'?'성적표의 실제 수능 등급을 확인해 주세요. 백분위 추정 등급은 사용할 수 없습니다.':'반영 영역의 성적 또는 미응시 여부를 확인해 주세요. 출처를 확인할 수 없는 0점은 계산하지 않습니다.');
  }
  const t1=stu.t1,t2=stu.t2;
  if (!noTam && [t1,t2].some(x=>!academic.has(key(x?.sub)))) return hold('직업탐구 또는 미확인 탐구 과목은 현재 입력 범위에서 판정할 수 없습니다.');
  if (!noTam && key(t1.sub)===key(t2.sub)) return hold('서로 다른 탐구 과목을 입력해 주세요.');
  const cal=/^(미적분|기하)$/.test(key(stu.ma?.sel));
  if (s.checkMath && !MA_SEL.some(x=>key(x)===key(stu.ma?.sel))) return hold('수학 선택과목을 확인해 주세요.');
  if (mode==='med' && (!cal || ![t1,t2].every(science) || key(t1.sub).replace(/I+$/,'')===key(t2.sub).replace(/I+$/,''))) {
    return hold('의예과는 미적분·기하와 다른 과학 과목 2개가 필요합니다. 동일 과학 과목 Ⅰ·Ⅱ는 인정하지 않습니다.');
  }
  const a=stu.ko[metric], b=stu.ma[metric], t=noTam?[]:[t1[metric],t2[metric]];
  const top=Math.max(...t), e=s.englishTable[stu.en-1], h=s.historyTable?.[stu.hi-1] ?? 0;
  const finish = v=>({status:'ok',conv:round(v,s.digits??2),notes:[s.note],warns:[],reasons:[]});
  switch (branch) {
    case 'handong':
      return finish(weight([a,b,e,top],[.35,.35,.2,.1])*10+h);
    case 'gangseo': {
      const basis=(weight([a,b,top],mode==='science'?[.3,.4,.3]:[.4,.3,.3])+e)*10;
      if (basis>1000+1e-8) return hold('영어 가산 후 기본 척도 상한을 초과합니다. 대학의 상한 규정을 확인해 주세요.');
      return finish(Math.floor((basis+1e-8)*1000)/1000*(s.total/1000));
    }
    case 'uone':
      return mode==='health'
        ? finish(e*.3+sum(rank([a,b,top]).slice(0,2))*.35)
        : finish(sum(rank([a,b,e,top]).slice(0,2))*.5);
    case 'songwon': {
      const indices=mode==='nursing'?[a,b,stu.en,Math.min(...t),stu.hi]:[a,b,stu.en,stu.hi];
      return finish(sum(indices.map((g,i)=>s.gradeTables[i][g-1])));
    }
    case 'seoul-theological': {
      const before=[a,b,top];
      const after=mode==='it'?[a,b*1.1,top]:before;
      if (mode==='it' && b<=Math.min(a,top) && after[1]>Math.min(a,top)) {
        return hold('수학 가산으로 상위 두 영역의 선택이 달라질 수 있습니다. 입학처 적용 순서를 확인해 주세요.');
      }
      const score=(sum(rank(after).slice(0,2))*.4+e*.2)*10+h;
      if (score>1000+1e-8) return hold('가산 후 공시 만점의 상한 적용을 확인해 주세요.');
      return finish(score);
    }
    case 'uiduk': {
      const raw=t.map((score,i)=>Math.min(100,score*(science([t1,t2][i])?1.05:1)));
      const scaled=Math.max(...raw);
      const switchesSubject=t1.p!==t2.p && raw[t1.p>t2.p?0:1]<scaled;
      const changesTie=t1.p===t2.p && scaled>top && science(t1)!==science(t2);
      if (switchesSubject || changesTie) {
        return hold('과학탐구 가산으로 반영 과목 선택이 달라질 수 있습니다. 입학처 적용 순서를 확인해 주세요.');
      }
      return finish(Math.min(600,sum([a,b,e,scaled])*1.5+h));
    }
    case 'howon': {
      const selected=rank([a,b,stu.en,Math.min(...t)].map(x=>s.englishTable[x-1])).slice(0,2);
      return finish(sum(selected)*.5);
    }

    case 'dongyang':
      return finish((sum(rank([a,b,e]).slice(0,2))*.35+top*.3)*10+h);
    case 'kornu':
      return finish((sum(rank([a,b,e]).slice(0,2))*.4+top*.2)*(s.total/100));
    case 'kyungwoon':
      return finish(sum(rank([a,b,e,top]).slice(0,3))*(mode==='mixed'?.6:2)+h);
    case 'far-east':
      return finish((sum(rank([a,b,e]).slice(0,2))*.35+top*.3)*(s.total/100));
    case 'nambu':
      return mode==='mixed'
        ? finish(300+weight([a,b,e,h,top],[.3,.3,.25,.05,.1])*3)
        : finish(weight([a,b,e,h,top],[.3,.3,.3,.05,.05])*10);
    case 'gimcheon':
      return finish(weight([Math.max(a,b),e,top],[.4,.4,.2])*9+h);
    case 'jungwon': {
      const math=mode==='stem' && key(stu.ma.sel)==='미적분' ? b*1.1 : b;
      const value=sum(rank([a,math,e,top]).slice(0,3))*.333;
      return mode==='practical' ? finish(value+.1) : finish(value*10+1);
    }
    case 'sehan': {
      const points=s.englishTable;
      const bestGrade=Math.min(...t);
      return finish(weight([points[a-1],points[b-1],e,points[bestGrade-1]],[.25,.25,.25,.25])+h);
    }

    case 'mokpo-maritime':
      return finish(weight([a,b,e,average(...t)],s.weights)*10);
    case 'namseoul':
      return finish(average(...rank([a,b,e,top]).slice(0,2))*10);
    case 'silla':
      return finish((a+b+e+top*2)*1.25);
    case 'kosin':
      if (mode==='med') return finish(a+b*1.5+e*1.5+sum(t));
      return finish((a+b*(mode==='nursing'&&cal?1.1:1)+e+top*2)*(s.multiplier??1.25));
    case 'dongshin': {
      const math=b*(cal?1.05:1);
      return mode==='partial' ? finish(400+a+math+.8*(e+top)+.4*h) : finish(2.5*(a+math)+2*(e+top)+h);
    }
    case 'honam':
      return finish(weight([a,b,e,top,h],[.25,.25,.25,.125,.125])*.7);
    case 'gwangju':
      return finish(weight([a,b,e,top,h],[.3,.3,.25,.1,.05])*7);
    case 'kyungil': {
      const gained=Math.max(...[t1,t2].map(x=>x.p*(science(x)?1.05:1)));
      const before=[a,b,e,top],after=[a,b,e,gained];
      if (gained>top && [t1,t2].some(x=>!science(x) && x.p===top) && ![t1,t2].some(x=>science(x)&&x.p===top)) {
        return hold('과학탐구 가산으로 선택 탐구 과목이 달라집니다. 적용 순서를 확인해 주세요.');
      }
      if (mode==='nursing') return finish(sum(after)+h);
      const selected=xs=>xs.map((v,index)=>({v,index})).sort((x,y)=>y.v-x.v||x.index-y.index).slice(0,3).map(x=>x.index).sort();
      if (selected(before).some((x,i)=>x!==selected(after)[i])) return hold('과학탐구 가산으로 상위 세 영역의 구성이 달라집니다. 적용 순서를 확인해 주세요.');
      return finish(sum(rank(after).slice(0,3))*.3333*4+h);
    }
    case 'kyungdong': {
      const band=Math.floor((a+b+stu.en+Math.min(...t))/4);
      return finish(s.englishTable[band-1]);
    }
    default:
      return hold('공식 영역별 배점과 탐구 조합 산식이 확인되지 않았습니다.');
  }
}
