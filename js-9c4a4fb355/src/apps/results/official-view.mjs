import { esc } from '../../app/shell.js';
import { officialSample, selectOfficialRows } from './official-sample.mjs';

const value = input => esc(input ?? '확인 자료 없음');
const source = ref => `<a href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer">${esc(ref.location)}</a>`;
const scope = row => `<h4>${row.year}학년도 · ${esc(row.univ)} · ${esc(row.season)} · ${esc(row.type)} · ${esc(row.unit)}</h4>`;
const quota = row => `<p>최초 ${value(row.initial)} · 이월 ${value(row.carry)} · 최종 ${value(row.final)}</p>`;

function renderSourceComparison(row) {
  const { university, portal } = row;
  const status = record => `<p>지원 ${record.applied}명 · 경쟁률 ${record.competition}대 1 · 입학 ${record.registered}명 · 등록 기준 추합인원 ${record.filled}명 · 합격자 기준 추합최종번호 ${record.lastOffer}</p>`;
  return `<article class="item">${scope(row)}
    <section>
      <h5>대학 입학처 갱신표</h5>
      <p>원서접수 전 확정 모집 ${university.final}명 · 최초·이월 별도값 확인 자료 없음</p>
      ${status(university)}
      <p>최종등록자 70% 컷 · 수능만 반영한 대학 점수 <b>${university.score70}/${university.max}점</b>
      · 국어·수학·탐구 2과목 평균의 백분위 합 ${university.sum70}/300 · 평균 ${university.mean70}/100</p>
      <p>2026-11-25 정정: 모집인원 ${university.previous.recruitment} → ${university.final}명 · 경쟁률 ${university.previous.competition} → ${university.competition}대 1 · 추합최종번호 ${university.previous.lastOffer} → ${university.lastOffer}</p>
      <p>${source(university.source)} · ${source(university.correction)} · ${source(university.notice)}</p>
    </section>
    <section>
      <h5>대입정보포털 어디가 공개표</h5>
      <p>모집 ${portal.initial}명 · 이월 별도값 확인 자료 없음 · 이월 포함 ${portal.final}명</p>
      ${status(portal)}
      <p>최종등록자 70% 컷 · 국어·수학·영어·탐구 2과목 대학 수능 반영점수 <b>${portal.score70}/${portal.max}점</b>
      · 국어·수학·탐구 평균의 백분위 합 ${portal.sum70}/300</p>
      <p>${source(portal.source)}</p>
    </section>
    <p class="muted">70% 컷은 각 표가 집계한 최종등록자의 성적 순위 지점입니다. 두 출처의 모집·등록 집계 및 공개 점수가 서로 달라 출처별로 표시합니다. 차이의 세부 원인은 공개 자료에서 확인되지 않았습니다.</p>
  </article>`;
}
function renderResult(row) {
  if (row.university) return renderSourceComparison(row);
  return `<article class="item">${scope(row)}
    <h5>모집인원 및 지원 현황</h5>${quota(row)}
    <p>경쟁률 ${value(row.competition)}대 1 · 충원인원 ${value(row.filled)}명</p>
    <h5>최종등록자 성적</h5>
    <div style="overflow-x:auto"><table><thead><tr><th scope="col">척도</th><th scope="col">50% 컷</th><th scope="col">70% 컷</th><th scope="col">80·90·100% 컷</th></tr></thead>
    <tbody><tr><th scope="row">대학 수능 환산점수 (${row.max}점 만점)</th><td>${value(row.score50)}</td><td>${value(row.score70)}</td><td>원문에 값 없음</td></tr>
    <tr><th scope="row">수능 평균 백분위 (100 기준)</th><td>${value(row.percentile50)}</td><td>${value(row.percentile70)}</td><td>원문에 값 없음</td></tr></tbody></table></div>
    <p class="muted">환산 70% 컷은 최종등록자를 해당 대학 수능 환산점수 순으로 배열한 70% 지점입니다. 백분위는 해당 지점 등록자의 반영 영역 지표입니다. ${source(row.source)}</p></article>`;
}

function renderSchedule(row) {
  return `<article class="item">${scope(row)}
    <h5>요강 기준 모집인원</h5>${quota(row)}
    <p>이월·최종 인원은 별도 공지 확인이 필요합니다. ${source(row.guideSource)}</p>
    <h5>전형 일정</h5><dl><dt>원서접수</dt><dd>${value(row.application)}</dd><dt>서류제출</dt><dd>${value(row.documents)}</dd>
    <dt>실기</dt><dd>${value(row.exam)}</dd><dt>최초 합격자 발표</dt><dd>${value(row.announcement)}</dd>
    <dt>충원 발표</dt><dd>${value(row.additional)}</dd></dl>
    <p>${source(row.scheduleSource)}</p>
    <p>별도 정정 공지: ${row.correction ? source(row.correction) + ' · ' + esc(row.correction.detail) : '이 샘플에서 확인한 정정 공지 없음'}</p></article>`;
}

export function renderOfficialSample(filters) {
  const results = selectOfficialRows(officialSample.results, filters);
  const schedules = selectOfficialRows(officialSample.schedules, filters);
  if (!results.length && !schedules.length && filters.year !== '2027') {
    return '<p>공식 샘플에 일치하는 자료가 없습니다.</p>';
  }
  return `${filters.year !== '2027' ? `<h3>2026학년도 입결</h3>${results.map(renderResult).join('') || '<p>이 조건의 2026학년도 입결은 샘플에 없습니다.</p>'}` : ''}
  ${filters.year !== '2026' ? `<h3>2027학년도 모집 일정과 인원</h3>${schedules.map(renderSchedule).join('') || '<p>이 조건의 2027학년도 일정·인원은 샘플에 없습니다.</p>'}
  <p>2027학년도 최종 입결은 이 샘플에서 확인되지 않았습니다.</p>` : ''}`;
}

export function mountOfficialSample(container) {
  container.innerHTML = `<h2>공식 입결·모집 일정 샘플</h2>
    <p>2026년 12월 28일 확인. 숭실대·경북대 정시 일반전형 일부 모집단위를 제공합니다. 학년도, 전형, 단위, 척도, 환산 기준이 다른 점수는 각각 표시합니다.</p>
    <div class="row"><label>공식 샘플 검색 <input data-query placeholder="예: 화학공학과"></label>
    <label>학년도 <select data-year><option value="">전체</option><option value="2026">2026</option><option value="2027">2027</option></select></label></div>
    <div data-sample aria-live="polite"></div>`;
  const query = container.querySelector('[data-query]');
  const year = container.querySelector('[data-year]');
  const output = container.querySelector('[data-sample]');
  const draw = () => { output.innerHTML = renderOfficialSample({ query: query.value, year: year.value }); };
  query.addEventListener('input', draw);
  year.addEventListener('change', draw);
  draw();
}
