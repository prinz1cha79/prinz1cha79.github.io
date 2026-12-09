/* Status labels for the hosted UI: every ~15s ask the local app (127.0.0.1:8010) for setup status.
   Uses only window.JCBridge (same-origin approved bridge). Labels: 정상 / 앱 미실행 / Ollama 문제. */
(() => {
  "use strict";
  const bridge = window.JCBridge;
  if (!bridge || window.JC_STATUS_POLLER) return;
  window.JC_STATUS_POLLER = true;
  const INTERVAL = 15000, TIMEOUT = 5000;
  const label = () => document.querySelector("#privacy-status-text");
  const note = () => document.querySelector("#hosted-state");
  const retryButton = document.querySelector("#connection-retry");
  let diag = "unknown", polling = false, timer = null;
  const MSG = {
    "app-down": ["앱 미실행", "PC용 Career 앱이 실행 중이 아닙니다. 앱을 실행하면 자동으로 다시 연결합니다. 작성 중인 질문은 유지됩니다."],
    "ollama-down": ["Ollama 문제", "PC 앱은 켜져 있지만 AI 모델(Ollama)이 준비되지 않았습니다. Ollama 실행과 상담 모델 설치를 확인하세요."],
    ok: ["로컬 AI에 연결됨", "로컬 AI 연결됨 · 정상"]
  };
  function show(state) {
    const [text, detail] = MSG[state];
    if (label()) label().textContent = text;
    if (note()) note().textContent = detail;
    document.body.dataset.jcStatus = state;
    window.dispatchEvent(new CustomEvent("jc-status", {detail: {state}}));
  }
  async function poll() {
    if (polling) return diag;
    if (!document.body.classList.contains("bridge-approved")) return diag; // 승인 전에는 로컬 앱을 확인하지 않는다
    polling = true;
    try {
      const response = await bridge.request("/api/v1/setup/status", {signal: AbortSignal.timeout(TIMEOUT)});
      if (!response.ok) throw new Error("status " + response.status);
      const data = await response.json();
      const ready = data?.ollama?.running === true && data?.ollama?.selected_model_installed === true;
      const recovered = diag === "app-down";
      diag = ready ? "ok" : "ollama-down";
      if (recovered) { bridge.setAppReady(true); window.dispatchEvent(new CustomEvent("jc-bridge-retry")); }
      if (diag === "ollama-down") bridge.setAppReady(true);
      show(diag);
    } catch (error) {
      if (!document.body.classList.contains("bridge-approved")) return diag; // approval cleared: bridge handles its own label
      diag = "app-down";
      bridge.setAppReady(false);
      show("app-down");
    } finally { polling = false; }
    return diag;
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(async () => { if (!document.hidden) await poll(); schedule(); }, INTERVAL);
  }
  // "다시 연결" button: re-check for real first; only ask the PC to start the app if it is really down.
  retryButton?.addEventListener("click", async event => {
    event.stopImmediatePropagation(); event.preventDefault();
    const state = await poll();
    if (state === "app-down") { bridge.restart(); show("app-down"); }
  }, true);
  // Other code (bridge/app) may reset the label; keep the specific one while the problem lasts.
  const keep = new MutationObserver(() => {
    const want = MSG[diag]?.[0];
    if (want && diag !== "ok" && label() && label().textContent !== want) label().textContent = want;
  });
  if (label()) keep.observe(label(), {childList: true, characterData: true, subtree: true});
  document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
  window.addEventListener("jc-bridge-state", event => { if (event.detail.connected) poll(); });
  poll(); schedule();
})();
