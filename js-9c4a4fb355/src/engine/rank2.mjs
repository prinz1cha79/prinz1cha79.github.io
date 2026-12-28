// 내신 추이·교과-수능 교과별 비교·구간 분포·누적비·맞춤형 수능 석차·진학자료/졸업생 통계(빈 양식·가상 자료). 순수 함수, 합격 판단 아님.
import { avgGradeKorea } from './naesin.mjs'; import { csvOf, zOf } from './rank-tools.mjs';
// 학기별(1-1,1-2,…) 평균등급·Z점수 평균 추이
export function termTrend(subjects) {
  const by = {}; for (const x of (subjects || []).filter(y => y.grade >= 1 && y.grade <= 9 && y.credit > 0 && y.term)) (by[x.term] ||= []).push(x);
  return Object.keys(by).sort().map(term => { const L = by[term], zs = L.map(zOf).filter(v => v != null); return { term, n: L.length, avg: avgGradeKorea(L), z: zs.length ? zs.reduce((a, b) => a + b, 0) / zs.length : null }; });
}
// 교과(국어·수학·영어·사회·과학)별 내신 평균등급과 수능 영역 등급 비교(탐구 등급은 탐구1·2 평균을 사회·과학 교과와 각각 비교)
export function subjectVsCsat(students) {
  const rows = [['국어', s => s.suneung.ko.g], ['수학', s => s.suneung.ma.g], ['영어', s => s.suneung.en], ['사회', s => [s.suneung.t1, s.suneung.t2].filter(t => t.sub && !/(물리|화학|생명|지구)/.test(t.sub)).map(t => t.g)], ['과학', s => [s.suneung.t1, s.suneung.t2].filter(t => t.sub && /(물리|화학|생명|지구)/.test(t.sub)).map(t => t.g)]];
  return rows.map(([group, f]) => { let n = 0, sn = 0, sc = 0; for (const s of students) { const L = ((s.naesin && s.naesin.subjects) || []).filter(x => x.group === group && x.grade >= 1 && x.credit > 0); if (!L.length) continue; const c = f(s), cs = Array.isArray(c) ? c : [c]; const cv = cs.filter(v => v >= 1); if (!cv.length) continue; sn += L.reduce((a, x) => a + x.grade * x.credit, 0) / L.reduce((a, x) => a + x.credit, 0); sc += cv.reduce((a, b) => a + b, 0) / cv.length; n++; }
    return { group, n, naesin: n ? sn / n : null, csat: n ? sc / n : null, gap: n ? sn / n - sc / n : null }; });
}
// 표준점수 구간 분포(구간 수 지정): 영역 표준점수를 최소~최대 사이 n구간으로
export function binDistribution(students, area = 'ko', bins = 5) {
  const f = { ko: s => s.suneung.ko.s, ma: s => s.suneung.ma.s, t1: s => s.suneung.t1.s, t2: s => s.suneung.t2.s }[area], v = students.map(f).filter(x => Number.isFinite(x)); bins = Math.max(2, Math.min(20, Math.round(bins)));
  if (!v.length) return { n: 0, rows: [] }; const lo = Math.min(...v), hi = Math.max(...v), w = (hi - lo) / bins || 1, rows = Array.from({ length: bins }, (_, i) => ({ from: lo + w * i, to: lo + w * (i + 1), count: 0 }));
  for (const x of v) rows[Math.min(bins - 1, Math.floor((x - lo) / w))].count++; return { n: v.length, rows, note: '구간은 입력된 점수의 최소~최대를 같은 폭으로 나눈 것입니다.' };
}
// 표준점수 누적비 CSV(영역별 점수 내림차순 누적 인원·비율)
export function cumulativeCsv(cumulative, area) { const rows = (cumulative[area] || []).map(r => [r.s, r.n, r.pct.toFixed(2)]); return csvOf(['표준점수', '누적 인원', '누적비(%)'], rows); }
// 맞춤형 수능 석차: 반영 영역·점수 유형(표준·백분위·등급)·탐구 처리(합·평균·상위 1과목)
export function customCsatRank(students, { areas = ['ko', 'ma', 't1', 't2'], metric = 's', tam = 'sum' } = {}) {
  const key = { s: 's', p: 'p', g: 'g' }[metric] || 's', rows = [];
  for (const s of students) { const u = s.suneung; let sum = 0, ok = true; const tams = [];
    for (const a of areas) { if (a === 'en') { if (metric === 'g') sum += u.en; continue; } const o = u[a]; const v = o && o[key]; if (v == null) { ok = false; break; } if (a === 't1' || a === 't2') tams.push(v); else sum += v; }
    if (!ok) continue; if (tams.length) sum += tam === 'avg' ? tams.reduce((a, b) => a + b, 0) / tams.length : tam === 'top' ? (metric === 'g' ? Math.min(...tams) : Math.max(...tams)) : tams.reduce((a, b) => a + b, 0);
    rows.push({ id: s.id, name: s.name, class: s.class, no: s.no, sum: Math.round(sum * 100) / 100 }); }
  const desc = metric !== 'g', v = [...rows].sort((a, b) => (desc ? b.sum - a.sum : a.sum - b.sum)); let rk = 0, prev; v.forEach((r, i) => { if (r.sum !== prev) { rk = i + 1; prev = r.sum; } r.rank = rk; });
  return { n: rows.length, rows: v, note: '영어는 등급 유형에서만 더합니다. 대학별 반영 산식이 아닌 교내 참고 석차입니다.' };
}
// 진학자료(졸업생 지원·합불) 빈 양식과 통계 — 실제 졸업생 자료 금지, 가상 자료로만
export const JINHAK_COLUMNS = ['졸업년도', '가명', '시기', '대학', '전형', '모집단위', '결과', '내신 평균등급', '수능 평균등급', '계열'];
export const JINHAK_RESULTS = ['합격', '불합격', '예비', '등록', '포기', '미응시'];
export const jinhakTemplateCsv = () => '\ufeff' + JINHAK_COLUMNS.join(',') + '\n';
export function parseJinhak(text) {
  const lines = String(text || '').replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim()), rows = [], errors = []; if (!lines.length) return { rows, errors: ['내용이 없습니다'] };
  const d = lines[0].includes('\t') ? '\t' : ',', head = lines[0].split(d).map(h => h.trim()), idx = c => head.indexOf(c), miss = ['시기', '대학', '전형', '모집단위', '결과'].filter(c => idx(c) < 0); if (miss.length) return { rows, errors: ['머리글에 없는 칸: ' + miss.join(', ')] };
  for (let i = 1; i < lines.length; i++) { const c = lines[i].split(d).map(x => x.trim()), g = k => (idx(k) >= 0 ? c[idx(k)] || '' : ''), nv = k => { const t = g(k); if (t === '') return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
    const r = { year: g('졸업년도'), alias: g('가명'), season: g('시기'), univ: g('대학'), type: g('전형'), dept: g('모집단위'), result: g('결과'), naesin: nv('내신 평균등급'), csat: nv('수능 평균등급'), track: g('계열') };
    if (!r.univ || !r.type || !r.dept) { errors.push(`${i + 1}번째 줄: 대학·전형·모집단위가 필요합니다`); continue; } if (!['수시', '정시'].includes(r.season)) { errors.push(`${i + 1}번째 줄: 시기는 수시 또는 정시`); continue; }
    if (!JINHAK_RESULTS.includes(r.result)) { errors.push(`${i + 1}번째 줄: 결과는 ${JINHAK_RESULTS.join('·')} 중 하나`); continue; } if (Number.isNaN(r.naesin) || Number.isNaN(r.csat) || [r.naesin, r.csat].some(v => v != null && !(v >= 1 && v <= 9))) { errors.push(`${i + 1}번째 줄: 등급은 1~9`); continue; } rows.push(r); }
  return { rows, errors };
}
const PASS = new Set(['합격', '등록']);
export function jinhakStats(rows) {
  const by = new Map(); for (const r of rows) { const k = r.univ + '|' + r.season; const e = by.get(k) || { univ: r.univ, season: r.season, total: 0, pass: 0 }; e.total++; if (PASS.has(r.result)) e.pass++; by.set(k, e); }
  const dist = Array.from({ length: 9 }, (_, i) => ({ grade: i + 1, total: 0, pass: 0 })); for (const r of rows) if (r.naesin != null) { const g = dist[Math.min(9, Math.max(1, Math.round(r.naesin))) - 1]; g.total++; if (PASS.has(r.result)) g.pass++; }
  return { n: rows.length, byUniv: [...by.values()].sort((a, b) => b.total - a.total || a.univ.localeCompare(b.univ)), naesinDist: dist, note: '입력한 졸업생 자료(빈 양식에 채운 것)만 집계합니다. 가상 자료로만 시험하세요. 합격 가능성 판단이 아닙니다.' };
}
export function sampleJinhak() { const U = [['가상대A', '교과', '가상학과', '수시'], ['가상대B', '종합', '가상학과', '수시'], ['가상대C', '일반', '가상학과', '정시']]; return JINHAK_COLUMNS.join(',') + '\n' + Array.from({ length: 24 }, (_, i) => { const u = U[i % 3], n = 1 + (i % 8) * 0.9; return ['2026', '가명' + (i + 1), u[3], u[0], u[1], u[2], n < 4 ? '합격' : n < 6 ? '예비' : '불합격', n.toFixed(1), (n + 0.4).toFixed(1), i % 2 ? '자연' : '인문'].join(','); }).join('\n'); }

// 학기별 평균등급 추이 꺾은선 그래프(SVG 문자열). 등급은 위쪽이 1등급. 점이 2개 미만이면 빈 문자열
export function trendSvg(rows) {
  const R = (rows || []).filter(r => r && Number.isFinite(r.avg)); if (R.length < 2) return '';
  const W = 60 + 80 * (R.length - 1) + 40, H = 180, X = i => 50 + 80 * i, Y = g => 20 + (Math.min(9, Math.max(1, g)) - 1) / 8 * (H - 60);
  const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const line = R.map((r, i) => (i ? 'L' : 'M') + X(i) + ' ' + Y(r.avg).toFixed(1)).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="학기별 평균등급 추이"><path d="${line}" fill="none" stroke="#2a6fdb" stroke-width="2"/>` + R.map((r, i) => `<circle cx="${X(i)}" cy="${Y(r.avg).toFixed(1)}" r="4" fill="#2a6fdb"/><text x="${X(i)}" y="${(Y(r.avg) - 8).toFixed(1)}" font-size="11" text-anchor="middle">${r.avg.toFixed(2)}</text><text x="${X(i)}" y="${H - 8}" font-size="11" text-anchor="middle">${esc(r.term)}</text>`).join('') + '<text x="4" y="14" font-size="10">1등급</text><text x="4" y="' + (H - 44) + '" font-size="10">9등급</text></svg>';
}
