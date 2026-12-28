// 영역 순위별 비율형 정시 산식(2027). 비율·환산표·가산 규칙은 모두 unit.scoring.j(자료)에 있고 여기에는 계산 방식만 둔다.
// 점수 = Σ(묶음마다 점수 높은 순으로 비율 적용) × 배수 + 한국사 가감 + 영어 감점 + 탐구 최상위 과목 가산
const isSci = s => /물리|화학|생명|지구/.test(s || '');
export function pctConvert(unit, stu, ds, h) {
  const sc = unit.scoring, j = sc.j, R = { status: 'ok', conv: null, notes: [], warns: [], reasons: [] };
  const no = m => ({ ...R, status: 'unsupported', reasons: [m] });
  const g = (tbl, grade) => tbl ? tbl[grade - 1] : 0;
  const hist = g(j.hist, stu.hi), enAdd = g(j.enAdd, stu.en), en = j.en ? j.en[stu.en - 1] : 0;
  if (hist == null || enAdd == null || en == null) return no('영어·한국사 등급이 필요합니다');
  const tams = [stu.t1, stu.t2];
  if (j.need === 'sci2' && !tams.every(t => isSci(t.sub))) return no('이 모집단위는 과학탐구 2과목 응시자만 지원할 수 있습니다');
  if (j.need === 'notSci2' && tams.every(t => isSci(t.sub))) return no('이 모집단위(인문)는 사회탐구를 1과목 이상 응시해야 합니다');
  if (j.mathReq && !/미적|기하/.test(stu.ma.sel || '')) return no('이 모집단위는 수학 미적분·기하 응시자만 지원할 수 있습니다');
  const kind = j.kind || {};
  const val = (x, k) => k === 's' ? x.s : k === 'g' ? (x.g ? j.gTbl[x.g - 1] : null) : x.p;
  let bvb = null;
  if (kind.ta === 'bv') { bvb = ds.bv && ds.bv[sc.bv.key]; if (!bvb) return no('탐구 변환표준점수 표가 자료에 없어 계산하지 않습니다'); }
  const tv = tams.map(t => {
    if (!t || !t.sub) return null;
    const v = bvb ? h.bvLookup(bvb, t.p, isSci(t.sub)).v : val(t, kind.ta);
    return v == null ? null : v * (isSci(t.sub) ? 1 + (j.sciSubj || 0) : 1);
  });
  const nTam = tv.filter(v => v != null).length;
  if (nTam < (j.tam === 'top1' ? 1 : 2)) return no(j.tam === 'top1' ? '탐구 성적이 필요합니다' : '탐구 2과목 성적이 필요합니다');
  const ko = val(stu.ko, kind.ko), ma0 = val(stu.ma, kind.ma);
  if (ko == null || ma0 == null) return no('국어·수학 성적이 필요합니다');
  const ma = ma0 * (/미적|기하/.test(stu.ma.sel || '') ? 1 + (j.mathAdv || 0) : 1);
  const have = tv.filter(v => v != null);
  const ta = j.tam === 'top1' ? Math.max(...have) : j.tam === 'sum2' ? tv[0] + tv[1] : (tv[0] + tv[1]) / 2;
  const v = { ko, ma, en, ta }, name = { ko: '국', ma: '수', en: '영', ta: '탐' };
  let sum = 0; const sel = [];
  for (const gr of j.pick) {
    const ord = gr.of.map(x => [x, v[x]]).sort((a, b) => b[1] - a[1]);
    ord.forEach(([x, val2], i) => { const w = gr.w[i] || 0; if (w) { sum += val2 * w / 100; sel.push(name[x]); } });
  }
  const sciP = tams.filter(t => t && isSci(t.sub) && t.p != null).map(t => t.p);
  let addSci = j.sciTop && sciP.length ? Math.max(...sciP) * j.sciTop : 0;
  if (j.sciBoth && tams.every(t => isSci(t.sub))) {   // 과탐 2과목: 탐구 환산점수의 일정 비율 가산
    const w = j.pick.reduce((a, gr) => a + (gr.of.includes('ta') ? gr.w[0] : 0), 0);
    addSci += ta * w / 100 * j.mult * j.sciBoth;
  }
  const k = 10 ** (j.floor || j.round || 2);
  const total = (sum * j.mult + hist + enAdd + addSci) * (j.factor || 1);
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
