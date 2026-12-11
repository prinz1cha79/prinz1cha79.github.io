let hostedHasPaired = false;
const hostedLocal = window.JC_HOSTED_CONFIG?.enabled === true;
const productFetch = (url, options) => hostedLocal ? window.JCBridge.request(url, options) : fetch(url, options);
let hostedConnected = !hostedLocal, hostedAppReady = !hostedLocal;
let appUiInitialized = false, appInitializationPromise = null;
let hostedRecoveryTimer = null, hostedRecoveryDelay = 1500;
let hostedQueuedQuestion = false;
let pendingComparison = null, completedComparison = null, careerLinkReview = null;
const CAREER_SELECTOR_ID = "career-selector";
const CAREER_SELECTOR_URL = "/tools/career-selector/";
const ADMISSION_SEARCH_ID = "admission-search";
const ADMISSION_SEARCH_URL = "/tools/admission-search/";
let mountedCareerSelector = null, mountedAdmissionSearch = null, careerFrameScope = null;
const state = {
  conversationId: null,
  conversationRevision: null,
  chatAttempt: null,
  sending: false,
  modeReady: false,
  web: true,
  toolId: null,
  pendingTool: null,
  lastToolSignature: null,
  majorRequest: 0,
  majorLoading: false,
  majorFailed: false,
  surveyStarted: 0,
  selectedJob: null,
  selectedMajors: [],
  selectedSubjects: [],
};

const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
}[char]));

// Routine model/save labels stay visually quiet; interrupted or uncertain
// sends must remain visible as well as announced to assistive technology.
function syncChatMetaVisibility() {
  const meta = document.querySelector("#chat-meta");
  const wrapper = meta?.closest(".composer-meta");
  if (!wrapper) return;
  const important = /불확실|확인하지 못|확인되지 않|보내지 못|전송하지 않|전송 여부|중단|실패|오류|저장되지 않|저장하지 않|다시 보내지 않|다시 전송하지 않|연결이 끊|연결이 중단|복구 표시|요청 번호|다시 확인해 주세요/.test(meta.textContent || "");
  wrapper.classList.toggle("sr-only", !important);
}
const chatMetaNode = document.querySelector("#chat-meta");
if (chatMetaNode) {
  new MutationObserver(syncChatMetaVisibility).observe(chatMetaNode, {childList: true, characterData: true, subtree: true});
  syncChatMetaVisibility();
}

function storageGet(key) {
  try { return localStorage.getItem(key); } catch (_) { return null; }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, value); } catch (_) { /* private browsing is supported */ }
}

const answerPreference = $("#career-answer-preference");
const moreNavigation = $(".top-more");
moreNavigation?.addEventListener("toggle", () => {
  if (!moreNavigation.open) return;
  const nav = moreNavigation.closest("nav");
  const first = moreNavigation.querySelector("button:not([hidden])");
  const clipped = first?.getBoundingClientRect().right - nav.getBoundingClientRect().right;
  if (clipped > 0) nav.scrollLeft += clipped;
});
for (const panel of [moreNavigation, answerPreference, $("#connection-settings")]) {
  if (!panel) continue;
  document.addEventListener("click", event => { if (panel.open && !panel.contains(event.target)) panel.open = false; });
  panel.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !panel.open) return;
    panel.open = false;
    panel.querySelector("summary")?.focus();
  });
}
const sidebarForNewChat = $("#history-sidebar");
const sidebarPanelForNewChat = $("#history-sidebar-panel");
const narrowNewChat = matchMedia("(max-width: 850px)");
function syncNewChatPlacement() {
  const button = $("#new-chat"), sidebarSlot = $("#sidebar-new-chat-slot"), composerSlot = $("#composer-new-chat-slot");
  if (!button || !sidebarSlot || !composerSlot || !sidebarForNewChat) return;
  const fallback = sidebarForNewChat.hidden || (narrowNewChat.matches && !sidebarPanelForNewChat?.open);
  const slot = fallback ? composerSlot : sidebarSlot;
  if (button.parentElement !== slot) slot.append(button);
  composerSlot.hidden = !fallback;
}
if (sidebarForNewChat) {
  new MutationObserver(syncNewChatPlacement).observe(sidebarForNewChat, {attributes:true, attributeFilter:["hidden"]});
  sidebarPanelForNewChat?.addEventListener("toggle", syncNewChatPlacement);
  narrowNewChat.addEventListener("change", syncNewChatPlacement);
  syncNewChatPlacement();
}
const answerStyleKey = "jc_career_answer_style_v1";
const styleControls = ["length", "evidence", "tone"].map(key =>
  [...(answerPreference?.querySelectorAll(`input[type="radio"][name="career-answer-${key}"]`) || [])]);
function currentCareerAnswerStyle() {
  if (!answerPreference || answerPreference.hidden) return null;
  const [length, evidence, tone] = styleControls.map(group => group.find(input => input.checked)?.value);
  if (!length || evidence === undefined || !tone) return null;
  return {length, evidence_count: Number(evidence), tone};
}
if (styleControls.every(group => group.length > 0)) {
  try {
    const saved = JSON.parse(storageGet(answerStyleKey));
    const values = [saved?.length, String(saved?.evidence_count), saved?.tone];
    styleControls.forEach((group, index) => {
      const savedOption = group.find(input => input.value === values[index]);
      if (savedOption) savedOption.checked = true;
    });
  } catch (_) { /* Ignore corrupted settings without keeping any chat data. */ }
  styleControls.flat().forEach(input => input.addEventListener("change", () => {
    const style = currentCareerAnswerStyle();
    if (style) storageSet(answerStyleKey, JSON.stringify(style));
  }));
}

// Content-free, per-tab recovery reminder. Never persist questions, tool data,
// conversation IDs, operation keys, or fingerprints in browser storage.
const CHAT_PENDING_KEY = "jc_chat_pending_v1";
let chatRecoveryRequired = false, chatRecoveryStorageFailed = false, chatPageEpoch = 0;
let pendingChatRecovery = null, chatRecoveryBypassOnce = false;
function readChatRecovery() {
  try { chatRecoveryRequired = sessionStorage.getItem(CHAT_PENDING_KEY) !== null || chatRecoveryRequired; }
  catch (_) { chatRecoveryStorageFailed = true; }
}
function renderChatRecovery() {
  const box = $("#chat-recovery-notice");
  if (!box) return;
  const needsReview = chatRecoveryRequired || chatRecoveryStorageFailed;
  box.hidden = !state.modeReady || state.web || !needsReview;
  const actions = box.querySelector(".chat-recovery-actions");
  if (actions) actions.hidden = !pendingChatRecovery;
  $("#chat-recovery-text").textContent = pendingChatRecovery
    ? (chatRecoveryStorageFailed
      ? "브라우저가 이전 전송 상태를 보관하지 못했습니다. 현재 질문을 보내지 않거나, 새 질문으로 한 번만 보낼 수 있습니다."
      : "이전 질문의 저장 여부가 불확실합니다. 현재 입력을 유지하거나, 새 질문으로 한 번만 보낼 수 있습니다.")
    : (chatRecoveryStorageFailed
      ? "브라우저가 이전 전송 상태를 보관하지 못했습니다. 저장된 대화를 확인한 뒤 질문을 보내 주세요."
      : "이전 질문의 저장 여부가 불확실합니다. 저장된 대화를 확인하거나 다음 질문을 입력해 주세요.");
}
function clearChatRecovery() {
  chatRecoveryRequired = false;
  pendingChatRecovery = null;
  try { sessionStorage.removeItem(CHAT_PENDING_KEY); }
  catch (_) { chatRecoveryStorageFailed = true; }
  renderChatRecovery();
}
function queueChatRecovery(text, toolResult, careerLink, surveyTurn) {
  pendingChatRecovery = {text, toolResult, careerLink, surveyTurn};
  renderChatRecovery();
  $("#chat-recovery-send")?.focus();
}
readChatRecovery();
window.addEventListener("pagehide", () => {
  ++chatPageEpoch;
  if (state.toolId === CAREER_SELECTOR_ID) closeTool(true, false);
  else clearCareerLinkReview(true);
  if (!state.web && (state.sending || state.chatAttempt?.uncertain)) chatRecoveryRequired = true;
});
window.addEventListener("pageshow", () => { readChatRecovery(); renderChatRecovery(); });
// Browser-controlled, best-effort warning only. It is not an autosave feature.
window.addEventListener("beforeunload", event => {
  if (state.modeReady && ($("#chat-input")?.value.trim() || state.pendingTool || state.sending || state.chatAttempt?.uncertain)) {
    event.preventDefault(); event.returnValue = "";
  }
});

function notice(text) {
  const box = $("#app-notice");
  if (!box) return;
  box.textContent = text;
  box.hidden = false;
}

async function api(url, options = {}) {
  let response;
  try {
    response = await productFetch(url, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
  } catch (_) {
    throw new Error("연결을 확인한 뒤 다시 시도해 주세요. 입력한 내용은 그대로 두었습니다.");
  }
  if (!response.ok) {
    const messages = {404: "이 환경에서는 사용할 수 없는 기능입니다.",
      413: "파일이 너무 큽니다. 안내된 크기 이하의 파일을 선택해 주세요.",
      422: "입력 내용을 확인해 주세요.", 429: "요청이 많습니다. 잠시 뒤 다시 시도해 주세요."};
    const error = new Error(messages[response.status] || "요청을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

// 위성앱은 있을 수도 없을 수도 있다(배포 구성에 따라 다르다).
// 없으면 아무것도 그리지 않는다 — 눌러도 안 열리는 버튼을 남기지 않는다.
async function loadSatellites() {
  const dock = $("#satellite-dock");
  if (!dock) return;
  try {
    const data = await api("/api/v1/satellites");
    const available = Array.isArray(data.apps) ? data.apps : [];
    mountedCareerSelector = available.find(app => app?.id === CAREER_SELECTOR_ID && app.url === CAREER_SELECTOR_URL) || null;
    mountedAdmissionSearch = available.find(app => app?.id === ADMISSION_SEARCH_ID && app.url === ADMISSION_SEARCH_URL) || null;
    dock.replaceChildren();
    available.forEach((app) => {
      const button = document.createElement("button");
      button.type = "button";
      button.title = app.id === "admission-search" ? "과거 전형별 입결과 9등급제 내신 비교. 5↔9 변환 및 모의고사 대학 비교는 미제공." : (app.description || "");
      button.dataset.toolId = app.id;
      button.innerHTML = `<span class="tool-icon blue">▤</span>${escapeHtml(app.title)}`;
      button.onclick = () => openTool(app);
      dock.appendChild(button);
    });
    if (!state.web) (data.offered || []).forEach((app) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `${app.title} · 받기`;
      button.onclick = async () => {
        const size = app.bytes ? ` (약 ${(app.bytes / 1024 / 1024).toFixed(1)}MB)` : "";
        if (!confirm(`${app.title} 도구${size}를 내려받을까요? 도구 자료만 받으며 상담 내용은 보내지 않습니다.`)) return;
        button.disabled = true; button.textContent = "도구를 받는 중…";
        try {
          const result = await api("/api/v1/satellites/fetch", {method:"POST", body:JSON.stringify({id:app.id})});
          if (!result.ok) throw new Error("도구를 받지 못했습니다. 연결을 확인하고 다시 시도해 주세요.");
          await loadSatellites();
          openTool({...app, url:result.url});
        } catch (error) { notice(error.message); button.textContent = `${app.title} · 다시 받기`; }
        finally { button.disabled = false; }
      };
      dock.appendChild(button);
    });
  } catch (error) {
    mountedCareerSelector = null;
    mountedAdmissionSearch = null;
    /* 위성앱을 못 불러와도 상담은 그대로 쓴다 */
  }
}

// ── 위성앱 패널 ──────────────────────────────────────────────────────────
// 새 탭으로 띄우면 상담 맥락이 끊기고, 검사 결과를 다시 대화로 가져오기도 어렵다.
// 옆 칸에서 열고, 끝나면 그대로 상담으로 돌아온다.
const TOOL_WIDTH_KEY = "jincharo.toolWidth";

function toolShell() {
  return document.querySelector("#chat.chat-view") || document.querySelector(".chat-view");
}

function sameCareerFrameScope(scope = careerFrameScope) {
  return scope !== null && scope === careerFrameScope && scope.element === $("#tool-frame") &&
    scope.source === scope.element.contentWindow && scope.page === chatPageEpoch &&
    scope.conversation === state.conversationId && scope.revision === state.conversationRevision;
}

function replaceToolFrame(previous) {
  // Changing src on the same element preserves its WindowProxy. Remove the
  // browsing context so messages queued by an earlier tool cannot be retargeted.
  const frame = previous.cloneNode(false);
  delete frame.dataset.url;
  frame.src = "about:blank";
  previous.replaceWith(frame);
  return frame;
}

function openTool(app) {
  const panel = $("#tool-panel");
  if (!panel || !$("#tool-frame")) return;
  const career = app.id === CAREER_SELECTOR_ID;
  if (career && (hostedLocal || !state.modeReady || state.web || app.url !== CAREER_SELECTOR_URL || state.sending)) return;
  let target;
  try { target = new URL(app.url, location.origin); } catch (_) { return; }
  if (target.origin !== location.origin || !target.pathname.startsWith("/tools/")) return;
  tab("chat");                       // 도구는 상담 화면 안에서 연다
  if (state.toolId === CAREER_SELECTOR_ID && (!career || !sameCareerFrameScope())) closeTool(true, false);
  let frame = $("#tool-frame");
  if (career && !sameCareerFrameScope()) {
    frame = replaceToolFrame(frame);
    if (!frame.contentWindow) return;
    careerFrameScope = {element: frame, source: frame.contentWindow, page: chatPageEpoch,
      conversation: state.conversationId, revision: state.conversationRevision};
  }
  if (state.toolId !== app.id || frame.dataset.url !== app.url) clearCareerLinkReview(true);
  state.toolId = app.id;
  $("#tool-panel-title").textContent = app.title || "진로 도구";
  frame.title = app.title || "진로 도구";
  if (frame.dataset.url !== app.url) {
    frame.src = app.url;             // 같은 도구면 다시 불러 진행 중인 검사를 날리지 않는다
    frame.dataset.url = app.url;
  }
  panel.hidden = false;
  $("#tool-panel-close")?.focus();
  $("#tool-resizer").hidden = false;
  toolShell()?.classList.add("tool-open");
}

function closeTool(keepLoaded = true, restoreFocus = true) {
  const panel = $("#tool-panel");
  if (!panel) return;
  clearCareerLinkReview(true);
  panel.hidden = true;
  if (restoreFocus) $("#chat-input")?.focus();
  $("#tool-resizer").hidden = true;
  toolShell()?.classList.remove("tool-open");
  if (state.toolId === CAREER_SELECTOR_ID) {
    careerFrameScope = null;
    state.toolId = null;
    replaceToolFrame($("#tool-frame"));
  } else if (!keepLoaded) {
    const frame = $("#tool-frame");
    frame.src = "about:blank";
    delete frame.dataset.url;
  }
}

function setToolWidth(px) {
  // 대화가 너무 좁아지지 않게 막는다. 상담이 주인공이다.
  const max = Math.max(360, window.innerWidth - 420);
  const width = Math.min(Math.max(px, 320), max);
  document.documentElement.style.setProperty("--tool-w", `${width}px`);
  storageSet(TOOL_WIDTH_KEY, String(width));
}

function initToolPanel() {
  const saved = Number(storageGet(TOOL_WIDTH_KEY) || 0);
  if (saved) setToolWidth(saved);

  $("#tool-panel")?.addEventListener("load", event => {
    if (event.target === $("#tool-frame")) clearCareerLinkReview(true);
  }, true);
  $("#tool-panel-close")?.addEventListener("click", () => closeTool());
  $("#tool-panel-done")?.addEventListener("click", () => {
    // The admission satellite emits its public lookup summary only when explicitly finished.
    if (state.toolId === "admission-search") {
      try { $("#tool-frame").contentWindow._emitToolCompletion?.(); } catch (_) {}
    }
    closeTool();
    $("#chat-input")?.focus();
  });
  $("#tool-panel-wide")?.addEventListener("click", () => {
    const now = $("#tool-panel").getBoundingClientRect().width;
    setToolWidth(now > window.innerWidth * 0.55 ? 520 : window.innerWidth - 460);
  });

  const resizer = $("#tool-resizer");
  if (!resizer) return;
  const drag = (event) => setToolWidth(window.innerWidth - event.clientX);
  resizer.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    document.body.classList.add("tool-dragging");
    const stop = () => {
      document.body.classList.remove("tool-dragging");
      window.removeEventListener("pointermove", drag);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", drag);
    window.addEventListener("pointerup", stop);
  });
  // 마우스를 못 쓰는 경우를 위해 키보드로도 조절한다.
  resizer.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 80 : 24;
    const now = $("#tool-panel").getBoundingClientRect().width;
    if (event.key === "ArrowLeft") setToolWidth(now + step);
    else if (event.key === "ArrowRight") setToolWidth(now - step);
    else return;
    event.preventDefault();
  });
}

// Only the mounted same-origin frame may propose a result. Nothing is sent to the
// model until the student explicitly chooses to continue with the result.
const TOOL_KINDS = { "psych-test": "psych_test", "career-selector": "career_selector", "admission-search": "admission_search" };
const RESULT_FIELDS = {
  psych_test: ["test_type", "form", "top_dimensions", "dim_scores", "dimension_scores", "two_code", "two_code_title", "app_interpretation", "interpretation", "individual_results", "common_points", "next_actions", "recommendations"],
  career_selector: ["selected_jobs", "selected_majors", "related_subjects", "mapping_evidence", "entry_point", "recommendations", "related_jobs", "related_majors", "recommended_subjects_top"],
  admission_search: ["mode", "grade_system", "student_grade", "region", "category", "selected_results", "view_count", "viewed_universities", "recent_views", "track"],
};
function truncateToolText(value, limit) {
  // Keep the existing UTF-16 budget without cutting a Unicode surrogate pair.
  let end = limit;
  if (value.length > end && /[\uD800-\uDBFF]/.test(value[end - 1]) && /[\uDC00-\uDFFF]/.test(value[end])) end--;
  return value.slice(0, end);
}
function cleanToolValue(value, depth = 0) {
  if (depth > 5) return undefined;
  if (typeof value === "string") return truncateToolText(value, 2400);
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "boolean" || value === null) return value;
  if (Array.isArray(value)) return value.slice(0, 30).map((x) => cleanToolValue(x, depth + 1));
  if (value && typeof value === "object") {
    const result = {};
    for (const [key, item] of Object.entries(value).slice(0, 40)) {
      if (/student|session|name|email|phone|address|birth|password|token|url|reason|^id$|^ts$|__proto__|constructor|prototype/i.test(key)) continue;
      result[key] = cleanToolValue(item, depth + 1);
    }
    return result;
  }
  return undefined;
}
function toolObject(value) {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}
function validToolBridge(result, expected) {
  if (!toolObject(result) || !toolObject(result.structured)) return false;
  if (result.source_version !== undefined && typeof result.source_version !== "string") return false;
  // postMessage supports non-JSON values too. Reject them rather than silently
  // turning them into empty objects/null or deferring invalid Unicode to a 422.
  let nodes = 0;
  function jsonValue(value, depth = 0) {
    if (++nodes > 65536 || depth > 64) return false;
    if (typeof value === "string") return !/[\uD800-\uDFFF]/u.test(value);
    if (value === null || typeof value === "boolean") return true;
    if (typeof value === "number") return Number.isFinite(value);
    if (Array.isArray(value)) return value.every(item => jsonValue(item, depth + 1));
    if (!toolObject(value)) return false;
    return Object.entries(value).every(([key, item]) => jsonValue(key, depth + 1) && jsonValue(item, depth + 1));
  }
  if (!jsonValue(result)) return false;
  if (expected === "career_selector") {
    for (const key of ["selected_jobs", "selected_majors", "related_subjects"]) {
      if (!Object.prototype.hasOwnProperty.call(result.structured, key)) continue;
      const items = result.structured[key];
      if (!Array.isArray(items) || !items.every(item => toolObject(item) && typeof item.name === "string")) return false;
    }
  }
  if (expected === "admission_search" && result.schema_version === "3.0") {
    const items = result.structured.selected_results;
    if (!Array.isArray(items) || items.length < 1 || items.length > 5 ||
        !items.every(item => toolObject(item) &&
          ["university", "department", "admission_name"].every(key =>
            typeof item[key] === "string" && item[key].trim().length > 0 && item[key].length <= 200) &&
          Number.isInteger(item.year) && item.year >= 2000 && item.year <= 2100 &&
          Number.isFinite(item.cutoff_70) && item.cutoff_70 >= 1 && item.cutoff_70 <= 9 &&
          (item.competition_rate === null || (Number.isFinite(item.competition_rate) && item.competition_rate >= 0)))) {
      return false;
    }
  }
  return true;
}
function careerLinkId(value) {
  return typeof value === "string" && value.length <= 400 && [...value].length <= 200 &&
    value.length > 0 && !/[\s\p{C}]/u.test(value);
}
function careerLinkHint(result) {
  const jobs = result.structured.selected_jobs, majors = result.structured.selected_majors;
  if (result.tool !== "career_selector" || !Array.isArray(jobs) || jobs.length !== 1 ||
      !Array.isArray(majors) || majors.length !== 1 ||
      !careerLinkId(jobs[0]?.id) || !careerLinkId(majors[0]?.id)) return null;
  return {job_id: jobs[0].id, major_id: majors[0].id};
}
function exactCareerKeys(value, keys) {
  return toolObject(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}
function validCareerLinkPreview(data, coordinates) {
  if (!exactCareerKeys(data, ["selection", "job_name", "major_name", "source", "notice",
      "origin_verified", "currentness_verified", "qualification_verified"])) return false;
  const selection = data.selection;
  return exactCareerKeys(selection, ["job_id", "major_id", "snapshot_revision"]) &&
    selection.job_id === coordinates.job_id && selection.major_id === coordinates.major_id &&
    typeof selection.snapshot_revision === "string" && selection.snapshot_revision.length === 71 &&
    /^sha256:[0-9a-f]{64}$/.test(selection.snapshot_revision) &&
    [data.job_name, data.major_name, data.source, data.notice].every(text =>
      typeof text === "string" && text.length > 0 && text.length <= 400 && !/[\p{C}]/u.test(text)) &&
    data.origin_verified === false && data.currentness_verified === false && data.qualification_verified === false;
}
function careerLinkChatActive() {
  return $("#chat")?.classList.contains("active") === true;
}
function currentCareerLinkReview(review) {
  const panel = $("#tool-panel");
  return review !== null && review === careerLinkReview && !hostedLocal && state.modeReady && !state.web &&
    careerLinkChatActive() && panel && !panel.hidden && state.toolId === CAREER_SELECTOR_ID &&
    sameCareerFrameScope(review.scope) && review.pending === state.pendingTool;
}
function renderCareerLinkReview() {
  const section = $("#career-link-review");
  if (!section) return;
  const review = careerLinkReview;
  section.hidden = !currentCareerLinkReview(review);
  const preview = section.hidden ? null : review.preview;
  const status = $("#career-link-status"), label = $("#career-link-pair");
  status.textContent = section.hidden ? "" : review.status;
  label.hidden = !preview;
  label.textContent = preview ? "직업: " + preview.job_name + " · 관련 학과: " + preview.major_name + " · " + preview.notice : "";
  $("#career-link-preview").disabled = section.hidden || !!review.controller || review.sending || state.sending;
  const use = $("#career-link-use");
  use.hidden = !preview;
  use.disabled = !preview || review.sending || state.sending;
}
function clearCareerLinkReview(resetSignature = false) {
  if (careerLinkReview) {
    careerLinkReview.controller?.abort();
    if (resetSignature) state.lastToolSignature = null;
  }
  careerLinkReview = null;
  renderCareerLinkReview();
}
async function previewCareerLink() {
  const review = careerLinkReview;
  if (!currentCareerLinkReview(review) || review.controller || review.sending || state.sending) return;
  const controller = new AbortController();
  review.controller = controller;
  review.preview = null;
  review.status = "이 PC의 카탈로그에서 선택한 연결을 확인하고 있습니다.";
  renderCareerLinkReview();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch("/api/v1/careers/selection/preview", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify(review.coordinates), signal: controller.signal,
      cache: "no-store", credentials: "same-origin", redirect: "error",
    });
    if (!response.ok) throw new Error("unavailable");
    const data = await response.json();
    if (controller.signal.aborted || !currentCareerLinkReview(review)) return;
    if (!validCareerLinkPreview(data, review.coordinates)) throw new Error("invalid");
    review.preview = data;
    review.status = "아래 두 이름은 이 PC의 카탈로그 표기입니다. 위성앱의 표기와 다를 수 있습니다. 이 연결을 상담에 표시할지 확인해 주세요.";
  } catch (_) {
    if (currentCareerLinkReview(review)) review.status = "이 PC의 카탈로그에서 이 연결을 확인하지 못했습니다. 다시 탐색해 주세요. 질문은 보내지 않았습니다.";
  } finally {
    clearTimeout(timer);
    if (careerLinkReview === review) {
      review.controller = null;
      renderCareerLinkReview();
    }
  }
}
async function useCareerLink() {
  const review = careerLinkReview;
  if (!currentCareerLinkReview(review) || !review.preview || review.sending || state.sending) return;
  review.sending = true;
  renderCareerLinkReview();
  const sent = await sendChat("선택한 직업과 학과의 로컬 카탈로그 연결을 확인해 주세요.", null, review.preview.selection);
  if (sent) {
    // The accepted turn may already have disposed of the old frame. Consume
    // only the original pending object, never a newer result or tool.
    if (state.pendingTool === review.pending) {
      state.pendingTool = null;
      state.lastToolSignature = null;
      renderToolReview(null);
    }
    if (state.toolId === CAREER_SELECTOR_ID && careerFrameScope === review.scope) {
      closeTool(true, document.activeElement === $("#career-link-use"));
    }
    return;
  }
  if (careerLinkReview !== review) return;
  review.sending = false;
  review.preview = null;
  review.status = "연결 표시는 완료되지 않았습니다. 먼저 결과를 확인하고 필요하면 연결을 다시 확인해 주세요. 자동으로 다시 보내지 않습니다.";
  renderCareerLinkReview();
}

// Preview only the exact pending bridge object, as inert text, before explicit use.
function renderToolReview(result) {
  const box = $("#tool-result-review");
  box.hidden = !result;
  box.querySelector("p").textContent = result ? "도구 결과가 준비되었습니다. 허용된 항목만 골랐지만 내용에 이름·연락처·식별번호 등 개인정보가 남아 있을 수 있습니다. 아래 전송할 도구 결과 전체를 확인하세요. ‘이 결과로 상담하기’를 누르면 이 PC의 상담용 도구 결과 기록에 저장·상담에 사용될 수 있습니다. 로컬 AI의 참고정보로도 사용될 수 있습니다. 보내고 싶지 않은 정보가 있으면 ‘지금은 연결하지 않기’를 선택하세요." : "";
  if (result?.tool === "career_selector") {
    box.querySelector("p").textContent += " 위성앱 원래 결과는 검증되지 않은 참고정보이며, 카탈로그 연결 확인과 별개입니다.";
  }
  $("#tool-result-payload").textContent = result ? JSON.stringify(result, null, 2) : "";
  renderCareerLinkReview();
}
window.addEventListener("message", (event) => {
  const frame = $("#tool-frame");
  if (!state.modeReady || (state.web && !hostedLocal) || event.origin !== location.origin || !frame || event.source !== frame.contentWindow) return;
  const envelope = event.data;
  if (!envelope || envelope.type !== "TOOL_COMPLETION") return;
  const result = envelope.payload || envelope;
  const expected = TOOL_KINDS[state.toolId];
  if (!expected || result.tool !== expected) return;
  // Hosted web mode only accepts an explicit, bounded admission selection.
  // Other satellite handoffs remain disabled in this mode.
  if (hostedLocal && (expected !== "admission_search" || result.schema_version !== "3.0" ||
      !Array.isArray(result.structured?.selected_results) ||
      result.structured.selected_results.length < 1 || result.structured.selected_results.length > 5)) return;
  const panel = $("#tool-panel");
  if (expected === "career_selector" && (hostedLocal || state.sending || !careerLinkChatActive() || panel?.hidden !== false ||
        !sameCareerFrameScope() || event.source !== careerFrameScope.source)) return;
  const invalidResult = () => notice("도구 결과 형식을 확인할 수 없어 연결하지 않았습니다. 기존 대기 결과와 작성 중인 질문은 유지됩니다. 도구에서 결과를 다시 만든 뒤 연결해 주세요.");
  if (!validToolBridge(result, expected)) { invalidResult(); return; }
  let resultSize;
  try { resultSize = JSON.stringify(result).length; } catch (_) { invalidResult(); return; }
  if (resultSize > 40000) { notice("도구 결과가 너무 커서 연결하지 않았습니다."); return; }
  const structured = {};
  for (const key of RESULT_FIELDS[expected]) {
    if (Object.prototype.hasOwnProperty.call(result.structured, key)) structured[key] = cleanToolValue(result.structured[key]);
  }
  if (expected === "admission_search" && result.schema_version === "3.0") {
    structured.selected_results = result.structured.selected_results.map(item => ({
      university: item.university, department: item.department, admission_name: item.admission_name,
      year: item.year, cutoff_70: item.cutoff_70, competition_rate: item.competition_rate,
    }));
  }
  // Keep catalog labels useful; these unverified strings can still contain personal data.
  if (expected === "career_selector") {
    for (const key of ["selected_jobs", "selected_majors", "related_subjects"]) {
      structured[key] = (result.structured[key] || []).slice(0, 20).map((item) => ({ label: truncateToolText(item.name, 100) }));
    }
  }
  const title = $("#tool-panel-title").textContent;
  const pending = { tool: expected, schema_version: "local-bridge-v1", summary: `${title} 결과를 학생이 상담에 연결했습니다.`, structured,
    quality: { method: "student_confirmed_handoff", diagnostic: false }, source_version: truncateToolText(String(result.source_version || "satellite"), 80) };
  const coordinates = expected === "career_selector" ? careerLinkHint(result) : null;
  const signature = JSON.stringify(coordinates ? [pending, coordinates] : pending);
  // Deduplicate only while this result is pending. After it is used or dismissed,
  // the student may intentionally select and review the same rows again.
  if (signature === state.lastToolSignature && (expected !== "admission_search" || state.pendingTool)) return;
  if (state.pendingTool && !confirm("상담에 아직 보내지 않은 도구 결과를 새 결과로 바꿀까요? 기존 결과는 대기 목록에서 사라집니다. 취소하면 그대로 유지합니다.")) return;
  clearCareerLinkReview();
  state.lastToolSignature = signature;
  state.pendingTool = pending;
  if (coordinates) {
    careerLinkReview = {
      coordinates, scope: careerFrameScope, pending,
      preview: null, controller: null, sending: false,
      status: "위성앱의 선택은 확인 전입니다. 이 PC의 카탈로그에서 이 직업·학과 연결을 따로 확인할 수 있습니다.",
    };
  }
  renderToolReview(pending);
});

// ── 생기부 채점 ──────────────────────────────────────────────────────────
// 실측: 19쪽 생기부가 추출 147초 + 채점 19초 = 약 3분. 학생이 멈춘 줄 알면 안 되므로
// 무엇을 하고 있는지 계속 말해 준다.
function recordStatus(text, isError = false) {
  const box = $("#record-status");
  box.hidden = false;
  box.className = "record-status" + (isError ? " error" : "");
  box.textContent = text;
}

function renderRecord(data) {
  const box = $("#record-result");
  // 항목마다 배점이 다르다(학업 39 · 진로 40 · 공동체 21).
  // 막대는 **그 항목 배점 대비**로 그린다 — 100점 기준으로 그리면 배점이 큰 항목이
  // 늘 길어 보여서 어디가 약한지 안 보인다.
  const weights = data.weights || {};
  const rows = Object.entries(data.dimensions).map(([name, value]) => {
    const full = weights[name] || 25;
    return `
    <tr>
      <td><strong>${escapeHtml(name)}</strong>
        <div class="record-bar"><span style="width:${Math.min(100, (value / full) * 100)}%"></span></div>
      </td>
      <td class="num">${Number(value).toFixed(1)}/${full}</td>
      <td>${escapeHtml(data.reasons?.[name] || "")}</td>
    </tr>`;
  }).join("");
  const list = (items) => (items || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("") || "<li>—</li>";
  const m = data.measurement || {};
  const rendered = document.createElement("div");
  rendered.innerHTML = `
    <div class="record-total"><b>${data.total_100}점</b><span>100점 만점</span></div>
    <table class="record-table">
      <thead><tr><th>항목</th><th class="num">점수</th><th>근거</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="record-notes">
      <section><h3>강점</h3><ul>${list(data.strengths)}</ul></section>
      <section><h3>보완할 점</h3><ul>${list(data.weaknesses)}</ul></section>
    </div>
    <div class="record-notes"><section><h3>다음에 해볼 것</h3><ul>${list(data.actions)}</ul></section></div>
    <button type="button" id="record-to-chat" class="record-cta">이 결과로 상담하기 →</button>
    <p class="record-measure">센 것: 1,000자당 탐구 ${m["탐구 밀도(1000자당)"] ?? "-"}회 ·
      주도성 ${m["주도성 밀도(1000자당)"] ?? "-"}회 ·
      세특 비중 ${Math.round((m["세특이 차지하는 비율"] ?? 0) * 100)}% ·
      ${data.pages}쪽(${escapeHtml(data.method)})</p>
    <p class="record-measure">이 점수는 생활기록부에 적힌 내용만 보고 매긴 참고치입니다.
      실제 평가는 대학마다 다릅니다.</p>`;

  // 채점만 하고 끝나면 학생은 "그래서 뭘 해야 하지"에서 멈춘다.
  // 결과는 이미 상담 맥락(tool_results)에 올라가 있으므로, 여기서는 **말을 걸어 주기만** 하면 된다.
  const weakest = Object.entries(data.dimensions || {})
    .map(([name, value]) => [name, value / (weights[name] || 1)])
    .sort((a, b) => a[1] - b[1])[0];
  rendered.querySelector("#record-to-chat").onclick = () => {
    const input = $("#chat-input");
    if (!input) return;
    const prompt = weakest
      ? `생기부 채점을 받았는데 ${weakest[0]}이 가장 낮게 나왔어요. 어떻게 하면 좋을까요?`
      : "생기부 채점 결과를 보고 뭘 해야 할지 이야기하고 싶어요.";
    if (input.value.trim() && input.value !== prompt &&
        !confirm("작성 중인 상담 질문을 채점 결과 질문으로 바꿀까요? 기존 질문은 지워집니다. 취소하면 그대로 유지합니다.")) return;
    tab("chat");
    input.value = prompt;
    scheduleInputResize();
    input.focus();
  };
  // Only replace the prior result after the entire new view and handoff exist.
  box.replaceChildren(...rendered.childNodes);
  box.hidden = false;
}

// 도구가 없으면 "안 됩니다" 로 끝내지 않고 **어디서 받아 어떻게 하는지** 보여 준다.
function renderRecordNeeds(needs) {
  if (!needs || !needs.length) return "";
  // 우리 팩으로 받을 수 있으면 **관리자 권한을 요구하는 안내를 띄우지 않는다.**
  // 올리는 순간 앱이 알아서 받는다 — 학생이 할 일이 없다.
  if (needs.length === 1 && needs[0].auto) {
    return `<div class="record-needs">
      <p>생기부 PDF는 글자가 그림으로 되어 있어 <strong>글자 인식기</strong>가 필요합니다
         (${escapeHtml(needs[0].size || "")}).</p>
      <p>${escapeHtml(needs[0].note || "")}</p>
    </div>`;
  }
  const blocks = needs.map((n) => `
    <section>
      <h3>${escapeHtml(n.name)} <span class="record-size">${escapeHtml(n.size || "")}</span></h3>
      <p><a href="${escapeHtml(n.url)}" target="_blank" rel="noopener">공식 내려받기 페이지 열기 ↗</a></p>
      <ol>${(n.steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
    </section>`).join("");
  return `<div class="record-needs">
      <p>생기부 PDF는 글자가 그림으로 되어 있어 <strong>글자 인식 프로그램</strong>이 필요합니다.
         아래를 한 번만 준비하면 그 뒤로는 인터넷 없이 씁니다.</p>
      ${blocks}
      <button type="button" onclick="checkRecordTools(true)">준비했습니다 · 다시 확인</button>
    </div>`;
}

async function checkRecordTools(announce = false) {
  const box = $("#record-needs");
  if (!box) return true;
  try {
    const data = await api("/api/v1/record/tools");
    if (data.ready) {
      box.hidden = true;
      box.innerHTML = "";
      if (announce) recordStatus("준비되었습니다. 이제 채점할 수 있습니다.");
      return true;
    }
    box.hidden = false;
    box.innerHTML = renderRecordNeeds(data.needs);
    return false;
  } catch (_) {
    return true;                 // 확인 못 해도 막지 않는다. 실제 채점에서 다시 걸린다
  }
}

function initRecord() {
  const form = $("#record-form");
  if (!form) return;
  const input = $("#record-file"), major = $("#record-major"), label = $("#record-label");
  const result = $("#record-result"), context = $("#record-result-context");
  let busy = false;
  const pendingKey = "career-record-pending-v1";
  let uncertain = false, storageFailed = false;
  const readUncertain = () => {
    try { uncertain = sessionStorage.getItem(pendingKey) !== null || uncertain; } catch (_) { storageFailed = true; }
    return uncertain || storageFailed;
  };
  const setUncertain = value => {
    uncertain = value;
    try {
      if (value) sessionStorage.setItem(pendingKey, "1");
      else sessionStorage.removeItem(pendingKey);
    } catch (_) { storageFailed = true; } // Keep the warning sticky if reload protection cannot be verified.
  };
  const storageWarning = " 브라우저 보호 표시에 접근할 수 없어 새로고침 후 보호를 보장하지 못합니다.";
  const warning = "이전 채점 요청의 완료 여부를 확인하지 못했습니다. 서버에서 계속 처리하거나 저장했을 수 있습니다. 다시 요청하면 중복 채점·저장이 발생할 수 있습니다. 이를 알고 새 요청을 보내시겠습니까?";
  const stop = $("#record-stop");
  if (readUncertain()) recordStatus("이전 채점 요청의 완료 여부가 불확실합니다. 서버에서 계속 처리하거나 저장했을 수 있습니다. 새 요청 전 중복 가능성을 확인해야 합니다.", true);
  if (storageFailed) recordStatus("이전 요청 여부를 확인하지 못했습니다." + storageWarning, true);
  const hasResult = () => !!result.textContent.trim();
  const markPrevious = text => {
    if (!hasResult()) return;
    result.hidden = false;
    context.hidden = false;
    context.textContent = text;
    const handoff = $("#record-to-chat");
    if (handoff) handoff.disabled = true;
  };
  const changed = () => markPrevious("이전 입력의 채점 결과입니다. 현재 선택한 파일·분야에 대해 다시 계산한 결과가 아닙니다. 새 결과를 확인하기 전에는 상담으로 연결하지 않습니다.");
  input.addEventListener("change", () => {
    $("#record-filename").textContent = input.files[0]?.name || "PDF 파일 선택";
    changed();
  });
  [major, label].forEach(el => el.addEventListener("input", changed));
  const validResult = data => data && data.ok === true && Number.isSafeInteger(data.pages) && data.pages > 0
    && typeof data.total_100 === "number" && Number.isFinite(data.total_100) && data.total_100 >= 0 && data.total_100 <= 100
    && data.dimensions && typeof data.dimensions === "object" && !Array.isArray(data.dimensions)
    && Object.values(data.dimensions).length > 0 && Object.values(data.dimensions).every(v => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100)
    && ["strengths", "weaknesses", "actions"].every(k => data[k] === undefined || (Array.isArray(data[k]) && data[k].every(v => typeof v === "string")))
    && typeof data.method === "string"
    && (data.weights === undefined || (data.weights && typeof data.weights === "object" && !Array.isArray(data.weights) && Object.values(data.weights).every(v => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 100)))
    && (data.reasons === undefined || (data.reasons && typeof data.reasons === "object" && !Array.isArray(data.reasons) && Object.values(data.reasons).every(v => typeof v === "string")))
    && (data.measurement === undefined || (data.measurement && typeof data.measurement === "object" && !Array.isArray(data.measurement)
      && ["탐구 밀도(1000자당)", "주도성 밀도(1000자당)", "세특이 차지하는 비율"].every(k => data.measurement[k] === undefined || (typeof data.measurement[k] === "number" && Number.isFinite(data.measurement[k]) && data.measurement[k] >= 0 && (k !== "세특이 차지하는 비율" || data.measurement[k] <= 1)))))
    && Object.entries(data.dimensions).every(([name, value]) => value <= (data.weights?.[name] || 25));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !state.modeReady || state.web) return;
    const file = input.files[0];
    if (!file) return;
    const needsAcknowledgement = readUncertain();
    if (needsAcknowledgement && !window.confirm(warning + (storageFailed ? storageWarning : ""))) return;
    setUncertain(true);
    if (storageFailed && !needsAcknowledgement && !window.confirm(warning + storageWarning)) return;
    const submitted = {file, major: major.value.trim(), label: label.value.trim()};
    busy = true;
    const needs = $("#record-needs");
    needs.hidden = true;
    needs.replaceChildren();
    form.setAttribute("aria-busy", "true");
    [input, major, label, $("#record-submit")].forEach(el => { el.disabled = true; });
    markPrevious("이전 채점 결과를 보관하고 있습니다. 현재 진행 중인 요청의 결과가 아닙니다. 새 결과를 확인하기 전에는 상담으로 연결하지 않습니다.");
    recordStatus("PDF에서 글자를 읽는 중입니다. 쪽수에 따라 2~3분 걸립니다. 이전 결과가 있으면 아래에 별도로 보관합니다.");
    const body = new FormData();
    body.append("file", submitted.file);
    body.append("major", submitted.major);
    body.append("label", submitted.label);
    const failure = message => {
      markPrevious("이전 채점 결과입니다. 이번 요청의 완료 여부는 확인되지 않았으며 현재 입력의 새 결과가 아닙니다. 서버에 더 새 결과가 저장되었을 수 있어 상담 연결은 잠시 사용할 수 없습니다.");
      recordStatus(message + (hasResult() ? " 이전 결과는 아래에 보존했습니다." : "") + " 서버 작업·저장 완료 여부는 확인되지 않았습니다. 자동으로 다시 요청하지 않습니다.", true);
    };
    const controller = new AbortController();
    let stopped = false, timedOut = false, rejectWait;
    const interrupted = new Promise((_, reject) => { rejectWait = reject; });
    const stopWaiting = () => {
      if (stopped) return;
      stopped = true;
      rejectWait(new Error("record-wait-stopped"));
      controller.abort();
    };
    const waitFor = promise => Promise.race([promise, interrupted]);
    stop.hidden = false;
    stop.onclick = stopWaiting;
    // One budget covers headers and body, above the server maximum (600s). Never retry automatically.
    const deadline = setTimeout(() => { timedOut = true; stopWaiting(); }, 610000);
    window.addEventListener("pagehide", stopWaiting);
    try {
      const response = await waitFor(productFetch("/api/v1/record/score", { method: "POST", body, credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal }));
      if (stopped) throw new Error("record-wait-stopped");
      if (!response.ok) throw new Error("record-http-error");
      const data = await waitFor(response.json());
      if (stopped) throw new Error("record-wait-stopped");
      if (!data.ok) {
        failure(data.reason || "이번 요청을 채점하지 못했습니다.");
        if (data.needs?.length) {
          const box = $("#record-needs");
          box.hidden = false;
          box.innerHTML = renderRecordNeeds(data.needs);
        }
        return;
      }
      if (!validResult(data)) throw new Error("invalid-record-result");
      // Never attribute a late result to controls altered after this submission.
      const sameInput = input.files[0] === submitted.file && major.value.trim() === submitted.major && label.value.trim() === submitted.label;
      renderRecord(data);
      setUncertain(false);
      context.hidden = false;
      context.textContent = "이번에 제출한 파일·분야로 계산된 결과입니다. 입력을 바꾸면 이전 결과로 표시합니다.";
      if (!sameInput) changed();
      recordStatus(sameInput ? `${data.pages}쪽을 읽어 이번 요청을 채점했습니다.` : "제출했던 입력의 채점이 완료되었습니다. 현재 변경된 입력의 결과는 아니므로 이전 결과로 표시합니다.");
    } catch (_) {
      if (stopped) failure(timedOut
        ? "대기 제한 시간(610초)이 지나 기다리기를 중단했습니다. 서버 작업의 취소나 저장 취소가 아닙니다. 서버에서 계속 처리하거나 저장했을 수 있습니다."
        : "기다리기를 중단했습니다. 서버 작업의 취소나 저장 취소가 아닙니다. 서버에서 계속 처리하거나 저장했을 수 있습니다.");
      else failure("채점 결과를 확인하지 못했습니다.");
    } finally {
      clearTimeout(deadline);
      window.removeEventListener("pagehide", stopWaiting);
      stop.onclick = null;
      const restoreFocus = document.activeElement === stop;
      stop.hidden = true;
      busy = false;
      form.removeAttribute("aria-busy");
      [input, major, label, $("#record-submit")].forEach(el => { el.disabled = false; });
      if (restoreFocus) $("#record-submit").focus();
      if (storageFailed) $("#record-status").textContent += storageWarning;
    }
  });
}

function examStatus(text, isError = false) {
  const box = $("#exam-status");
  box.hidden = !text;
  box.className = "record-status" + (isError ? " error" : "");
  box.textContent = text;
}

function renderExam(data) {
  const box = $("#exam-result");
  box.hidden = false;
  const wrongCount = data.wrong_count ?? (data.wrong.length - data.unknown.length);
  const scope = data.evidence_scope || "영역 분류와 점검 안내는 문항 자료를 참고한 것이며, 실제 오답 이유는 알 수 없습니다.";
  // 표는 서버가 센 값 그대로다. 여기서 다시 계산하지 않는다.
  const areas = data.areas.slice(0, 6).map(([name, count]) =>
    `<tr><td>${escapeHtml(name)}</td><td>${count}문항</td></tr>`).join("");
  const chip = (value) => `<span class="exam-chip">${escapeHtml(value)}</span>`;
  const guides = (data.guides || []).map((g) => `
    <details class="exam-guide">
      <summary><b>${g["문항"]}번</b> ${escapeHtml(g["영역"] || "")}
        <span class="record-size">${escapeHtml(g["난이도"] || "")}</span></summary>
      <p class="exam-ask">${escapeHtml(g["무엇을 묻나"] || "")}</p>
      ${["개념", "푸는 순서", "자주 하는 실수"].filter((k) => g[k]).map((k) =>
        `<p><b>${k === "자주 하는 실수" ? "문항 자료의 점검 안내" : k}</b> ${escapeHtml(g[k])}</p>`).join("")}
    </details>`).join("");
  const mismatches = (data.choice_mismatches || []).map((entry) => `
    <li>${entry["문항"]}번: 입력 ${entry["입력한 선택"]}번, 문항 자료의 답 ${entry["문항 자료의 답"]}번
      ${entry["선택지 해설의 점검 후보"] ? `<p>선택지 해설의 점검 후보: ${escapeHtml(entry["선택지 해설의 점검 후보"])}</p>` : ""}
    </li>`).join("");
  // ★ 지난 회차와 견준 것. **없으면 아무것도 그리지 않는다** —
  //   첫 회차에 「견줄 것이 없습니다」를 띄우면 학생은 자기가 뭘 잘못한 줄 안다.
  //   ⚠️ 여기 숫자도 서버가 센 것이다. 화면에서 다시 세지 않는다.
  const t = data.trend;
  const trend = !t ? "" : `
    <div class="exam-trend">
      <h3>지난 회차와 견주면</h3>
      <table class="record-table"><tbody>
        ${t.sittings.map((s) =>
          `<tr><td>${escapeHtml(s.exam || "지난 회차")}</td><td class="num">${s.wrong} / ${s.total}</td></tr>`).join("")}
        <tr><td><b>${escapeHtml(data.exam || "이번")} (이번)</b></td>
            <td class="num"><b>${wrongCount} / ${data.total}</b></td></tr>
      </tbody></table>
      ${t.repeat_areas.length ? `<p class="exam-repeat"><b>여러 회차 오답에 공통으로 붙은 영역 태그</b></p>
        <ul class="exam-repeat-list">${t.repeat_areas.slice(0, 4).map((r) =>
          `<li>${escapeHtml(r.area)}: ${escapeHtml((r.exams || []).filter(Boolean).join(" · ") || "지난 회차")} 오답 목록에도 포함</li>`).join("")}</ul>` : ""}
      ${t.fixed_areas.length ? `<p class="record-measure">이번 입력 오답에 없는 영역: ${t.fixed_areas.slice(0, 6).map(escapeHtml).join(" · ")}</p>` : ""}
    </div>`;
  box.innerHTML = `
    <div class="record-total"><b>${wrongCount}문항</b><span>앱 문항 자료와 대조된 오답 · 전체 ${data.total}문항</span></div>
    <p class="record-measure">${escapeHtml(scope)}</p>
    <p class="exam-advice">${escapeHtml(data.advice).split(String.fromCharCode(10)).filter(Boolean).join("</p><p class=\"exam-advice\">")}</p>
    <table class="record-table"><thead><tr><th>문항 자료의 영역</th><th>틀린 문항</th></tr></thead><tbody>${areas}</tbody></table>
    ${trend}
    ${mismatches ? `<div class="exam-guides"><h3>입력한 선택과 문항 자료 답이 다른 문항</h3><ul>${mismatches}</ul></div>` : ""}
    ${data.keywords.length ? `<div class="exam-chips"><h3>공부할 키워드</h3>${data.keywords.map(chip).join("")}</div>` : ""}
    ${guides ? `<div class="exam-guides"><h3>문항별로 보기</h3>${guides}</div>` : ""}
    ${data.unknown.length ? `<p class="record-measure">자료에 없는 번호는 뺐습니다: ${data.unknown.join(", ")}</p>` : ""}
    <p class="record-measure">틀린 문항의 배점은 앱 문항 자료 기준 ${data.lost_score}점입니다.
      실제 성적이나 등급을 예측하지 않습니다.</p>`;
}

async function initExam() {
  const form = $("#exam-form");
  if (!form) return;
  const select = $("#exam-subject");
  const round = $("#exam-round");
  const download = $("#exam-download");
  let reviewing = false;
  let examState = null;

  // ⚠️ **어느 시험인지 함께 보여 준다.** 「수학 (30문항)」이라고만 쓰면
  //    고3 학생이 골라도 고1 3월 문항 처방이 그대로 나가는데, 학생은 그걸 모른다.
  const fillSubjects = (exam) => {
    const mine = (examState.subjects || []).filter((s) => s.exam === exam);
    select.innerHTML = mine.map((s) =>
      `<option value="${escapeHtml(s.code)}">${escapeHtml(s.name)} (${s.total}문항)</option>`).join("");
    select.disabled = mine.length === 0;
    $("#exam-submit").disabled = mine.length === 0;
    const note = document.querySelector("#exam-scope");
    if (note) note.textContent = mine.length ? `${exam} 학력평가 자료로 분석합니다.` : "";
  };

  // 자료는 **회차를 고른 순간에 받는다.** 이미 받아 둔 회차면 바로 열린다.
  const pick = async (allowDownload = false) => {
    const row = (examState.catalogue || []).find((c) => c.pack === round.value);
    if (!row) return;
    download.hidden = true;
    if (row.ready) { examStatus(""); fillSubjects(row.exam); return; }
    select.disabled = true;
    $("#exam-submit").disabled = true;
    if (state.web) { examStatus("이 회차는 수업 서버에 아직 준비되지 않았습니다. 선생님께 자료 준비를 요청해 주세요."); return; }
    if (!allowDownload) {
      examStatus("분석하려면 선택한 회차의 학습 자료를 받아야 합니다. 답안이나 개인정보는 보내지 않습니다.");
      download.hidden = false;
      download.textContent = `${row.exam} 자료 받기 (${Math.round((row.bytes || 0) / 1024)}KB)`;
      return;
    }
    download.disabled = true;
    examStatus(`${row.exam} 자료를 받는 중입니다… (${Math.round((row.bytes || 0) / 1024)}KB)`);
    try {
      const got = await api("/api/v1/exam/fetch", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pack: row.pack }),
      });
      examState = got;
      if (!got.ok) { download.hidden = false; examStatus(got.reason || "자료를 받지 못했습니다.", true); return; }
      examStatus("");
      fillSubjects(row.exam);
    } catch (_) {
      examStatus("자료를 받지 못했습니다. 인터넷 연결을 확인해 주세요.", true);
      download.hidden = false;
    } finally { download.disabled = false; }
  };

  try {
    examState = await api("/api/v1/exam/subjects");
    // 받아 둔 자료도 없고 받을 회차도 없을 때만 탭을 숨긴다.
    // ⚠️ `ready` 만 보면 **아직 안 받은 학생에게 탭이 아예 안 보인다.**
    if (!examState.ready && !(examState.catalogue || []).length) {
      document.querySelector('[data-tab="exam"]')?.remove();
      return;
    }
    round.innerHTML = (examState.catalogue || []).map((c) =>
      `<option value="${escapeHtml(c.pack)}">${escapeHtml(c.exam)} · ${c.subjects}과목 ${c.questions}문항${c.ready ? "" : " (받아야 함)"}</option>`).join("");
    round.addEventListener("change", () => pick(false));
    download.onclick = () => pick(true);
    await pick();
  } catch (_) {
    document.querySelector('[data-tab="exam"]')?.remove();
    return;
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (reviewing) return;
    reviewing = true;
    round.disabled = true;
    $("#exam-result").hidden = true;
    $("#exam-submit").disabled = true;
    examStatus("틀린 문항을 살펴보는 중입니다.");
    try {
      const data = await api("/api/v1/exam/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 「고른 번호」는 **선택**이다. 비어 있으면 아예 보내지 않는다.
        body: JSON.stringify({
          subject: select.value,
          wrong: $("#exam-wrong").value,
          chosen: ($("#exam-chosen")?.value || "").trim() || undefined,
        }),
      });
      if (!data.ok) { examStatus(data.reason || "분석하지 못했습니다.", true); return; }
      examStatus("");
      renderExam(data);
    } catch (error) {
      examStatus("분석 중 문제가 생겼습니다. 번호를 다시 확인해 주세요.", true);
    } finally {
      reviewing = false;
      round.disabled = false;
      $("#exam-submit").disabled = false;
    }
  });
}

const TAB_NAMES = new Set(["chat", "survey", "explore", "admission", "application", "inquiry", "grade", "interview", "record", "exam", "scoring", "profile"]);
let navigationIntent = 0;
let explorationIntent = 0;
let composerIntent = 0;
$("#explore-reason").addEventListener("input", () => { explorationIntent++; });
$("#chat-input").addEventListener("input", () => { composerIntent++; });

function tab(name, updateHistory = true) {
  if (!TAB_NAMES.has(name)) name = "chat";
  let panel = document.getElementById(name);
  let button = document.querySelector(`[data-tab="${name}"]`);
  if (!panel || !button) { name = "chat"; panel = $("#chat"); button = $('[data-tab="chat"]'); }
  if (!panel || !button) return;
  // History resume has already installed the selected CID/revision before tab().
  if (state.toolId === CAREER_SELECTOR_ID && (name !== "chat" || !sameCareerFrameScope())) closeTool(true, false);
  if (!panel.classList.contains("active")) {
    navigationIntent++;
    if (name !== "chat") clearCareerLinkReview(true);
  }
  document.querySelectorAll(".panel, .top-nav button").forEach((element) => {
    element.classList.remove("active");
    if (element.matches(".top-nav button")) element.removeAttribute("aria-current");
  });
  panel.classList.add("active");
  button.classList.add("active");
  button.setAttribute("aria-current", "page");
  if (updateHistory && location.hash !== `#${name}`) location.hash = name;
  panel.scrollTop = 0;
  renderSurveyChatOffer();
}
window.addEventListener("hashchange", () => { if (state.modeReady || toolsPreviewActive()) tab(location.hash.slice(1), false); });
window.addEventListener("keydown", (event) => {
  // A modal owns Escape; never also dismiss the tool underneath it.
  if (event.key !== "Escape" || event.defaultPrevented || event.isComposing ||
      document.querySelector("dialog[open]") || !$("#chat").classList.contains("active") ||
      $("#tool-panel")?.hidden) return;
  closeTool();
});
document.querySelectorAll("[data-tab-target]").forEach(button => {
  button.addEventListener("click", () => { if (state.modeReady || toolsPreviewActive()) tab(button.dataset.tabTarget); });
});
document.querySelectorAll(".top-nav button").forEach((button) => {
  button.onclick = () => {
    button.closest(".top-more")?.removeAttribute("open");
    tab(button.dataset.tab);
  };
});

function createMessageRow(role = "assistant") {
  const row = document.createElement("div");
  row.className = `message-row ${role}`;
  row.innerHTML = role === "user"
    ? '<div class="message-content"><div class="message-bubble"></div></div>'
    : '<div class="avatar">J</div><div class="message-content"><span class="speaker">진로상담 AI</span><div class="message-bubble"></div></div>';
  $("#messages").append(row);
  return row;
}

// The product deliberately renders model output as text, not HTML. Remove the
// most common Markdown emphasis delimiter so a plain-text answer never exposes
// raw ** markers to students.
const answerDisplayText = (value) => String(value ?? "").replace(/\*\*/g, "");
const answerMathSymbols = Object.freeze({
  angle:"∠", circ:"°", degree:"°", times:"×", cdot:"·", div:"÷", pm:"±", neq:"≠", le:"≤", leq:"≤",
  ge:"≥", geq:"≥", approx:"≈", to:"→", rightarrow:"→", longrightarrow:"→", leftarrow:"←", sqrt:"√",
  pi:"π", theta:"θ", alpha:"α", beta:"β", gamma:"γ", Delta:"Δ", delta:"δ", mu:"μ", sigma:"σ",
  infty:"∞", sum:"∑", int:"∫", lim:"lim", checkmark:"✓",
});

// No math runtime, network dependency, or raw HTML. Keep unsupported notation
// literal instead of silently changing the meaning of an expression.
function answerMathNode(expression) {
  const plain = expression.trim().replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]+)\}/g, "$1")
    .replace(/\\(?:left|right)\b/g, "").replace(/\\[,;!]|\\ /g, " ")
    .replace(/\\([A-Za-z]+)/g, (raw, key) => Object.hasOwn(answerMathSymbols, key) ? answerMathSymbols[key] : raw);
  if (!plain || plain.length > 360 || /\\(?!frac\{[^{}]+\}\{[^{}]+\})/.test(plain)) return null;
  const node = document.createElement("span"); node.className = "answer-math";
  const append = (target, text, depth = 0) => {
    const parts = /\\frac\{([^{}]+)\}\{([^{}]+)\}|([_^])(?:\{([^{}]+)\}|([A-Za-z0-9°πθ]))|√\{([^{}]+)\}/g;
    let end = 0;
    for (const m of text.matchAll(parts)) {
      target.append(document.createTextNode(text.slice(end, m.index)));
      if (m[1] && depth < 2) {
        const fraction = document.createElement("span"); fraction.className = "answer-fraction";
        for (const value of [m[1], m[2]]) {
          const term = document.createElement("span"); append(term, value, depth + 1); fraction.append(term);
        }
        target.append(fraction);
      } else if (m[3]) {
        const mark = document.createElement(m[3] === "^" ? "sup" : "sub");
        mark.textContent = m[4] || m[5]; target.append(mark);
      } else if (m[6]) target.append(document.createTextNode(`√(${m[6]})`));
      else target.append(document.createTextNode(m[0]));
      end = m.index + m[0].length;
    }
    target.append(document.createTextNode(text.slice(end)));
  };
  append(node, plain);
  return node;
}
function openCitationExcerpt(source, trigger) {
  let dialog = document.getElementById("citation-excerpt-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "citation-excerpt-dialog";
    dialog.className = "citation-excerpt-dialog";
    dialog.setAttribute("aria-labelledby", "citation-excerpt-title");
    document.body.append(dialog);
  }
  const heading = document.createElement("h2"), label = document.createElement("p");
  heading.id = "citation-excerpt-title";
  heading.textContent = `자료 ${source.citation_number} · ${source.title || "상담 참고문"}`;
  const close = document.createElement("button");
  close.type = "button"; close.textContent = "닫기"; close.autofocus = true;
  close.onclick = () => dialog.close();
  const head = document.createElement("div"); head.className = "citation-excerpt-heading";
  head.append(heading, close);
  label.textContent = [source.source, source.material_kind].filter(Boolean).join(" · ");
  const excerpt = document.createElement("blockquote"); excerpt.textContent = source.excerpt;
  const notice = document.createElement("p");
  notice.textContent = "이 답변에 실제로 제공된 발췌입니다. 답변의 해석이 원문과 맞는지는 따로 비교해 보세요.";
  dialog.replaceChildren(head, label, excerpt, notice);
  dialog.onclose = () => { if (trigger.isConnected) trigger.focus({preventScroll:true}); };
  if (!dialog.open) dialog.showModal();
}

// Model text is untrusted: format only a small Markdown subset with DOM nodes.
function renderAnswerText(target, value, sources = []) {
  target.replaceChildren();
  target.classList.add("formatted-answer");
  const citations = new Map();
  const official = new Set(Array.isArray(sources) ? sources.filter(s => s?.version === "admission-structured/1" &&
    typeof s.official_source === "string" && /^https:\/\/[^\s()]+$/.test(s.official_source)).map(s => s.official_source) : []);
  if (Array.isArray(sources)) for (const source of sources.slice(0, 3)) {
    if (["1", "2", "3"].includes(source?.citation_number) && typeof source.excerpt === "string" &&
        source.excerpt.trim() && source.excerpt.length <= 700 && !citations.has(source.citation_number)) {
      citations.set(source.citation_number, source);
    }
  }
  const inline = (node, value, depth = 0) => {
    if (depth > 3) { node.append(document.createTextNode(value)); return; }
    const spans = /`([^`\n]+)`|\$\$([^$\n]+)\$\$|\\\(([^\n]+?)\\\)|(?<![\\$])\$(?!\s)([^$\n]{1,360}?)\$|\*\*\*([^*\n]+)\*\*\*|\*\*([^\n]+?)\*\*|(?<!\*)\*([^*\n]+)\*(?!\*)|(?<![\w_])_([^_\n]+)_(?![\w_])|\[자료 ([1-9][0-9]?)\](?!\()|\[대학 입학처 공식 원문 보기\]\((https:\/\/[^\s()]+)\)/g;
    let end = 0;
    for (const m of value.matchAll(spans)) {
      node.append(document.createTextNode(value.slice(end, m.index)));
      if (m[1] !== undefined) {
        const code = document.createElement("code"); code.textContent = m[1]; node.append(code);
      } else if (m[2] !== undefined || m[3] !== undefined || m[4] !== undefined) {
        const expr = m[2] ?? m[3] ?? m[4];
        const math = /^[\w가-힣\s.,+-]+$/.test(expr) && /\s/.test(expr) ? null : answerMathNode(expr);
        node.append(math || document.createTextNode(m[0]));
      } else if (m[10] !== undefined) {
        if (official.has(m[10])) {
          const a = document.createElement("a");
          a.href = m[10]; a.target = "_blank"; a.rel = "noopener noreferrer";
          a.className = "admission-official-link"; a.textContent = "대학 입학처 공식 원문 보기";
          node.append(a);
        } else node.append(document.createTextNode(`대학 입학처 공식 원문: ${m[10]}`));
      } else if (m[9] !== undefined) {
        const source = citations.get(m[9]);
        if (source) {
          const button = document.createElement("button"); button.type = "button";
          button.className = "answer-citation"; button.textContent = m[0];
          button.setAttribute("aria-label", `자료 ${m[9]} 발췌 열기`);
          button.setAttribute("aria-haspopup", "dialog");
          button.onclick = () => openCitationExcerpt(source, button);
          node.append(button);
        } else node.append(document.createTextNode(m[0]));
      } else {
        const fmt = document.createElement(m[5] !== undefined || m[6] !== undefined ? "strong" : "em");
        if (m[5] !== undefined) {
          const em = document.createElement("em"); inline(em, m[5], depth + 1); fmt.append(em);
        } else inline(fmt, m[6] ?? m[7] ?? m[8], depth + 1);
        node.append(fmt);
      }
      end = m.index + m[0].length;
    }
    node.append(document.createTextNode(value.slice(end)));
  };
  const add = (parent, tag, value) => {
    const node = document.createElement(tag);
    inline(node, value); parent.append(node); return node;
  };
  // A stray lead-in arrow is decorative; arrows between steps are meaningful.
  const lines = String(value ?? "").replace(/^([ \t\r\n]*)→(?:[ \t]+|(?=\r?\n|$))/, "$1").split(/\r?\n/);
  const cells = line => line.trim().replace(/^\||\|$/g, "").split("|").map(s => s.trim());
  let lists = [], paragraph = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^<sub>[^<>]*<\/sub>$/.test(line)) {
      const note = document.createElement("p"); note.className = "muted";
      inline(note, line.slice(5, -6)); target.append(note);
      paragraph = null; lists = []; continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    const bullet = /^([-*+]|\d+\.)\s+(.+)$/.exec(line);
    const blockMath = /^(?:\\\[(.+)\\\]|\$\$(.+)\$\$)$/.exec(line);
    const equation = blockMath && answerMathNode(blockMath[1] ?? blockMath[2]);
    const columns = line.startsWith("|") ? cells(line) : [];
    const separator = (lines[i + 1] || "").trim();
    if (equation) {
      const box = add(target, "div", ""); box.className = "answer-equation";
      box.append(equation); lists = []; paragraph = null;
    } else if (columns.length > 1 && separator.startsWith("|") &&
        cells(separator).length === columns.length && cells(separator).every(s => /^:?-{3,}:?$/.test(s))) {
      const wrap = add(target, "div", "");
      wrap.className = "answer-table-scroll";
      wrap.tabIndex = 0;
      wrap.setAttribute("aria-label", "답변 표");
      const table = add(wrap, "table", ""), head = add(table, "thead", ""), row = add(head, "tr", "");
      columns.forEach(s => add(row, "th", s).scope = "col");
      const body = add(table, "tbody", "");
      i++;
      while ((lines[i + 1] || "").trim().startsWith("|") && cells(lines[i + 1]).length === columns.length) {
        const next = add(body, "tr", "");
        cells(lines[++i]).forEach(s => add(next, "td", s));
      }
      lists = []; paragraph = null;
    } else if (bullet) {
      const tag = /^\d/.test(bullet[1]) ? "ol" : "ul";
      const level = Math.min(4, lines[i].match(/^\s*/)[0].replace(/\t/g, "  ").length);
      while (lists.length && level < lists.at(-1).level) lists.pop();
      if (!lists.length || level > lists.at(-1).level || lists.at(-1).list.localName !== tag) {
        if (lists.length && level === lists.at(-1).level) lists.pop();
        const list = add(lists.at(-1)?.list.lastElementChild || target, tag, "");
        if (tag === "ol") list.start = Number.parseInt(bullet[1], 10);
        lists.push({list, level});
      }
      add(lists.at(-1).list, "li", bullet[2]); paragraph = null;
    } else {
      lists = [];
      if (line.startsWith("> ")) {
        add(target, "blockquote", line.slice(2)); paragraph = null;
      } else if (heading || /^(?:-{3,}|\*{3,})$/.test(line) || !line) {
        paragraph = null;
        if (heading) add(target, heading[1].length < 3 ? "h3" : "h4", heading[2]);
        else if (line) add(target, "hr", "");
      } else if (paragraph) {
        paragraph.append(document.createElement("br")); inline(paragraph, line);
      } else paragraph = add(target, "p", line);
    }
  }
}

function revealVerifiedAnswer(target, follow) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden ||
      target.textContent.length < 90) return Promise.resolve();
  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const parts = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.data) parts.push({node, text: Array.from(node.data)});
  }
  const total = parts.reduce((size, part) => size + part.text.length, 0);
  const duration = Math.min(1250, 350 + total * 1.05);
  const start = performance.now();
  let part = 0, shown = 0;
  for (const item of parts) item.node.data = "";
  target.dataset.revealing = "true";
  return new Promise(resolve => {
    let frame, fallback, done = false;
    const tick = (now, flush = false) => {
      if (done) return;
      const limit = flush || document.hidden || !target.isConnected ? total :
        Math.min(total, Math.max(16, Math.ceil(total * (now - start) / duration)));
      while (part < parts.length && shown + parts[part].text.length <= limit) {
        const item = parts[part++]; item.node.data = item.text.join(""); shown += item.text.length;
      }
      if (part < parts.length) parts[part].node.data = parts[part].text.slice(0, limit - shown).join("");
      follow?.();
      if (limit < total) frame = requestAnimationFrame(tick);
      else {
        done = true; cancelAnimationFrame(frame); clearTimeout(fallback);
        document.removeEventListener("visibilitychange", onVisibility);
        delete target.dataset.revealing; resolve();
      }
    };
    const onVisibility = () => { if (document.hidden) tick(performance.now(), true); };
    document.addEventListener("visibilitychange", onVisibility);
    fallback = setTimeout(() => tick(performance.now(), true), duration + 150);
    tick(start);
  });
}

function answerHighlights(host, highlights = []) {
  host.querySelector(".answer-highlights")?.remove();
  if (!Array.isArray(highlights) || !highlights.length) return;
  const box = document.createElement("div");
  box.className = "answer-highlights";
  box.setAttribute("aria-label", "이 답변의 핵심 관점");
  const label = document.createElement("span");
  label.className = "answer-highlights-label";
  label.textContent = "핵심";
  box.append(label);
  for (const value of highlights.slice(0, 3)) {
    if (typeof value !== "string" || !value.trim()) continue;
    const chip = document.createElement("span");
    chip.className = "answer-highlight";
    chip.textContent = value.trim();
    box.append(chip);
  }
  if (box.childElementCount > 1) host.querySelector(".message-bubble")?.after(box);
}

function validAdmissionView(view) {
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  if (!object(view) || view.kind !== "grade_candidates" || !Array.isArray(view.rows) ||
      view.rows.length < 1 || view.rows.length > 12 || !Number.isFinite(view.student_grade) ||
      view.student_grade < 1 || view.student_grade > 9) return false;
  if (view.tool_route !== "/tools/admission-search/?mode=score_major_match") return false;
  return view.rows.every(row => object(row) && ["band", "university", "department", "category"].every(
    key => typeof row[key] === "string" && row[key].trim()) &&
    ["소신", "적정", "안정", "상향"].includes(row.band) && Number.isFinite(row.cutoff_70) &&
    row.cutoff_70 >= 1 && row.cutoff_70 <= 9 &&
    (row.competition_rate === null || row.competition_rate === undefined || Number.isFinite(row.competition_rate)));
}

function answerAdmissionView(host, view) {
  host.querySelector(".admission-answer-view")?.remove();
  if (!validAdmissionView(view)) return;
  const box = document.createElement("section");
  box.className = "admission-answer-view";
  box.setAttribute("aria-label", "내신 기준 과거 입결 비교");
  const title = document.createElement("h3");
  title.textContent = `${view.year ? `${view.year}학년도 ` : ""}과거 70%컷 비교`;
  const summary = document.createElement("p");
  summary.className = "admission-answer-summary";
  summary.textContent = `입력 내신 ${view.student_grade}등급과 가까운 결과를 소신·적정·안정 구간으로 나눴습니다.`;
  const plot = document.createElement("div");
  plot.className = "admission-answer-plot";
  const axis = document.createElement("div");
  axis.className = "admission-plot-axis";
  axis.innerHTML = "<span>1등급</span><span>2등급</span><span>3등급</span><span>4등급</span><span>5등급</span><span>6등급</span>";
  plot.append(axis);
  for (const band of ["소신", "적정", "안정", "상향"]) {
    const rows = view.rows.filter(row => row.band === band);
    if (!rows.length) continue;
    const group = document.createElement("section");
    group.className = "admission-plot-group";
    const heading = document.createElement("h4");
    const badge = document.createElement("span");
    badge.className = `admission-band admission-band-${band}`;
    badge.textContent = band;
    heading.append(badge, document.createTextNode(` ${rows.length}곳`));
    group.append(heading);
    for (const row of rows) {
      const item = document.createElement("div");
      item.className = "admission-plot-row";
      const label = document.createElement("div");
      label.className = "admission-plot-label";
      const name = document.createElement("strong");
      name.textContent = `${row.university} · ${row.department}`;
      const meta = document.createElement("span");
      meta.textContent = `${row.category}${row.competition_rate == null ? "" : ` · ${row.competition_rate}:1`}`;
      label.append(name, meta);
      const scale = document.createElement("div");
      scale.className = "admission-plot-scale";
      const student = document.createElement("span");
      student.className = "admission-student-line";
      student.style.left = `${Math.max(0, Math.min(100, (view.student_grade - 1) / 5 * 100))}%`;
      const point = document.createElement("span");
      point.className = "admission-cutoff-point";
      point.style.left = `${Math.max(0, Math.min(100, (row.cutoff_70 - 1) / 5 * 100))}%`;
      point.title = `70%컷 ${row.cutoff_70}등급`;
      const value = document.createElement("span");
      value.className = "admission-cutoff-value";
      value.textContent = `${row.cutoff_70}`;
      scale.append(student, point, value);
      item.append(label, scale);
      group.append(item);
    }
    plot.append(group);
  }
  const footer = document.createElement("div");
  footer.className = "admission-answer-footer";
  const note = document.createElement("p");
  note.textContent = `${view.notice} 출처: ${view.source_label}.`;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "입결 화면에서 더 자세히 보기";
  button.addEventListener("click", () => {
    const app = mountedAdmissionSearch || (hostedLocal ? {
      id: ADMISSION_SEARCH_ID, title: "입결 찾아보기", url: ADMISSION_SEARCH_URL,
    } : null);
    if (!app) return;
    const url = `${view.tool_route}&grade=${encodeURIComponent(view.student_grade)}`;
    openTool({...app, url});
  });
  button.hidden = !mountedAdmissionSearch && !hostedLocal;
  footer.append(note, button);
  box.append(title, summary, plot, footer);
  host.querySelector(".message-bubble")?.after(box);
}

// Presentation only: never turns an unflagged citation into verified evidence.
function citationReviewNote(host, text, route = "normal") {
  host.querySelector(".citation-review-note")?.remove();
  if (route === "crisis" || route === "career_catalog_link" || !/\[자료\s*\d+\]/.test(text || "")) return;
  const note = document.createElement("p");
  note.className = "citation-review-note";
  note.textContent = "인용 연결 검토 필요: 자료 번호는 이 설명의 정확성을 보증하지 않습니다. 원문에서 같은 대상·지표·시점인지, 부정·조건을 빠뜨리지 않았는지 대조하세요. 확인 전에는 중요한 진로·진학 판단의 근거로 사용하지 마세요. ‘이 방법의 출처가 무엇인가요?’라고 물어 저장된 발췌를 확인할 수 있지만, 발췌가 보여도 설명이 검증된 것은 아닙니다.";
  host.append(note);
}

// Read-only metadata attached to this completed answer, not authenticated citations.
function answerSourceDetails(host, sources, route = "normal") {
  host.querySelector(".answer-sources")?.remove();
  host.querySelector(".answer-source-status")?.remove();
  if (route === "crisis") return;
  if (sources === undefined || sources.length === 0) {
    if (Array.isArray(sources) && sources.length === 0) return;
    const note = document.createElement("p");
    note.className = "answer-source-status";
    note.textContent = sources === undefined
      ? "이 답변의 출처 정보를 전달받지 못했습니다. 중요한 내용은 원문에서 별도로 확인하세요."
      : "이 답변은 특정 외부 자료를 인용하지 않았습니다. 입시 조건이나 수치는 공식 원문에서 확인해 주세요.";
    host.append(note);
    return;
  }
  const details = document.createElement("details");
  details.className = "answer-sources";
  const summary = document.createElement("summary");
  summary.textContent = `함께 제공된 출처 정보 ${sources.length}개`;
  details.append(summary);
  const explanation = document.createElement("p");
  explanation.textContent = "응답에 함께 제공된 표기입니다. 각 항목이 설명을 실제로 뒷받침하는지, 원문이 진짜인지와 최신인지는 검증되지 않았습니다. 자료 식별자·버전 표기만으로 발행연도나 적용 학년도를 확인할 수 없습니다. 본문의 자료 번호와 자동으로 대응하는 목록이 아닙니다.";
  details.append(explanation);
  const list = document.createElement("ul");
  let shortened = sources.length > 10;
  for (const source of sources.slice(0, 10)) {
    const item = document.createElement("li"), fields = document.createElement("dl");
    const sourceFields = [["title", "제목"], ["source", "출처 표기"]];
    if (typeof source.official_source === "string" && source.official_source.trim()) {
      sourceFields.push(["official_source", "확인할 대학 공식 원문"]);
    }
    sourceFields.push(["version", "자료 식별자·버전"]);
    for (const [key, label] of sourceFields) {
      const term = document.createElement("dt"), value = document.createElement("dd");
      term.textContent = label;
      const supplied = typeof source[key] === "string" ? source[key].trim() : "";
      let shown = supplied.slice(0, 300);
      if (supplied.length > 300) {
        shortened = true;
        // Do not leave half of a UTF-16 pair at the visible cutoff.
        shown = shown.replace(/[\uD800-\uDBFF]$/, "") + "… (일부 표시)";
      }
      value.textContent = shown || "정보가 제공되지 않았습니다.";
      value.dir = "auto";
      fields.append(term, value);
    }
    item.append(fields); list.append(item);
  }
  details.append(list);
  if (shortened) {
    const note = document.createElement("p");
    note.className = "answer-source-limit";
    note.textContent = "표시 한도로 처음 10개 항목과 각 필드의 처음 300자까지만 보여 줍니다. 일부 표기는 생략되었습니다.";
    details.append(note);
  }
  host.append(details);
}

function message(text, role = "assistant") {
  if (role === "user") $("#starter-prompts")?.remove();
  const row = createMessageRow(role);
  row.querySelector(".message-bubble").textContent = text;
  row.scrollIntoView({ behavior: "smooth", block: "end" });
  return row;
}

function toolCards(items, surveyOrigin = null) {
  const box = $("#tool-cards");
  box.innerHTML = "";
  document.querySelectorAll(".tool-recommended").forEach((button) => {
    button.classList.remove("tool-recommended");
    button.removeAttribute("aria-label");
  });
  const toolTargets = {
    self_survey: "survey", career_explorer: "explore", career_selector: "explore",
    exam_review: "exam", interview_self_practice: "interview", grade_comparison: "grade",
    record_self_review: "record", application_planner: "application", inquiry_planner: "inquiry",
    admission_explorer: "admission", admission_search: "admission",
  };
  const highlight = (tool) => {
    const normalizedTool = String(tool.tool || "").replace(/-/g, "_");
    const mounted = [...document.querySelectorAll(".tool-dock [data-tool-id]")]
      .find((button) => button.dataset.toolId.replace(/-/g, "_") === normalizedTool);
    const target = toolTargets[tool.tool];
    const buttons = [
      mounted || (target && document.querySelector(`.tool-dock [data-tab-target="${target}"]`)),
      target && document.querySelector(`.top-nav [data-tab="${target}"]`),
    ].filter((button, index, all) => button && !button.disabled && all.indexOf(button) === index);
    buttons.forEach((button) => {
      button.classList.add("tool-recommended");
      button.setAttribute("aria-label", `${button.textContent.trim()} · 현재 상담의 추천 도구`);
    });
  };
  items.forEach((tool) => {
    const career = tool.tool === "career_selector";
    const admission = tool.tool === "admission_search";
    if (admission && !hostedLocal && (tool.route !== ADMISSION_SEARCH_URL || !state.modeReady || !mountedAdmissionSearch)) return;
    if (career && !hostedLocal && (tool.route !== CAREER_SELECTOR_URL || !state.modeReady || state.web || !mountedCareerSelector)) return;
    const card = document.createElement("div");
    card.className = "tool-card recommended-tool-card";
    card.innerHTML = `<div><strong>${escapeHtml(tool.title)}</strong><p>${escapeHtml(tool.reason)}</p></div><button type="button">열어보기 →</button>`;
    if (admission) {
      card.querySelector("button").onclick = () => hostedLocal ? tab("admission") : mountedAdmissionSearch && openTool(mountedAdmissionSearch);
      box.append(card); highlight(tool);
      return;
    }
    if (career) {
      card.querySelector("button").onclick = () => hostedLocal ? tab("explore") : mountedCareerSelector && openTool(mountedCareerSelector);
      box.append(card); highlight(tool);
      return;
    }
    if (tool.tool === "self_survey" && tool.route === "/#survey" && state.modeReady && (hostedLocal || !state.web)) {
      const start = card.querySelector("button");
      start.textContent = surveyOrigin ? "이 상담용 흥미 간이형 열기 →" : "설문 연결 방법 확인";
      start.onclick = () => {
        if (!surveyChatReady(surveyOrigin)) {
          notice("현재 상담을 확인하지 못해 연결 설문을 시작하지 않았습니다. 상담이 저장된 뒤 새 안내에서 다시 열거나, 설문 탭에서 일반 설문을 이용하세요.");
          return;
        }
        tab("survey");
        if (loadedSurvey || surveyLoading) {
          notice("현재 설문과 응답을 그대로 두었습니다. 이 상담용으로 새로 시작하려면 작업 중인 내용을 확인한 뒤 흥미·간이형을 선택하고 ‘이 상담에 연결할 흥미 간이형 시작하기’를 직접 선택하세요.");
          return;
        }
        if (!activeSurveyPanel() || !surveyChatReady(surveyOrigin)) return;
        $("#survey-type").value = "interest";
        $("#survey-form").value = "short";
        const scope = surveyChatOffer();
        if (scope) return loadSurvey(scope);
      };
      box.append(card); highlight(tool);
      return;
    }
    // 서버가 route("/#exam" 같은)를 함께 준다. 여기서 다시 짝지으면 도구가 늘 때마다 어긋난다.
    const target = (tool.route || "").split("#")[1] || "explore";
    if (hostedLocal && target === "scoring") {
      card.querySelector("button").disabled = true;
      card.querySelector("button").textContent = "교사용 기능";
    } else card.querySelector("button").onclick = () => tab(target);
    box.append(card); highlight(tool);
  });
}

// 스트리밍 중 따라 내려가기.
// 토큰마다 scrollIntoView({behavior:"smooth"}) 를 부르면 초당 수십~수백 개의 스무스
// 스크롤 애니메이션이 서로 겹쳐 페이지 전체가 버벅인다(입력창 타이핑까지 눌린다).
// 프레임당 1회로 묶고 즉시 스크롤을 쓰며, 사용자가 위로 올려 읽는 중이면 끌어내리지 않는다.
let followScheduled = false;

function shouldFollowStream(row) {
  const scroller = row.closest(".messages") || row.parentElement;
  if (!scroller) return true;
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= 160;
}

function followStream(row, shouldFollow = shouldFollowStream(row)) {
  if (!shouldFollow || followScheduled) return;
  const scroller = row.closest(".messages") || row.parentElement;
  followScheduled = true;
  requestAnimationFrame(() => {
    followScheduled = false;
    // behavior 를 명시하지 않으면 CSS 의 `.messages{scroll-behavior:smooth}` 가 적용돼
    // 프레임마다 스무스 스크롤 애니메이션이 겹친다. instant 로 눌러둔다.
    if (scroller?.isConnected) scroller.scrollTop = scroller.scrollHeight;
  });
}

// Validate the complete terminal display before changing answer text, tools,
// evidence metadata or accepted identity. Invalid completion stays uncertain.
function validChatCompletion(data) {
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  if (!object(data)) return false;
  if (data.final_text !== undefined &&
      (typeof data.final_text !== "string" || !data.final_text.trim())) return false;
  if (data.sources !== undefined && (!Array.isArray(data.sources) ||
      !data.sources.every(source => object(source) && Object.values(source).every(value => typeof value === "string")))) return false;
  if (data.recommended_tools !== undefined && (!Array.isArray(data.recommended_tools) ||
      !data.recommended_tools.every(tool => object(tool) &&
        ["tool", "title", "reason", "route"].every(key => typeof tool[key] === "string")))) return false;
  if (data.highlights !== undefined && (!Array.isArray(data.highlights) || data.highlights.length > 3 ||
      !data.highlights.every(value => typeof value === "string" && value.trim()))) return false;
  if (data.admission_view !== undefined && data.admission_view !== null && !validAdmissionView(data.admission_view)) return false;
  for (const key of ["conversation_id", "conversation_revision", "model", "safety_route"]) {
    if (data[key] !== undefined && data[key] !== null && typeof data[key] !== "string") return false;
  }
  return true;
}

async function recoverSavedChat(requestId, waitMilliseconds = 180000, signal = null) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId || "")) return null;
  const started = Date.now();
  const deadline = Date.now() + waitMilliseconds;
  let delay = 1000;
  while (Date.now() < deadline) {
    if (signal?.aborted) return null;
    try {
      const response = await productFetch(`/api/v1/chat/recovery/${requestId}`, {
        method: "GET", cache: "no-store", credentials: "same-origin", redirect: "error",
      });
      // The response transport can fail before the generation worker has claimed
      // and committed its receipt. A brief 404 grace period closes that race;
      // this endpoint is read-only and never repeats the question or model call.
      if (response.status === 404) {
        if (Date.now() - started >= 15000) return null;
      } else if (response.status === 200) {
        const data = await response.json();
        return data?.state === "complete" && validChatCompletion(data) ? data : null;
      } else if (response.status !== 202) return null;
    } catch (_) {
      if (hostedLocal) markHostedAppUnavailable();
    }
    await new Promise(resolve => setTimeout(resolve, delay));
    delay = Math.min(5000, Math.round(delay * 1.5));
  }
  return null;
}

async function sendChat(text, toolResult = null, careerLink = null, surveyTurn = null) {
  if (state.sending || !state.modeReady || !text.trim()) return;
  if (careerLink && (state.web || hostedLocal || toolResult !== null)) return false;
  if (surveyTurn && (toolResult !== null || careerLink !== null || !surveyChatReady(surveyTurn.scope) ||
      !validSurveyRef(surveyTurn.ref))) return false;
  const protectedLocal = !state.web || hostedLocal;
  const comparisonSnapshot = toolResult === null && !careerLink && !surveyTurn ? pendingComparison : null;
  const comparisonRequest = comparisonSnapshot ? JSON.parse(JSON.stringify(comparisonSnapshot.request)) : null;
  const fingerprintFields = [state.conversationId, text, toolResult, comparisonRequest];
  if (careerLink) fingerprintFields.push(careerLink);
  if (surveyTurn) fingerprintFields.push("survey_return"); // Never retain the ref in recovery metadata.
  const fingerprint = JSON.stringify(fingerprintFields);
  const restoreDraft = () => { if (!careerLink && !surveyTurn && !$("#chat-input").value.trim()) $("#chat-input").value = text; };
  const recoveryApproved = chatRecoveryBypassOnce;
  chatRecoveryBypassOnce = false;
  if (protectedLocal && state.chatAttempt?.uncertain && state.chatAttempt.fingerprint === fingerprint) {
    restoreDraft();
    $("#chat-meta").textContent = hostedLocal ? "이 질문은 이미 PC에 저장되었을 수 있어 다시 보내지 않습니다. 저장 결과는 PC용 앱의 웹 연결 기록 관리에서 확인하세요." : "이 질문은 이미 저장되었을 수 있어 다시 보내지 않습니다. 저장된 대화에서 결과를 확인한 뒤 명시적으로 이어 쓰기를 선택하세요.";
    return false;
  }
  if (protectedLocal && typeof crypto.randomUUID !== "function") {
    restoreDraft(); $("#chat-meta").textContent = "안전한 요청 번호를 만들 수 없어 전송하지 않았습니다."; return false;
  }
  let recoveryConfirmed = recoveryApproved;
  if (protectedLocal && (chatRecoveryRequired || chatRecoveryStorageFailed) && !recoveryApproved) {
    restoreDraft();
    queueChatRecovery(text, toolResult, careerLink, surveyTurn);
    $("#chat-meta").textContent = "이전 전송 결과가 불확실합니다. 아래에서 현재 질문을 보낼지 선택해 주세요.";
    return false;
  }
  if (recoveryApproved) {
    chatRecoveryRequired = false;
    try { sessionStorage.removeItem(CHAT_PENDING_KEY); }
    catch (_) { chatRecoveryStorageFailed = true; }
    renderChatRecovery();
  }
  if (protectedLocal) {
    try { sessionStorage.setItem(CHAT_PENDING_KEY, "1"); }
    catch (_) {
      chatRecoveryStorageFailed = true; renderChatRecovery();
      if (surveyTurn) {
        $("#chat-meta").textContent = "복구 표시를 남길 수 없어 설문 결과를 전송하지 않았습니다.";
        return false;
      }
      if (!recoveryConfirmed) {
        restoreDraft();
        queueChatRecovery(text, toolResult, careerLink, surveyTurn);
        $("#chat-meta").textContent = "브라우저 복구 표시를 저장하지 못했습니다. 아래에서 전송 여부를 선택해 주세요.";
        return false;
      }
    }
  }
  const attemptEpoch = chatPageEpoch;
  const payload = {message: text, conversation_id: state.conversationId};
  if (surveyTurn) payload.survey_return = {result_ref: surveyTurn.ref};
  else payload.return_from_tool = toolResult;
  if (comparisonRequest) payload.career_comparison = comparisonRequest;
  if (careerLink) payload.career_link = careerLink;
  if (!surveyTurn && !toolResult && !comparisonRequest && !careerLink) {
    const style = currentCareerAnswerStyle();
    if (style) payload.career_answer_style = style;
  }
  if (protectedLocal) {
    payload.request_id = crypto.randomUUID();
    payload.expected_revision = state.conversationRevision;
    state.chatAttempt = {key: payload.request_id, fingerprint, uncertain: true};
  }
  state.sending = true;
  const submit = $("#chat-form button[type=submit]");
  // Keep a submit click in the composer before disabling its button. Later
  // completion must not steal focus from a tool, another control, or its frame.
  if (document.activeElement === submit) $("#chat-input").focus();
  submit.disabled = true;
  $("#chat-form").setAttribute("aria-busy", "true");
  $("#new-chat").disabled = true;
  message(text, "user");
  $("#chat-meta").textContent = surveyTurn ? "선택한 설문 결과가 이 상담에 연결되는지 확인하고 있습니다…" :
    careerLink ? "이 PC의 카탈로그 연결을 확인하고 있습니다…" : "AI가 답변을 만들고 있습니다. 잠시만 기다려 주세요…";
  const outputRow = createMessageRow("assistant");
  const output = outputRow.querySelector(".message-bubble");
  output.setAttribute("role", "status");
  output.setAttribute("aria-live", "polite");
  output.setAttribute("aria-atomic", "true");
  output.setAttribute("aria-busy", "true");
  output.textContent = "답변을 준비하고 있습니다…";
  followStream(outputRow, true);
  let hasText = false;
  let rawAnswerText = "";
  let reveal = null;
  let completed = false;
  let succeeded = false;
  let conversationUnavailable = false;
  let comparisonRejected = false, careerLinkRejected = false, careerLinkCompleted = false;
  let careerDirectRejected = false, careerCatalogCompleted = false;
  let comparisonGenerationFailed = false;
  let surveyRejected = false, surveyCompleted = false, surveySafety = null;
  let protectedFailure = null;
  let acceptedConversation = null, acceptedRevision = null;
  let transportInterrupted = false;
  let reader;
  const controller = new AbortController();
  const stop = $("#chat-stop");
  stop.hidden = false;
  stop.onclick = () => controller.abort();
  let rejectStopped;
  const stopped = new Promise((_, reject) => { rejectStopped = reject; });
  const onAbort = () => rejectStopped(new Error("chat wait stopped"));
  controller.signal.addEventListener("abort", onAbort, {once: true});
  const waitFor = promise => Promise.race([promise, stopped]);
  // Above the configured server maximum (600s), with a small transport margin.
  const deadline = setTimeout(() => controller.abort(), 610000);
  const onPageHide = () => controller.abort();
  window.addEventListener("pagehide", onPageHide);
  try {
    let response;
    try {
      response = await waitFor(productFetch("/api/v1/chat/stream", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal, cache: "no-store", credentials: "same-origin", redirect: "error",
      }));
    } catch (error) {
      transportInterrupted = !controller.signal.aborted;
      throw error;
    }
    conversationUnavailable = response.status === 409;
    if (!response.ok || !response.body) {
      if (protectedLocal && typeof response.json === "function") {
        const error = await waitFor(response.json().catch(() => ({})));
        if (comparisonRequest && error.detail?.code === "career_comparison_unavailable") comparisonRejected = true;
        if (careerLink && error.detail?.code === "career_link_unavailable") careerLinkRejected = true;
        if (surveyTurn && response.status === 422 && error.detail === "survey_return_unavailable") surveyRejected = true;
        if (response.status === 422 && !careerLink && !hostedLocal && error.detail?.code === "career_link_direct_unavailable") careerDirectRejected = true;
        if (["chat_request_consumed", "chat_request_capacity", "conversation_changed", "conversation_unavailable", "conversation_revision_required"].includes(error.detail)) protectedFailure = error.detail;
      }
      throw new Error("unavailable");
    }
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const handle = (block) => {
      if (completed) return;
      const eventType = (block.match(/^event:\s*(.+)$/m) || [])[1];
      const rawData = block.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
      if (!rawData) return;
      const data = JSON.parse(rawData);
      if (eventType === "error") {
        if (comparisonRequest && data.code === "career_comparison_unavailable" && !hasText) comparisonRejected = true;
        if (careerLink && data.code === "career_link_unavailable" && !hasText) careerLinkRejected = true;
        if (protectedLocal && !hostedLocal && !careerLink && data.code === "career_link_direct_unavailable" && !hasText) careerDirectRejected = true;
        if (["chat_request_consumed", "chat_request_capacity", "conversation_changed", "conversation_unavailable"].includes(data.code)) protectedFailure = data.code;
        throw new Error("stream error");
      }
      if (eventType === "text") {
        if (!data || typeof data.text !== "string") throw new Error("invalid text");
        if (!hasText) { rawAnswerText = ""; hasText = true; }
        rawAnswerText += data.text || "";
      }
      if (eventType === "done") {
        if (!validChatCompletion(data) || attemptEpoch !== chatPageEpoch ||
            (data.final_text === undefined && (!hasText || !rawAnswerText.trim()))) throw new Error("invalid completion");
        if (surveyTurn) {
          if (!sameSurveyChat(surveyTurn.scope)) throw new Error("survey chat changed");
          const receipt = surveyChatReceipt(data, response.headers?.get("X-Survey-Safety-Mode"), surveyTurn.scope);
          if (!receipt) throw new Error("invalid survey completion");
          surveyCompleted = receipt === "saved";
          surveySafety = surveyCompleted ? null : receipt;
        }
        if (data.safety_route === "career_catalog_link") {
          const source = data.sources?.[0];
          if (data.llm_calls !== 0 || data.model !== null || data.sources?.length !== 1 ||
              !careerLinkId(source.job_id) || !careerLinkId(source.major_id) ||
              source.version !== source.source_revision || !/^sha256:[0-9a-f]{64}$/.test(source.version || "") ||
              source.origin_verified !== "false" || source.currentness_verified !== "false" ||
              source.qualification_verified !== "false") throw new Error("invalid catalog proof");
          if (careerLink) {
            if (source.selection_method !== "typed_selection" || source.job_id !== careerLink.job_id ||
                source.major_id !== careerLink.major_id || source.version !== careerLink.snapshot_revision) throw new Error("invalid selection proof");
            careerLinkCompleted = true;
          } else if (!["chat_exact_names", "saved_chat_link"].includes(source.selection_method)) {
            throw new Error("invalid chat lookup proof");
          }
          careerCatalogCompleted = true;
        }
        completed = true;
        comparisonGenerationFailed = !!comparisonSnapshot && ["local_model_error", "local_model_unverified", "career_comparison_output_review"].includes(data.safety_route);
        acceptedConversation = data.conversation_id || null;
        acceptedRevision = /^[0-9a-f]{64}$/.test(data.conversation_revision || "") ? data.conversation_revision : null;
        const shouldFollow = shouldFollowStream(outputRow);
        if (data.final_text) {
          rawAnswerText = data.final_text;
          hasText = true;
        }
        renderAnswerText(output, rawAnswerText, data.sources);
        answerHighlights(outputRow.querySelector(".message-content"), data.highlights || []);
        answerAdmissionView(outputRow.querySelector(".message-content"), data.admission_view);
        citationReviewNote(outputRow.querySelector(".message-content"), output.textContent, data.safety_route);
        answerSourceDetails(outputRow.querySelector(".message-content"), data.sources, data.safety_route);
        followStream(outputRow, shouldFollow);
        const surveyOrigin = !["crisis", "context_clarification", "context_unavailable"].includes(data.safety_route) &&
          typeof acceptedConversation === "string" && acceptedConversation.length <= 64 && acceptedRevision
          ? {id: acceptedConversation, revision: acceptedRevision, page: attemptEpoch} : null;
        toolCards(data.recommended_tools || [], surveyOrigin);
        const routeLabels = {
          crisis: "안전 안내",
          admission_output_review: "교사·공식 자료 확인 필요",
          admission_data_review: "공식 입시 수치 확인 필요",
          admission_attribution_review: "수치의 학과·전형·학년도 확인 필요",
          admission_source_review: "자료 학년도·출처 확인 필요",
          local_model_unverified: "로컬 모델 확인 필요",
          local_model_error: "로컬 모델 응답 오류",
          career_comparison_output_review: "비교 답변 생성 확인 필요",
          career_catalog_link: "로컬 직업·학과 카탈로그 조회",
          source_verification: "사용된 출처 보기",
          source_freshness_review: "자료 최신성·적용 여부 확인 필요",
          grounding_output_review: "출처 근거 확인 필요",
          user_claim_attribution_review: "사용자 진술·자료 연결 보류",
          text_measurement_guidance: "앱 작성 측정 안내",
        };
        const sourceCount = (data.sources || []).length;
        const responseKind = routeLabels[data.safety_route] || data.model || (sourceCount ? "자료 조회" : "앱 안내");
        const sourceLabel = sourceCount ? `참고 자료 ${sourceCount}개` : "참고 자료 없음";
        $("#chat-meta").textContent = careerCatalogCompleted
          ? "로컬 직업·학과 카탈로그 조회 · 원출처와 최신성 미확인"
          : `${responseKind} · ${sourceLabel} · AI 답변은 확인이 필요합니다`;
        if (data.safety_route === "initial_weekly_career_exploration") {
          $("#chat-meta").textContent = "앱이 준비한 진로 탐색 안내 · AI 생성 아님";
        } else if (data.safety_route === "weather_water_one_week_exploration") {
          $("#chat-meta").textContent = "공식 자료를 참고한 앱 작성 탐색 활동 · AI 생성 아님";
        }
        if (surveyTurn) $("#chat-meta").textContent = surveyCompleted
          ? "선택한 설문 결과를 이 상담에 연결했습니다. 아직 AI 해석을 요청하지 않았습니다."
          : "안전 안내를 표시했습니다. 설문 결과는 연결하지 않았습니다.";
        if ((hostedLocal || !state.web) && acceptedConversation && acceptedRevision &&
            (!surveySafety || surveySafety === "stored-safety")) {
          $("#chat-meta").textContent += " · 이 PC에 자동 저장됨";
        }
        if (!state.web && document.cookie.split(";").some((c) => c.trim() === "jc_collect=1")) {
          // Streaming answers have no answer-bound QA record. A conversation-only
          // flag could mark an older answer, so do not offer a misleading action.
          const notice = document.createElement("span");
          notice.className = "answer-feedback-notice";
          notice.textContent = " · 이 답변의 문제를 앱에 기록하는 기능은 아직 지원하지 않습니다. 중요한 내용은 공식 자료나 선생님과 확인하세요.";
          $("#chat-meta").append(notice);
        }
        // The server checks the complete answer (including admission facts).
        // Animate only that accepted answer, never provisional model tokens.
        if (data.model && data.safety_route === "normal" && data.llm_calls === 1) {
          reveal = revealVerifiedAnswer(output, () => {
            if (shouldFollow && shouldFollowStream(outputRow)) followStream(outputRow, true);
          });
        }
      }
    };
    while (true) {
      let packet;
      try { packet = await waitFor(reader.read()); }
      catch (error) {
        transportInterrupted = !controller.signal.aborted;
        throw error;
      }
      const { value, done } = packet;
      buffer += decoder.decode(value, { stream: !done });
      buffer = buffer.replace(/\r\n/g, "\n");
      const events = buffer.split("\n\n");
      buffer = events.pop();
      for (const block of events) handle(block);
      if (completed) break;
      if (done) { if (buffer.trim()) handle(buffer); break; }
    }
    if (!completed || !hasText || attemptEpoch !== chatPageEpoch) throw new Error("incomplete");
    // Commit identity only after the whole terminal response is accepted. A
    // malformed done must not change the fingerprint of an uncertain new turn.
    if (!surveySafety || surveySafety === "stored-safety") {
      state.conversationId = acceptedConversation;
      state.conversationRevision = acceptedRevision;
    }
    if (state.toolId === CAREER_SELECTOR_ID && !sameCareerFrameScope()) {
      closeTool(true, careerLinkCompleted && document.activeElement === $("#career-link-use"));
    }
    succeeded = true;
    if (comparisonGenerationFailed) {
      restoreDraft();
      $("#chat-meta").textContent += " · 비교 답변을 완성하지 못해 질문과 대기 중인 비교 선택을 유지했습니다. 자동으로 다시 보내지 않습니다.";
    }
    if (comparisonSnapshot && !comparisonGenerationFailed && pendingComparison === comparisonSnapshot) {
      pendingComparison = null; renderPendingComparison();
    }
    if (protectedLocal) {
      if (surveySafety === "unconfirmed-safety") { chatRecoveryRequired = true; renderChatRecovery(); }
      else { state.chatAttempt = null; clearChatRecovery(); }
    }
    if (protectedLocal && state.conversationId && !state.conversationRevision) {
      $("#chat-meta").textContent += " · 상담 버전은 확인되지 않았습니다. 다음 질문 전에 저장된 대화에서 확인하세요.";
    }
    if (reveal) {
      stop.hidden = true; // Generation and saving already succeeded.
      await reveal;
    }
  } catch (_) {
    const recoveryKey = protectedLocal && !surveyTurn && !careerLink && !comparisonSnapshot
      ? state.chatAttempt?.key : null;
    if (recoveryKey) {
      output.textContent = "연결이 잠시 끊겼습니다. 같은 질문을 다시 만들지 않고 이 PC에 저장된 답변을 확인하고 있습니다…";
      $("#chat-meta").textContent = "저장된 답변을 자동으로 다시 확인하고 있습니다…";
      const recovered = await recoverSavedChat(recoveryKey, 180000, controller.signal);
      if (recovered) {
        rawAnswerText = recovered.final_text;
        output.textContent = answerDisplayText(rawAnswerText);
        renderAnswerText(output, rawAnswerText, recovered.sources);
        outputRow.classList.remove("error");
        output.setAttribute("aria-busy", "false");
        answerHighlights(outputRow.querySelector(".message-content"), recovered.highlights || []);
        answerAdmissionView(outputRow.querySelector(".message-content"), recovered.admission_view);
        citationReviewNote(outputRow.querySelector(".message-content"), output.textContent, recovered.safety_route);
        answerSourceDetails(outputRow.querySelector(".message-content"), recovered.sources, recovered.safety_route);
        toolCards(recovered.recommended_tools || [], {
          id: recovered.conversation_id, revision: recovered.conversation_revision, page: attemptEpoch,
        });
        state.conversationId = recovered.conversation_id;
        state.conversationRevision = recovered.conversation_revision;
        state.chatAttempt = null;
        clearChatRecovery();
        succeeded = true;
        $("#chat-meta").textContent = `${recovered.model || "로컬 앱"} · 저장된 답변 자동 복구 · 참고 자료 ${(recovered.sources || []).length}개`;
        followStream(outputRow, true);
        return true;
      }
    }
    if (hostedLocal && transportInterrupted) markHostedAppUnavailable();
    if (protectedLocal) {
      if (comparisonRejected || careerLinkRejected || careerDirectRejected || surveyRejected) { state.chatAttempt = null; clearChatRecovery(); }
      else { chatRecoveryRequired = true; renderChatRecovery(); }
    }
    outputRow.classList.add("error");
    const protectedHelp = careerDirectRejected ? "정확한 직업과 학과를 하나씩 다시 적어 주세요. 예: 로컬 카탈로그에서 직업 데이터 과학자와 학과 데이터사이언스학과의 연결을 확인해 주세요. 직전 연결의 출처를 보려면 이 상담에서 연결을 먼저 확인해 주세요. 이 요청은 저장하지 않았습니다." : careerLinkRejected ? "카탈로그 버전이나 연결을 다시 확인해 주세요. 이 요청은 저장하지 않았습니다." : comparisonRejected ? "선택한 두 직업의 같은 기준·범위·연도 자료를 확인할 수 없어 질문을 저장하거나 답변을 생성하지 않았습니다. 진로탐색에서 자료를 다시 비교하고 상담 선택을 바꾸거나 제거해 주세요. 질문과 선택은 유지됩니다." : protectedFailure === "conversation_revision_required" ? "상담 버전을 확인하지 못해 이 질문은 전송 처리하지 않았습니다. 저장된 대화를 확인하고 이어 쓰기를 선택하세요." :
      protectedFailure === "conversation_changed" ? "다른 창에서 상담이 변경되어 이 질문은 저장하지 않았습니다. 저장된 대화를 새로 확인한 뒤 이어 쓰기를 선택하세요. 입력은 보존됩니다." :
      protectedFailure === "chat_request_consumed" ? "이미 접수된 요청 번호입니다. 중복 저장·생성을 하지 않았습니다. 이전 요청의 결과는 저장된 대화에서 확인하세요." :
      protectedFailure === "chat_request_capacity" ? "중복 방지 기록의 안전 한도에 도달하여 전송하지 않았습니다. 기존 상담은 보존됩니다. 관리자의 점검이 필요합니다." :
      protectedFailure === "conversation_unavailable" ? "선택한 상담을 찾을 수 없어 전송하지 않았습니다. 저장된 대화를 다시 확인하세요." : null;
    const help = surveyRejected ? "이 설문 결과를 연결할 수 없습니다. 연결 가능 시간이 지났거나 결과를 확인할 수 없습니다. 이 연결 요청은 저장하지 않았습니다." :
      hostedLocal ? "응답을 완전히 확인하지 못했습니다. 질문은 이미 이 PC에 저장되었을 수 있습니다. 자동 재전송하지 않으며 작성 중인 내용을 유지합니다. 저장 결과는 PC용 앱의 웹 연결 기록 관리에서 확인하세요. 이 웹 연결로 이전 기록을 이어 쓰지는 못합니다." : protectedHelp || (conversationUnavailable ? "이전 상담 기록을 찾을 수 없어 이어 보내지 않았습니다. 입력을 확인한 뒤 ‘새 상담 시작’ 버튼으로 새 상담을 시작해 주세요. 삭제된 기록을 자동으로 다시 만들지 않습니다." : "답변을 끝까지 받지 못했습니다. 표시된 내용은 미완성일 수 있습니다. 질문은 이미 저장됐을 수 있으며 자동으로 다시 전송하지 않습니다. 입력창의 내용은 보존됩니다. 저장된 대화에서 결과를 확인하세요.");
    output.textContent = (hasText ? output.textContent + "\n\n" : "") + help;
    restoreDraft();
    $("#chat-meta").textContent = careerDirectRejected ? "직업·학과 조회 요청을 확인해 주세요. 이 요청은 저장하지 않았습니다." : careerLinkRejected ? "직업·학과 연결을 다시 확인해 주세요." : comparisonRejected ? "비교 자료 선택을 다시 확인해 주세요. 이 질문은 저장하지 않았습니다." : controller.signal.aborted ? "응답 기다림을 중단했습니다. 서버 작업·저장 완료 여부는 확인되지 않았습니다." : "연결이 중단되었습니다. 전송 내용을 확인해 주세요.";
  } finally {
    const restoreStopFocus = document.activeElement === stop;
    clearTimeout(deadline);
    window.removeEventListener("pagehide", onPageHide);
    controller.signal.removeEventListener("abort", onAbort);
    stop.hidden = true;
    stop.onclick = null;
    // A broken transport must not lock the UI while cancellation itself stalls.
    if (reader) { try { Promise.resolve(reader.cancel()).catch(() => {}); } catch (_) {} }
    output.setAttribute("aria-busy", "false");
    state.sending = false;
    syncChatSubmitState();
    $("#new-chat").disabled = false;
    $("#chat-form").removeAttribute("aria-busy");
    scheduleInputResize();
    renderCareerLinkReview();
    renderSurveyChatOffer();
    if (restoreStopFocus && $("#chat").classList.contains("active") &&
        !document.querySelector("dialog[open]")) $("#chat-input").focus();
  }
  return succeeded && (!careerLink || careerLinkCompleted) && (!surveyTurn || surveyCompleted);
}

const chatInput = $("#chat-input");

// 입력창 자동 높이 조절.
// height 를 auto 로 바꾼 뒤 scrollHeight 를 읽으면 브라우저가 레이아웃을 동기 재계산한다.
// 한글은 조합(IME) 중에도 자모마다 input 이벤트가 발생하므로 이 비용이 글자당 여러 번
// 누적되어 입력이 눌리는 느낌을 준다. 그래서 조합 중에는 건너뛰고(조합이 끝나면 한 번 계산),
// 나머지는 requestAnimationFrame 으로 프레임당 1회로 묶는다.
let imeComposing = false;
let resizeScheduled = false;

// ?noresize=1 로 자동 높이 조절을 완전히 끌 수 있다(원인 격리용).
const AUTO_RESIZE = !new URLSearchParams(location.search).has("noresize");
window.__resizeCost = [];
let resizeTimer = 0;

function applyInputHeight() {
  resizeScheduled = false;
  const t0 = performance.now();
  chatInput.style.height = "auto";
  const next = Math.min(chatInput.scrollHeight, 120);   // 강제 레이아웃 발생 지점
  chatInput.style.height = `${next}px`;
  window.__resizeCost.push(performance.now() - t0);
  if (window.__resizeCost.length > 60) window.__resizeCost.shift();
}

// 프레임당 1회로 묶는다. (150ms 디바운스를 시도했다가 되돌렸다 — 아이패드 지연의 원인이
// 아니었고, 입력 중 입력창이 늦게 커지는 부작용만 남았다. 지연은 iOS 크롬 자체 문제였다.)
function scheduleInputResize() {
  if (!AUTO_RESIZE || imeComposing || resizeScheduled) return;
  resizeScheduled = true;
  requestAnimationFrame(applyInputHeight);
}

function resetInputHeight() {
  resizeScheduled = false;
  chatInput.style.height = "auto";
}

chatInput.addEventListener("input", scheduleInputResize);
chatInput.addEventListener("compositionstart", () => { imeComposing = true; });
chatInput.addEventListener("compositionend", () => {
  imeComposing = false;
  scheduleInputResize();
});
chatInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !imeComposing && event.keyCode !== 229) {
    event.preventDefault();
    $("#chat-form").requestSubmit();
  }
});
$("#chat-form").onsubmit = async (event) => {
  event.preventDefault();
  const text = chatInput.value.trim();
  if (!text || state.sending) return;
  if (!state.modeReady) {
    if (hostedLocal && !hostedConnected) {
      $("#chat-meta").textContent = "AI 답변을 받으려면 PC 앱 연결(승인)과 Ollama가 필요합니다. 도구 메뉴는 연결 없이 열 수 있습니다. 질문은 전송하지 않았고 입력은 그대로 있습니다.";
      notice("AI 상담 전송에는 PC 앱 연결이 필요합니다. 위의 ‘PC에 승인 요청’을 눌러 연결해 주세요. 자기이해·진로탐색·진학탐색 도구는 연결 없이 열 수 있습니다.");
      return;
    }
    if (hostedLocal && hostedConnected) {
      hostedQueuedQuestion = true;
      window.JCBridge?.restart();
      markHostedAppUnavailable();
      $("#chat-meta").textContent = "PC 앱을 다시 연결하고 있습니다. 연결되면 이 질문을 한 번만 전송합니다.";
    }
    return;
  }
  hostedQueuedQuestion = false;
  const automaticTool = await automaticAdmissionChangeTool(text);
  if (state.sending) return;
  chatInput.value = "";
  resetInputHeight();
  sendChat(text, automaticTool);
};

// Survey responses belong to one explicit loaded form. The optional local chat
// path is opt-in at load and again at return; no result reference leaves memory.
const SURVEY_SCOPE_VERSION = "pilot-2026.1";
// Pinned wire labels for this instrument version, not a client-side scorer.
const SURVEY_SCOPE_TRAITS = Object.freeze({
  science: "자연과학", software: "IT·소프트웨어", engineering: "공학", law: "법·행정",
  welfare: "사회복지", education: "교육", design: "디자인·미디어", sports: "체육",
  marketing: "마케팅·영업", business: "경영·금융", tourism: "관광·여가", health: "보건·의료",
  agriculture: "농림수산", environment: "환경", manufacturing: "제조·설치",
  logistics: "교통·물류", construction: "건설",
});
const SURVEY_ATTACHABLE = "제출한 결과입니다. 원할 때만 이 결과를 원래 상담에 연결할 수 있습니다.";
const SURVEY_RETURN_INVALIDATED = {
  navigation: "설문 화면을 벗어나 이 결과의 연결을 종료했습니다. 응답은 그대로입니다. 연결하려면 현재 상담에서 새 설문을 시작해 주세요.",
  context: "원래 상담이나 버전을 확인할 수 없어 이 결과를 연결하지 않았습니다. 응답은 그대로입니다. 현재 상담에서 새 설문을 시작해 주세요.",
  answers: "응답이 바뀌어 이전 결과를 연결하지 않았습니다. 변경한 응답의 결과를 다시 확인해 주세요.",
};
const SURVEY_RETURN_TEXT = "선택한 자기이해 흥미 간이형 설문 결과를 이 상담에 연결해 주세요.";
let surveyIntent = 0, surveyAnswers = 0, surveyLoading = false;
let loadedSurvey = null, surveyReturn = null;
const surveyStatus = document.createElement("p");
surveyStatus.id = "survey-status";
surveyStatus.setAttribute("role", "status");
$("#survey-items").before(surveyStatus);
const surveyChatStart = document.createElement("button");
surveyChatStart.type = "button";
surveyChatStart.id = "survey-load-for-chat";
surveyChatStart.hidden = true;
surveyChatStart.textContent = "이 상담에 연결할 흥미 간이형 시작하기";
$("#survey-load").after(surveyChatStart);

function validSurveyRef(value) {
  return typeof value === "string" && value.length === 64 && /^[0-9a-f]{64}$/.test(value);
}
function activeSurveyPanel() {
  return $("#survey")?.classList.contains("active") === true;
}
function sameSurveyChat(scope) {
  return !!scope && state.modeReady && (hostedLocal || !state.web) && scope.page === chatPageEpoch &&
    scope.id === state.conversationId && scope.revision === state.conversationRevision;
}
function surveyChatReady(scope) {
  return sameSurveyChat(scope) && !state.sending && !state.chatAttempt?.uncertain &&
    !chatRecoveryRequired && !chatRecoveryStorageFailed && typeof crypto.randomUUID === "function";
}
function surveyScopeCurrent(scope) {
  return activeSurveyPanel() && surveyChatReady(scope) && scope.navigation === navigationIntent;
}
function surveyChatOffer() {
  const scope = {id: state.conversationId, revision: state.conversationRevision,
    page: chatPageEpoch, navigation: navigationIntent};
  return typeof scope.id === "string" && scope.id.length > 0 && scope.id.length <= 64 &&
    validSurveyRef(scope.revision) && surveyScopeCurrent(scope) &&
    $("#survey-type").value === "interest" && $("#survey-form").value === "short" ? scope : null;
}
function renderSurveyChatOffer() {
  surveyChatStart.hidden = !surveyChatOffer();
  surveyChatStart.disabled = surveyLoading;
  if (surveyReturn && !surveyScopeCurrent(surveyReturn.scope)) clearSurveyReturn(surveyScopeLoss(surveyReturn.scope));
  renderScopedSurveySubmit();
}
function surveyScopeLoss(scope) {
  return !activeSurveyPanel() || scope.navigation !== navigationIntent || scope.page !== chatPageEpoch
    ? "navigation" : "context";
}
function clearSurveyReturn(reason = null) {
  if (!surveyReturn) return;
  surveyReturn.button.remove();
  surveyReturn.ref = null;
  surveyReturn = null;
  if (reason && surveyStatus.textContent === SURVEY_ATTACHABLE) {
    surveyStatus.textContent = SURVEY_RETURN_INVALIDATED[reason];
  }
}
window.addEventListener("pagehide", () => clearSurveyReturn("navigation"));
function surveyChatReceipt(data, mode, scope) {
  if (data.llm_calls !== 0 || data.model !== null || data.sources?.length !== 0 ||
      data.recommended_tools?.length !== 0 || !data.final_text) return null;
  const safety = ["crisis", "context_clarification", "context_unavailable"].includes(data.safety_route);
  const blank = data.conversation_id === "" && data.conversation_revision === null;
  if (mode != null) return mode === "stateless-rejected" && data.safety_route === "crisis" && blank
    ? "stateless-safety" : null;
  if (blank && safety) return "unconfirmed-safety";
  if (data.conversation_id !== scope.id || !validSurveyRef(data.conversation_revision) ||
      data.conversation_revision === scope.revision) return null;
  if (data.safety_route === "survey_exact_result") return "saved";
  return safety ? "stored-safety" : null;
}
function surveyMatchesSelection() {
  return !!loadedSurvey && loadedSurvey.type === $("#survey-type").value &&
    loadedSurvey.form === $("#survey-form").value;
}
for (const selector of ["#survey-type", "#survey-form"]) {
  $(selector).addEventListener("change", () => {
    surveyIntent++;
    clearSurveyReturn();
    $("#survey-result").replaceChildren();
    renderSurveyChatOffer();
    surveyStatus.textContent = "설문 선택을 바꿨습니다. 기존 응답은 화면에 보존했습니다. 새 문항으로 바꾸려면 설문 시작하기를 눌러 주세요.";
  });
}
$("#survey-items").addEventListener("change", () => {
  surveyAnswers++;
  clearSurveyReturn("answers");
  $("#survey-result").replaceChildren();
  const blocked = renderScopedSurveySubmit();
  if (blocked && surveyStatus.textContent === SURVEY_RETURN_INVALIDATED.answers) {
    surveyStatus.textContent = scopedRepeatNotice(blocked.outcome);
  }
});
function validSurveyInstrument(data, type, form, scoped) {
  return data?.test_type === type && data.form === form &&
    typeof data.instrument_version === "string" && data.instrument_version.length > 0 &&
    (!scoped || (data.instrument_version === SURVEY_SCOPE_VERSION && data.items?.length === 34)) &&
    Array.isArray(data.items) && data.items.length > 0 &&
    data.items.every(item => typeof item?.id === "string" && typeof item.text === "string") &&
    new Set(data.items.map(item => item.id)).size === data.items.length;
}
function validSurveyResult(result, loaded) {
  return result?.test_type === loaded.type && result.form === loaded.form &&
    result.instrument_version === loaded.version && typeof result.quality?.label === "string" &&
    typeof result.interpretation === "string" && Array.isArray(result.top_traits) &&
    result.top_traits.every(trait => typeof trait?.label === "string" && Number.isFinite(trait.score)) &&
    Array.isArray(result.cautions) && result.cautions.every(caution => typeof caution === "string");
}
function surveyExactKeys(value, keys) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
function validScopedSurveyResult(data, loaded) {
  if (!surveyExactKeys(data, ["result", "survey_ref", "llm_calls"]) ||
      !validSurveyRef(data.survey_ref) || data.llm_calls !== 0) return false;
  const result = data.result;
  if (!surveyExactKeys(result, ["test_type", "form", "instrument_version", "status", "scores",
    "top_traits", "lower_traits", "preferred_environments", "exploration_activities",
    "career_major_clusters", "quality", "interpretation", "cautions"]) ||
      !validSurveyResult(result, loaded) || result.status !== "파일럿") return false;
  const inRange = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
  const nonempty = value => typeof value === "string" && value.trim().length > 0;
  const strings = (list, min, max) => Array.isArray(list) && list.length >= min &&
    list.length <= max && list.every(nonempty);
  const quality = result.quality;
  if (!surveyExactKeys(quality, ["label", "completion_rate", "too_fast", "same_response_ratio",
    "reverse_inconsistency", "score_spread", "issues"]) ||
      quality.completion_rate !== 1 || typeof quality.too_fast !== "boolean" ||
      !inRange(quality.same_response_ratio, 1) || quality.reverse_inconsistency !== 0 ||
      !inRange(quality.score_spread, 50) || !strings(quality.issues, 0, 3) ||
      quality.label !== (quality.same_response_ratio >= .97 ? "재검토 권장" : quality.issues.length ? "참고" : "양호")) return false;
  const issues = new Set(quality.issues);
  const fast = "응답 시간이 매우 짧아 결과를 참고 수준으로 보세요.";
  const repeat = "같은 번호 응답이 지나치게 반복되었습니다.";
  const lowSpread = "특성 간 차이가 작아 실제 경험으로 더 확인할 필요가 있습니다.";
  if (issues.size !== quality.issues.length || quality.issues.some(issue => ![fast, repeat, lowSpread].includes(issue)) ||
      issues.has(fast) !== quality.too_fast || issues.has(repeat) !== (quality.same_response_ratio >= .9) ||
      (quality.score_spread !== 7 && issues.has(lowSpread) !== (quality.score_spread < 7))) return false;
  const scores = result.scores;
  if (!surveyExactKeys(scores, Object.keys(SURVEY_SCOPE_TRAITS)) ||
      !Object.values(scores).every(score => inRange(score, 100) && Number.isInteger(score / 12.5)) ||
      result.top_traits.length !== 3 || !Array.isArray(result.lower_traits) || result.lower_traits.length !== 2) return false;
  // Compare rank values only: tied trait codes need no client-side tie-break.
  const ranked = Object.values(scores).sort((left, right) => right - left);
  if (!result.top_traits.every((trait, index) => trait?.score === ranked[index]) ||
      !result.lower_traits.every((trait, index) => trait?.score === ranked[ranked.length - 1 - index])) return false;
  const seen = new Set();
  return [...result.top_traits, ...result.lower_traits].every(trait => {
    if (!surveyExactKeys(trait, ["code", "label", "score"]) ||
        typeof trait.code !== "string" || !Object.hasOwn(SURVEY_SCOPE_TRAITS, trait.code) ||
        seen.has(trait.code) || trait.label !== SURVEY_SCOPE_TRAITS[trait.code] ||
        trait.score !== scores[trait.code]) return false;
    seen.add(trait.code);
    return true;
  }) && nonempty(result.interpretation) && strings(result.cautions, 2, 2) &&
    strings(result.preferred_environments, 3, 3) && strings(result.exploration_activities, 5, 5) &&
    strings(result.career_major_clusters, 1, 8);
}
function surveyResponses(form) {
  const responses = Object.create(null);
  new FormData(form).forEach((value, key) => { responses[key] = Number(value); });
  return responses;
}
function scopedSnapshotKey(loaded, responses) {
  // Keep a compact answer identity only in the current loaded form's memory.
  // A new explicit load gets a new snapshot map. The server still owns scoring.
  if (Object.keys(responses).length !== loaded.itemIds.length ||
      !loaded.itemIds.every(id => Number.isInteger(responses[id]) && responses[id] >= 1 && responses[id] <= 5)) return null;
  return loaded.itemIds.map(id => responses[id]).join("");
}
function scopedRepeatNotice(outcome) {
  if (outcome === "unknown") return "이 응답의 이전 저장 여부를 확인하지 못했습니다. 저장 여부를 먼저 확인해 주세요. 같은 응답은 다시 보내지 않습니다.";
  if (outcome === "rejected") return "이 응답의 이전 제출이 거절되었습니다. 같은 응답은 다시 보내지 않습니다. 상담을 확인한 뒤 새 설문을 시작해 주세요.";
  return "이 응답의 결과를 이미 확인했습니다. 다른 응답을 쓰거나 새 설문을 시작해 주세요.";
}
function renderScopedSurveySubmit() {
  if (!loadedSurvey?.scope) return null;
  const form = $("#survey-items");
  const button = form.querySelector("button[type=submit],button");
  if (!button) return null;
  const key = scopedSnapshotKey(loadedSurvey, surveyResponses(form));
  const blocked = loadedSurvey.submissions.get(key) || null;
  button.disabled = surveyLoading || loadedSurvey.pending || !!blocked ||
    !surveyMatchesSelection() || !surveyScopeCurrent(loadedSurvey.scope);
  return blocked;
}
async function loadSurvey(scope = null) {
  if (surveyLoading) return;
  const type = $("#survey-type").value;
  const form = $("#survey-form").value;
  const intent = ++surveyIntent;
  clearSurveyReturn();
  surveyLoading = true;
  renderSurveyChatOffer();
  surveyStatus.textContent = "선택한 설문 문항을 확인하고 있습니다. 기존 응답은 아직 바꾸지 않았습니다.";
  let data;
  try {
    data = await api(`/api/v1/surveys/${type}/${form}`);
    if (!validSurveyInstrument(data, type, form, !!scope)) throw new Error("instrument");
  } catch (_) {
    if (intent === surveyIntent) surveyStatus.textContent = "설문 문항을 확인하지 못했습니다. 기존 응답은 보존했습니다. 설문 시작하기로 다시 시도해 주세요.";
    return;
  } finally {
    surveyLoading = false;
    renderSurveyChatOffer();
  }
  if (intent !== surveyIntent) return;
  if (scope && !surveyScopeCurrent(scope)) {
    surveyStatus.textContent = "설문을 시작한 상담이 바뀌었습니다. 기존 응답을 보존했으며 새 문항을 연결하지 않았습니다.";
    return;
  }
  surveyAnswers++;
  const identity = `${$("#survey-type").selectedOptions[0].textContent} · ${$("#survey-form").selectedOptions[0].textContent}`;
  loadedSurvey = {type, form, version: data.instrument_version, scope,
    ...(scope ? {itemIds: data.items.map(item => item.id), submissions: new Map(), pending: false} : {})};
  state.surveyStarted = Date.now();
  const scaleLabels = ["전혀 아니다", "아니다", "보통", "그렇다", "매우 그렇다"];
  const box = $("#survey-items");
  box.innerHTML = `<p class="survey-identity">현재 문항: ${escapeHtml(identity)}</p>` + data.items.map((question, index) => `
    <div class="question">
      <p>${index + 1}. ${escapeHtml(question.text)}${question.reverse ? " <small>응답 확인 문항</small>" : ""}</p>
      <div class="scale">${[1, 2, 3, 4, 5].map((value) => `
        <label title="${scaleLabels[value - 1]}"><input required type="radio" name="${escapeHtml(question.id)}" value="${value}">${value}<span class="sr-only"> ${scaleLabels[value - 1]}</span></label>
      `).join("")}</div>
    </div>
  `).join("") + '<button type="submit">결과 확인하기 →</button>';
  surveyStatus.textContent = scope
    ? "현재 상담에 연결할 수 있는 설문입니다. 결과를 확인한 뒤 연결 여부를 선택하세요."
    : "설문만 시작했습니다. 표시된 문항에 응답해 주세요.";
  $("#survey-result").replaceChildren();
  renderScopedSurveySubmit();
  box.scrollIntoView({ behavior: "smooth", block: "start" });
}
$("#survey-load").onclick = () => loadSurvey();
surveyChatStart.onclick = () => {
  const scope = surveyChatOffer();
  if (scope) return loadSurvey(scope);
};

$("#survey-items").onsubmit = async (event) => {
  event.preventDefault();
  if (surveyLoading || !surveyMatchesSelection()) {
    surveyStatus.textContent = "현재 선택과 표시된 문항이 같지 않거나 문항 확인 중입니다. 기존 응답은 보내지 않았습니다. 원래 선택으로 돌아가거나 설문 시작하기로 문항을 확인해 주세요.";
    return;
  }
  const loaded = loadedSurvey;
  const scope = loaded.scope;
  if (scope && !surveyScopeCurrent(scope)) {
    clearSurveyReturn(surveyScopeLoss(scope));
    surveyStatus.textContent = "설문을 시작한 상담이 바뀌었거나 확인할 수 없습니다. 작성한 응답은 그대로 두었으며 제출하지 않았습니다.";
    return;
  }
  const responses = surveyResponses(event.target);
  const snapshot = scope ? scopedSnapshotKey(loaded, responses) : null;
  let submission;
  if (scope) {
    if (!snapshot) {
      surveyStatus.textContent = "모든 문항에 유효한 응답을 고른 뒤 제출해 주세요. 응답을 보내지 않았습니다.";
      return;
    }
    const prior = loaded.submissions.get(snapshot);
    if (prior) {
      // Never replace a successful result, its valid action, or its receipt.
      if (!surveyReturn && prior.outcome !== "saved") surveyStatus.textContent = scopedRepeatNotice(prior.outcome);
      return;
    }
    submission = {id: crypto.randomUUID(), outcome: "pending"};
    loaded.submissions.set(snapshot, submission);
    loaded.pending = true;
  }
  const intent = surveyIntent;
  const answers = surveyAnswers;
  const identity = event.target.querySelector(".survey-identity")?.textContent || "현재 설문";
  const current = () => loaded === loadedSurvey && intent === surveyIntent &&
    answers === surveyAnswers && surveyMatchesSelection() &&
    (!scope || scopedSnapshotKey(loaded, surveyResponses(event.target)) === snapshot);
  clearSurveyReturn();
  $("#survey-result").replaceChildren();
  const payload = {test_type: loaded.type, form: loaded.form, responses,
    duration_seconds: Math.round((Date.now() - state.surveyStarted) / 1000)};
  if (scope) {
    payload.instrument_version = loaded.version;
    payload.chat_context = {conversation_id: scope.id, expected_revision: scope.revision,
      submission_id: submission.id};
  }
  let data;
  try {
    data = await api("/api/v1/surveys/submit", {method: "POST", body: JSON.stringify(payload)});
    if (!(scope ? validScopedSurveyResult(data, loaded) : validSurveyResult(data?.result, loaded))) throw new Error("result");
    if (submission) submission.outcome = "saved";
  } catch (error) {
    const rejected = scope && [409, 422].includes(error.status);
    if (submission) submission.outcome = rejected ? "rejected" : "unknown";
    if (current()) surveyStatus.textContent = rejected
      ? "이 상담에 연결할 설문을 제출하지 못했습니다. 작성한 응답은 그대로 두었으며 결과를 연결하지 않았습니다."
      : "결과 응답을 확인하지 못했습니다. 작성한 응답은 보존했습니다. 서버 저장 여부는 확인되지 않았으므로 다시 제출하기 전에 확인해 주세요.";
    return;
  } finally {
    if (submission) loaded.pending = false;
  }
  // A prior server save may still complete. Withhold stale display and association.
  if (!current()) return;
  if (scope && !surveyScopeCurrent(scope)) {
    surveyStatus.textContent = SURVEY_RETURN_INVALIDATED[surveyScopeLoss(scope)];
    return;
  }
  surveyStatus.textContent = scope
    ? SURVEY_ATTACHABLE
    : "제출한 응답의 결과입니다. 이후 응답을 바꾸면 다시 확인해 주세요.";
  const result = data.result;
  $("#survey-result").innerHTML = `
    <div class="result">
      <span class="eyebrow">SURVEY RESULT</span>
      <p>${escapeHtml(identity)}</p>
      <h2>나의 결과 <span class="tag">응답 품질 ${escapeHtml(result.quality.label)}</span></h2>
      <p>${escapeHtml(result.interpretation)}</p>
      <p>${result.top_traits.map((trait) => `<span class="tag">${escapeHtml(trait.label)} ${escapeHtml(trait.score)}</span>`).join("")}</p>
      <p>${result.cautions.map(escapeHtml).join(" ")}</p>
    </div>`;
  if (scope) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "survey-return";
    button.className = "primary-button";
    button.textContent = "이 결과를 원래 상담에 연결하기";
    const handle = {button, scope, ref: data.survey_ref};
    surveyReturn = handle;
    button.onclick = async () => {
      if (surveyReturn !== handle) return;
      if (!current() || !surveyScopeCurrent(scope)) {
        clearSurveyReturn(current() ? surveyScopeLoss(scope) : "answers");
        renderScopedSurveySubmit();
        return;
      }
      const ref = handle.ref;
      clearSurveyReturn();
      surveyStatus.textContent = "이 결과의 연결 요청을 확인하고 있습니다.";
      tab("chat");
      const sent = await sendChat(SURVEY_RETURN_TEXT, null, null, {scope, ref});
      if (current()) surveyStatus.textContent = sent ? "이 결과를 원래 상담에 연결했습니다."
        : "결과가 연결되지 않았거나 확인하지 못했습니다. 상담 안내와 저장된 대화를 확인하세요. 자동으로 다시 보내지 않습니다.";
    };
    $("#survey-result .result").append(button);
  }
  // Existing aggregate progress refresh belongs to standalone only. It cannot
  // prove which result was submitted or supply a reference for the typed path.
  if (!scope) await refreshCareerNote();
  if (!current() || (scope && !surveyScopeCurrent(scope))) return;
  $("#survey-result").scrollIntoView({ behavior: "smooth", block: "center" });
};

function legacyCatalogNotice(item) {
  const review = item.catalog_review;
  if (!review || review.kind !== "legacy_integrated" || review.origin_verified !== false ||
      review.currentness_verified !== false || typeof review.inferred_links_possible !== "boolean") return "";
  const inferred = review.inferred_links_possible ? " · 자료 전체에 추론 연결이 포함될 수 있으며 특정 학과의 확정 근거가 아닙니다." : "";
  const count = item.subject_review?.omitted_count;
  const omitted = item.subject_review?.unverified === true && Number.isSafeInteger(count) && count > 0
    ? ` · 확인되지 않은 과목 연결 ${count}개는 선택 목록에서 제외했습니다.` : "";
  return `<small class="catalog-review">기존 통합 자료 · 출처·최신성 미검증. 학과·과목 연결은 탐색 참고이며 필수 이수나 입시 요건이 아닙니다.${inferred}${omitted}</small>`;
}

function internalCareerDescription(job) {
  const source = job.source;
  // Optional internal-review metadata is a label, not authenticated provenance.
  if (!source || typeof source !== "object" || Array.isArray(source) ||
      source.provider !== "한국직업능력연구원 커리어넷" || source.service !== "jobs.json" ||
      source.documentation_url !== "https://www.career.go.kr/cnet/front/openapi/jobCenter.do" ||
      source.origin_verified !== false || typeof source.job_code !== "string" ||
      !/^[0-9]{1,16}$/.test(source.job_code) || job.id !== `careernet_job_${source.job_code}` ||
      typeof job.work !== "string" || !job.work.trim() || job.work.length > 12000 ||
      ![source.registered_at_ms, source.modified_at_ms].every(value => value == null ||
        (Number.isSafeInteger(value) && value >= 0))) return "";
  return `<small class="job-work">${escapeHtml(job.work)}</small><small class="job-source">커리어넷 직업백과 · 내부 검토 · 출처 미검증(원문 확인 전)</small>`;
}

function catalogUnavailable(data) {
  return ["missing", "invalid", "unavailable"].includes(data.catalog_status);
}
function catalogRecoveryMessage() {
  return "직업 자료를 읽을 수 없습니다. 검색 결과가 없는 상태와 다릅니다. 사용할 자료와 설치 상태를 확인한 뒤 앱을 다시 시작하고 검색해 주세요. 작성 중인 질문과 선택 이유는 그대로 두었습니다.";
}

function appendCatalogResultCount(list, data, kind) {
  const { total, returned, truncated } = data;
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(returned) || total < 0 || returned < 0 ||
      returned !== data.items.length || returned > total || typeof truncated !== "boolean" ||
      truncated !== (returned < total)) return;
  const label = document.createElement("p");
  label.className = "catalog-result-count";
  label.setAttribute("role", "status");
  label.textContent = kind === "jobs"
    ? `현재 불러온 자료의 검색 결과 ${total}개 중 ${returned}개 표시합니다.`
    : `현재 불러온 자료에서 연결된 학과 ${total}개 중 ${returned}개 표시합니다.`;
  if (truncated) label.textContent += kind === "jobs"
    ? " 일부 결과만 표시합니다. 검색어를 더 구체적으로 입력해 범위를 좁혀 주세요."
    : " 일부 학과만 표시합니다. 현재 화면에서 나머지 학과를 추가로 펼치는 기능은 제공하지 않습니다.";
  list.prepend(label);
}

$("#job-search").onsubmit = async (event) => {
  event.preventDefault();
  const data = await api(`/api/v1/careers/jobs?q=${encodeURIComponent($("#job-query").value)}`);
  if (catalogUnavailable(data)) {
    explorationIntent++; state.majorRequest++;
    state.selectedJob = null; state.selectedMajors = []; state.selectedSubjects = [];
    state.majorLoading = false; state.majorFailed = true;
    $("#job-list").replaceChildren(); $("#major-list").replaceChildren();
    $("#major-list").removeAttribute("aria-busy");
    $("#explore-status").textContent = catalogRecoveryMessage();
    return;
  }
  $("#explore-status").textContent = data.catalog_status === "example"
    ? "실제 직업 자료가 없어 내장 예시를 표시합니다. 공식 자료나 검증된 추천이 아닙니다."
    : data.catalog_status === "empty" ? "직업 자료가 비어 있습니다. 검색어와 무관하게 등록된 항목이 없습니다." : "";
  $("#job-list").innerHTML = data.items.length
    ? data.items.map((job) => `<button type="button" class="item" data-id="${escapeHtml(job.id)}" data-name="${escapeHtml(job.name)}"><strong>${escapeHtml(job.name)}</strong><br><small>관련 학과 ${job.related_major_count}개</small>${internalCareerDescription(job)}${legacyCatalogNotice(job)}</button>`).join("")
    : '<div class="list-placeholder"><p>검색 결과가 없습니다. 다른 단어로 찾아보세요.</p></div>';
  if (data.catalog_status === "example") {
    const label = document.createElement("p");
    label.textContent = "내장 예시 · 공식 자료/검증된 추천 아님";
    $("#job-list").prepend(label);
  }
  appendCatalogResultCount($("#job-list"), data, "jobs");
  document.querySelectorAll("#job-list .item").forEach((item) => { item.onclick = () => loadMajors(item).catch((error) => notice(error.message)); });
};

async function loadMajors(element) {
  explorationIntent++;
  const requestId = ++state.majorRequest;
  document.querySelectorAll("#job-list .item").forEach((item) => item.classList.remove("selected"));
  element.classList.add("selected");
  state.selectedJob = { id: element.dataset.id, name: element.dataset.name };
  state.selectedMajors = [];
  state.selectedSubjects = [];
  state.majorLoading = true;
  state.majorFailed = false;
  const list = $("#major-list");
  // Old cards must not remain actionable under a newly selected job.
  list.replaceChildren();
  list.setAttribute("aria-busy", "true");
  $("#explore-status").textContent = "선택한 직업의 학과와 과목을 확인하고 있습니다. 잠시 기다려 주세요.";
  try {
    const data = await api(`/api/v1/careers/majors?job_id=${encodeURIComponent(element.dataset.id)}`);
    if (requestId !== state.majorRequest) return;
    if (catalogUnavailable(data)) {
      state.majorFailed = true;
      $("#explore-status").textContent = catalogRecoveryMessage();
      return;
    }
    list.innerHTML = data.items.length
      ? data.items.map((major) => {
        const subjectCount = Object.values(major.subjects || {}).flat().length;
        return `<button type="button" class="item major" aria-pressed="false" data-json="${escapeHtml(JSON.stringify(major))}"><strong>${escapeHtml(major.name)}</strong><small>${escapeHtml(major.category || "계열 정보 없음")} · 관련 과목 ${subjectCount}개</small>${legacyCatalogNotice(major)}</button>`;
      }).join("")
      : '<div class="result-placeholder"><p>연결된 학과 정보가 아직 없습니다. 직업만 선택하여 저장할 수 있습니다.</p></div>';
    appendCatalogResultCount(list, data, "majors");
    list.querySelectorAll(".major").forEach((item) => {
      item.onclick = () => {
        if (requestId !== state.majorRequest || state.majorLoading || state.majorFailed) return;
        explorationIntent++;
        item.classList.toggle("selected");
        item.setAttribute("aria-pressed", String(item.classList.contains("selected")));
        state.selectedMajors = [...list.querySelectorAll(".major.selected")].map((selected) => JSON.parse(selected.dataset.json));
        state.selectedSubjects = [...new Set(state.selectedMajors.flatMap((major) => Object.values(major.subjects || {}).flat()))];
      };
    });
    $("#explore-status").textContent = "학과와 과목 목록을 확인했습니다. 원하는 항목을 고르거나 직업만 저장할 수 있습니다.";
  } catch (_) {
    // An old failure must not replace guidance for a newer selection.
    if (requestId !== state.majorRequest) return;
    state.majorFailed = true;
    list.replaceChildren();
    $("#explore-status").textContent = "선택한 직업의 학과 목록을 확인하지 못했습니다. 같은 직업을 다시 선택하여 재시도해 주세요. 선택 이유와 작성 중인 상담 질문은 그대로 두었습니다.";
  } finally {
    if (requestId === state.majorRequest) {
      state.majorLoading = false;
      list.removeAttribute("aria-busy");
    }
  }
}

$("#explore-save").onclick = async () => {
  if (!state.selectedJob) {
    $("#explore-status").textContent = "먼저 관심 직업을 선택해 주세요.";
    return;
  }
  if (state.majorLoading || state.majorFailed) {
    $("#explore-status").textContent = state.majorLoading
      ? "선택한 직업의 학과와 과목을 확인하고 있습니다. 확인이 끝난 뒤 저장해 주세요."
      : "학과 목록을 확인하지 못해 저장하지 않았습니다. 같은 직업을 다시 선택하여 재시도해 주세요.";
    return;
  }
  const payload = {
    jobs: [state.selectedJob.name],
    majors: state.selectedMajors.map((major) => major.name),
    subjects: state.selectedSubjects,
    reasons: [$("#explore-reason").value.trim()].filter(Boolean),
  };
  const savedIntent = { navigation: navigationIntent, exploration: explorationIntent,
    composer: composerIntent, draft: $("#chat-input").value };
  await api("/api/v1/careers/save", { method: "POST", body: JSON.stringify(payload) });
  updateCareerNote(payload);
  // The completed snapshot remains saved. Newer user intent cancels only the
  // follow-up navigation and counseling, not the already completed save.
  if (savedIntent.navigation !== navigationIntent || savedIntent.exploration !== explorationIntent ||
      savedIntent.composer !== composerIntent || savedIntent.draft !== $("#chat-input").value) {
    $("#explore-status").textContent = "요청한 탐색 내용은 저장했습니다. 이후 변경한 선택과 작성 중인 내용은 그대로 두고 자동 상담은 시작하지 않았습니다. 변경한 탐색 내용을 저장하려면 다시 저장을 선택해 주세요.";
    return;
  }
  tab("chat");
  sendChat("진로탐색에서 고른 직업, 학과, 과목을 바탕으로 다음 확인 행동을 정리해 주세요.");
};

function updateCareerNote(result) {
  const note = $("#career-note");
  if (!result.jobs?.length && !result.majors?.length) return;
  note.classList.remove("empty-note");
  note.innerHTML = `<div class="tag">${escapeHtml((result.jobs || [])[0] || "진로탐색")}</div>${(result.majors || []).slice(0, 3).map((major) => `<div class="tag">${escapeHtml(major)}</div>`).join("")}`;
}

async function refreshCareerNote() {
  try {
    const data = await api("/api/v1/surveys/results");
    const completed = Object.keys(data.results || {}).length;
    $("#survey-progress").style.width = `${Math.round((completed / 3) * 100)}%`;
    $("#survey-progress-text").textContent = completed
      ? `${completed}/3개 영역 완료 · 결과는 다음 상담에서 참고합니다.`
      : "흥미·강점·가치관 설문을 완료하면 여기에 핵심 특성이 정리됩니다.";
  } catch (_) { /* 서버 준비 전에는 기본 문구 유지 */ }
}

const profileFields = ["display-name", "school-level", "grade", "notes"];
const profileEdits = Object.fromEntries(profileFields.map(id => [id, 0]));
let profileLoadEpoch = 0;
let profileLoaded = false;
let profileSaving = false;
let profileRevision = null; // Page memory only. Never persist profile data or revision.
let profileBaseline = null;
let profileConflicts = new Set();
const profileValues = () => Object.fromEntries(profileFields.map(id => [id.replaceAll("-", "_"), $(`#${id}`).value]));
const profileStatus = text => { $("#profile-status").textContent = text; };
const validProfile = profile => profile && typeof profile === "object" && !Array.isArray(profile)
  && typeof profile.revision === "string" && /^[a-f0-9]{64}$/.test(profile.revision)
  && profileFields.every(id => typeof profile[id.replaceAll("-", "_")] === "string");
function renderProfileConflicts() {
  const list = $("#profile-conflict-values");
  list.replaceChildren();
  $("#profile-conflict-confirm").checked = false;
  const draft = profileValues();
  for (const id of [...profileConflicts]) {
    const key = id.replaceAll("-", "_");
    if (draft[key] === profileBaseline?.[key]) { profileConflicts.delete(id); continue; }
    const row = document.createElement("li");
    const label = $(`#${id}`).closest("label").querySelector("span").textContent;
    row.textContent = `${label} | 최근 저장: ${profileBaseline?.[key] ?? ""} | 현재 입력: ${draft[key]}`;
    row.style.whiteSpace = "pre-wrap";
    list.appendChild(row);
  }
  $("#profile-conflict-review").hidden = !profileConflicts.size || !profileLoaded;
}
profileFields.forEach(id => {
  for (const event of ["input", "change"]) $(`#${id}`).addEventListener(event, () => {
    profileEdits[id]++;
    renderProfileConflicts();
    profileStatus("저장하지 않은 변경사항이 있습니다. 현재 입력은 이 화면에만 있습니다.");
  });
});
async function loadProfile() {
  if (profileSaving) return;
  const epoch = ++profileLoadEpoch;
  const edits = {...profileEdits};
  const before = profileValues();
  profileLoaded = false;
  profileRevision = null;
  renderProfileConflicts();
  profileStatus("저장된 프로필을 확인하고 있습니다. 작성 중인 내용은 덮어쓰지 않습니다.");
  try {
    const profile = await api("/api/v1/profile");
    if (epoch !== profileLoadEpoch) return;
    if (!validProfile(profile)) throw new Error("invalid profile");
    let preserved = false;
    profileFields.forEach(id => {
      const key = id.replaceAll("-", "_");
      if (profileEdits[id] !== edits[id] || $(`#${id}`).value !== before[key] || profileEdits[id] > 0) {
        preserved = true;
        // Repeated reloads must not silently turn an unresolved conflict into consent.
        if ($(`#${id}`).value !== profile[key] && (!profileBaseline || profileBaseline[key] !== profile[key])) profileConflicts.add(id);
        return;
      }
      $(`#${id}`).value = profile[key];
    });
    profileBaseline = profile;
    profileRevision = profile.revision;
    profileLoaded = true;
    renderProfileConflicts();
    profileStatus(profileConflicts.size ? "최근 저장 내용과 현재 입력이 다릅니다. 작성 중인 입력은 보존했습니다. 아래 비교와 덮어쓰기 확인이 필요합니다. 아직 저장하지 않았습니다."
      : preserved ? "작성 중인 변경사항을 보존했습니다. 저장 버튼을 눌러야 반영됩니다." : "저장된 프로필을 불러왔습니다.");
  } catch (_) {
    if (epoch !== profileLoadEpoch) return;
    profileLoaded = false;
    profileRevision = null;
    profileStatus("저장된 프로필을 확인하지 못했습니다. 기존 기록을 덮어쓰지 않도록 저장을 막았습니다. 입력은 보존했습니다. 다시 확인해 주세요.");
  }
}
$("#profile-reload").onclick = () => { if (state.modeReady) return loadProfile(); };
$("#profile-form").onsubmit = async (event) => {
  event.preventDefault();
  if (profileSaving) return;
  if (!profileLoaded || !profileRevision) {
    profileStatus("기존 프로필을 먼저 확인해야 저장할 수 있습니다. ‘저장된 프로필 다시 확인’을 눌러 주세요. 입력은 그대로 유지합니다.");
    $("#profile-status").focus();
    return;
  }
  if (profileConflicts.size && !$("#profile-conflict-confirm").checked) {
    profileStatus("최근 저장 내용과 현재 입력을 비교하고, 덮어쓰기에 동의하거나 해당 입력을 최근 저장 값으로 수정해 주세요. 아직 저장하지 않았습니다.");
    $("#profile-conflict-confirm").focus();
    return;
  }
  ++profileLoadEpoch; // Ignore an older GET that completes after this save.
  const sent = profileValues();
  const edits = {...profileEdits};
  profileSaving = true;
  $("#profile-reload").disabled = true;
  profileStatus("현재 입력을 저장하고 있습니다. 이후 수정한 내용은 따로 저장해야 합니다.");
  try {
    const saved = await api("/api/v1/profile", {method: "PUT", body: JSON.stringify({...sent, expected_revision: profileRevision})});
    if (!validProfile(saved) || !Object.keys(sent).every(key => saved[key] === sent[key])) throw new Error("invalid profile save");
    profileBaseline = saved;
    profileRevision = saved.revision;
    profileConflicts.clear();
    const changed = JSON.stringify(profileValues()) !== JSON.stringify(sent);
    profileStatus(changed ? "앞서 보낸 내용은 저장됐지만 이후 수정한 내용은 아직 저장되지 않았습니다." : "현재 입력한 프로필을 저장했습니다.");
    profileFields.forEach(id => { if (profileEdits[id] === edits[id]) profileEdits[id] = 0; });
  } catch (error) {
    profileLoaded = false;
    profileRevision = null;
    profileStatus(error.status === 409
      ? "다른 창에서 프로필이 변경되어 저장하지 않았습니다. 입력은 모두 보존했습니다. ‘저장된 프로필 다시 확인’ 후 차이를 검토해 주세요."
      : "저장 완료를 확인하지 못했습니다. 입력은 그대로 유지했습니다. 서버에 저장됐을 수 있으므로 ‘저장된 프로필 다시 확인’ 후 다시 시도하세요.");
    $("#profile-status").focus();
  } finally {
    profileSaving = false;
    $("#profile-reload").disabled = false;
    renderProfileConflicts();
  }
};

function updateReportLabel() {
  $("#report-create").textContent = $("#encrypt").checked
    ? "암호화 PDF 만들기 →" : "PDF 만들기 (암호화 안 됨) →";
}
$("#encrypt").addEventListener("change", updateReportLabel);
updateReportLabel();

$("#report-create").onclick = async () => {
  const data = await api("/api/v1/reports/teacher", {
    method: "POST",
    body: JSON.stringify({ student_name: $("#display-name").value, encrypted: $("#encrypt").checked }),
  });
  $("#report-result").innerHTML = `<p><a href="${escapeHtml(data.download_url)}">PDF 내려받기</a></p>${data.password ? `<p><strong>비밀번호: ${escapeHtml(data.password)}</strong><br>${escapeHtml(data.password_notice)}</p>` : ""}`;
};

$("#delete-all").onclick = async () => {
  if (!confirm("상담·프로필·설문·탐색·오답·생기부 채점 기록을 삭제할까요? 복구할 수 없습니다. 별도 질문 개선 기록, 학교 채점 파일, 이미 만든 PDF는 삭제하지 않습니다.")) return;
  await api("/api/v1/data", { method: "DELETE" });
  location.reload();
};

// ── 자료 갱신 — **묻고 나서 받는다** ────────────────────────────────
// ⚠️ 수업 중에 몇 MB 를 말없이 받으면 곤란하다. 시작할 때 목록(수십 KB)만 확인하고,
//    받을 것이 있으면 **띠를 띄워 물어본다.** 학생이 눌러야 받는다.
let packStateBusy = false;
let packReview = null;
function packReviewPanel() {
  let box = document.querySelector("#pack-review");
  if (box) return box;
  box = document.createElement("section");
  box.id = "pack-review";
  box.className = "update-bar pack-review";
  box.setAttribute("aria-label", "자료팩 상태 안내");
  const text = document.createElement("div");
  text.className = "pack-review-text";
  text.setAttribute("role", "status");
  text.setAttribute("aria-live", "polite");
  const button = document.createElement("button");
  button.textContent = "상태만 다시 확인";
  button.onclick = () => checkPackState(true);
  box.append(text, button);
  document.body.prepend(box);
  return box;
}
async function checkPackState(showClear = false) {
  if (packStateBusy) return null;
  packStateBusy = true;
  const existing = document.querySelector("#pack-review button");
  if (existing) existing.disabled = true;
  try {
    const report = await api("/api/v1/packs/status");
    if (!report || !report.update_review || Array.isArray(report.update_review)
        || typeof report.update_review !== "object") throw new Error("Invalid pack status");
    packReview = report.update_review;
    const entries = Object.entries(packReview);
    if (!entries.length && !showClear && !document.querySelector("#pack-review")) return packReview;
    const box = packReviewPanel();
    const content = box.querySelector(".pack-review-text");
    content.replaceChildren();
    const summary = document.createElement("p");
    summary.textContent = entries.length
      ? "자료팩 갱신을 보류했습니다. 남아 있는 작업 상태를 먼저 확인해야 합니다."
      : "현재 자료팩의 갱신 보류 흔적은 없습니다. 자료 내용이나 보안 검증이 완료됐다는 뜻은 아닙니다.";
    content.append(summary);
    const labels = {
      busy_or_interrupted: "다른 작업이 진행 중이거나 중단된 흔적이 있습니다. 지금 상태만으로 구분할 수 없습니다.",
      staging_present: "완료되지 않은 새 자료가 남아 있습니다.",
      backup_present: "이전 자료의 백업이 남아 있습니다.",
      unmarked_target: "설치 완료 표시가 없는 자료가 있습니다.",
      invalid_pack_id: "자료 식별자를 확인할 수 없습니다."
    };
    const list = document.createElement("ul");
    for (const [id, status] of entries) {
      const item = document.createElement("li");
      const reasons = Array.isArray(status?.reasons) ? status.reasons : [];
      item.textContent = `${id}: ${reasons.map(x => labels[x] || "확인이 필요한 상태입니다.").join(" ")} `
        + (status?.usable === true
          ? "기존 자료의 완료 표시는 남아 있습니다. 최신성·정확성을 보증하지 않습니다."
          : "기존 자료의 완료 표시를 확인하지 못했습니다. 이 자료를 사용할 수 있다고 가정하지 마세요.");
      list.append(item);
    }
    content.append(list);
    if (entries.length) {
      const advice = document.createElement("p");
      advice.textContent = "다른 창에서 자료를 받는 중이라면 끝날 때까지 기다린 뒤 상태만 다시 확인하세요. 계속 남아 있으면 앱 담당자에게 이 안내를 보여 주세요. 폴더를 직접 지우거나 옮기지 마세요. 이 화면은 파일을 삭제·복원하거나 다운로드하지 않습니다.";
      content.append(advice);
    }
    return packReview;
  } catch (_) {
    packReview = null;
    packReviewPanel().querySelector(".pack-review-text").textContent = "자료팩 상태를 확인하지 못해 갱신을 보류합니다. 파일을 바꾸지 않았습니다. 상태만 다시 확인해 주세요.";
    return null;
  } finally {
    packStateBusy = false;
    const button = document.querySelector("#pack-review button");
    if (button) button.disabled = false;
  }
}

async function checkPackUpdates() {
  const review = await checkPackState();
  if (review === null) return;
  let report;
  try {
    report = await api("/api/v1/packs/updates");
  } catch (_) {
    return;                        // 인터넷이 없을 수 있다. 조용히 넘어간다.
  }
  if (!report.ready) return;
  const items = [...(report.updates || []), ...(report.added || [])].filter(x => !Object.hasOwn(review, x.id));
  if (!items.length) return;
  const mb = (report.bytes || 0) / 1024 / 1024;
  const size = mb >= 1 ? `${mb.toFixed(1)}MB` : `${Math.round((report.bytes || 0) / 1024)}KB`;
  const names = items.slice(0, 3).map((x) => x.title).join(" · ");
  const more = items.length > 3 ? ` 외 ${items.length - 3}개` : "";

  const bar = document.createElement("div");
  bar.className = "update-bar";
  bar.innerHTML = `<span>새 학습 자료가 있습니다 — ${escapeHtml(names)}${escapeHtml(more)}
    <b>(${size})</b></span>`;
  const yes = document.createElement("button");
  yes.textContent = "지금 받기";
  const no = document.createElement("button");
  no.textContent = "나중에";
  no.className = "ghost";
  no.onclick = () => bar.remove();
  yes.onclick = async () => {
    yes.disabled = no.disabled = true;
    yes.textContent = "받는 중…";
    try {
      const latest = await checkPackState();
      if (latest === null || items.some(x => Object.hasOwn(latest, x.id))) {
        bar.querySelector("span").textContent = "자료팩 상태 확인이 필요해 받기를 보류했습니다.";
        return;
      }
      const got = await api("/api/v1/packs/update", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: items.map((x) => x.id) }),
      });
      bar.querySelector("span").textContent = got.failed && got.failed.length
        ? `${got.done.length}개를 받았고 ${got.failed.length}개는 받지 못했습니다.`
        : `${got.done.length}개를 받았습니다.`;
    } catch (_) {
      bar.querySelector("span").textContent = "자료 받기 완료를 확인하지 못했습니다. 아래 자료팩 상태 안내를 확인해 주세요.";
    } finally {
      await checkPackState();
      yes.remove();
      no.textContent = "닫기";
      no.disabled = false;
    }
  };
  bar.append(yes, no);
  document.body.prepend(bar);
}

async function checkPackPreference() {
  if (document.querySelector(".pack-preference-bar")) return;
  let preference;
  try { preference = await api("/api/v1/packs/preferences"); }
  catch (_) { return; }
  if (preference?.configured) return;
  const bar = document.createElement("div");
  bar.className = "update-bar pack-preference-bar";
  const explanation = document.createElement("span");
  explanation.textContent = "상담 질문에 필요한 공개 자료팩을 이 PC에 자동으로 준비할까요? 질문 내용은 자료 서버로 보내지 않고 자료 ID만 요청하며, 받은 자료는 이후 오프라인으로 사용합니다.";
  const enable = document.createElement("button");
  enable.type = "button";
  enable.textContent = "자동 준비 사용";
  const manual = document.createElement("button");
  manual.type = "button";
  manual.className = "ghost";
  manual.textContent = "직접 관리";
  const choose = async (enabled) => {
    enable.disabled = manual.disabled = true;
    try {
      await api("/api/v1/packs/preferences", {
        method: "PUT", body: JSON.stringify({automatic_question_packs: enabled}),
      });
      bar.remove();
      notice(enabled
        ? "필요한 공개 자료팩을 질문에 맞춰 자동 준비합니다. 질문 내용은 자료 서버로 보내지 않습니다."
        : "자료팩을 자동으로 받지 않습니다. 자료 갱신 안내에서 직접 준비할 수 있습니다.");
    } catch (_) {
      explanation.textContent = "자료팩 준비 설정을 저장하지 못했습니다. 현재는 자동 다운로드하지 않습니다.";
      enable.disabled = manual.disabled = false;
    }
  };
  enable.onclick = () => choose(true);
  manual.onclick = () => choose(false);
  bar.append(explanation, enable, manual);
  document.body.prepend(bar);
}

function browserToolResult(tool, summary, structured, sourceVersion) {
  return {
    tool, schema_version: "web-tool-v1", completed_at: new Date().toISOString(), summary,
    structured, quality: { method: "student_selected_deterministic", llm_calls: 0 },
    source_version: sourceVersion,
  };
}

async function consultWithTool(result, prompt) {
  if (!state.modeReady || state.sending) return false;
  tab("chat");
  return sendChat(prompt, result);
}

const GRADE_ANCHORS = {
  9: [[1, 2], [2, 7], [3, 17], [4, 31], [5, 50], [6, 68], [7, 83], [8, 92], [9, 98]],
  5: [[1, 5], [2, 22], [3, 50], [4, 78], [5, 95]],
};
function interpolateAnchor(anchors, value, fromGrade = true) {
  const x = fromGrade ? 0 : 1, y = fromGrade ? 1 : 0;
  if (value <= anchors[0][x]) return anchors[0][y];
  if (value >= anchors[anchors.length - 1][x]) return anchors[anchors.length - 1][y];
  for (let index = 0; index < anchors.length - 1; index += 1) {
    const a = anchors[index], b = anchors[index + 1];
    if (a[x] <= value && value <= b[x]) return a[y] + (value - a[x]) * (b[y] - a[y]) / (b[x] - a[x]);
  }
  return anchors[anchors.length - 1][y];
}

function initGradeExplorer() {
  const form = $("#grade-form");
  if (!form) return;
  let latest = null;
  const scale = $("#grade-from"), input = $("#grade-value"), result = $("#grade-result"), use = $("#grade-to-chat");
  scale.onchange = () => { input.max = scale.value; input.value = scale.value === "9" ? "2.5" : "2.0"; result.hidden = true; use.hidden = true; latest = null; };
  form.onsubmit = (event) => {
    event.preventDefault();
    const from = Number(scale.value), to = from === 9 ? 5 : 9, value = Number(input.value);
    if (!Number.isFinite(value) || value < 1 || value > from) { notice(`${from}등급제 값은 1.0~${from}.0 사이로 입력해 주세요.`); return; }
    const percentile = interpolateAnchor(GRADE_ANCHORS[from], value, true);
    const converted = interpolateAnchor(GRADE_ANCHORS[to], percentile, false);
    latest = { from_scale: from, input_grade: Number(value.toFixed(2)), to_scale: to,
      reference_grade: Number(converted.toFixed(2)), cumulative_position: Number(percentile.toFixed(1)),
      notice: "누적 비율 기반 탐색 참고값이며 대학별 공식 환산점수가 아닙니다." };
    result.innerHTML = `<h2>${from}등급제 ${value.toFixed(1)}등급</h2><p class="grade-big">${to}등급제 약 ${converted.toFixed(1)}등급 위치</p><p>누적 위치 약 상위 ${percentile.toFixed(1)}% 부근을 기준으로 비교했습니다.</p><p class="muted">${escapeHtml(latest.notice)}</p>`;
    result.hidden = false; use.hidden = false;
  };
  use.onclick = () => latest && consultWithTool(browserToolResult("grade_comparison",
    `${latest.from_scale}등급제 ${latest.input_grade}등급의 위치를 ${latest.to_scale}등급제에서 참고 비교했습니다.`, latest, "cumulative-anchor-2026-v1"),
    "방금 확인한 등급 위치 비교의 한계와, 실제 진학 자료에서 다음에 확인할 항목을 설명해 주세요.");
}

function initInterviewPractice() {
  const form = $("#interview-setup"), stage = $("#interview-stage"), result = $("#interview-result");
  if (!form || !stage || !result) return;
  const questionText = $("#interview-question"), progress = $("#interview-progress"), timer = $("#interview-timer");
  const toggle = $("#interview-timer-toggle"), reset = $("#interview-timer-reset"), note = $("#interview-note");
  let questions = [], reports = [], index = 0, duration = 90, remaining = 90, interval = null, running = false;
  const stopTimer = () => { if (interval) clearInterval(interval); interval = null; running = false; toggle.textContent = "타이머 시작"; };
  const renderTimer = () => {
    const minutes = String(Math.floor(remaining / 60)).padStart(2, "0"), seconds = String(remaining % 60).padStart(2, "0");
    timer.textContent = `${minutes}:${seconds}`;
    timer.classList.toggle("ending", remaining <= 10);
  };
  const resetCurrent = () => {
    stopTimer(); remaining = duration; renderTimer(); note.value = "";
    stage.querySelectorAll('.interview-checks input[type="checkbox"]').forEach((input) => { input.checked = false; });
  };
  const showQuestion = () => {
    progress.textContent = `${index + 1} / ${questions.length}번째 질문`;
    questionText.textContent = questions[index];
    $("#interview-next").textContent = index === questions.length - 1 ? "점검 저장 후 결과 보기" : "점검 저장 후 다음 질문";
    resetCurrent(); stage.hidden = false; result.hidden = true;
  };
  const saveCurrent = () => {
    const checks = [...stage.querySelectorAll('.interview-checks input[type="checkbox"]:checked')].map((input) => input.value);
    reports.push({ elapsed_seconds: Math.max(0, duration - remaining), checks });
  };
  const finish = () => {
    stopTimer(); stage.hidden = true;
    const labels = ["질문에 바로 답함", "구체적 경험 제시", "자신의 행동과 근거 제시", "배운 점과 다음 행동 제시"];
    const checkCounts = Object.fromEntries(labels.map((label) => [label, reports.filter((report) => report.checks.includes(label)).length]));
    const completed = reports.length, improve = labels.filter((label) => (checkCounts[label] || 0) < Math.ceil(completed / 2));
    const average = completed ? Math.round(reports.reduce((sum, report) => sum + report.elapsed_seconds, 0) / completed) : 0;
    const structured = { question_count: questions.length, completed_questions: completed, answer_limit_seconds: duration,
      average_practice_seconds: average, self_check_counts: checkCounts, next_checks: improve,
      notice: "질문·메모·답변 원문을 포함하지 않은 학생 자기점검 요약입니다. 자동 면접 평가가 아닙니다." };
    result.innerHTML = `<h2>면접 연습을 마쳤어요</h2><p><strong>${completed}개 질문</strong>을 연습했고, 답변에 사용한 시간은 평균 약 <strong>${average}초</strong>였습니다.</p><h3>다음 연습에서 더 확인할 점</h3><p>${escapeHtml(improve.join(" · ") || "네 가지 점검 항목을 고르게 확인했습니다.")}</p><p class="muted">${escapeHtml(structured.notice)}</p><button type="button" class="primary-button" id="interview-to-chat">연습 요약을 상담에 반영하기</button>`;
    result.hidden = false;
    $("#interview-to-chat").onclick = () => consultWithTool(browserToolResult("interview_self_practice",
      `면접 질문 ${completed}개를 타이머로 연습하고 스스로 답변 구성을 점검했습니다.`, structured, "interview-self-practice-v1"),
      "방금 면접 연습 자기점검 요약을 자동 평가처럼 단정하지 말고, 다음 연습에서 시도할 구체적인 한 가지 행동을 제안해 주세요.");
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    questions = $("#interview-questions").value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean).slice(0, 10).map((value) => value.slice(0, 200));
    if (!questions.length) { notice("연습할 질문을 한 줄 이상 입력해 주세요."); return; }
    duration = Number($("#interview-duration").value) || 90; reports = []; index = 0; showQuestion();
  };
  toggle.onclick = () => {
    if (running) { stopTimer(); toggle.textContent = "계속하기"; return; }
    if (remaining <= 0) remaining = duration;
    running = true; toggle.textContent = "잠시 멈추기";
    interval = setInterval(() => { remaining = Math.max(0, remaining - 1); renderTimer(); if (!remaining) stopTimer(); }, 1000);
  };
  reset.onclick = resetCurrent;
  $("#interview-next").onclick = () => { saveCurrent(); if (index >= questions.length - 1) finish(); else { index += 1; showQuestion(); } };
  $("#interview-finish").onclick = () => { saveCurrent(); finish(); };
  renderTimer();
}

let essaySchedulePromise = null;
function loadEssaySchedule() {
  if (!essaySchedulePromise) {
    essaySchedulePromise = fetch("/essay-schedule-2027.json", {cache: "force-cache"})
      .then((response) => { if (!response.ok) throw new Error("essay schedule unavailable"); return response.json(); })
      .then((payload) => payload?.meta?.source_version === "teacher-authored-2027-essay-schedule-v1" && Array.isArray(payload.rows)
        ? payload : Promise.reject(new Error("invalid essay schedule")))
      .catch(() => null);
  }
  return essaySchedulePromise;
}
function essayScheduleDate(value) {
  const match = /^(10|11|12)\/(\d{1,2})$/.exec(String(value || ""));
  return match ? `2027-${match[1]}-${match[2].padStart(2, "0")}` : "";
}
function compactEssaySchedule(row) {
  return {
    university: row.name, category: row.cat, exam_date: essayScheduleDate(row.date),
    source_date: row.date, time: row.time, before_or_after_csAT: row.when,
    minimum_requirement: row.minTxt, korean_history: row.hist,
    recruitment_count: row.recruit, selection_ratio: row.ratio,
    scope: row.scopeTxt, official_verification_required: true,
  };
}
function initEssayScheduleExplorer() {
  const form = $("#essay-schedule-form"), results = $("#essay-schedule-results"), status = $("#essay-schedule-status");
  const selection = $("#essay-schedule-selection"), selectedHost = $("#essay-schedule-selected");
  const conflictsHost = $("#essay-schedule-conflicts"), consult = $("#essay-schedule-to-chat");
  if (!form || !results || !status || !selection || !selectedHost || !conflictsHost || !consult) return;
  let payload = null, selected = [];
  const keyOf = (row) => `${row.cat}|${row.name}`;
  const renderSelection = () => {
    selection.hidden = !selected.length;
    selectedHost.replaceChildren();
    for (const row of selected) {
      const card = document.createElement("div"); card.className = "essay-selected-card";
      const text = document.createElement("span");
      text.textContent = `${row.name} · ${row.cat} · ${essayScheduleDate(row.date)} · ${row.time}`;
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "제외";
      remove.onclick = () => { selected = selected.filter((item) => keyOf(item) !== keyOf(row)); renderSelection(); renderResults(); };
      card.append(text, remove); selectedHost.append(card);
    }
    const byDate = new Map();
    for (const row of selected) {
      const entries = byDate.get(row.date) || []; entries.push(`${row.name}(${row.cat})`); byDate.set(row.date, entries);
    }
    const conflicts = [...byDate].filter(([, entries]) => entries.length > 1)
      .map(([day, entries]) => `${essayScheduleDate(day)}: ${entries.join(" · ")}`);
    conflictsHost.innerHTML = `<strong>같은 날짜의 잠재 충돌</strong><p>${escapeHtml(conflicts.join(" / ") || "선택한 참고표에서는 같은 날짜가 없습니다.")}</p><small>대학별 실제 고사 시각과 모집단위 배정은 공식 모집요강에서 다시 확인하세요.</small>`;
  };
  const renderResults = () => {
    if (!payload) return;
    const query = admissionChangeText($("#essay-schedule-query").value);
    const category = $("#essay-schedule-category").value, when = $("#essay-schedule-when").value;
    const found = payload.rows.filter((row) => (!query || admissionChangeText(row.name).includes(query))
      && (!category || row.cat === category) && (!when || row.when === when)).slice(0, 50);
    results.replaceChildren();
    for (const row of found) {
      const button = document.createElement("button"); button.type = "button"; button.className = "browser-result-card essay-result-card";
      const isSelected = selected.some((item) => keyOf(item) === keyOf(row));
      button.setAttribute("aria-pressed", String(isSelected)); button.disabled = !isSelected && selected.length >= 3;
      button.innerHTML = `<strong>${escapeHtml(row.name)} · ${escapeHtml(row.cat)}</strong><span>${escapeHtml(essayScheduleDate(row.date))} · ${escapeHtml(row.time)}</span><small>${escapeHtml(row.minTxt)} · ${escapeHtml(row.ratio)} · ${escapeHtml(row.scopeTxt)}</small><b>${isSelected ? "선택됨" : "비교에 추가"}</b>`;
      button.onclick = () => {
        if (isSelected) selected = selected.filter((item) => keyOf(item) !== keyOf(row));
        else if (selected.length < 3) selected.push(row);
        else { notice("비교할 논술 일정은 최대 3개까지 선택할 수 있습니다."); return; }
        renderSelection(); renderResults();
      };
      results.append(button);
    }
    status.textContent = `${found.length}건을 표시했습니다.${found.length === 50 ? " 대학명을 더 구체적으로 입력하세요." : ""} 모든 값은 공식 모집요강 재확인이 필요합니다.`;
  };
  form.onsubmit = async (event) => {
    event.preventDefault(); status.textContent = "2027 논술 참고표를 불러오고 있습니다…";
    payload = payload || await loadEssaySchedule();
    if (!payload) { status.textContent = "논술 참고표를 불러오지 못했습니다."; return; }
    renderResults();
  };
  consult.onclick = () => {
    if (!payload || !selected.length) return;
    const compact = selected.map(compactEssaySchedule);
    const sameDates = [...new Set(compact.map((row) => row.exam_date).filter((day, index, days) => days.indexOf(day) !== index))];
    consultWithTool(browserToolResult("essay_schedule_lookup",
      `2027 논술 교사 제작 참고표에서 ${compact.length}개 일정을 비교했습니다.`, {
        academic_year: 2027, selected: compact, same_date_conflicts: sameDates,
        official_source_urls_available: false, official_verification_required: true,
        prediction_allowed: false,
      }, payload.meta.source_version),
      "선택한 논술 일정을 교사 제작 참고표의 미확인 정보로 구분해 설명하고, 같은 날짜의 잠재 충돌과 대학 공식 모집요강에서 확인할 항목을 정리해 주세요.");
  };
  loadEssaySchedule();
}

function initApplicationPlanner() {
  const form = $("#application-form"), rowsHost = $("#application-rows"), add = $("#application-add"), result = $("#application-result");
  if (!form || !rowsHost || !add || !result) return;
  let rowSequence = 0;
  const addRow = () => {
    if (rowsHost.children.length >= 6) { notice("지원처는 최대 6개까지 비교할 수 있습니다."); return; }
    rowSequence += 1;
    const row = document.createElement("fieldset"); row.className = "application-row"; row.dataset.row = String(rowSequence);
    row.innerHTML = `<legend>지원 후보 ${rowsHost.children.length + 1}</legend><label>대학<input data-field="university" maxlength="60" placeholder="대학명" required></label><label>학과·모집단위<input data-field="major" maxlength="80" placeholder="학과 또는 모집단위"></label><label>전형<input data-field="track" maxlength="80" placeholder="교과·종합·논술 등"></label><label>고사·면접 날짜<input data-field="date" type="date"></label><label>시작 시간<input data-field="time" type="time"></label><label class="wide">공식 요강에서 확인할 조건<input data-field="conditions" maxlength="240" placeholder="수능최저, 반영비율, 면접, 제출서류 등"></label><button type="button" class="application-remove">이 후보 삭제</button>`;
    row.querySelector(".application-remove").onclick = () => { row.remove(); [...rowsHost.children].forEach((item, index) => { item.querySelector("legend").textContent = `지원 후보 ${index + 1}`; }); };
    rowsHost.append(row);
  };
  const readRows = () => [...rowsHost.querySelectorAll(".application-row")].map((row) => Object.fromEntries(
    [...row.querySelectorAll("[data-field]")].map((input) => [input.dataset.field, input.value.trim()])
  )).filter((item) => item.university);
  add.onclick = addRow;
  form.onsubmit = (event) => {
    event.preventDefault();
    const applications = readRows();
    if (!applications.length) { notice("비교할 지원처를 한 곳 이상 적어 주세요."); return; }
    const conflicts = [];
    for (let left = 0; left < applications.length; left += 1) for (let right = left + 1; right < applications.length; right += 1) {
      const a = applications[left], b = applications[right];
      if (a.date && a.date === b.date && a.time && a.time === b.time) conflicts.push(`${a.university}와 ${b.university}: ${a.date} ${a.time}`);
    }
    const missing = applications.flatMap((item) => [!item.date ? `${item.university} 고사일` : "", !item.conditions ? `${item.university} 전형 조건` : ""].filter(Boolean));
    const structured = { applications, exact_time_conflicts: conflicts, official_checks_missing: missing,
      notice: "학생이 입력한 계획을 비교한 결과이며 일정·지원자격·합격 가능성을 인증하지 않습니다." };
    const cards = applications.map((item) => `<li><strong>${escapeHtml(item.university)}${item.major ? ` · ${escapeHtml(item.major)}` : ""}</strong><span>${escapeHtml(item.track || "전형 미입력")} · ${escapeHtml(item.date || "날짜 미입력")} ${escapeHtml(item.time || "")}</span><small>${escapeHtml(item.conditions || "공식 요강 확인 항목 미입력")}</small></li>`).join("");
    result.innerHTML = `<h2>지원 후보 ${applications.length}곳 비교</h2><ul class="application-summary">${cards}</ul><h3>같은 시각으로 입력된 일정</h3><p>${escapeHtml(conflicts.join(" · ") || "현재 입력에서 같은 날짜·시각 충돌은 발견되지 않았습니다.")}</p><h3>공식 모집요강에서 더 확인할 항목</h3><p>${escapeHtml(missing.join(" · ") || "각 후보에 날짜와 전형 확인 항목이 입력되었습니다. 입력 내용이 맞는지는 공식 원문에서 다시 확인하세요.")}</p><p class="muted">${escapeHtml(structured.notice)}</p><button type="button" class="primary-button" id="application-to-chat">이 계획을 상담에 반영하기</button>`;
    result.hidden = false;
    $("#application-to-chat").onclick = () => consultWithTool(browserToolResult("application_planner",
      `지원 후보 ${applications.length}곳의 일정과 확인 조건을 학생이 직접 비교했습니다.`, structured, "application-planner-v1"),
      "방금 작성한 지원 계획을 합격 가능성 판단으로 바꾸지 말고, 일정 충돌과 공식 모집요강에서 확인할 다음 행동을 정리해 주세요.");
  };
  addRow(); addRow();
}

function initInquiryPlanner() {
  const form = $("#inquiry-form"), result = $("#inquiry-result");
  if (!form || !result) return;
  form.onsubmit = (event) => {
    event.preventDefault();
    const structured = {
      subject: $("#inquiry-subject").value.trim(), concept: $("#inquiry-concept").value.trim(),
      inquiry_question: $("#inquiry-question").value.trim(), method: $("#inquiry-method").value,
      evidence: $("#inquiry-evidence").value.trim(), output: $("#inquiry-output").value.trim(),
      limits: $("#inquiry-limit").value.trim(),
      notice: "학생이 직접 작성한 탐구 계획이며 수행 사실이나 생기부 기록을 대신하지 않습니다.",
    };
    const steps = [["교과와 개념", `${structured.subject} · ${structured.concept}`], ["탐구 질문", structured.inquiry_question],
      ["방법과 자료", `${structured.method} · ${structured.evidence}`], ["결과 표현", structured.output],
      ["안전·윤리·한계", structured.limits || "표본, 자료 연도, 개인정보, 실험 안전 중 해당 항목을 수행 전에 확인하세요."]];
    result.innerHTML = `<h2>나의 탐구 계획</h2><ol class="inquiry-steps">${steps.map(([title, value]) => `<li><strong>${escapeHtml(title)}</strong><p>${escapeHtml(value)}</p></li>`).join("")}</ol><p class="muted">${escapeHtml(structured.notice)}</p><button type="button" class="primary-button" id="inquiry-to-chat">이 계획을 상담에 반영하기</button>`;
    result.hidden = false;
    $("#inquiry-to-chat").onclick = () => consultWithTool(browserToolResult("inquiry_planner",
      `${structured.subject}의 ${structured.concept}에서 출발한 탐구 계획을 학생이 직접 작성했습니다.`, structured, "inquiry-planner-v1"),
      "방금 작성한 탐구 계획을 실제 수행 가능한 수준으로 점검하고, 첫 번째로 할 일을 하나 제안해 주세요. 수행하지 않은 활동을 한 것처럼 쓰지 마세요.");
  };
}

function admissionRowTable(rows) {
  const shown = rows.slice(0, 30);
  if (!shown.length) return '<p class="muted">선택한 조건의 정형 입결 자료가 없습니다.</p>';
  return `<div class="table-scroll"><table class="record-table"><thead><tr><th>연도</th><th>학과</th><th>전형</th><th>구분</th><th>70%컷</th><th>경쟁률</th></tr></thead><tbody>${shown.map((row) => `<tr><td>${escapeHtml(row.year || "-")}</td><td>${escapeHtml(row.dept || "-")}</td><td>${escapeHtml(row.name || "-")}</td><td>${escapeHtml(row.category || row.type || "-")}</td><td>${row.gpa_70pct == null ? "-" : escapeHtml(row.gpa_70pct)}</td><td>${row.competition_rate == null ? "-" : escapeHtml(row.competition_rate)}</td></tr>`).join("")}</tbody></table></div>`;
}

let admissionChangesPromise = null;
function loadAdmissionChanges() {
  if (!admissionChangesPromise) {
    admissionChangesPromise = fetch("/admission-changes-2027.json", {cache: "force-cache"})
      .then((response) => { if (!response.ok) throw new Error("change pack unavailable"); return response.json(); })
      .then((payload) => payload?.meta?.source_version && Array.isArray(payload.universities) ? payload : Promise.reject(new Error("invalid change pack")))
      .catch(() => null);
  }
  return admissionChangesPromise;
}
function admissionChangeText(value) {
  return String(value || "").normalize("NFKC").toLocaleLowerCase("ko").replace(/[^0-9a-z가-힣]/g, "");
}
function admissionUniversityVariants(name) {
  const exact = admissionChangeText(name), compact = admissionChangeText(name.replace(/대학교/g, "대"));
  const variants = new Set([exact, compact]);
  if (!name.includes("(")) variants.add(admissionChangeText(name.replace(/대학교/g, "")));
  return [...variants].filter((value) => value.length >= 2);
}
function findAdmissionChangeUniversity(payload, question) {
  const haystack = admissionChangeText(question);
  const matches = payload.universities.map((row) => ({row, score: Math.max(0, ...admissionUniversityVariants(row.university)
    .filter((variant) => haystack.includes(variant)).map((variant) => variant.length))}))
    .filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score);
  if (!matches.length || (matches[1] && matches[1].score === matches[0].score)) return null;
  return matches[0].row;
}
function compactAdmissionChange(row, meta, limit = 2, question = "") {
  const requested = ["모집군", "학과", "모집단위", "모집인원", "지원자격", "전형방법", "신설", "폐지"]
    .filter((cue) => question.includes(cue));
  const ranked = requested.length ? [...row.changes].sort((a, b) =>
    Number(requested.some((cue) => admissionChangeText([b.section, b.label, b.category].join(" ")).includes(admissionChangeText(cue)))) -
    Number(requested.some((cue) => admissionChangeText([a.section, a.label, a.category].join(" ")).includes(admissionChangeText(cue))))) : row.changes;
  return {
    university: row.university, region: row.region, academic_year: row.yearAfter,
    comparison_year: row.yearBefore, total_changes: row.changes.length,
    changes: ranked.slice(0, limit).map(({section, label, before, after, detail, category, page}) =>
      ({section, label, before, after, detail, category, page})),
    official_verification_required: true, notice: meta.notice,
  };
}
async function automaticAdmissionChangeTool(question) {
  if (!/2027(?:학년도)?/.test(question) || !/정시/.test(question) ||
      !/(?:변경|달라|바뀌|전년|신설|폐지|모집군|모집인원)/.test(question)) return null;
  const payload = await loadAdmissionChanges();
  if (!payload) return null;
  const row = findAdmissionChangeUniversity(payload, question);
  if (!row || !row.changes.length) return null;
  return browserToolResult("admission_change_lookup", `${row.university}의 2026→2027 정시 변경사항 ${row.changes.length}건 중 일부를 확인했습니다.`,
    compactAdmissionChange(row, payload.meta, 2, question), payload.meta.source_version);
}
function admissionChangeTable(changes) {
  if (!changes.length) return '<p class="muted">비교 자료에 변경 항목이 없습니다.</p>';
  return `<div class="table-scroll"><table class="record-table"><thead><tr><th>분야</th><th>항목</th><th>2026</th><th>2027</th><th>쪽</th></tr></thead><tbody>${changes.map((change) =>
    `<tr><td>${escapeHtml(change.category || change.section || "-")}</td><td>${escapeHtml(change.label || "-")}</td><td>${escapeHtml(change.before || "-")}</td><td>${escapeHtml(change.after || "-")}${change.detail ? `<br><span class="muted">${escapeHtml(change.detail)}</span>` : ""}</td><td>${escapeHtml(Array.isArray(change.page) ? change.page.join(", ") : change.page || "-")}</td></tr>`).join("")}</tbody></table></div>`;
}
function initAdmissionChangeExplorer() {
  const form = $("#admission-change-form");
  if (!form) return;
  const status = $("#admission-change-status"), results = $("#admission-change-results"), detail = $("#admission-change-detail");
  let selected = null, meta = null;
  const show = (row) => {
    selected = row; detail.hidden = false;
    $("#admission-change-detail-title").textContent = `${row.university} · 2026→2027 정시`;
    $("#admission-change-detail-body").innerHTML = admissionChangeTable(row.changes) + `<p class="muted">${escapeHtml(meta.notice)}</p>`;
    status.textContent = `${row.changes.length}개 변경 항목을 표시했습니다.`;
  };
  form.onsubmit = async (event) => {
    event.preventDefault(); selected = null; detail.hidden = true; results.replaceChildren();
    const query = $("#admission-change-query").value.trim();
    if (query.length < 2) { status.textContent = "검색어를 두 글자 이상 입력해 주세요."; return; }
    status.textContent = "2027 정시 변경 자료를 찾고 있습니다…";
    const payload = await loadAdmissionChanges();
    if (!payload) { status.textContent = "변경 자료를 불러오지 못했습니다."; return; }
    meta = payload.meta;
    const terms = query.split(/\s+/).map(admissionChangeText).filter(Boolean);
    const found = payload.universities.filter((row) => {
      const text = admissionChangeText([row.university, row.region, ...row.changes.flatMap((change) =>
        [change.section, change.label, change.before, change.after, change.detail, change.category])].join(" "));
      return terms.every((term) => text.includes(term));
    }).slice(0, 50);
    for (const row of found) {
      const button = document.createElement("button"); button.type = "button"; button.className = "browser-result-card";
      button.innerHTML = `<strong>${escapeHtml(row.university)}</strong><span>${escapeHtml(row.region)} · 변경 ${row.changes.length}건</span>`;
      button.onclick = () => show(row); results.append(button);
    }
    status.textContent = `${found.length}개 대학을 찾았습니다.${found.length === 50 ? " 검색어를 더 구체적으로 입력하세요." : ""}`;
  };
  $("#admission-change-to-chat").onclick = () => {
    if (!selected || !meta) return;
    consultWithTool(browserToolResult("admission_change_lookup", `${selected.university}의 2026→2027 정시 변경사항 ${selected.changes.length}건을 확인했습니다.`,
      compactAdmissionChange(selected, meta), meta.source_version),
      "확인한 2027 정시 변경사항을 먼저 설명하고, 교사 제작 비교 자료와 대학 공식 모집요강 확인 항목을 구분해 주세요.");
  };
  loadAdmissionChanges();
}

let juniorCollegeResultsPromise = null;
function loadJuniorCollegeResults() {
  if (!juniorCollegeResultsPromise) {
    juniorCollegeResultsPromise = fetch("/junior-college-results-2026.json", {cache: "force-cache"})
      .then((response) => { if (!response.ok) throw new Error("junior-college pack unavailable"); return response.json(); })
      .then((payload) => payload?.meta?.source_version && Array.isArray(payload.rows) ? payload : Promise.reject(new Error("invalid junior-college pack")))
      .catch(() => null);
  }
  return juniorCollegeResultsPromise;
}
function juniorResultValue(value) {
  return typeof value === "number" && value > 0 ? String(value) : "-";
}
function compactJuniorCollegeResult(row, meta) {
  return {
    display_academic_year: meta.display_academic_year,
    university: row.univ, region: row.region, phase: row.phase, major: row.major,
    quota: row.quota > 0 ? row.quota : null, day: row.day,
    admission_group: row.type1, admission_name: row.type2,
    competition_ratio: row.ratio > 0 ? row.ratio : null,
    source_labeled_average: row.avg > 0 ? row.avg : null,
    source_labeled_lowest: row.low > 0 ? row.low : null,
    metric_definitions_verified: false, official_source_urls_available: false,
    prediction_allowed: false, notice: meta.notice,
  };
}
function juniorCollegeResultTable(row) {
  return `<div class="table-scroll"><table class="record-table"><thead><tr><th>모집시기</th><th>학과</th><th>주/야</th><th>전형</th><th>정원</th><th>경쟁률</th><th>평균*</th><th>최저*</th></tr></thead><tbody><tr><td>${escapeHtml(row.phase)}</td><td>${escapeHtml(row.major)}</td><td>${escapeHtml(row.day)}</td><td>${escapeHtml(`${row.type1} · ${row.type2}`)}</td><td>${juniorResultValue(row.quota)}</td><td>${juniorResultValue(row.ratio)}</td><td>${juniorResultValue(row.avg)}</td><td>${juniorResultValue(row.low)}</td></tr></tbody></table></div>`;
}
function initJuniorCollegeResults() {
  const form = $("#junior-result-form");
  if (!form) return;
  const status = $("#junior-result-status"), results = $("#junior-result-results"), detail = $("#junior-result-detail");
  const regionSelect = $("#junior-result-region");
  let selected = null, meta = null;
  const show = (row) => {
    selected = row; detail.hidden = false;
    $("#junior-result-detail-title").textContent = `${row.univ} · ${row.major}`;
    $("#junior-result-detail-body").innerHTML = `${juniorCollegeResultTable(row)}<p class="muted">* 평균·최저는 원본 화면의 라벨입니다. 산출방식과 합격자 범위는 확인되지 않았습니다.</p><p class="muted">${escapeHtml(meta.notice)}</p>`;
    status.textContent = "선택한 한 행을 표시했습니다.";
  };
  form.onsubmit = async (event) => {
    event.preventDefault(); selected = null; detail.hidden = true; results.replaceChildren();
    const query = $("#junior-result-query").value.trim();
    if (query.length < 2) { status.textContent = "검색어를 두 글자 이상 입력해 주세요."; return; }
    status.textContent = "전문대 수시 참고표를 찾고 있습니다…";
    const payload = await loadJuniorCollegeResults();
    if (!payload) { status.textContent = "전문대 참고표를 불러오지 못했습니다."; return; }
    meta = payload.meta;
    const terms = query.split(/\s+/).map(admissionChangeText).filter(Boolean);
    const region = regionSelect.value, phase = $("#junior-result-phase").value;
    const found = payload.rows.filter((row) => {
      const text = admissionChangeText([row.univ, row.major, row.type1, row.type2, row.day].join(" "));
      return (!region || row.region === region) && (!phase || row.phase === phase) && terms.every((term) => text.includes(term));
    }).slice(0, 80);
    for (const row of found) {
      const button = document.createElement("button"); button.type = "button"; button.className = "browser-result-card";
      button.innerHTML = `<strong>${escapeHtml(row.univ)} · ${escapeHtml(row.major)}</strong><span>${escapeHtml(`${row.region} · ${row.phase} · ${row.type1}/${row.type2}`)} · 평균 ${juniorResultValue(row.avg)} · 최저 ${juniorResultValue(row.low)}</span>`;
      button.onclick = () => show(row); results.append(button);
    }
    status.textContent = `${found.length}개 행을 찾았습니다.${found.length === 80 ? " 검색어 또는 지역·모집시기를 더 구체적으로 선택하세요." : ""}`;
  };
  $("#junior-result-to-chat").onclick = () => {
    if (!selected || !meta) return;
    consultWithTool(browserToolResult("junior_college_results_lookup",
      `${selected.univ} ${selected.major}의 2026학년도 표시 전문대 수시 참고표 한 행을 확인했습니다.`,
      compactJuniorCollegeResult(selected, meta), meta.source_version),
      "선택한 전문대 수시 참고표의 확인된 항목과 확인되지 않은 지표 정의를 구분하고, 합격 가능성으로 판단하지 말고 다음 공식 확인 항목을 설명해 주세요.");
  };
  loadJuniorCollegeResults().then((payload) => {
    if (!payload) return;
    for (const region of [...new Set(payload.rows.map((row) => row.region))].sort((a, b) => a.localeCompare(b, "ko"))) {
      const option = document.createElement("option"); option.value = option.textContent = region; regionSelect.append(option);
    }
  });
}

function initAdmissionPlan() {
  const form = $("#admission-plan-form");
  if (!form) return;
  const school = $("#admission-plan-university"), year = $("#admission-plan-year");
  const status = $("#admission-plan-status"), output = $("#admission-plan-result");
  const find = $("#admission-plan-submit"), reload = $("#admission-plan-reload"), consult = $("#admission-plan-to-chat");
  let question = "", epoch = 0;
  const clearResult = () => { epoch++; question = ""; output.replaceChildren(); consult.hidden = true; };
  const load = async () => {
    clearResult(); find.disabled = true; reload.hidden = true;
    status.textContent = "이 PC에서 전형계획 목록을 확인하고 있어요…";
    try {
      const data = await api("/cutoff/plan-options");
      const schools = Array.isArray(data.universities) ? data.universities : [];
      const years = Array.isArray(data.years) ? data.years.slice().reverse() : [];
      school.length = 1; year.length = 0;
      for (const name of schools) school.add(new Option(name, name));
      for (const value of years) year.add(new Option(`${value}학년도`, value));
      find.disabled = !schools.length || !years.length;
      status.textContent = find.disabled ? "이 PC에서 사용할 수 있는 전형계획 목록이 아직 없어요." : "";
      reload.hidden = !find.disabled;
    } catch (_) {
      status.textContent = "전형계획 목록을 읽지 못했어요. PC 앱 연결 또는 앱 버전을 확인해 주세요.";
      reload.hidden = false;
    }
  };
  reload.onclick = load;
  form.onchange = () => { clearResult(); status.textContent = ""; };
  form.onsubmit = async (event) => {
    event.preventDefault();
    clearResult();
    const request = epoch;
    status.textContent = "선택한 조건을 로컬 자료에서 찾고 있어요…";
    const params = new URLSearchParams({
      university: school.value, year: year.value, season: $("#admission-plan-season").value,
      category: $("#admission-plan-category").value, field: $("#admission-plan-field").value,
      campus: $("#admission-plan-campus").value.trim(),
    });
    try {
      const data = await api(`/cutoff/plan?${params}`);
      if (request !== epoch) return;
      if (typeof data.text !== "string") throw new Error("plan response");
      renderAnswerText(output, data.text);
      status.textContent = data.found ? "확인한 전형계획을 아래에 표시했어요." : "선택한 조건에서 표시할 값을 확인하지 못했어요.";
      question = data.found && typeof data.question === "string" ? data.question : "";
      consult.hidden = !question;
    } catch (_) {
      if (request === epoch) status.textContent = "전형계획을 확인하지 못했어요. PC 앱 연결을 확인한 뒤 다시 찾아보세요.";
    }
  };
  consult.onclick = () => {
    if (!question || state.sending) return;
    const draft = $("#chat-input");
    tab("chat");
    if (!draft.value.trim() && !state.pendingTool) {
      draft.value = question;
      draft.dispatchEvent(new Event("input", { bubbles: true }));
    }
    draft.focus();
  };
  load();
}

function initAdmissionExplorer() {
  const form = $("#admission-form");
  if (!form) return;
  const status = $("#admission-status"), results = $("#admission-results"), detail = $("#admission-detail");
  let selected = null;
  const showUniversity = async (university, department = "") => {
    status.textContent = "자료를 확인하고 있습니다…"; detail.hidden = true;
    try {
      const data = await api(`/cutoff/results?university=${encodeURIComponent(university)}&department=${encodeURIComponent(department)}`);
      selected = { university, department, rows: (data.rows || data.results || []).slice(0, 30), notice: data.notice || "", category_notice: data.category_notice || "" };
      $("#admission-detail-title").textContent = `${university}${department ? ` · ${department}` : ""}`;
      $("#admission-detail-body").innerHTML = `${admissionRowTable(selected.rows)}<p class="muted">${escapeHtml(selected.notice)}</p><p class="muted">${escapeHtml(selected.category_notice)}</p>`;
      detail.hidden = false; status.textContent = `${selected.rows.length}개 행을 확인했습니다. 같은 학과·전형이라도 연도를 구분해서 보세요.`;
    } catch (_) { status.textContent = "이 PC에 해당 입결 자료가 없거나 아직 설치되지 않았습니다."; }
  };
  const renderButtons = (items, onPick) => {
    results.replaceChildren();
    for (const item of items.slice(0, 30)) {
      const button = document.createElement("button"); button.type = "button"; button.className = "browser-result-card";
      button.innerHTML = `<strong>${escapeHtml(item.name || item.university)}</strong><span>${escapeHtml(item.region || "")}${item.count != null ? ` · ${item.count}개` : ""}</span>`;
      button.onclick = () => onPick(item); results.append(button);
    }
  };
  form.onsubmit = async (event) => {
    event.preventDefault(); selected = null; detail.hidden = true; results.replaceChildren();
    const query = $("#admission-query").value.trim(), region = $("#admission-region").value;
    if (query.length < 2) { status.textContent = "검색어를 두 글자 이상 입력해 주세요."; return; }
    status.textContent = "공개 범위와 설치된 자료에서 찾고 있습니다…";
    try {
      if ($("#admission-mode").value === "university") {
        const data = await api(`/cutoff/search_univ?q=${encodeURIComponent(query)}`), items = data.results || [];
        renderButtons(items, (item) => showUniversity(item.name)); status.textContent = `${items.length}개 대학을 찾았습니다.`;
      } else {
        const data = await api(`/cutoff/search_dept?q=${encodeURIComponent(query)}&region=${encodeURIComponent(region)}`), items = data.results || [];
        renderButtons(items, async (item) => {
          status.textContent = `${item.name} 개설 대학을 확인하고 있습니다…`;
          const found = await api(`/cutoff/univs_by_dept?dept=${encodeURIComponent(item.name)}&region=${encodeURIComponent(region)}`);
          renderButtons(found.detail || [], (row) => showUniversity(row.university, item.name));
          status.textContent = `${item.name} 관련 대학 ${(found.detail || []).length}곳을 찾았습니다.`;
        }); status.textContent = `${items.length}개 학과명을 찾았습니다.`;
      }
    } catch (_) { status.textContent = "입결 자료를 확인하지 못했습니다. 로컬 자료 팩 준비 상태를 확인해 주세요."; }
  };
  $("#admission-to-chat").onclick = () => {
    if (!selected) return;
    const compact = { university: selected.university, department: selected.department,
      records: selected.rows.slice(0, 10).map(({year, dept, name, category, type, gpa_70pct, competition_rate}) => ({year, dept, name, category, type, gpa_70pct, competition_rate})),
      notice: selected.notice, category_notice: selected.category_notice };
    consultWithTool(browserToolResult("admission_explorer", `${selected.university}${selected.department ? ` ${selected.department}` : ""}의 과거 전형 자료를 확인했습니다.`, compact, "local-admission-pack-v1"),
      "방금 확인한 대학·학과·전형 자료를 과도하게 단정하지 말고, 확인 가능한 사실과 다음에 공식 모집요강에서 볼 항목을 나눠 설명해 주세요.");
  };
  api("/cutoff/regions").then((data) => {
    for (const region of data.regions || []) { const option = document.createElement("option"); option.value = option.textContent = region; $("#admission-region").append(option); }
  }).catch(() => {});
}

const RECORD_WEB_ITEMS = [
  ["initiative", "주도성", "스스로 질문이나 목표를 정해 시작한 활동이 기록되어 있다"],
  ["continuity", "지속성", "한 주제를 여러 차례 이어서 탐구하거나 개선한 과정이 있다"],
  ["inquiry", "탐구 과정", "자료를 찾고 비교하거나 실험·분석한 과정이 구체적으로 보인다"],
  ["collaboration", "협업", "함께한 사람과 자신의 역할·기여가 구체적으로 드러난다"],
  ["reflection", "성찰", "결과뿐 아니라 배운 점과 다음 개선 행동이 기록되어 있다"],
  ["career", "진로 연결", "활동과 관심 직업·학과를 연결해 확인한 내용이 있다"],
];
function initWebRecordReview() {
  const form = $("#record-web-form"); if (!form) return;
  const host = $("#record-web-items");
  host.innerHTML = RECORD_WEB_ITEMS.map(([key, title, text]) => `<fieldset><legend>${title}</legend><p>${text}</p><label><input type="radio" name="record-${key}" value="0" checked> 아직 없음</label><label><input type="radio" name="record-${key}" value="1"> 한 번 확인됨</label><label><input type="radio" name="record-${key}" value="2"> 반복·구체적으로 확인됨</label></fieldset>`).join("");
  form.onsubmit = (event) => {
    event.preventDefault();
    const levels = Object.fromEntries(RECORD_WEB_ITEMS.map(([key, title]) => [title, Number(new FormData(form).get(`record-${key}`) || 0)]));
    const strong = Object.entries(levels).filter(([, level]) => level === 2).map(([name]) => name);
    const next = Object.entries(levels).filter(([, level]) => level === 0).map(([name]) => name);
    const coverage = Math.round(Object.values(levels).reduce((sum, level) => sum + level, 0) / (RECORD_WEB_ITEMS.length * 2) * 100);
    const structured = { self_check_coverage: coverage, levels, strengths: strong, next_checks: next,
      student_note: $("#record-web-note").value.trim().slice(0, 500), notice: "학생 자기점검이며 생활기록부 평가 점수나 대학 평가 결과가 아닙니다." };
    const box = $("#record-web-result"); box.hidden = false;
    box.innerHTML = `<div class="record-total"><b>${coverage}%</b><span>확인 항목 표시 정도 · 평가 점수 아님</span></div><h3>구체적으로 확인된 부분</h3><p>${escapeHtml(strong.join(" · ") || "아직 반복·구체적으로 표시한 항목이 없습니다.")}</p><h3>다음에 기록을 확인할 부분</h3><p>${escapeHtml(next.join(" · ") || "모든 영역에서 기록을 한 번 이상 확인했습니다.")}</p><p class="muted">${escapeHtml(structured.notice)}</p><button type="button" class="primary-button" id="record-web-to-chat">이 결과를 상담에 반영하기</button>`;
    $("#record-web-to-chat").onclick = () => consultWithTool(browserToolResult("record_self_review", "생활기록부 활동 기록을 6개 영역으로 직접 점검했습니다.", structured, "record-self-review-v1"),
      "방금 학생이 직접 표시한 생기부 자기점검 결과를 평가 점수처럼 단정하지 말고, 확인할 기록과 다음 활동을 정리해 주세요.");
  };
}

// Quality logging is optional and off until a deliberate affirmative choice.
function collectNotice() {
  const current = document.cookie.split(";").map((x) => x.trim()).find((x) => x.startsWith("jc_collect="));
  const accepted = current === "jc_collect=1";
  const bar = $("#collection-preference");
  if (!bar) return;
  bar.hidden = false;
  const scopeNotice = "현재 이 화면의 상담은 별도 개선 기록을 만들지 않습니다. 일반 상담 기록은 이 설정과 별개입니다. " +
    "별도 일반 응답 요청(현재 화면이 아닌 API)을 사용할 때만, 동의가 켜져 있고 필터를 통과한 질문(최대 500자)과 시각·요청 구분·세션 및 대화 식별자·답변 길이와 표 포함 여부·모델 호출 및 출처 수·처리 경로를 이 PC의 새 개선 기록에 남길 수 있습니다. 기존 기록에는 별도 문제 표시·메모가 있을 수 있습니다. 답변 본문은 이 별도 기록에 저장하지 않습니다. " +
    "질문은 일부 개인정보를 가리거나 제외하지만 완전한 익명화를 보장하지 않습니다. 개인정보를 입력하지 마세요. " +
    "끄기는 기존 상담·개선 기록을 삭제하지 않으며, 이미 진행 중인 기록의 취소를 보장하지 않습니다.";
  bar.querySelector("span").textContent = state.web
    ? "수업용 웹에서는 질문 개선 기록을 수집하지 않습니다. 상담 기록은 별개입니다. 이름·학교·연락처·개인 기록을 입력하지 마세요."
    : `답변 개선용 별도 기록 동의 설정: ${accepted ? "켜짐" : "꺼짐"}. ${scopeNotice}`;
  const button = bar.querySelector("button");
  button.hidden = state.web;
  button.textContent = accepted ? "별도 기록 끄기" : "별도 기록에 동의하기";
  button.onclick = () => {
    if (!accepted && !confirm(`아래 범위의 별도 개선 기록에 동의할까요? 언제든 이 화면에서 동의 설정을 끌 수 있습니다.\n\n${scopeNotice}`)) return;
    document.cookie = `jc_collect=${accepted ? "0" : "1"}; Path=/; SameSite=Lax; Max-Age=31536000${location.protocol === "https:" ? "; Secure" : ""}`;
    collectNotice();
  };
}

// 수업용 웹에서는 **개인 자료 탭을 아예 안 그린다.** 길은 이미 막혀 있지만,
// 눌러 봐야 안 되는 단추를 두면 학생이 헤맨다.
async function applyMode() {
  const mode = await api("/api/v1/mode");
  state.web = hostedLocal || !!mode.web;
  $("#privacy-status-text").textContent = state.web ? "수업용 서버 연결" : "이 PC에서 처리·저장";
  if (state.web && !hostedLocal) {
    document.body.classList.add("class-web");
    for (const name of ["record", "scoring", "profile"]) {
      document.querySelector(`[data-tab="${name}"]`)?.remove();
      document.getElementById(name)?.remove();
    }
    document.querySelectorAll('[data-local-only]').forEach((element) => element.remove());
    $("#privacy-status-text").textContent = "수업용 서버 연결";
    $("#privacy-detail").textContent = "상담은 수업용 서버에서 처리·저장합니다. 외부 AI 서비스에는 보내지 않습니다. 개인 식별 정보는 입력하지 마세요.";
    $("#tool-panel-footnote").textContent = "수업용 서버에서 제공하는 도구입니다";
    $("#chat-meta").textContent = "개인정보 입력 금지 · 외부 AI 서비스 미사용";
    $("#survey-privacy").textContent = "수업용 서버에 저장";
    document.querySelector(".local-badge").textContent = "CLASS";
    if (mode.download) {
      const link = document.createElement("a");
      link.href = "/download"; link.className = "download-link"; link.textContent = "PC용 설치 안내";
      document.querySelector(".top-nav").appendChild(link);
    }
  }
  if (hostedLocal) {
    document.querySelector('[data-tab="scoring"]')?.remove();
    document.getElementById("scoring")?.remove();
    document.querySelectorAll("[data-local-record]").forEach((element) => { element.hidden = true; });
    $("#record-web-form").hidden = false;
    const recordTab = document.querySelector('[data-tab="record"] span');
    if (recordTab) recordTab.textContent = "생기부 점검";
    $("#record h1").textContent = "생기부 활동 자기점검";
    $("#record .record-lead").textContent = "생활기록부 파일을 올리지 않고 자신의 활동 기록을 보며 직접 표시합니다. 결과는 평가 점수가 아닙니다.";
    $("#privacy-status-text").textContent = hostedAppReady ? "로컬 AI에 연결됨" : "로컬 AI 연결 확인 중";
    $("#privacy-detail").textContent = "화면만 웹에서 받습니다. 상담·설문은 같은 PC의 로컬 앱에서 처리·저장하며 Vercel이나 외부 AI로 보내지 않습니다. 개인 식별 정보는 입력하지 마세요.";
    $("#survey-privacy").textContent = "같은 PC의 로컬 앱에 저장";
    $("#tool-panel-footnote").textContent = "이 웹 연결에서는 별도 도구를 열 수 없습니다";
    $("#chat-meta").textContent = "로컬 AI · 개인정보 입력 금지";
    document.querySelector(".local-badge").textContent = "LOCAL";
    $("#collection-preference").hidden = true;
  } else collectNotice();
  state.modeReady = true;
  renderChatRecovery();
  document.body.classList.remove("mode-pending");
  syncChatSubmitState();
  tab(location.hash.slice(1) || "chat", false);
}

function setupPairingInfo(status) {
  const pairing = status?.knowledge?.pairing;
  if (pairing === "rejected") return {
    summary: "자료 파일 조합 확인이 보류되었습니다",
    step: "자료 파일·보고서의 형식이나 일치 여부, 사용 중인 자료 파일 상태 때문에 조합 확인이 실패할 수 있습니다. 배포 담당자에게 확인된 설치본의 자료 파일과 보고서를 함께 점검해 달라고 요청하세요. 보고서의 해시를 직접 고치거나 파일을 임의로 삭제하지 마세요. 제공받은 복구 안내를 따른 뒤 앱을 다시 시작하고 준비 상태를 확인하세요. 학생 기록이나 오류 원문은 보내지 마세요."
  };
  if (pairing === "matched") return {
    summary: "로컬 보고서와 파일 일치",
    step: "자료 파일의 바이트가 로컬 보고서와 일치합니다. 원문 진위·사용 권한·최신성·답변의 정확성을 인증한 것은 아닙니다."
  };
  if (pairing === "unverified") return {
    summary: "자료 파일 조합은 미확인",
    step: "파일 조합을 확인할 해시 정보가 없는 기존 자료일 수 있습니다. 자료가 사용 가능하더라도 조합이 검증된 것은 아닙니다. 배포 담당자에게 자료 파일과 보고서의 확인 상태를 문의하세요. 확인을 통과시키려고 보고서나 해시를 새로 만들지 마세요."
  };
  return {
    summary: "자료 파일 조합 확인 정보 없음",
    step: "이 상태 응답에는 자료 파일 조합을 판단할 수 있는 정보가 없습니다. 조합 확인이 완료된 것으로 간주하지 말고 배포 담당자에게 앱과 자료의 확인 상태를 문의하세요."
  };
}

function setupSummary(status) {
  if (hostedLocal) {
    const problems = [];
    if (status?.ollama?.running !== true || status?.ollama?.selected_model_installed !== true) {
      problems.push("같은 PC의 Ollama 실행과 상담 모델 설치를 확인해 주세요");
    }
    return {
      attention: problems.length > 0,
      text: problems.length ? problems.join(" · ") : "상담 준비 완료",
    };
  }
  const problems = [];
  if (status?.ollama?.running !== true) problems.push("AI 연결 상태를 확인해 주세요");
  else if (status.ollama.selected_model_installed !== true) problems.push("선택한 상담 모델을 준비해 주세요");
  const knowledge = status?.knowledge;
  if (knowledge?.pairing === "rejected") {
    problems.push(setupPairingInfo(status).summary);
  } else if (knowledge?.ready !== true || !Number.isSafeInteger(knowledge.records) || knowledge.records <= 0) {
    problems.push("상담 자료가 없거나 확인되지 않았습니다");
  }
  const embed = knowledge?.embed_model;
  const canonical = typeof embed === "string" && embed && embed === embed.trim()
    ? (embed.split("/").pop().includes(":") ? embed : `${embed}:latest`) : null;
  if (!canonical || !Array.isArray(status?.ollama?.local_model_names)
      || !status.ollama.local_model_names.includes(canonical)) {
    problems.push("검색 모델 설치 목록을 확인해 주세요");
  }
  return {attention: problems.length > 0,
    text: (problems.length ? problems.join(" · ") : "모델 목록·상담 자료 확인")
      + (knowledge?.pairing === "rejected" ? "" : ` · ${setupPairingInfo(status).summary}`)
      + " · 실제 응답과 자료의 정확성은 아직 확인하지 않았습니다"};
}

function setupRecoverySteps(status, failed = false) {
  if (hostedLocal) {
    const steps = [failed
      ? "PC용 Career 앱을 실행해 두면 이 탭이 자동으로 다시 확인합니다. 작성 중인 질문은 지우거나 새로고침할 필요가 없습니다."
      : "같은 PC의 로컬 앱과 Ollama 준비 상태를 확인하세요. 다른 PC나 휴대전화에서는 연결되지 않습니다."];
    const knowledge = status?.knowledge;
    if (knowledge?.ready !== true || !Number.isSafeInteger(knowledge.records) || knowledge.records <= 0) {
      steps.push("일반 상담용 검색 인덱스는 준비되지 않았습니다. 입결·전형 자료와 상담 관점 카드는 별도 경로로 제공될 수 있습니다.");
    }
    steps.push("설문·진로·입결·오답 도구는 이 웹 화면에서 사용하고 결과만 같은 PC에 저장합니다. 자료팩이 필요한 기능은 준비 상태를 별도로 안내합니다.");
    steps.push("생기부 원문은 올리지 않고 자기점검 방식으로 사용합니다. 개인 식별 정보는 입력하지 마세요.");
    return steps;
  }
  if (state.web) return [...(failed ? [] : [setupPairingInfo(status).summary + ". " + (status?.knowledge?.pairing === "matched" ? "로컬 보고서와 바이트가 일치한다는 뜻이며 원문 진위·권리·정확성 인증은 아닙니다." : "확인 상태를 서버 담당자에게 알려 주세요. 자료 파일이나 보고서를 직접 변경하지 마세요.")]), "수업용 서버의 준비 상태입니다. 선생님이나 서버 담당자에게 이 화면의 준비 항목을 알려 주세요. 내 PC에 모델을 설치해도 서버 상태는 바뀌지 않습니다.",
    "준비가 끝났다는 안내를 받은 뒤 ‘준비 상태 다시 확인’을 누르세요. 학생 기록이나 개인정보가 담긴 파일을 보내지 마세요."];
  if (failed) return ["로컬 앱과 인터넷 브라우저의 연결을 확인한 뒤 ‘준비 상태 다시 확인’을 누르세요. 작성 중인 질문을 지울 필요는 없습니다.",
    "계속 확인되지 않으면 배포 담당자에게 준비 상태를 문의하세요. 오류 로그나 학생 기록을 그대로 보내지 마세요."];
  const steps = [setupPairingInfo(status).step];
  if (status?.ollama?.running !== true) steps.push("이 PC에 설치된 Ollama가 실행 중인지 확인하세요. 아직 설치되지 않았다면 배포자가 제공한 설치 안내에서 필요한 항목과 다운로드 조건을 먼저 확인하세요.");
  else if (status.ollama.selected_model_installed !== true) steps.push("배포 안내에 지정된 상담 모델의 정확한 이름과 태그를 확인하세요. 같은 이름의 다른 태그는 대신 사용할 수 없습니다. 모델 준비에는 추가 다운로드와 저장 공간이 필요할 수 있습니다.");
  if (status?.knowledge?.ready !== true || !Number.isSafeInteger(status.knowledge.records) || status.knowledge.records <= 0) steps.push("배포 담당자에게 사용 권한이 확인된 상담 자료가 포함된 앱인지 확인하세요. 학생 기록을 올리거나 임의의 웹 자료를 모아 이 문제를 해결하지 마세요.");
  const embed = status?.knowledge?.embed_model;
  const canonical = typeof embed === "string" && embed && embed === embed.trim()
    ? (embed.split("/").pop().includes(":") ? embed : `${embed}:latest`) : null;
  if (!canonical || !Array.isArray(status?.ollama?.local_model_names) || !status.ollama.local_model_names.includes(canonical)) steps.push("상담 모델과 별도로 검색용 모델이 필요합니다. 배포 안내에 지정된 검색 모델을 확인하고, 준비가 끝나면 상태를 다시 확인하세요.");
  steps.push("목록과 자료 상태만 확인했습니다. 실제 질문에 답하는지와 답변 근거의 정확성은 별도로 확인해야 합니다.");
  return steps;
}

let setupCheckBusy = false;
async function refreshSetupStatus() {
  if (!state.modeReady || setupCheckBusy) return;
  setupCheckBusy = true;
  const button = $("#setup-recheck");
  $("#setup-actions").hidden = false;
  button.disabled = true;
  button.textContent = "준비 상태 확인 중…";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let steps;
  try {
    const status = await api("/api/v1/setup/status", {signal: controller.signal});
    if (answerPreference) answerPreference.hidden = status?.career_answer_style !== true;
    const summary = setupSummary(status);
    $("#setup").classList.toggle("sr-only", !summary.attention);
    $("#setup").classList.toggle("needs-attention", summary.attention);
    $("#setup-actions").classList.toggle("needs-attention", summary.attention);
    $("#setup").textContent = hostedLocal ? summary.text : `${summary.text} · ${state.web ? "수업용 서버" : "내 PC에서 실행"}`;
    steps = setupRecoverySteps(status);
  } catch (_) {
    $("#setup").classList.remove("sr-only");
    $("#setup").classList.add("needs-attention");
    $("#setup-actions").classList.add("needs-attention");
    $("#setup").textContent = "준비 상태를 확인하지 못했습니다. 연결을 확인한 뒤 ‘준비 상태 다시 확인’을 눌러 주세요. 다른 기능의 사용 가능 여부는 각 화면에서 확인해 주세요.";
    steps = setupRecoverySteps(null, true);
  } finally {
    clearTimeout(timer);
    const list = $("#setup-steps");
    list.replaceChildren();
    for (const step of steps || []) {
      const item = document.createElement("li"); item.textContent = step; list.appendChild(item);
    }
    setupCheckBusy = false;
    button.disabled = false;
    button.textContent = "준비 상태 다시 확인";
  }
}
function syncChatSubmitState() {
  const submit = $("#chat-form button[type=submit]");
  if (submit) submit.disabled = state.sending || (!state.modeReady && !(hostedLocal && hostedConnected));
}

function markHostedAppUnavailable() {
  if (!hostedLocal || !hostedConnected) return;
  hostedAppReady = false;
  window.JCBridge?.setAppReady(false);
  state.modeReady = false;
  syncChatSubmitState();
  $("#setup").classList.add("needs-attention");
  $("#setup").textContent = "PC용 Career 앱 연결이 중단되었습니다. 앱이 다시 실행되면 이 탭에서 자동으로 확인합니다. 작성 중인 질문은 유지되며 자동 재전송하지 않습니다.";
  scheduleHostedRecovery();
}

function clearHostedRecoveryNotice() {
  const box = $("#app-notice");
  if (!box || !/로컬 앱 연결 전|이 탭을 그대로 두고 PC용 Career 앱/.test(box.textContent || "")) return;
  box.hidden = true;
  box.textContent = "";
}

function scheduleHostedRecovery() {
  if (!hostedLocal || !hostedConnected || hostedAppReady || hostedRecoveryTimer) return;
  hostedRecoveryTimer = setTimeout(async () => {
    hostedRecoveryTimer = null;
    const recovered = await initializeApp();
    if (!recovered) {
      hostedRecoveryDelay = Math.min(Math.round(hostedRecoveryDelay * 1.7), 15000);
      scheduleHostedRecovery();
    }
  }, hostedRecoveryDelay);
}

async function initializeApp() {
  if (hostedLocal && !hostedConnected) return false;
  if (appInitializationPromise) return appInitializationPromise;
  appInitializationPromise = (async () => {
    if (hostedLocal) {
      hostedAppReady = false;
      state.modeReady = false;
      syncChatSubmitState();
      $("#setup").textContent = "같은 PC의 로컬 앱 준비 상태를 확인하고 있습니다…";
    }
    try {
      await applyMode();
      if (!appUiInitialized) {
        initToolPanel();
        initAdmissionExplorer();
        initAdmissionPlan();
        if (!previewInited) { initAdmissionChangeExplorer(); initJuniorCollegeResults(); initEssayScheduleExplorer(); initGradeExplorer(); }
        initInterviewPractice();
        initApplicationPlanner();
        initInquiryPlanner();
        if (!hostedLocal) loadSatellites();
        if (!state.web || hostedLocal) initExam();
        refreshCareerNote();
        if (!state.web) {
          loadProfile(); initRecord(); checkRecordTools(); scoringInit(); checkPackPreference(); checkPackUpdates();
        }
        if (hostedLocal) {
          loadProfile();
          initWebRecordReview();
          checkPackPreference();
          checkPackUpdates();
        }
        appUiInitialized = true;
      }
      hostedAppReady = true;
      window.JCBridge?.setAppReady(true);
      hostedRecoveryDelay = 1500;
      if (hostedRecoveryTimer) { clearTimeout(hostedRecoveryTimer); hostedRecoveryTimer = null; }
      syncChatSubmitState();
      await refreshSetupStatus();
      clearHostedRecoveryNotice();
      if (hostedQueuedQuestion && chatInput.value.trim() && !state.sending) {
        hostedQueuedQuestion = false;
        queueMicrotask(() => $("#chat-form").requestSubmit());
      }
      return true;
    } catch (_) {
      if (hostedLocal) markHostedAppUnavailable();
      else {
        state.modeReady = false;
        hostedAppReady = false;
        syncChatSubmitState();
        $("#setup").classList.add("needs-attention");
        $("#setup").textContent = "실행 환경을 확인하지 못했습니다. 서버가 실행 중인지 확인하고 새로고침해 주세요.";
      }
      if (hostedLocal) {
        $("#setup").textContent = "PC용 Career 앱을 기다리고 있습니다. 앱을 실행하면 이 탭에서 자동으로 다시 연결합니다. 작성 중인 질문은 유지됩니다.";
      }
      notice(hostedLocal
        ? "로컬 앱 연결 전에는 개인정보를 다루는 기능을 열지 않습니다. 이 탭을 그대로 두고 PC용 Career 앱을 실행해 주세요."
        : "연결을 확인하기 전에는 개인정보를 다루는 기능을 열지 않습니다.");
      scheduleHostedRecovery();
      return false;
    } finally {
      appInitializationPromise = null;
    }
  })();
  return appInitializationPromise;
}

$("#setup-recheck").onclick = () => hostedLocal && !hostedAppReady ? initializeApp() : refreshSetupStatus();

// 승인 전 도구 열기: 상담 전송은 막고 도구 탭 이동과 정적 자료 도구만 연결한다.
let previewInited = false;
function toolsPreviewActive() { return hostedLocal && !hostedConnected && document.body.classList.contains("bridge-tools-open"); }
function initToolsPreview() {
  if (previewInited) return;
  previewInited = true;
  document.body.classList.remove("mode-pending");
  const NEED = "이 도구의 자료는 PC용 앱에서 읽어 옵니다. 화면은 열 수 있지만 자료를 불러오려면 PC 앱 연결(승인)이 필요합니다. Ollama는 필요하지 않습니다.";
  for (const id of ["survey", "explore"]) {
    const hero = document.querySelector(`#${id} .page-hero`);
    if (hero && !hero.querySelector(".tool-preview-note")) {
      const note = document.createElement("p"); note.className = "tool-preview-note"; note.textContent = NEED;
      note.style.cssText = "margin:10px 0 0;padding:8px 12px;border-radius:8px;background:#fff7e0;border:1px solid #e6cf8c;font-size:13px;color:#6c4814";
      hero.append(note);
    }
  }
  const adm = document.querySelector("#admission .page-hero");
  if (adm && !adm.querySelector(".tool-preview-note")) {
    const note = document.createElement("p"); note.className = "tool-preview-note";
    note.textContent = "연결 없이 쓸 수 있는 것: 2027 정시 변경사항·전문대 결과·논술 일정·등급 변환. 전형계획·입결 검색은 PC 앱 연결이 필요합니다. Ollama는 필요하지 않습니다.";
    note.style.cssText = "margin:10px 0 0;padding:8px 12px;border-radius:8px;background:#fff7e0;border:1px solid #e6cf8c;font-size:13px;color:#6c4814";
    adm.append(note);
  }
  initAdmissionChangeExplorer(); initJuniorCollegeResults(); initEssayScheduleExplorer(); initGradeExplorer();
  tab(location.hash.slice(1) || "chat", false);
}

async function init() {
  if (hostedLocal) {
    if (!window.JCBridge) { notice("연결 화면을 불러오지 못했습니다. 새로고침해 주세요."); return; }
    window.addEventListener("jc-bridge-state", event => {
      hostedConnected = event.detail.connected;
      if (event.detail.connected) {
        state.conversationId = null; state.conversationRevision = null;
        if (hostedHasPaired) notice("새 연결에서는 새 상담으로 시작합니다. 작성 중인 질문·선택은 유지됩니다. 이전 결과는 PC용 앱의 웹 연결 기록 관리에서 확인할 수 있지만 이 웹 상담으로 이어 쓰지는 못합니다.");
        hostedHasPaired = true;
        initializeApp();
      }
      if (!event.detail.connected) {
        ++chatPageEpoch;
        $("#chat-stop")?.click();
        state.modeReady = false;
        hostedAppReady = false;
        if (hostedRecoveryTimer) { clearTimeout(hostedRecoveryTimer); hostedRecoveryTimer = null; }
      }
      syncChatSubmitState();
    });
    window.addEventListener("jc-bridge-retry", () => {
      hostedRecoveryDelay = 1500;
      initializeApp();
    });
    if (document.body.classList.contains("bridge-tools-open")) initToolsPreview();
    await window.JCBridge.ready;
    hostedConnected = true;
    hostedHasPaired = true;
  }
  await initializeApp();
}

// Async actions remain recoverable and cannot submit twice while in flight.
function guardAction(selector, property) {
  const element = $(selector);
  if (!element || typeof element[property] !== "function") return;
  const action = element[property];
  let busy = false;
  element[property] = async (event) => {
    event.preventDefault();
    if (busy || !state.modeReady) return;
    busy = true;
    const button = element.matches("button") ? element : element.querySelector("button[type=submit],button");
    if (button) button.disabled = true;
    try { await action(event); } catch (error) { notice(error.message || "처리하지 못했습니다. 다시 시도해 주세요."); }
    finally {
      busy = false;
      if (button) button.disabled = false;
      if (selector === "#survey-items") renderScopedSurveySubmit();
    }
  };
}
for (const [selector, property] of [["#survey-load", "onclick"], ["#survey-items", "onsubmit"],
  ["#job-search", "onsubmit"], ["#explore-save", "onclick"], ["#profile-form", "onsubmit"],
  ["#report-create", "onclick"], ["#delete-all", "onclick"]]) guardAction(selector, property);
$("#new-chat").onclick = () => {
  if (state.sending || !state.modeReady) return;
  const previousUncertain = !!state.chatAttempt?.uncertain || chatRecoveryRequired || chatRecoveryStorageFailed;
  if (state.toolId === CAREER_SELECTOR_ID) closeTool(true, false);
  else clearCareerLinkReview(true);
  state.conversationId = null;
  state.conversationRevision = null;
  state.chatAttempt = null;
  clearChatRecovery();
  $("#messages").replaceChildren();
  $("#tool-cards").replaceChildren();
  $("#chat-meta").textContent = previousUncertain
    ? "새 상담 · 이전 요청은 자동 재전송하지 않았습니다 · 이후 대화는 이 PC에 자동 저장됩니다"
    : "새 상담 · 대화는 이 PC에 자동 저장됩니다";
  if (matchMedia("(max-width: 850px)").matches) $("#history-sidebar-panel")?.removeAttribute("open");
  $("#chat-input").focus();
};
$("#career-link-preview")?.addEventListener("click", previewCareerLink);
$("#career-link-use")?.addEventListener("click", useCareerLink);
$("#chat-recovery-cancel")?.addEventListener("click", () => {
  pendingChatRecovery = null;
  renderChatRecovery();
  $("#chat-meta").textContent = "질문을 보내지 않았습니다. 입력 내용은 그대로 유지됩니다.";
  $("#chat-input")?.focus();
});
$("#chat-recovery-send")?.addEventListener("click", async () => {
  if (!pendingChatRecovery || state.sending) return;
  const request = pendingChatRecovery;
  pendingChatRecovery = null;
  chatRecoveryBypassOnce = true;
  renderChatRecovery();
  if (request.toolResult && state.pendingTool === request.toolResult) {
    state.pendingTool = null;
    renderToolReview(null);
  }
  await sendChat(request.text, request.toolResult, request.careerLink, request.surveyTurn);
});
$("#tool-result-use").onclick = async () => {
  if (!state.pendingTool || state.sending) return;
  const result = state.pendingTool;
  state.pendingTool = null;
  renderToolReview(null);
  closeTool(); tab("chat");
  const delivered = await sendChat("방금 완료한 진로 도구 결과를 참고해서 의미와 다음 탐색 행동을 함께 정리해 주세요.", result);
  // Keep the unsent result for an explicit retry. Do not overwrite a newer result.
  if (!delivered && !state.pendingTool) {
    state.pendingTool = result;
    renderToolReview(result);
  }
};
$("#tool-result-dismiss").onclick = () => {
  clearCareerLinkReview();
  state.pendingTool = null;
  state.lastToolSignature = null;
  renderToolReview(null);
};
document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.onclick = () => {
    if (!state.modeReady) return;
    const input = $("#chat-input"), prompt = button.dataset.prompt;
    if (input.value.trim() && input.value !== prompt &&
        !confirm("작성 중인 상담 질문을 선택한 질문으로 바꿀까요? 기존 초안은 사라집니다. 취소하면 그대로 유지합니다.")) return;
    input.value = prompt;
    scheduleInputResize();
    input.focus();
  };
});
init();

// ── 입력 지연 진단 오버레이 (?diag=1) ────────────────────────────────
// 기기에서 실제 수치를 재기 위한 도구. 평소에는 아무것도 하지 않는다.
if (new URLSearchParams(location.search).has("diag")) {
  const panel = document.createElement("div");
  panel.style.cssText =
    "position:fixed;left:8px;bottom:8px;z-index:9999;background:rgba(15,22,35,.92);color:#d7e3f5;" +
    "font:12px/1.5 ui-monospace,monospace;padding:10px 12px;border-radius:10px;max-width:92vw;white-space:pre-wrap";
  document.body.append(panel);

  const st = { keys: 0, keyToInput: [], inputToPaint: [], long: [], frames: 0, worstFrame: 0 };
  let lastFrame = performance.now();
  (function tick(now) {
    const gap = now - lastFrame; lastFrame = now;
    st.frames++; if (gap > st.worstFrame) st.worstFrame = Math.round(gap);
    requestAnimationFrame(tick);
  })(performance.now());
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) st.long.push(Math.round(e.duration));
    }).observe({ entryTypes: ["longtask"] });
  } catch (_) {}

  const el = document.querySelector("#chat-input");
  let keyAt = 0;
  el.addEventListener("keydown", () => { keyAt = performance.now(); st.keys++; });
  el.addEventListener("input", () => {
    const now = performance.now();
    if (keyAt) st.keyToInput.push(now - keyAt);
    requestAnimationFrame(() => st.inputToPaint.push(performance.now() - now));
  });

  const med = (a) => a.length ? Math.round([...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]) : 0;
  const p95 = (a) => a.length ? Math.round([...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)]) : 0;
  setInterval(() => {
    const cs = getComputedStyle(el);
    const msgs = getComputedStyle(document.querySelector("#messages"));
    panel.textContent = [
      `기기 ${innerWidth}x${innerHeight} dpr${devicePixelRatio} coarse=${matchMedia("(pointer:coarse)").matches}`,
      `입력창 font-size ${cs.fontSize}  (16px 이상이어야 iOS 확대 없음)`,
      `messages scroll-behavior ${msgs.scrollBehavior}   메시지 ${document.querySelectorAll(".message-row").length}개`,
      `타이핑 ${st.keys}키  key→input 중앙 ${med(st.keyToInput)}ms p95 ${p95(st.keyToInput)}ms`,
      `input→paint 중앙 ${med(st.inputToPaint)}ms p95 ${p95(st.inputToPaint)}ms`,
      `프레임 최악 간격 ${st.worstFrame}ms   longtask ${st.long.length}건(Safari 미지원)`,
      `리사이즈 비용 중앙 ${med(window.__resizeCost || [])}ms  autoResize=${AUTO_RESIZE}`,
    ].join(String.fromCharCode(10));
  }, 500);
}


// ── 채점결과 (교사용) ──────────────────────────────────────────────────
// 학교가 자기 학생 자료를 올려 쓰는 곳이다. 올린 것은 이 PC 에만 남는다.
// ⚠️ 학생 이름이 화면에 뜨므로 **상담으로 넘길 때는 이름을 보내지 않는다** —
//    넘어가는 것은 과목과 틀린 문항 번호뿐이고, 서버가 약점만 상담 맥락에 올린다.
async function scoringInit() {
  const subject = $("#scoring-subject");
  try {
    const data = await api("/api/v1/exam/subjects");
    subject.innerHTML = data.subjects.map((s) =>
      `<option value="${escapeHtml(s.code)}">${escapeHtml(s.name)}</option>`).join("");
  } catch (_) { /* 문항 자료가 없으면 과목을 못 고른다 — 업로드만 막힌다 */ }
  await scoringRefresh();
}

async function scoringRefresh() {
  const box = $("#scoring-browse");
  const pickExam = $("#scoring-pick-exam");
  const pickSubject = $("#scoring-pick-subject");
  let data;
  try { data = await api("/api/v1/scoring/exams"); } catch (_) { return; }
  if (!data.exams.length) { box.hidden = true; return; }
  box.hidden = false;
  const exams = [...new Set(data.exams.map((e) => e.exam))];
  pickExam.innerHTML = exams.map((e) =>
    `<option value="${escapeHtml(e)}">${escapeHtml(e)}</option>`).join("");
  const forExam = (name) => data.exams.filter((e) => e.exam === name);
  const fillSubjects = () => {
    const rows = forExam(pickExam.value);
    // 「전체」를 먼저 둔다 — 한 학생이 여러 과목을 본 것을 묶어 보려는 쪽이 흔하다.
    pickSubject.innerHTML = '<option value="">전체 과목</option>' + rows.map((r) =>
      `<option value="${escapeHtml(r.subject)}">${escapeHtml(r.subject)} (${r.students}명)</option>`).join("");
  };
  fillSubjects();
  pickExam.onchange = () => { fillSubjects(); scoringList(); };
  pickSubject.onchange = scoringList;
  await scoringList();
}

async function scoringList() {
  const exam = $("#scoring-pick-exam").value;
  const subject = $("#scoring-pick-subject").value;
  const where = $("#scoring-students");
  const query = `/api/v1/scoring/students?exam=${encodeURIComponent(exam)}`
    + (subject ? `&subject=${encodeURIComponent(subject)}` : "");
  const data = await api(query);
  if (!data.students.length) { where.innerHTML = "<p class='muted'>학생이 없습니다.</p>"; return; }
  where.innerHTML = `<table class="score-table"><thead><tr>
      <th>반</th><th>번호</th><th>이름</th><th>${subject ? "점수" : "과목"}</th><th>틀린 문항</th><th></th>
    </tr></thead><tbody>` + data.students.map((s, i) => {
    if (subject) {
      return `<tr><td>${s.cls ?? ""}</td><td>${s.number ?? ""}</td><td>${escapeHtml(s.name)}</td>
        <td>${s.score ?? ""}</td><td>${s.wrong.join(", ") || "없음"}</td>
        <td><button type="button" class="linklike" data-review="${escapeHtml(subject)}"
            data-wrong="${s.wrong.join(",")}">공부법 보기</button></td></tr>`;
    }
    // 과목을 안 골랐으면 한 사람의 여러 과목을 한 줄씩 편다.
    const subs = Object.entries(s.subjects);
    return subs.map(([code, v], k) =>
      `<tr>${k === 0 ? `<td rowspan="${subs.length}">${s.class ?? ""}</td>
        <td rowspan="${subs.length}">${s.number ?? ""}</td>
        <td rowspan="${subs.length}">${escapeHtml(s.name)}</td>` : ""}
        <td>${escapeHtml(code)}</td><td>${v.wrong.join(", ") || "없음"}</td>
        <td><button type="button" class="linklike" data-review="${escapeHtml(code)}"
            data-wrong="${v.wrong.join(",")}">공부법 보기</button></td></tr>`).join("");
  }).join("") + "</tbody></table>";
  where.querySelectorAll("[data-review]").forEach((b) => {
    b.onclick = () => scoringReview(b.dataset.review, b.dataset.wrong);
  });
}

async function scoringReview(subject, wrong) {
  const where = $("#scoring-review");
  where.hidden = false;
  where.innerHTML = "<p class='muted'>분석하는 중…</p>";
  if (!wrong) { where.innerHTML = "<p>틀린 문항이 없습니다.</p>"; return; }
  try {
    const d = await api("/api/v1/exam/review", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({subject, wrong}),
    });
    where.innerHTML = `<h2>${escapeHtml(d.subject)} — ${d.wrong.length}문항 오답</h2>`
      + `<p class="muted">맞은 문항 ${d.correct}/${d.total}</p>`
      + `<pre class="advice">${escapeHtml(d.advice || "")}</pre>`
      + `<p><button type="button" class="linklike" onclick="tab('chat')">이 결과로 상담 이어가기 →</button></p>`;
  } catch (e) {
    where.innerHTML = `<p>분석에 실패했습니다: ${escapeHtml(String(e))}</p>`;
  }
}

$("#scoring-form")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const status = $("#scoring-status");
  const file = $("#scoring-file").files[0];
  if (!file) return;
  const form = new FormData();
  form.append("file", file);
  form.append("exam", $("#scoring-exam").value.trim());
  form.append("subject", $("#scoring-subject").value);
  status.hidden = false;
  status.textContent = "올리는 중…";
  try {
    const r = await productFetch("/api/v1/scoring/upload", {method: "POST", body: form});
    const d = await r.json();
    if (!r.ok) throw new Error(d.detail || "실패");
    status.textContent = `${d.subject} — 학생 ${d.students}명, 오답 ${d.wrong_total}개를 저장했습니다.`;
    await scoringRefresh();
  } catch (e) {
    status.textContent = `올리지 못했습니다: ${e.message || e}`;
  }
});


// Optional declared-record comparison; deliberately separate from tool saving.
let comparisonEpoch = 0, comparisonBusy = false, comparisonOptions = null;
const comparisonFields = ["comparison-role-a", "comparison-role-b", "comparison-criterion", "comparison-scope"];
const comparisonText = (v, max=200) => typeof v === "string" && v.length > 0 && v.length <= max;
function clearComparison() {
  comparisonEpoch++;
  completedComparison=null;
  $("#comparison-counsel").hidden=true;
  $("#comparison-results").replaceChildren();
}
function comparisonSelection() {
  if (!comparisonOptions) return null;
  const a=$("#comparison-role-a").value, b=$("#comparison-role-b").value;
  const criterion=$("#comparison-criterion").value, scopeIndex=$("#comparison-scope").value;
  if (!a || !b || a===b || !criterion || scopeIndex==="") return null;
  const scope=comparisonOptions.scopes[Number(scopeIndex)];
  if (!scope) return null;
  return {a,b,criterion,scope:scope.scope,year:scope.year};
}
function updateComparisonButton() {
  $("#comparison-run").disabled=comparisonBusy || !comparisonSelection();
  $("#comparison-search").disabled=comparisonBusy;
  $("#comparison-counsel").disabled=comparisonBusy || !completedComparison;
}
for (const id of comparisonFields) $("#"+id).addEventListener("change",()=>{
  clearComparison();
  $("#comparison-status").textContent="선택한 직업·기준·범위를 확인한 뒤 비교해 주세요.";
  updateComparisonButton();
});
function validComparisonOptions(data) {
  if (!data || data.status!=="ready" || !Array.isArray(data.roles) || !Array.isArray(data.criteria) || !Array.isArray(data.scopes)) return false;
  const preserved=data.preserved_roles || [];
  return Array.isArray(preserved) && preserved.length<=2
    && preserved.every(r=>r && comparisonText(r.id) && comparisonText(r.name))
    && new Set([...data.roles,...preserved].map(r=>r.id)).size===data.roles.length+preserved.length
    && data.roles.length<=64 && data.criteria.length<=32 && data.scopes.length<=64
    && data.roles.every(r=>r && comparisonText(r.id) && comparisonText(r.name))
    && data.criteria.every(r=>r && comparisonText(r.id) && comparisonText(r.label))
    && data.scopes.every(r=>r && comparisonText(r.scope) && (r.year===null || Number.isInteger(r.year) && r.year>=1900 && r.year<=2200))
    && new Set(data.roles.map(r=>r.id)).size===data.roles.length
    && new Set(data.criteria.map(r=>r.id)).size===data.criteria.length;
}
async function loadComparisonOptions() {
  if (comparisonBusy) return;
  const previous=Object.fromEntries(comparisonFields.map(id=>[id,$("#"+id).value]));
  const selectedIds=[...new Set([previous["comparison-role-a"],previous["comparison-role-b"]].filter(Boolean))];
  const query=$("#comparison-query").value.trim();
  clearComparison(); const epoch=comparisonEpoch; comparisonBusy=true;
  $("#comparison-load").disabled=true; updateComparisonButton();
  $("#comparison-status").textContent="비교 가능한 자료 기록을 확인하고 있습니다.";
  const params=new URLSearchParams();if(query) params.set("q",query);
  selectedIds.forEach(id=>params.append("selected_id",id));
  try {
    const data=await api("/api/v1/careers/comparison/options"+(params.size?"?"+params.toString():""));
    if (epoch!==comparisonEpoch) return;
    if (data && data.status==="unavailable") {
      comparisonOptions=null;
      for(const id of comparisonFields) {$("#"+id).disabled=true;$("#"+id).replaceChildren(new Option("사용 가능한 자료 없음",""));}
      $("#comparison-status").textContent="구조화된 비교 자료가 제공되지 않았거나 사용할 수 없습니다. 기존 직업·학과 탐색과 상담은 계속 이용할 수 있습니다.";
      $("#comparison-search-status").textContent="검색 가능한 비교 자료가 없습니다.";
      return;
    }
    if (!validComparisonOptions(data)) throw new Error("Invalid comparison options");
    const preserved=data.preserved_roles || [];
    if (preserved.some(r=>!selectedIds.includes(r.id))) throw new Error("Unexpected preserved selection");
    if (data.query!==undefined && data.query!==query) throw new Error("Mismatched search");
    comparisonOptions={...data,roles:[...data.roles,...preserved]};
    const fill=(id,rows,label)=>{
      const select=$("#"+id);select.replaceChildren(new Option("직접 선택하세요", ""));
      rows.forEach(r=>select.add(new Option(label(r),r.id)));select.disabled=false;
      if(rows.some(r=>r.id===previous[id])) select.value=previous[id];
    };
    fill("comparison-role-a",comparisonOptions.roles,r=>r.name);fill("comparison-role-b",comparisonOptions.roles,r=>r.name);
    fill("comparison-criterion",data.criteria,r=>r.label);
    fill("comparison-scope",data.scopes.map((r,i)=>({...r,id:String(i)})),r=>`${r.scope} · ${r.year===null?"연도 미지정":r.year+"년 표기 (현재 적용 미검증)"}`);
    const count=Number.isInteger(data.match_count)?data.match_count:data.roles.length;
    const total=Number.isInteger(data.total_roles)?`전체 ${data.total_roles}개 중 `:"";
    $("#comparison-search-status").textContent=`${total}검색 일치 ${count}개, 표시 ${data.roles.length}개 (검색당 최대 64개). 검색 결과 밖의 기존 선택 ${preserved.length}개 유지.`;
    if(count===0) $("#comparison-search-status").textContent+=" 일치하는 이름이 없습니다. 다른 검색어를 입력하세요.";
    if(count>64) $("#comparison-search-status").textContent+=" 검색어를 좁혀 나머지 직업을 찾으세요.";
    if(data.scope_truncated) $("#comparison-search-status").textContent+=" 자료 범위는 처음 64개만 표시합니다.";
    $("#comparison-status").textContent="서로 다른 두 직업과 기준·범위를 직접 선택하세요. 선택 가능한 이름이 있어도 해당 비교값은 없을 수 있습니다.";
    if(data.truncated) $("#comparison-status").textContent+=" 표시 가능한 일부 선택지만 불러왔습니다.";
  } catch (_) {
    if (epoch===comparisonEpoch) $("#comparison-status").textContent="비교 자료를 불러오지 못했습니다. 기존 선택은 유지됩니다. 자료 확인 또는 검색 버튼으로 다시 시도할 수 있습니다.";
  } finally { comparisonBusy=false;$("#comparison-load").disabled=false;updateComparisonButton(); }
}
$("#comparison-load").onclick=loadComparisonOptions;
$("#comparison-search").onclick=loadComparisonOptions;
$("#comparison-query").addEventListener("input",()=>{
  clearComparison();updateComparisonButton();
  $("#comparison-search-status").textContent="검색어가 바뀌었습니다. 검색 버튼 또는 Enter로 새 결과를 확인하세요. 기존 선택은 유지됩니다.";
});
$("#comparison-query").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();loadComparisonOptions();}});
$("#comparison-run").onclick=async()=>{
  const selected=comparisonSelection();if (comparisonBusy || !selected) return;
  clearComparison();const epoch=comparisonEpoch;comparisonBusy=true;updateComparisonButton();$("#comparison-load").disabled=true;
  $("#comparison-status").textContent="선택한 자료 기록을 비교하고 있습니다.";
  const params=new URLSearchParams();params.append("role_id",selected.a);params.append("role_id",selected.b);
  params.set("criterion_id",selected.criterion);params.set("scope",selected.scope);
  if (selected.year!==null) params.set("year",String(selected.year));
  try {
    const data=await api("/api/v1/careers/compare?"+params.toString());
    if (epoch!==comparisonEpoch) return;
    if (data && data.status==="unavailable") { $("#comparison-status").textContent="선택한 구조화 비교 자료를 사용할 수 없습니다. 값을 추정하지 않습니다.";return; }
    if (!data || data.status!=="ready" || !Array.isArray(data.cells) || data.cells.length!==2
        || data.scope!==selected.scope || data.year!==selected.year) throw new Error("Invalid comparison result");
    const reasons={missing:"제공된 값 없음",scope_mismatch:"선택한 범위·연도에 해당하는 값 없음",conflict:"같은 항목의 기록이 중복되어 판단 보류",binding_invalid:"자료 연결 확인 실패",missing_value:"값이 기재되지 않음"};
    const seen=new Set();
    for (const cell of data.cells) {
      if (!cell || ![selected.a,selected.b].includes(cell.role_id) || seen.has(cell.role_id)
          || cell.criterion_id!==selected.criterion || cell.scope!==selected.scope || cell.year!==selected.year) throw new Error("Invalid cell");
      seen.add(cell.role_id);
      if (cell.status==="supplied") {
        if (!(typeof cell.value==="boolean" || typeof cell.value==="number" && Number.isFinite(cell.value) || comparisonText(cell.value,500))
          || !comparisonText(cell.excerpt,1000) || !comparisonText(cell.source_id) || !comparisonText(cell.source_revision)) throw new Error("Invalid value");
      } else if (cell.status!=="unknown" || cell.value!==null || !Object.hasOwn(reasons,cell.reason)) throw new Error("Invalid unknown");
    }
    const fragment=document.createDocumentFragment();
    const contextLabel=document.createElement("p");
    contextLabel.className="comparison-context";
    contextLabel.textContent=`비교 기준: ${comparisonOptions.criteria.find(r=>r.id===selected.criterion).label} · 자료 범위: ${selected.scope} · ${selected.year===null?"연도 미지정":selected.year+"년 표기 (현재 적용 미검증)"}`;
    fragment.append(contextLabel);
    for (const cell of data.cells) {
      const box=document.createElement("section");box.className="comparison-cell";
      const title=document.createElement("h3");title.textContent=comparisonOptions.roles.find(r=>r.id===cell.role_id).name;box.append(title);
      const value=document.createElement("p");value.textContent=cell.status==="supplied"
        ? `제공된 기록: ${typeof cell.value==="boolean"?String(cell.value)+" (불리언 값)":String(cell.value)}`
        : `미확인: ${reasons[cell.reason]}. 실제로 없다는 뜻은 아닙니다.`;box.append(value);
      if (cell.status==="supplied") {
        const detail=document.createElement("details"), summary=document.createElement("summary"), source=document.createElement("p"), excerpt=document.createElement("p");
        summary.textContent="연결된 발췌와 자료 식별자";source.textContent=`${cell.source_id} · 버전 ${cell.source_revision} (진위·최신성 미검증)`;
        excerpt.textContent=cell.excerpt;detail.append(summary,source,excerpt);box.append(detail);
      }
      fragment.append(box);
    }
    $("#comparison-results").replaceChildren(fragment);
    if(data.cells.every(cell=>cell.status==="supplied")) {
      completedComparison={request:{role_ids:[selected.a,selected.b],criterion_id:selected.criterion,scope:selected.scope,year:selected.year},
        names:[selected.a,selected.b].map(id=>comparisonOptions.roles.find(r=>r.id===id).name)};
      $("#comparison-counsel").hidden=false;
    }
    $("#comparison-status").textContent="작성자가 연결한 두 기록입니다. 발췌 일치는 의미나 원문 진위를 증명하지 않으며, 같은 값만으로 공통점·적합성을 판정하지 않습니다.";
  } catch (_) {
    if (epoch===comparisonEpoch) { $("#comparison-results").replaceChildren();$("#comparison-status").textContent="비교 결과를 확인하지 못했습니다. 선택을 확인한 뒤 직접 다시 비교해 주세요."; }
  } finally { comparisonBusy=false;$("#comparison-load").disabled=false;updateComparisonButton(); }
};

function renderPendingComparison() {
  $("#comparison-pending").hidden=!pendingComparison;
  $("#comparison-pending-label").textContent=pendingComparison
    ? `다음 일반 상담에 사용할 비교: ${pendingComparison.names.join(" / ")}. 자료 값은 서버에서 다시 확인합니다. 도구 결과 보내기에는 사용하지 않습니다. 이 선택은 자동 저장되지 않습니다.` : "";
}
$("#comparison-remove").onclick=()=>{pendingComparison=null;renderPendingComparison();};
$("#comparison-counsel").onclick=()=>{
  if(comparisonBusy || !completedComparison) return;
  if(pendingComparison && JSON.stringify(pendingComparison.request)!==JSON.stringify(completedComparison.request)
      && !confirm("아직 보내지 않은 상담 비교 선택을 새 두 직업으로 바꿀까요? 취소하면 기존 선택과 질문을 유지합니다.")) return;
  pendingComparison=JSON.parse(JSON.stringify(completedComparison));renderPendingComparison();
  if(!$("#chat-input").value.trim()) $("#chat-input").value="선택한 두 직업의 업무 기록을 비교하고, 더 확인할 점을 알려 주세요.";
  scheduleInputResize();tab("chat");$("#chat-input").focus();
};
