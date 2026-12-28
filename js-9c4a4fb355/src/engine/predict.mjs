// 시험·최저·나의 위치·정시 요강 검색: 새 자료 없이 입력값만으로 계산한다(순수 함수, 화면과 분리)
import { csvOf } from './rank-tools.mjs';
// 등급 누적 비율(%): 9등급제 4·11·23·40·60·77·89·96·100, 5등급제 10·34·66·90·100 (고정 비율 규칙)
export const CUM = { 9: [4, 11, 23, 40, 60, 77, 89, 96, 100], 5: [10, 34, 66, 90, 100] };
export const gradeFromRank = (rank, n, scheme = 9) => { if (!(n > 0) || !(rank >= 1) || rank > n) return null; const p = rank / n * 100, i = CUM[scheme].findIndex(c => p <= c + 1e-9); return i < 0 ? null : i + 1; };
// 등급 g 를 받으려면 석차가 몇 위 이내여야 하는가(소수점 이하 버림 = 누적비율 이내)
export const rankLimit = (g, n, scheme = 9) => (CUM[scheme][g - 1] == null ? null : Math.floor(n * CUM[scheme][g - 1] / 100 + 1e-9));
// rows: {subject, raw, rank, n, avg, sd, cuts:[1~8등급 컷 원점수](선택)}
export function examPredict(rows, scheme = 9) {
  const out = [], errors = [];
  rows.forEach((r, i) => {
    if (!r.subject) { errors.push(`${i + 1}번째 줄: 과목이 없습니다`); return; }
    if (!(r.n >= 1) || !(r.rank >= 1) || r.rank > r.n) { errors.push(`${r.subject}: 석차는 1 이상 응시인원 이하여야 합니다`); return; }
    const g = gradeFromRank(r.rank, r.n, scheme), up = g > 1 ? rankLimit(g - 1, r.n, scheme) : null, z = r.sd > 0 && r.raw != null && r.avg != null ? (r.raw - r.avg) / r.sd : null;
    let need = null; if (g > 1 && Array.isArray(r.cuts) && r.cuts[g - 2] != null && r.raw != null) need = Math.max(0, r.cuts[g - 2] - r.raw);
    out.push({ subject: r.subject, raw: r.raw ?? null, rank: r.rank, n: r.n, pct: r.rank / r.n * 100, grade: g, upRank: up, rankGap: up == null ? null : Math.max(0, r.rank - up), needScore: need, z });
  });
  return { rows: out, errors, scheme, note: '등급은 석차÷응시인원(누적 비율 규칙)으로 계산합니다. 등급 상승에 필요한 점수는 등급컷 원점수를 직접 넣었을 때만 보여줍니다.' };
}
export function parseExamText(text) { // 한 줄: 과목,받은점수,석차,응시인원,평균,표준편차(,1등급컷,…,8등급컷)
  const rows = [], errors = []; String(text || '').split(/\r?\n/).filter(l => l.trim()).forEach((l, i) => { const c = l.split(/[,\t]/).map(x => x.trim()), nv = k => (c[k] === undefined || c[k] === '' ? null : Number(c[k]));
    const r = { subject: c[0], raw: nv(1), rank: nv(2), n: nv(3), avg: nv(4), sd: nv(5), cuts: c.length > 6 ? c.slice(6, 14).map(x => (x === '' ? null : Number(x))) : null };
    if ([r.raw, r.rank, r.n, r.avg, r.sd].some(v => v != null && Number.isNaN(v)) || (r.cuts && r.cuts.some(v => Number.isNaN(v)))) { errors.push(`${i + 1}번째 줄: 숫자가 아닌 값이 있습니다`); return; } rows.push(r); });
  return { rows, errors };
}
export const examCsv = p => csvOf(['과목', '받은점수', '석차', '응시인원', '석차%', '예상등급', '한 등급 위 석차 한계', '줄여야 할 석차', '필요 점수', 'Z점수'], p.rows.map(r => [r.subject, r.raw ?? '', r.rank, r.n, r.pct.toFixed(1), r.grade, r.upRank ?? '', r.rankGap ?? '', r.needScore ?? '', r.z == null ? '' : r.z.toFixed(2)]));
// 수능 최저: 직접 입력한 규칙으로 우리 반 학생이 충족하는지. rule {areas:['ko','ma','en','t1','t2'], tam:'each'|'avg', count, sumMax, hiMax, everyMax}
export function csatMinCheck(students, rule) {
  const { areas = ['ko', 'ma', 'en', 't1', 't2'], tam = 'each', count = 2, sumMax = 5, hiMax = null, everyMax = null } = rule || {}, rows = [];
  for (const s of students) { const su = s.suneung || {}, g = k => (k === 'en' || k === 'hi' ? su[k] : su[k] && su[k].g); let vals = [];
    for (const k of areas) { if (k === 't1' || k === 't2') continue; vals.push([k, g(k)]); }
    const tams = areas.filter(k => k === 't1' || k === 't2').map(g).filter(v => v != null); if (tams.length) { if (tam === 'avg') vals.push(['tam', tams.reduce((a, b) => a + b, 0) / tams.length]); else areas.filter(k => k === 't1' || k === 't2').forEach(k => vals.push([k, g(k)])); }
    const got = vals.filter(v => v[1] != null).sort((a, b) => a[1] - b[1]), take = got.slice(0, count), sum = take.reduce((a, v) => a + v[1], 0);
    const okSum = take.length === count && sum <= sumMax, okHi = hiMax == null || (su.hi != null && su.hi <= hiMax), okEvery = everyMax == null || (take.length === count && take.every(v => v[1] <= everyMax));
    rows.push({ name: s.name, class: s.class, no: s.no, grades: Object.fromEntries(vals), picked: take.map(v => v[0]), sum, ok: okSum && okHi && okEvery, reason: !okSum ? `상위 ${count}개 합 ${take.length === count ? sum : '계산 불가'} (기준 ${sumMax} 이하)` : !okHi ? `한국사 ${su.hi ?? '없음'}등급 (기준 ${hiMax} 이하)` : !okEvery ? `개별 등급 기준 ${everyMax} 초과` : '' }); }
  return { rows, ok: rows.filter(r => r.ok).length, n: rows.length, note: '규칙은 직접 입력한 값입니다. 대학별 실제 최저 문구는 모집요강으로 확인하세요(대학별 규칙 자동 판정은 하지 않습니다).' };
}
export const minCsv = c => csvOf(['반', '번호', '이름', '충족', '선택한 영역', '합', '사유'], c.rows.map(r => [r.class ?? '', r.no ?? '', r.name, r.ok ? '충족' : '미충족', r.picked.join('+'), Number.isFinite(r.sum) ? r.sum : '', r.reason]));
// 결과기준 나의 위치: 졸업생 진학자료(직접 넣은 값)에서 합격자·불합격자 분포와 내 등급 위치
const PASS = new Set(['합격', '등록']), q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo); };
const desc = a => (a.length ? { n: a.length, mean: a.reduce((x, y) => x + y, 0) / a.length, sd: a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - a.reduce((p, z) => p + z, 0) / a.length) ** 2, 0) / (a.length - 1)) : null, q25: q(a, .25), q50: q(a, .5), q75: q(a, .75), min: Math.min(...a), max: Math.max(...a) } : null);
export function myPosition(rows, { univ = '', type = '', season = '', mine = {} } = {}) {
  const pick = rows.filter(r => (!univ || r.univ.includes(univ)) && (!type || r.type.includes(type)) && (!season || r.season === season));
  const grp = (f, key) => desc(pick.filter(f).map(r => r[key]).filter(v => v != null)), res = { n: pick.length };
  for (const key of ['naesin', 'csat']) { res[key] = { pass: grp(r => PASS.has(r.result), key), fail: grp(r => r.result === '불합격', key) }; const m = mine[key]; if (m != null) { const worse = pick.filter(r => r[key] != null && PASS.has(r.result)).length; const better = pick.filter(r => r[key] != null && PASS.has(r.result) && r[key] >= m).length; res[key].mine = m; res[key].passAtOrWorse = worse ? better / worse * 100 : null; } }
  res.note = '입력한 졸업생 자료(가상 자료 등)의 분포일 뿐 합격 가능성 판단이 아닙니다. 표본이 적으면 해석하지 마세요.'; return res;
}
// 정시 모집단위 검색(공식 확인된 2027 요강 규칙 자료): 대학·군·계열·전형유형·모집단위
const AREA = { ko: '국', ma: '수', en: '영', ta: '탐' };
// 반영비율 글: 고정 비율, 점수 높은 순 비율(j.pick), 계수식 두 개 중 높은 값(sk.alts)을 그대로 적는다
function ratioText(s) {
  if (s.formula === 'regular-batch-2027') {
    if (s.unsupported.length) return '';
    const fixed = ['국어', '수학', '영어', '탐구'];
    const coefficients = (weights, scale = 1) => weights.map((weight, i) => fixed[i] + ' ' + Number((weight * scale).toFixed(2))).join('·');
    switch (s.branch) {
      case 'koreatech': {
        const pct = w => coefficients([w[0], w[1], s.englishTable[0] / 100, w[3]], 100);
        return s.alt ? 'A ' + pct(s.weights) + ' / B ' + pct(s.alt) + ' 중 높은 값' : pct(s.weights);
      }
      case 'teacher': return '백분위 계수 ' + coefficients(s.weights);
      case 'marine': return '표준점수 계수 ' + coefficients(s.weights) + ' · 영어 등급점수';
      case 'kumoh': return s.ranked ? '우수 3영역 45·35·20%' : '우수 3영역 각 33.33%';
      case 'kunsan': return coefficients(s.weights, 100) + '%';
      case 'suncheon': return s.pharm ? '수학과 과탐 평균 필수 + 국어·영어 중 우수 1개' : s.fixed.map(i => fixed[i]).join('·') + ' 필수, 3영역 합';
      case 'dongeui': return '국·수 표준점수 + 영어 등급점수 + 탐구 2과목 ' + (s.med ? '변환점수 합' : '표준점수 합');
      case 'sunmoon': return s.use === '등급' ? '등급 환산 우수 2영역 합' : '백분위·영어환산 우수 3영역 각 33.3%';
      case 'hanseo': return s.flight ? '국 20·수 30·영 30·탐 20%' : '국·수·영 중 우수 2영역 각 35%, 탐구 30%';
      case 'dhu': return '국 30·수 30·영 20·탐 20%';
    }
  }
  if (s.w && s.w.hold) return '국·수 표준점수 + 영어·한국사 등급점수 + 과학 2과목 변환표준점수(계산 보류)';
  if (s.w && s.w.ist) return '국·수 표준점수 + 영어·한국사 등급점수 + 과학 2과목 변환표준점수(Ⅱ 5% 가산)';
  if (s.w && s.w.pk) { const k = s.w.pk; return `(표준점수·영어 등급점수÷200) × 국 ${k.ko}·수 ${k.ma}·영 ${k.enPts}·탐 2과목 ${k.ta}점 + 가산점`; }
  if (s.w && s.w.cha) return '국 20·수 30(표준점수÷최고점)·영 20·과탐 변환표준점수 2과목 평균 30';
  if (s.w && s.w.sch) return s.w.sch.med ? '800 + (국 20·수 30·영 30·탐 2과목 평균 20)×2' : '800 + (국·수·영 중 높은 2개 40%씩 + 탐 1과목 20%)×2';
  if (s.w && s.w.wku) return s.w.wku.best ? '국·수 높은 표준점수 1개 + 영어 + 탐구 1과목' : `국×${s.w.wku.ko}·수×${s.w.wku.ma} + 영어 + 탐구 2과목(표·백 평균)`;
  if (s.w && s.w.edu) return s.w.edu === 'snue' ? '국·수·탐(2과목) 표준점수 × 266.7/160' : '(국+수+영+탐 2과목) × 500/800 + 한국사';
  if (s.w && s.w.pick) return `백분위 ${s.w.pick === 'ko' ? '국어' : '수학'} + 나머지(영어 환산·탐구 1과목 포함) 높은 2개 합`;
  if (s.w && s.w.tam === 'mx') return `국 ${s.w.ko}·수 ${s.w.ma}·탐 ${s.w.ta}점(표준점수÷최고점)`;
  if (s.w && s.w.kind === 'p') return `백분위 국×${s.w.ko}·수×${s.w.ma}·탐 ${s.w.sciTam ? '과탐 우수 1과목' : s.w.sciBest ? '우수 1과목(과탐 가산 후)' : s.w.best1 ? '우수 1과목' : '2과목 합'}×${s.w.ta}`;
  if (s.w) return `국×${s.w.ko}·수×${s.w.ma}·탐 2과목 합×${s.w.ta}`;
  if (s.sk) return s.sk.alts.map(c => `${c.label}: 국×${c.ko}·수×${c.ma}·탐×${c.ta}·영×${c.en}`).join(' 또는 ');
  if (s.yv) return ({ I: '유형Ⅰ: 국×1.5+수+영+탐 2과목 합', II: '유형Ⅱ: 국+수×1.5+영+탐 합×1.5', III: '유형Ⅲ: 국+수+영+탐 평균' })[s.yv.type] || '';
  if (s.j && s.j.alts) return s.j.alts.map(a => ratioText({ j: { pick: a } })).join(' 또는 ') + ' 중 높은 점수';
  if (s.j && s.j.pick && s.j.pick.some(g => g.must)) return s.j.pick.map(g => `${g.must.map(x => AREA[x]).join('·')} 필수 + ${g.of.map(x => AREA[x]).join('·')} 중 높은 ${g.w.length - g.must.length}개, 점수 순 ${g.w.map(x => Math.round(x * 100) / 100).join('·')}`).join(' / ');
  if (s.j && s.j.pick) return s.j.pick.map(g => { const w = g.w.filter(x => x), n = g.of.map(k => AREA[k]).join('·'); return g.of.length === 1 ? `${n} ${w[0]}` : `${g.rest ? '앞에서 쓴 영역을 뺀 ' : ''}${n} 중 점수 높은 순 ${w.map(x => Math.round(x * 100) / 100).join('·')}`; }).join(' / ');
  const r = s.ratio || {};
  return ['ko', 'ma', 'maA', 'maB', 'en', 'ta', 'hi'].filter(k => r[k] != null).map(k => `${{ ko: '국', ma: '수', maA: '수(확·통)', maB: '수(미·기)', en: '영', ta: '탐', hi: '한' }[k]} ${r[k]}`).join(' / ');
}
// 비고: 계산 보류 사유, 응시 조건, 가산 안내
const memoText = s => [...(s.unsupported || []), ...(s.note ? [s.note] : []), ...(s.req && s.req.math ? ['수학 미적분·기하 필수'] : []), ...(s.req && s.req.sci1 ? ['과학탐구 1과목 이상 필수'] : []), ...(s.w && s.w.note ? [s.w.note] : []), ...(s.min ? ['수능최저: ' + s.min.label] : []), ...(s.req && s.req.sci2 ? ['과학탐구 2과목 필수'] : []), ...(s.j && s.j.need === 'sci2' ? ['과학탐구 2과목 필수'] : []), ...(s.j && s.j.need === 'notSci2' ? ['사회탐구 1과목 이상'] : []), ...(s.j && s.j.mathReq ? ['수학 미적분·기하 필수'] : []), ...(s.j && s.j.note ? [s.j.note] : []), ...(s.sk && s.sk.sciB ? ['과학탐구 3% 가산'] : []), ...(s.sk && s.sk.mathB ? ['미적분 3% 가산'] : [])].join(' / ');
// 정시 모집단위 검색(공식 확인된 2027 요강 규칙 자료): 대학·군·계열·전형유형·모집단위
export function searchUnits(units, { univ = '', group = '', track = '', type = '', dept = '', tam = '' } = {}) {
  return units.filter(u => (!univ || u.univ.includes(univ)) && (!group || u.group === group) && (!track || u.track === track) && (!type || u.type.includes(type)) && (!dept || (u.dept || '').includes(dept) || (u.unitName || '').includes(dept)) && (!tam || String(u.scoring.tamCount) === tam))
    .map(u => { const s = u.scoring; return { id: u.id, univ: u.univ, group: u.group, track: u.track, type: u.type, dept: u.dept, use: s.use, area: s.area, tamCount: s.tamCount, ratio: ratioText(s), memo: memoText(s), englishMode: s.englishMode, englishTable: s.englishTable, historyTable: s.historyTable, top: s.top, total: s.total, ref: u.source && u.source.ref, version: u.source && u.source.version }; });
}
export const unitsCsv = (rows, book = {}) => csvOf(['대학', '군', '계열', '전형', '모집단위', '활용지표', '반영영역', '탐구수', '반영비율', '영어', '표준점수 최고점 반영', '비고', '모집인원(입력)', '이월인원(입력)', '최종인원', '출처'], rows.map(r => { const c = book[carryKey(r)] || {}; return [r.univ, r.group, r.track, r.type, r.dept, r.use, r.area, r.tamCount, r.ratio, r.englishMode, r.top, r.memo, c.quota ?? '', c.carry ?? '', finalQuota(c) ?? '', r.version]; }));

// 이월인원 기록(교사가 대학 공지를 보고 직접 입력). 자료가 새 판으로 바뀌어도 남도록 대학·군·전형·모집단위 이름을 열쇠로 쓴다.
export const carryKey = r => [r.univ, r.group, r.type, r.dept].join('|');
const count = v => { if (v == null || String(v).trim() === '') return null; const n = Number(v); if (!Number.isInteger(n) || n < 0 || n > 5000) throw new Error('인원은 0 이상의 정수로 적어 주세요'); return n; };
export function setCarry(book, row, field, value) {
  if (field !== 'quota' && field !== 'carry') throw new Error('알 수 없는 항목입니다');
  const b = { ...book }, k = carryKey(row), e = { ...(b[k] || {}) }, n = count(value);
  if (n == null) delete e[field]; else e[field] = n;
  if (Object.keys(e).length) b[k] = e; else delete b[k];
  return b;
}
export const finalQuota = c => (c && c.quota != null ? c.quota + (c.carry || 0) : null);

export const EXAM_TERMS = [1, 2, 3].flatMap(y => [1, 2].flatMap(t => ['중간', '기말'].map(k => `${y}학년 ${t}학기 ${k}`)));
// 석차% 위치 그래프(SVG 문자열): 과목마다 0~100% 막대에 등급 경계(누적 비율)와 내 위치 점. 왼쪽이 상위
export function positionSvg(rows, scheme = 9) {
  const R = (rows || []).filter(r => r && Number.isFinite(r.pct)); if (!R.length) return '';
  const cum = CUM[scheme].slice(0, -1), W = 520, X0 = 70, X1 = 500, H = 28 + 30 * R.length, X = p => X0 + (X1 - X0) * Math.min(100, Math.max(0, p)) / 100;
  const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  let o = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="과목별 석차 위치">`;
  cum.forEach((c, i) => { o += `<text x="${X(c).toFixed(1)}" y="12" font-size="10" text-anchor="middle">${i + 1}등급</text>`; });
  R.forEach((r, i) => { const y = 28 + 30 * i; o += `<text x="4" y="${y + 4}" font-size="12">${esc(r.subject)}</text><rect x="${X0}" y="${y - 8}" width="${X1 - X0}" height="16" fill="#eef2f8"/>` + cum.map(c => `<line class="cut" x1="${X(c).toFixed(1)}" y1="${y - 8}" x2="${X(c).toFixed(1)}" y2="${y + 8}" stroke="#9aa7bd"/>`).join('') + `<circle cx="${X(r.pct).toFixed(1)}" cy="${y}" r="5" fill="#d9480f"/><text x="${(X(r.pct) + 8).toFixed(1)}" y="${y + 4}" font-size="11">${r.pct.toFixed(1)}%${r.grade ? ' · ' + r.grade + '등급' : ''}</text>`; });
  return o + '</svg>';
}
