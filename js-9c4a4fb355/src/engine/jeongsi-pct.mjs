// 영역 순위별 비율형 정시 산식(2027). 비율·환산표·가산 규칙은 모두 unit.scoring.j(자료)에 있고 여기에는 계산 방식만 둔다.
// 점수 = Σ(묶음마다 점수 높은 순으로 비율 적용) × 배수 + 한국사 가감 + 영어 감점 + 탐구 최상위 과목 가산
const isSci = s => /물리|화학|생명|지구/.test(s || '');
const r4 = v => Math.round((v + 1e-10) * 10000) / 10000;
export function pctConvert(unit, stu, ds, h) {
  const sc = unit.scoring, j = sc.j, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const no = m => ({ ...R, status: 'unsupported', reasons: [m] });
  const g = (tbl, grade) => tbl ? tbl[grade - 1] : 0;
  const hist = g(j.hist, stu.hi), enAdd = g(j.enAdd, stu.en), en = j.en ? j.en[stu.en - 1] : 0;
  if (hist == null || enAdd == null || (en == null && !j.missingAsZero)) return no('영어·한국사 등급이 필요합니다');
  const tams = [stu.t1, stu.t2];
  if (j.need === 'sci2' && !tams.every(t => isSci(t.sub))) return no('이 모집단위는 과학탐구 2과목 응시자만 지원할 수 있습니다');
  if (j.need === 'notSci2' && tams.every(t => isSci(t.sub))) return no('이 모집단위(인문)는 사회탐구를 1과목 이상 응시해야 합니다');
  if (j.mathReq && !/미적|기하/.test(stu.ma.sel || '')) return no('이 모집단위는 수학 미적분·기하 응시자만 지원할 수 있습니다');
  if (j.needBio && !tams.some(t => /생명/.test(t.sub || ''))) return no('생명과학 Ⅰ 또는 Ⅱ를 응시해야 지원할 수 있습니다');
  const kind = j.kind || {};
  const val = (x, k) => k === 's' ? x.s : k === 'g' ? (x.g ? j.gTbl[x.g - 1] : null) : x.p;
  let bvb = null;
  if (kind.ta === 'bv') { bvb = ds.bv && ds.bv[sc.bv.key]; if (!bvb) return no('탐구 변환표준점수 표가 자료에 없어 계산하지 않습니다'); }
  const tv = tams.map(t => {
    if (!t || !t.sub) return null;
    const v = bvb ? h.bvLookup(bvb, t.p, isSci(t.sub)).v : val(t, kind.ta);
    const rate = !isSci(t.sub) ? 0 : /(Ⅱ|II)\s*$/.test(t.sub) && j.sci2Subj != null ? j.sci2Subj : j.sciSubj || 0;
    return v == null ? null : Math.min(j.areaCap ?? Infinity, v * (1 + rate));   // areaCap: 가산 후 영역 만점 상한
  });
  const nTam = tv.filter(v => v != null).length;
  if (!j.missingAsZero && nTam < (j.tam === 'split' || j.tam === 'avg2o' ? 0 : j.tam === 'top1' ? 1 : 2)) return no(j.tam === 'top1' ? '탐구 성적이 필요합니다' : '탐구 2과목 성적이 필요합니다');
  const ko = val(stu.ko, kind.ko), ma0 = val(stu.ma, kind.ma);
  if ((ko == null || ma0 == null) && !j.missingAsZero) return no('국어·수학 성적이 필요합니다');
  const adv = (j.advRe ? new RegExp(j.advRe) : /미적|기하/).test(stu.ma.sel || '');
  let ma = (ma0 ?? 0) * (adv ? 1 + (j.mathAdv || 0) : 1);
  if (j.mathAll) ma = Math.min(100, ma0 * (1 + j.mathAll));   // 선택과목과 무관한 수학 가산(100 상한)
  if (j.advTopOnly && adv) {   // 수학이 우수 영역일 때만 가산
    if (ma0 >= ko) ma = ma0 * (1 + j.advTopOnly);
    else if (ma0 * (1 + j.advTopOnly) > ko) return no('수학 가산점을 영역 순위를 정하기 전에 적용하는지 요강에 없어 이 점수에서는 계산하지 않습니다');
  }
  if (j.mathStat != null && /확/.test(stu.ma.sel || '')) ma *= j.mathStat;
  if (j.areaCap != null) ma = Math.min(ma, j.areaCap);
  const have = tv.filter(v => v != null);
  const ta = j.tam === 'top1' ? (nTam ? Math.max(...have) : 0) : j.tam === 'sum2' ? tv[0] + tv[1] : j.tam === 'avg2o' && nTam < 2 ? 0 : (tv[0] + tv[1]) / 2;   // avg2o: 탐구 1과목 응시는 반영하지 않음
  const v = { ko: ko ?? 0, ma, en: en ?? 0, ta }, name = { ko: '국', ma: '수', en: '영', ta: '탐', hi: '한' };
  if (j.hiArea) v.hi = j.hiArea[stu.hi - 1];
  if (j.tam === 'split') { v.t1 = tv[0] ?? 0; v.t2 = tv[1] ?? 0; name.t1 = '탐1'; name.t2 = '탐2'; }   // 탐구 두 과목을 따로 한 영역씩 고르는 대학
  // j.alts: 반영비율 조합이 여러 개면 높은 점수. gr.must: 반드시 반영하는 영역(나머지 자리는 of 에서 높은 순). gr.rest: 앞 묶음에서 쓴 영역은 제외.
  const pickSum = (val, picks) => {
    let t = 0; const used = [], keys = [];
    for (const gr of picks) {
      let ord = gr.of.filter(x => !(gr.rest && keys.includes(x))).map(x => [x, val[x]]).sort((a, b) => b[1] - a[1]);
      if (gr.must) ord = [...ord.slice(0, gr.w.length - gr.must.length), ...gr.must.map(x => [x, val[x]])].sort((a, b) => b[1] - a[1]);
      ord.forEach(([x, val2], i) => { const w = gr.w[i] || 0; if (w) { const q = 10 ** (j.areaRound ?? 0); t += j.areaRound != null ? Math.round(val2 * w / 100 * j.mult * q + 1e-7) / q / j.mult : val2 * w / 100; used.push(name[x]); keys.push(x); } });
    }
    return { t, used };
  };
  let sum = -Infinity, sel = [];
  for (const picks of j.alts || [j.pick]) {
    const r = pickSum(v, picks);
    if (r.t > sum) { sum = r.t; sel = r.used; }
  }
  if (j.sciSelectionSafe) {
    const raw = tams.map(t => t?.sub ? val(t, kind.ta) : null);
    const bestRaw = Math.max(...raw.filter(value => value != null));
    const bestAdjusted = Math.max(...tv.map((value, index) => raw[index] === bestRaw ? value : -Infinity));
    const rawSelection = pickSum({ ...v, ta: bestRaw }, j.pick).used;
    if ((sel.includes('탐') && ta > bestAdjusted) || sel.includes('탐') !== rawSelection.includes('탐')) {
      return no('과탐 가산으로 반영 과목이나 영역 선택이 바뀌어 계산을 보류합니다');
    }
  }
  // j.advSafe: 수학 가산을 영역 선택 전에 더하는지 요강 문장이 분명하지 않을 때, 가산 때문에 수학이 새로 선택되면 계산하지 않는다.
  if (j.advSafe && adv && sel.includes('수') && !(j.alts || [j.pick]).some(picks => pickSum({ ...v, ma: ma0 }, picks).used.includes('수'))) return no('수학 가산점을 영역 선택 전에 더하는지 요강에 없어, 가산 때문에 선택 영역이 바뀌는 이 점수에서는 계산하지 않습니다');
  // j.sciUnk [1과목, 2과목]: 과탐 가산을 어느 점수에 곱하는지 요강에 없을 때, 가산이 결과를 바꾸면 계산하지 않는다.
  const nSci = tams.filter(t => t && isSci(t.sub)).length;
  if (j.sciUnk && nSci) {
    const bonus = { ...v, ta: ta * (1 + j.sciUnk[nSci - 1]) };
    if ((j.alts || [j.pick]).some(picks => pickSum(bonus, picks).t > sum + 1e-9)) return no('과탐 가산을 어느 점수에 곱하는지 요강에 없어, 가산이 결과를 바꾸는 이 점수에서는 계산하지 않습니다');
  }
  if (j.baseRound != null) sum = Math.round(sum * 10 ** j.baseRound + 1e-7) / 10 ** j.baseRound;
  const sciP = tams.filter(t => t && isSci(t.sub) && t.p != null).map(t => t.p);
  let addSci = j.sciTop && sciP.length ? Math.max(...sciP) * j.sciTop : 0;
  if (j.sciBoth && tams.every(t => isSci(t.sub))) {   // 과탐 2과목: 탐구 환산점수의 일정 비율 가산
    const w = (j.pick || j.alts[0]).reduce((a, gr) => a + (gr.of.includes('ta') ? gr.w[0] : 0), 0);
    addSci += ta * w / 100 * j.mult * j.sciBoth;
  }
  // 정액 가산: advFlat(미적분·기하), sciFlat(과탐 과목당), sciBothAdd(과탐 2과목이고 탐구가 반영 영역일 때)
  if (j.advFlat && adv) addSci += j.advFlat;
  if (j.sciFlat) addSci += j.sciFlat * nSci;
  if (j.sciBothAdd && nSci === 2 && sel.includes('탐')) addSci += j.sciBothAdd;
  const k = 10 ** (j.floor ?? j.round ?? 2);
  const addM = j.mathAdd && adv && sel.includes('수') ? ma0 * j.mathAdd : 0;
  let total = (sum * j.mult + (j.base || 0) + hist + enAdd + addSci + addM) * (j.factor || 1);
  if (j.holdAbove != null && total > j.holdAbove + 1e-9) return no('계산 보류 — 가산점 적용 후 전형 만점을 넘을 때 상한 처리 방법이 요강에 명시되어 있지 않습니다.');
  if (j.cap != null) total = Math.min(total, j.cap);
  R.conv = (j.floor ? Math.floor(total * k + 1e-7) : Math.round(total * k + 1e-7)) / k;
  R.sel = sel; R.parts = { base: sum * j.mult, addE: enAdd, addH: hist, addSci };
  if (j.note) R.notes.push(j.note);
  return R;
}

// 숭실대 2027 정시: 국어·수학 = 표준점수×배점÷평가원 최고점, 탐구 과목별 = 변환표준점수×배점÷변환 최고점(각 항 소수 넷째 자리에서 버림),
// 영어 등급점수, 한국사 감점. 가산점은 총점에 더한다(탐구 백분위×비율/과목, 수학 미적분·기하 표준점수×비율). 배점·환산표·비율은 unit.scoring.ss(자료).
const cut3 = v => Math.floor(v * 1000 + 1e-6) / 1000;
export function ssuConvert(unit, stu, ds, h) {
  const sc = unit.scoring, s = sc.ss, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const no = m => ({ ...R, status: 'unsupported', reasons: [m] });
  const b = ds.bv && ds.bv[sc.bv.key], mx = ds.mx || {};
  if (!b || !mx['국어'] || !mx['수학']) return no('변환표준점수 표 또는 표준점수 최고점이 자료에 없어 계산하지 않습니다');
  const eng = sc.englishTable[stu.en - 1], hist = sc.historyTable[stu.hi - 1];
  if (eng == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  if (stu.ko.s == null || stu.ma.s == null) return no('국어·수학 표준점수가 필요합니다');
  const tams = [stu.t1, stu.t2], top = h.bvLookup(b, 100).v;
  const bv = tams.map(t => (t && t.sub ? h.bvLookup(b, t.p).v : null));
  if (bv.some(v => v == null)) return no('탐구 2과목 백분위가 필요합니다');
  const terms = [cut3(stu.ko.s * s.ko / mx['국어']), cut3(stu.ma.s * s.ma / mx['수학']), eng, cut3(bv[0] * s.ta / top), cut3(bv[1] * s.ta / top)];
  let add = 0;
  for (const t of tams) if (isSci(t.sub) === (s.bonusTam === 'sci')) add += t.p * 0.03;
  if (s.mathBonus && /미적|기하/.test(stu.ma.sel || '')) add += stu.ma.s * s.mathBonus;
  const base = terms.reduce((a, x) => a + x, 0);
  R.conv = Math.round((base + hist + add) * 1000 + 1e-7) / 1000;
  R.sel = ['국', '수', '영', '탐']; R.parts = { base, addH: hist, addB: add };
  R.notes.push('숭실대 산식: 표준점수÷최고점, 탐구 변환표준점수÷' + top + ', 가산점은 총점에 더함');
  return R;
}

// 한양대(ERICA) 2027 정시: 국어·수학 = 표준점수÷최고점×반영점수, 탐구 = (변환표준점수1+2, 가산 대상 과목은 3% 더함)÷(변환 최고점×2)×반영점수,
// 영어 = 등급 환산점수×반영점수÷100, 한국사 = 가산점. 입학처 계산기와 같이 총점만 소수 셋째 자리로 반올림한다. 배점은 unit.scoring.er(자료).
export function ericaConvert(unit, stu, ds, h) {
  const sc = unit.scoring, s = sc.er, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const no = m => ({ ...R, status: 'unsupported', reasons: [m] });
  const b = ds.bv && ds.bv[sc.bv.key], mx = ds.mx || {};
  if (!b || !mx['국어'] || !mx['수학']) return no('변환표준점수 표 또는 표준점수 최고점이 자료에 없어 계산하지 않습니다');
  const eng = sc.englishTable[stu.en - 1], hist = sc.historyTable[stu.hi - 1];
  if (eng == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  if (stu.ko.s == null || stu.ma.s == null) return no('국어·수학 표준점수가 필요합니다');
  const tv = [stu.t1, stu.t2].map(t => {
    if (!t || !t.sub) return null;
    const v = h.bvLookup(b, t.p).v;
    return v == null ? null : v * (s.bonus && isSci(t.sub) === (s.bonus === 'sci') ? 1.03 : 1);
  });
  if (tv.some(v => v == null)) return no('탐구 2과목 백분위가 필요합니다');
  const top = h.bvLookup(b, 100).v;
  const total = stu.ko.s / mx['국어'] * s.ko + stu.ma.s / mx['수학'] * s.ma + eng * s.en / 100 + (tv[0] + tv[1]) / (top * 2) * s.ta + hist;
  R.conv = Math.round(total * 1000 + 1e-7) / 1000;
  R.sel = ['국', '수', '영', '탐']; R.parts = { base: total - hist, addH: hist };
  if (s.bonus) R.notes.push((s.bonus === 'sci' ? '과학' : '사회') + '탐구 과목당 3% 가산');
  return R;
}

// 고려대(세종) 2027 정시: (국·수 표준점수, 영어 등급점수, 탐구 변환표준점수 합+과탐 가산)의 비율합 ÷ 각 최고점의 비율합 × 반영총점.
// 탐구 합은 가산을 넣어도 최고점의 2배를 넘지 않는다. 반올림 규정이 없어 소수 셋째 자리까지 보인다. 비율은 unit.scoring.kus(자료).
export function kusConvert(unit, stu, ds, h) {
  const sc = unit.scoring, s = sc.kus, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const no = m => ({ ...R, status: 'unsupported', reasons: [m] });
  const b = ds.bv && ds.bv[sc.bv.key], mx = ds.mx || {};
  if (!b || !mx['국어'] || !mx['수학']) return no('변환표준점수 표 또는 표준점수 최고점이 자료에 없어 계산하지 않습니다');
  const eng = sc.englishTable[stu.en - 1];
  if (eng == null) return no('영어 등급이 필요합니다');
  if (stu.ko.s == null || stu.ma.s == null) return no('국어·수학 표준점수가 필요합니다');
  const tv = [stu.t1, stu.t2].map(t => {
    if (!t || !t.sub) return null;
    const v = h.bvLookup(b, t.p).v;
    return v == null ? null : v * (s.sci && isSci(t.sub) ? 1.03 : 1);
  });
  if (tv.some(v => v == null)) return no('탐구 2과목 백분위가 필요합니다');
  const top = h.bvLookup(b, 100).v;
  const a = stu.ko.s * s.ko + stu.ma.s * s.ma + eng * s.en + Math.min(tv[0] + tv[1], top * 2) * s.ta;
  const full = mx['국어'] * s.ko + mx['수학'] * s.ma + 100 * s.en + top * 2 * s.ta;
  R.conv = Math.round(a / full * s.total * 1000 + 1e-7) / 1000;
  R.sel = ['국', '수', '영', '탐']; R.parts = { base: R.conv };
  R.notes.push((s.sci ? '과학탐구 과목당 3% 가산 · ' : '') + '반올림 자릿수는 요강에 없어 셋째 자리까지 보입니다');
  return R;
}

// 건국대(글로컬) 2027 정시 의예과: 국·수 = 표준점수÷전국 최고×배점, 영어 = 등급 환산÷1등급 환산×200, 과탐 = 과목별 (표준점수÷과목 최고) 평균×300.
export function kkumedConvert(unit, stu, ds) {
  const sc = unit.scoring, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const no = m => ({ ...R, status: 'unsupported', reasons: [m] });
  const mx = ds.mx || {}, key = s => String(s || '').replace(/\s/g, '').replace(/Ⅱ$/, 'II').replace(/Ⅰ$/, 'I');
  const eng = sc.englishTable[stu.en - 1];
  if (eng == null) return no('영어 등급이 필요합니다');
  if (stu.ko.s == null || stu.ma.s == null || !mx['국어'] || !mx['수학']) return no('국어·수학 표준점수가 필요합니다');
  const t = [stu.t1, stu.t2].map(x => (x && x.s != null && mx[key(x.sub)] ? x.s / mx[key(x.sub)] : null));
  if (t.some(v => v == null)) return no('과학탐구 2과목의 과목명과 표준점수가 필요합니다');
  const total = stu.ko.s / mx['국어'] * 200 + stu.ma.s / mx['수학'] * 300 + eng / sc.englishTable[0] * 200 + (t[0] + t[1]) / 2 * 300;
  R.conv = Math.round(total * 1000 + 1e-7) / 1000; R.sel = ['국', '수', '영', '탐']; R.parts = { base: R.conv };
  R.notes.push('반올림 자릿수는 요강에 없어 셋째 자리까지 보입니다');
  return R;
}

// 성균관대 2027 정시 일반계열: 계수식 여러 개 중 높은 점수(우수 영역 우대). 국·수는 표준점수 또는 백분위, 영어는 등급 환산, 탐구는 자체 변환표준점수(또는 백분위),
// 과탐·미적분 3% 가산, 각 연산마다 소수 셋째 자리에서 반올림, 한국사 감점. 계수·환산표·가산 대상은 unit.scoring.sk(자료)에 있다.
const rr = v => Math.round(v * 100 + 1e-7) / 100;
export function skkuConvert(unit, stu, ds, h) {
  const sc = unit.scoring, s = sc.sk, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const no = m => ({ ...R, status: 'unsupported', reasons: [m] });
  const eng = sc.englishTable[stu.en - 1], hist = sc.historyTable[stu.hi - 1];
  if (eng == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  const pct = s.pct, val = x => (pct ? x.p : x.s);
  const ko = val(stu.ko), ma0 = val(stu.ma);
  if (ko == null || ma0 == null) return no('국어·수학 성적이 필요합니다');
  const ma = s.mathB && /미적/.test(stu.ma.sel || '') ? rr(ma0 * 1.03) : ma0;
  const b = pct ? null : ds.bv && ds.bv[sc.bv.key];
  if (!pct && !b) return no('탐구 변환표준점수 표가 자료에 없어 계산하지 않습니다');
  const tv = [stu.t1, stu.t2].map(t => {
    if (!t || !t.sub || t.p == null) return null;
    const v = pct ? t.p : h.bvLookup(b, t.p).v;
    return v == null ? null : s.sciB && isSci(t.sub) ? rr(v * 1.03) : v;
  });
  if (tv.some(v => v == null)) return no('탐구 2과목 성적이 필요합니다');
  const hi = Math.max(...tv), lo = Math.min(...tv);
  let best = null;
  for (const c of s.alts) {
    const tam = s.tam === 'sum' ? rr(rr(tv[0] + tv[1]) * c.ta) : s.tam === 'top1' ? rr(hi * c.ta) : rr(rr(hi * 1.05) + rr(lo * 0.45));
    const total = rr(rr(ko * c.ko) + rr(ma * c.ma) + tam + rr(eng * c.en) - hist);
    if (!best || total > best.total) best = { total, label: c.label };
  }
  R.conv = best.total; R.sel = [best.label]; R.parts = { addH: -hist };
  R.notes.push('성균관대 산식: ' + best.label + ' 적용(두 식 중 높은 점수), 각 연산 소수 둘째 자리');
  return R;
}

// 영역 점수 × 계수의 합(국립대 등 '점수 × 반영점수 ÷ 200' 꼴). sc.w = {ko,ma,ta:계수, tam:'bv'|'s'|'p', en[9], hist[9], sci:{rate,both}, cap, floor}
// 과학기술원(KAIST·DGIST) 수능우수자: 국·수 표준점수 + 영어·한국사 등급점수 + 과학 2과목 변환표준점수(Ⅱ과목은 5% 가산). 변환표는 표준점수로 찾는다.
function istConvert(unit, stu, R, no) {
  const w = unit.scoring.w, ko = stu.ko.s, ma = stu.ma.s, tams = [stu.t1, stu.t2].map(t => ({ sub: String(t.sub || '').replace(/\s/g, '').replace('Ⅱ', 'II').replace('Ⅰ', 'I'), s: t.s }));
  if (!/미적|기하/.test((stu.ma && stu.ma.sel) || '')) return no('수학 미적분 또는 기하를 응시해야 지원할 수 있습니다');
  if (!tams.every(t => w.tamStd[t.sub]) || tams[0].sub === tams[1].sub) return no('과학탐구 2과목을 응시해야 지원할 수 있습니다');
  if (w.diffField && tams[0].sub.replace(/I+$/, '') === tams[1].sub.replace(/I+$/, '')) return no('서로 다른 분야의 과학탐구 2과목을 응시해야 지원할 수 있습니다');
  if (ko == null || ma == null || tams.some(t => t.s == null)) return no('국어·수학·탐구 2과목 표준점수가 필요합니다');
  const en = w.en[stu.en - 1], hist = w.hist[stu.hi - 1];
  if (en == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  let sum = ko + ma + en + hist, bonus = 0;
  for (const t of tams) {
    const tb = w.tamStd[t.sub], v = tb.t[t.s] != null ? tb.t[t.s] : tb.floor != null && t.s < tb.floor ? tb.t[tb.floor] : null;
    if (v == null) return no('공지된 변환표준점수표에 없는 탐구 표준점수입니다');
    sum += v; if (/II$/.test(t.sub)) bonus += v * 0.05;
  }
  R.conv = r4(sum + bonus); R.parts = { eng: en, hist, bonus: r4(bonus) };
  if (w.note) R.notes.push(w.note);
  return R;
}
// 국립부경대 정시 요강 10~11쪽: Σ(영역 표준점수·영어 등급점수 ÷ 200 × 반영점수) + 한국사·과탐·미적분 가산점(원점수에 비율을 곱해 총점에 더함).
function pkConvert(unit, stu, R, no) {
  const w = unit.scoring.w.pk, en = w.en[stu.en - 1], hist = w.hist[stu.hi - 1], tams = [stu.t1, stu.t2];
  if (en == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  if (w.ko && stu.ko.s == null || w.ma && stu.ma.s == null || tams.some(t => !t || t.s == null)) return no('국어·수학·탐구 2과목 표준점수가 필요합니다');
  const base = (w.ko ? stu.ko.s / 200 * w.ko : 0) + (w.ma ? stu.ma.s / 200 * w.ma : 0) + en / 200 * w.enPts + (tams[0].s + tams[1].s) / 200 * w.ta;
  const adv = /미적|기하/.test(stu.ma.sel || ''), addM = w.math && adv ? stu.ma.s * w.math : 0;
  const addS = w.sci ? tams.reduce((n, t) => n + (isSci(t.sub) ? t.s * (/(Ⅱ|II)\s*$/.test(t.sub) ? 0.05 : 0.03) : 0), 0) : 0;
  R.conv = Math.floor((base + hist + addM + addS) * 1e4 + 1e-6) / 1e4;
  R.parts = { eng: en, hist, bonus: r4(addM + addS) };
  return R;
}
// 차의과학대 약학대학: 표준점수÷최고점×반영총점, 탐구는 2026-12-21 공지 변환표준점수(백분위) 2과목 평균, 화학Ⅱ·생명과학Ⅱ 5% 가산, 100점 상한.
function chaConvert(unit, stu, R, no) {
  const w = unit.scoring.w.cha, en = w.en[stu.en - 1], tams = [stu.t1, stu.t2];
  if (en == null) return no('영어 등급이 필요합니다');
  if (!/미적|기하/.test(stu.ma.sel || '')) return no('수학 미적분 또는 기하를 응시해야 지원할 수 있습니다');
  if (!tams.every(t => t && t.sub && isSci(t.sub))) return no('과학탐구 2과목을 응시해야 지원할 수 있습니다');
  if (stu.ko.s == null || stu.ma.s == null || tams.some(t => w.tab[t.p] == null)) return no('국어·수학 표준점수와 탐구 백분위가 필요합니다');
  const tam = tams.reduce((n, t) => n + w.tab[t.p] * (/^(화학|생명과학)\s*(Ⅱ|II)$/.test(t.sub) ? 1.05 : 1), 0) / 2;
  const sum = stu.ko.s / w.max.ko * 20 + stu.ma.s / w.max.ma * 30 + en / 100 * 20 + tam / w.max.ta * 30;
  R.conv = Math.round(Math.min(sum, 100) * 100 + 1e-7) / 100;
  R.parts = { eng: en };
  return R;
}
export function wsumConvert(unit, stu, ds, h) {
  const sc = unit.scoring, w = sc.w, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const no = m => ({ ...R, status: 'unsupported', reasons: [m] });
  if (w.hold) return no(w.hold);
  if (w.ist) return istConvert(unit, stu, R, no);
  if (w.pk) return pkConvert(unit, stu, R, no);
  if (w.cha) return chaConvert(unit, stu, R, no);
  if (w.tam === 'mx') return maxConvert(unit, stu, ds, R, no);
  if (w.pick) return pickConvert(unit, stu, R, no);
  if (w.sch) return schConvert(unit, stu, R, no);
  if (w.wku) return wkuConvert(unit, stu, R, no);
  if (w.edu) return eduConvert(unit, stu, R, no);
  if (w.cu) return cuConvert(unit, stu, ds, R, no);
  if (w.uou) return uouConvert(unit, stu, ds, R, no);
  if (w.inje) return injeConvert(unit, stu, R, no);
  const eng = w.en[stu.en - 1], hist = w.hist[stu.hi - 1];
  if (w.minMsg && (w.en[stu.en - 1] === null || w.hist[stu.hi - 1] === null)) return no(w.minMsg);
  if (eng == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  const b = w.tam === 'bv' ? ds && ds.bv && ds.bv[sc.bv && sc.bv.key] : null;
  if (w.tam === 'bv' && !b) return no('탐구 변환표준점수표가 자료에 없어 계산하지 않습니다');
  const tams = [stu.t1, stu.t2], tv = tams.map(t => (w.tam === 'bv' ? (t.p == null ? null : h.bvLookup(b, t.p, isSci(t.sub)).v) : w.tam === 's' ? t.s : t.p));
  const ko = w.kind === 'p' ? stu.ko.p : stu.ko.s, ma = w.kind === 'p' ? stu.ma.p : stu.ma.s;
  if (ko == null || ma == null || tv.some(v => v == null)) return no('국어·수학·탐구 점수가 필요합니다');
  if (w.sciTam && !tams.some(t => isSci(t.sub))) return no('탐구는 과학탐구 과목만 반영합니다. 과학탐구 응시 점수가 필요합니다');
  if (w.sci && w.sci.mixedHold && tams.filter(t => isSci(t.sub)).length === 1) return no(w.sci.mixedHold);
  const ac = x => (w.acap != null ? Math.min(x, w.acap) : x); // 영역별 상한
  let v = ac(ko * w.ko) + ac(ma * w.ma) + ac((w.sciBest ? Math.max(...tv.map((x, i) => x * (isSci(tams[i].sub) ? 1 + w.sciBest : 1))) : w.sciTam ? Math.max(...tv.filter((x, i) => isSci(tams[i].sub))) : w.best1 ? Math.max(tv[0], tv[1]) : tv[0] + tv[1]) * w.ta) + eng + hist, bonus = 0;
  if (w.sci) { const sci = tams.map(t => isSci(t.sub)); if (!w.sci.both || (sci[0] && sci[1])) tv.forEach((x, i) => { if (sci[i]) bonus += x * w.sci.rate; }); }
  if (w.math && /미적|기하/.test((stu.ma && stu.ma.sel) || '')) bonus += ma * w.ma * w.math;
  v += bonus;
  if (w.cap != null) v = Math.min(v, w.cap);
  R.conv = w.floor != null ? Math.floor(v * 10 ** w.floor + 1e-6) / 10 ** w.floor : w.round != null ? Math.round(v * 10 ** w.round + 1e-6) / 10 ** w.round : r4(v);
  R.parts = { eng, hist, bonus: r4(bonus) };
  if (w.note) R.notes.push(w.note);
  return R;
}

// 표준점수 ÷ 그 해 영역·과목 최고점 방식(경상국립대 요강 34쪽). 영역 점수는 다섯째 자리까지(여섯째 절사), 총점은 둘째 자리(셋째 반올림).
function maxConvert(unit, stu, ds, R, no) {
  const w = unit.scoring.w, MX = (ds && ds.mx) || {}, f5 = v => (w.r5 ? Math.round(v * 1e5 + 1e-7) : Math.floor(v * 1e5 + 1e-6)) / 1e5;
  const eng = w.en[stu.en - 1];
  if (eng == null) return no('영어 등급이 필요합니다');
  const tams = [stu.t1, stu.t2], sub = t => String(t.sub || '').replace(/[\s·]/g, '').replace(/Ⅱ/g, 'II').replace(/Ⅰ/g, 'I');
  if (w.ko && stu.ko.s == null || w.ma && stu.ma.s == null || tams.some(t => t.s == null)) return no('국어·수학·탐구 표준점수가 필요합니다');
  if (w.ko && !MX['국어'] || w.ma && !MX['수학'] || tams.some(t => !MX[sub(t)])) return no('표준점수 최고점이 자료에 없어 계산하지 않습니다(직업탐구 등)');
  const ko = w.ko ? f5(w.ko * stu.ko.s / MX['국어']) : 0, ma = w.ma ? f5(w.ma * stu.ma.s / MX['수학']) : 0;
  const tam = f5(w.ta * (tams[0].s / MX[sub(tams[0])] + tams[1].s / MX[sub(tams[1])]) / 2);
  const subs = tams.map(sub), bonus = w.sci2bonus && tams.every(t => isSci(t.sub)) && subs.some(x => /II$/.test(x)) ? f5(tam * w.sci2bonus) : 0;
  R.conv = Math.round((ko + ma + eng + tam + bonus) * 100 + 1e-6) / 100;
  R.parts = { eng, bonus };
  return R;
}

// 기준 영역 1개 + 나머지(영어 환산 포함, 탐구는 높은 1과목) 가운데 높은 2개의 합(한남대 요강 29쪽). 한국사 가점을 더해도 만점을 넘지 않는다.
function pickConvert(unit, stu, R, no) {
  const w = unit.scoring.w, eng = w.en[stu.en - 1], hist = w.hist[stu.hi - 1], base = stu[w.pick];
  if (eng == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  const tams = [stu.t1.p, stu.t2.p].filter(v => v != null), other = w.pick === 'ko' ? stu.ma.p : stu.ko.p;
  if (base.p == null || other == null || !tams.length) return no('국어·수학·탐구 백분위가 필요합니다');
  const top = [other, eng, Math.max(...tams)].sort((a, b) => b - a);
  R.conv = Math.round(Math.min(base.p + top[0] + top[1] + hist, w.cap) * 100 + 1e-6) / 100;
  R.parts = { eng, hist };
  return R;
}

// 순천향대 정시 요강 42쪽. 800 + [가중 백분위] × 2. 한국사는 점수에 넣지 않는다.
function schConvert(unit, stu, R, no) {
  const w = unit.scoring.w, en = w.en[stu.en - 1], adv = /미적|기하/.test((stu.ma && stu.ma.sel) || '');
  if (en == null) return no('영어 등급이 필요합니다');
  const ko = stu.ko.p, ma = stu.ma.p == null ? null : stu.ma.p * (w.sch.math && adv ? 1.1 : 1), tams = [stu.t1, stu.t2].filter(t => t.p != null);
  if (ko == null || ma == null || !tams.length) return no('국어·수학·탐구 백분위가 필요합니다');
  let part;
  if (w.sch.med) {
    if (tams.length < 2) return no('탐구 2과목 백분위가 필요합니다');
    part = ko * 0.2 + ma * 0.3 + en * 0.3 + tams.reduce((n, t) => n + t.p * (isSci(t.sub) ? 1.1 : 1), 0) / 2 * 0.2;
  } else {
    const top = [ko, ma, en].sort((a, b) => b - a);
    part = (top[0] + top[1]) * 0.4 + Math.max(...tams.map(t => t.p)) * 0.2;
  }
  R.conv = Math.round((800 + part * 2) * 10000 + 1e-6) / 10000;
  return R;
}

// 원광대 정시 요강 29쪽. 국·수는 표준점수, 탐구는 과목별 0.5×(표준점수+백분위), 영어·한국사는 등급 점수.
function wkuConvert(unit, stu, R, no) {
  const w = unit.scoring.w, c = w.wku, en = w.en[stu.en - 1], hist = w.hist[stu.hi - 1];
  if (en == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  const tams = [stu.t1, stu.t2].filter(t => t.s != null && t.p != null).map(t => 0.5 * (t.s + t.p));
  if (stu.ko.s == null || stu.ma.s == null || tams.length < c.n) return no('국어·수학 표준점수와 탐구 표준점수·백분위가 필요합니다');
  const km = c.best ? Math.max(stu.ko.s, stu.ma.s) : stu.ko.s * c.ko + stu.ma.s * c.ma;
  const tam = c.n === 1 ? Math.max(...tams) : tams[0] + tams[1];
  R.conv = Math.round((km + tam + en + hist) * 10000 + 1e-6) / 10000;
  R.parts = { eng: en, hist };
  return R;
}

// 서울교대(14쪽): (국·수·탐 2과목 합 표준점수)×266.7/160, 영역별 266.7 상한·다섯째 자리 반올림, 영어·한국사는 최저학력기준만.
// 공주교대(5~6쪽): (국+수+영 환산+탐 2과목 표준점수)×500/800 둘째 자리 반올림 + 한국사 가산점.
function eduConvert(unit, stu, R, no) {
  const w = unit.scoring.w, ko = stu.ko.s, ma = stu.ma.s, t = [stu.t1.s, stu.t2.s];
  if (ko == null || ma == null || t.some(v => v == null)) return no('국어·수학·탐구 2과목 표준점수가 필요합니다');
  if (w.edu === 'snue') {
    if (!(stu.en <= 3 && stu.hi <= 4)) return no('수능최저학력기준(영어 3등급·한국사 4등급 이내) 미충족');
    const area = v => r4(Math.min(v * 266.7 / 160, 266.7));
    R.conv = r4(area(ko) + area(ma) + area(t[0] + t[1]));
    return R;
  }
  const en = w.en[stu.en - 1], hist = w.hist[stu.hi - 1];
  if (en == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  R.conv = r4(Math.round((ko + ma + en + t[0] + t[1]) * 500 / 800 * 100 + 1e-6) / 100 + hist);
  R.parts = { eng: en, hist };
  return R;
}

// 대구가톨릭대 2027 정시 요강 46~48쪽. top: 우수한 순서대로 비율, 한국사 가산점은 마지막 순위 영역 점수에 더한다. fixed: 영역별 고정 비율(가산점은 탐구).
// med(의예·약학): 국·수 표준점수 + 영어 배점 + (과탐 2과목 표준점수÷과목 최고점×100 평균 + 가산점). 모두 ×4.
function cuConvert(unit, stu, ds, R, no) {
  const w = unit.scoring.w, c = w.cu, en = w.en[stu.en - 1], hist = w.hist[stu.hi - 1];
  if (en == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  let total;
  if (c.type === 'med') {
    const MX = (ds && ds.mx) || {}, sub = t => String(t.sub || '').replace(/[\s·]/g, '').replace(/Ⅱ/g, 'II').replace(/Ⅰ/g, 'I'), tams = [stu.t1, stu.t2];
    if (!/미적|기하/.test((stu.ma && stu.ma.sel) || '')) return no('수학 미적분 또는 기하를 응시해야 지원할 수 있습니다');
    if (!tams.every(t => isSci(t.sub))) return no('과학탐구 2과목을 응시해야 지원할 수 있습니다');
    if (stu.ko.s == null || stu.ma.s == null || tams.some(t => t.s == null)) return no('국어·수학·탐구 2과목 표준점수가 필요합니다');
    if (tams.some(t => !MX[sub(t)])) return no('과학탐구 과목의 표준점수 최고점이 자료에 없어 계산하지 않습니다');
    const tam = (tams[0].s / MX[sub(tams[0])] + tams[1].s / MX[sub(tams[1])]) * 50;
    total = (stu.ko.s * 0.3 + stu.ma.s * 0.3 + en * 0.1 + (tam + hist) * 0.3) * 4;
  } else {
    const tp = [stu.t1.p, stu.t2.p].filter(v => v != null);
    if (stu.ko.p == null || stu.ma.p == null || !tp.length) return no('국어·수학·탐구 백분위가 필요합니다');
    const v = { ko: stu.ko.p, ma: stu.ma.p, en, ta: Math.max(...tp) };
    if (c.type === 'fixed') total = (v.ko * c.w.ko + v.ma * c.w.ma + v.en * c.w.en + (v.ta + hist) * c.w.ta) * 4;
    else {
      const ord = Object.values(v).sort((a, b) => b - a);
      total = c.w.reduce((a, r, i) => a + (ord[i] + (i === c.w.length - 1 ? hist : 0)) * r, 0) * 4;
    }
  }
  const k = 10 ** (c.type === 'med' ? 3 : 2);
  R.conv = Math.round(total * k + 1e-6) / k;
  R.parts = { eng: en, hist };
  return R;
}

// 울산대 2027 정시 요강 57~58쪽 수능전형. gen: (국·수·영·탐(1과목)·한국사 반영비율 합)×1000÷분모, 수학 미적분·기하/과학탐구 선택 가산은 백분위에 곱한다.
// med(의예): 국·수·과탐은 표준점수÷최고점, 영어·한국사는 환산점수÷100, ×1000. 요강에 총점 반올림 규칙이 없어 넷째 자리까지 둔다.
function uouConvert(unit, stu, ds, R, no) {
  const w = unit.scoring.w, c = w.uou, en = w.en[stu.en - 1], hist = w.hist[stu.hi - 1];
  if (en == null || hist == null) return no('영어·한국사 등급이 필요합니다');
  const adv = /미적|기하/.test((stu.ma && stu.ma.sel) || '');
  let total;
  if (c.type === 'med') {
    const MX = (ds && ds.mx) || {}, sub = t => String(t.sub || '').replace(/[\s·]/g, '').replace(/Ⅱ/g, 'II').replace(/Ⅰ/g, 'I'), tams = [stu.t1, stu.t2];
    if (!adv) return no('수학 미적분 또는 기하를 응시해야 지원할 수 있습니다');
    if (!tams.every(t => isSci(t.sub)) || sub(tams[0]).replace(/I+$/, '') === sub(tams[1]).replace(/I+$/, '')) return no('서로 다른 분야의 과학탐구 2과목을 응시해야 지원할 수 있습니다');
    if (stu.ko.s == null || stu.ma.s == null || tams.some(t => t.s == null)) return no('국어·수학·탐구 2과목 표준점수가 필요합니다');
    if (!MX['국어'] || !MX['수학'] || tams.some(t => !MX[sub(t)])) return no('표준점수 최고점이 자료에 없어 계산하지 않습니다');
    const sci = (tams[0].s / MX[sub(tams[0])] + tams[1].s / MX[sub(tams[1])]) / 2;
    total = (stu.ko.s / MX['국어'] * 0.2 + stu.ma.s / MX['수학'] * 0.3 + en / 100 * 0.19 + sci * 0.3 + hist / 100 * 0.01) * 1000;
  } else {
    const tv = [stu.t1, stu.t2].filter(t => t.p != null && !(c.noVoc && /직업|농업|공업|상업|수산|해운|가사/.test(t.sub || ''))).map(t => t.p * (c.sciB && isSci(t.sub) ? 1 + c.sciB : 1));
    if (stu.ko.p == null || stu.ma.p == null || !tv.length) return no('국어·수학·탐구 백분위가 필요합니다');
    const ma = stu.ma.p * (c.mathB && adv ? 1 + c.mathB : 1);
    total = (stu.ko.p * c.ko + ma * c.ma + en * 0.19 + Math.max(...tv) * 0.3 + hist * 0.01) * 1000 / c.denom;
  }
  R.conv = r4(total);
  R.parts = { eng: en, hist };
  R.notes.push('요강에 총점 반올림 규칙이 없어 소수 넷째 자리까지 표시');
  return R;
}

// 인제대 2027 정시 요강 28쪽. 국·수·영(등급→표준점수 반영표)·탐구 2과목 표준점수의 합. top3: 4개 영역(탐구는 2과목 합) 중 높은 3개.
// med(의예·약학): 수학 미적분·기하, 과학탐구 2과목 필수. 한국사는 응시 여부만 본다.
function injeConvert(unit, stu, R, no) {
  const w = unit.scoring.w, en = w.en[stu.en - 1], tams = [stu.t1, stu.t2];
  if (en == null || !stu.hi) return no('영어 등급과 한국사 응시가 필요합니다');
  if (w.inje === 'med') {
    if (!/미적|기하/.test((stu.ma && stu.ma.sel) || '')) return no('수학 미적분 또는 기하를 응시해야 지원할 수 있습니다');
    if (!tams.every(t => isSci(t.sub))) return no('과학탐구 2과목을 응시해야 지원할 수 있습니다');
  }
  if (stu.ko.s == null || stu.ma.s == null || tams.some(t => t.s == null)) return no('국어·수학·탐구 2과목 표준점수가 필요합니다');
  const areas = [stu.ko.s, stu.ma.s, en, tams[0].s + tams[1].s].sort((a, b) => b - a);
  R.conv = areas.slice(0, w.inje === 'top3' ? 3 : 4).reduce((a, x) => a + x, 0);
  R.parts = { eng: en };
  return R;
}
