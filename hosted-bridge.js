/* Hosted UI only: the local PC must explicitly approve this exact Site origin. */
(() => {
  "use strict";
  if (window.JC_HOSTED_CONFIG?.enabled !== true) return;
  const BASE = "http://127.0.0.1:8010", APPROVAL = BASE + "/api/v1/bridge/approval-v2/";
  const APPROVAL_KEY = "jc_hosted_capability_v1";
  const GET = new Set(["/api/v1/mode", "/api/v1/setup/status", "/api/v1/profile", "/api/v1/surveys/results", "/api/v1/exam/subjects", "/api/v1/careers/jobs", "/api/v1/careers/majors", "/api/v1/careers/comparison/options", "/api/v1/careers/compare", "/api/v1/packs/status", "/api/v1/packs/updates", "/api/v1/packs/preferences", "/cutoff/regions", "/cutoff/universities", "/cutoff/departments", "/cutoff/univs_by_dept", "/cutoff/search_dept", "/cutoff/search_univ", "/cutoff/results", "/cutoff/admission_types", "/cutoff/search"]);
  GET.add("/cutoff/plan-options"); GET.add("/cutoff/plan");
  const POST = new Set(["/api/v1/chat/stream", "/api/v1/surveys/submit", "/api/v1/careers/save", "/api/v1/careers/selection/preview", "/api/v1/exam/review", "/api/v1/packs/update"]);
  GET.add("/api/v1/satellites");
  GET.add("/api/v1/history");
  const PUT = new Set(["/api/v1/profile", "/api/v1/packs/preferences"]);
  let token = null, claimTimer, generation = 0, busy = false, pending = null;
  let session = new AbortController(), resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  document.body.classList.add("hosted-local");
  const panel = document.createElement("section");
  panel.id = "hosted-connection"; panel.setAttribute("aria-labelledby", "hosted-title");
  panel.innerHTML = `<h2 id="hosted-title">내 PC의 AI 연결</h2>
    <div id="hosted-install">
      <strong>처음 사용하는 Windows PC인가요?</strong>
      <p>설치 파일을 저장해 실행한 뒤 Ollama와 모델을 준비하세요. 이후에는 질문 전송이나 아래 복구 버튼으로 PC 앱을 다시 시작할 수 있습니다.</p>
      <button class="hosted-install-button" id="hosted-download" type="button">Windows 앱 설치 파일 준비 (약 63MB)</button>
      <a class="hosted-install-button" id="hosted-save" download="Career-Windows-Setup-v0.1.0-review.exe" hidden>설치 파일 저장하기</a>
      <span id="hosted-download-state" role="status" aria-live="polite"></span>
      <small>Windows 10/11 · RAM 16GB 이상 권장 · 모델은 포함되지 않습니다. 설치본은 전자서명되지 않은 비공개 검토 후보이므로 Windows가 ‘알 수 없는 게시자’ 경고를 표시할 수 있습니다.</small>
    </div>
    <details id="hosted-help" open><summary>연결·개인정보 안내</summary>
    <p><strong>자기이해·진로탐색·진학탐색 도구는 승인 없이 열 수 있습니다.</strong> PC 앱 연결과 Ollama는 <strong>AI 답변을 받을 때만</strong> 필요합니다. 웹은 화면만 제공합니다. 상담 내용·설문·직업 선택은 <strong>같은 PC의 로컬 앱</strong>으로 직접 보내 처리·저장하며 외부 AI로 보내지 않습니다.</p>
    <p>Windows PC에서 Career 앱과 Ollama를 먼저 실행하세요. 아래에서 요청하면 <strong>Windows 승인창</strong>이 나타납니다. 사이트 주소를 확인해 승인하면 이 화면이 자동으로 연결됩니다. 로컬 웹페이지나 코드·명령어는 필요하지 않습니다.</p>
    <p>브라우저가 로컬 네트워크 접근 허용을 요청할 수 있습니다. 보안 기능을 끌 필요는 없습니다. 한 번 승인하면 <strong>직접 연결 해제·승인 취소를 누를 때까지 유지</strong>됩니다.</p>
    <p>실제 개인 자료를 입력하지 마세요. PDF·성적·과거 대화·백업·다운로드는 PC용 앱에서만 이용하세요.</p></details>
    <div id="hosted-approval"><button id="hosted-begin" type="button">PC에 승인 요청</button></div>
    <a id="hosted-restart" href="jincharo://start" role="button" hidden>PC 앱 다시 시작</a>
    <button id="hosted-recheck" type="button" hidden>연결 상태 다시 확인</button>
    <button id="hosted-disconnect" type="button" hidden>연결 해제 · 승인 취소</button>
    <p id="hosted-state" role="status" aria-live="polite">승인 요청 전에는 로컬 앱을 탐색하지 않습니다.</p><a href="/try/">설치 없이 브라우저 체험 안내 보기</a>`;
  document.body.insertBefore(panel, document.querySelector("main"));
  const style = document.createElement("style");
  style.textContent = ".hosted-local{height:100dvh;min-height:0}.hosted-local .app-main{flex:1;min-height:0;height:auto}.hosted-local #hosted-connection.paired{display:flex;flex-wrap:nowrap;align-items:center;gap:8px;width:100%;max-width:none;margin:0;padding:4px 12px;border-width:0 0 1px;border-radius:0;line-height:1.3}.hosted-local #hosted-connection.paired h2{display:none}.hosted-local #hosted-connection.paired #hosted-state{order:0;flex:1;min-width:180px;margin:0;font-size:11px}.hosted-local #hosted-connection.paired #hosted-disconnect{order:1;margin:0;padding:4px 8px;font-size:10px}.hosted-local #hosted-connection.paired details,.hosted-local #hosted-connection.paired>a:not(#hosted-restart){display:none}.hosted-local.bridge-connected .conversation-head{height:48px;padding:0 18px}.hosted-local.bridge-connected .conversation-head .eyebrow{display:none}.hosted-local.bridge-connected .conversation-head h1{font-size:16px}.hosted-local.bridge-connected #setup{height:24px;font-size:9px}.hosted-local.bridge-connected #setup-actions:not(.needs-attention){display:none}.hosted-local.bridge-connected .messages{padding-top:18px;padding-bottom:18px}.hosted-local.bridge-connected .composer-wrap>.muted{display:none}.hosted-local.bridge-connected .privacy-preference{display:none}.hosted-local.bridge-connected .tool-dock{padding-top:5px}.hosted-local.bridge-connected .chat-form{padding-top:5px}#hosted-connection{max-width:960px;margin:18px auto;padding:20px;border:1px solid #b8cbc5;border-radius:16px;background:#f5faf7;line-height:1.6}#hosted-connection h2{margin:0}#hosted-connection button{padding:8px 14px;margin:4px}#hosted-connection p{margin:10px 0}";
  style.textContent += "#hosted-install{margin:14px 0;padding:14px;border:1px solid #c8d8d2;border-radius:12px;background:#fff}#hosted-install p{font-size:14px}.hosted-install-button{display:inline-block;padding:10px 16px;border-radius:9px;background:#285f50;color:#fff!important;font-weight:700;text-decoration:none}#hosted-install small{display:block;margin-top:10px;color:#53645f;line-height:1.55}.hosted-local #hosted-connection.paired #hosted-install{display:none}#hosted-restart{display:inline-block;padding:8px 14px;margin:4px;border:1px solid #3769df;border-radius:8px;background:#3769df;color:white;text-decoration:none}#hosted-restart[hidden],#hosted-recheck[hidden]{display:none}@media(max-width:650px){.hosted-install-button{display:block;text-align:center}}";
  document.head.append(style);
  style.textContent += "body.bridge-tools-open #hosted-connection{margin:8px auto;padding:12px 16px}body.bridge-tools-open #hosted-install{display:none}body.bridge-tools-open #hosted-title::after{content:\" · AI 답변에만 필요\";font-size:13px;font-weight:400;color:#53645f}";
  style.textContent += ".hosted-local #hosted-connection.paired{display:none}.hosted-local #hosted-connection.paired:focus-within{display:none}";
  const beginButton = panel.querySelector("#hosted-begin"), approval = panel.querySelector("#hosted-approval");
  const disconnectButton = panel.querySelector("#hosted-disconnect"), status = panel.querySelector("#hosted-state");
  const restartButton = panel.querySelector("#hosted-restart"), recheckButton = panel.querySelector("#hosted-recheck");
  const headerRetry = document.querySelector("#connection-retry"), headerSettings = document.querySelector("#connection-settings");
  const headerRevoke = document.querySelector("#connection-revoke");
  const downloadButton = panel.querySelector("#hosted-download"), saveLink = panel.querySelector("#hosted-save"), downloadState = panel.querySelector("#hosted-download-state");
  let installerUrl = null, installerUrlTimer = null;
  async function downloadInstaller() {
    if (downloadButton.disabled) return;
    downloadButton.disabled = true; downloadState.textContent = " 설치 파일을 확인하고 있습니다…";
    const names = ["part01", "part02", "part03", "part04"];
    const expectedSizes = [16777216, 16777216, 16777216, 14933988];
    try {
      const buffers = [];
      for (let index = 0; index < names.length; index += 1) {
        downloadState.textContent = ` 설치 파일 받는 중 (${index + 1}/${names.length})…`;
        const response = await fetch(`/downloads/Career-Windows-Setup-v0.1.0-review.exe.${names[index]}`, {credentials:"same-origin", cache:"no-store"});
        if (!response.ok) throw new Error("설치 파일 조각을 받지 못했습니다.");
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength !== expectedSizes[index]) throw new Error("설치 파일 크기가 맞지 않습니다.");
        buffers.push(buffer);
      }
      const blob = new Blob(buffers, {type:"application/vnd.microsoft.portable-executable"});
      const digest = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())));
      if (digest !== "82a16dbcbb0f989cbb90648672bc0d53fc74f21752f686d0306a86c1569cc0c0") throw new Error("설치 파일 검증에 실패했습니다.");
      installerUrl = URL.createObjectURL(blob); saveLink.href = installerUrl; saveLink.hidden = false; downloadButton.hidden = true;
      downloadState.textContent = " 준비가 끝났습니다. ‘설치 파일 저장하기’를 눌러 주세요.";
      clearTimeout(installerUrlTimer); installerUrlTimer = setTimeout(() => {
        URL.revokeObjectURL(installerUrl); installerUrl = null; saveLink.removeAttribute("href"); saveLink.hidden = true;
        downloadButton.hidden = false; downloadButton.textContent = "Windows 앱 설치 파일 다시 준비";
        downloadState.textContent = " 준비 시간이 지나 파일을 지웠습니다. 다시 준비해 주세요.";
      }, 10 * 60 * 1000);
    } catch (error) {
      downloadState.textContent = ` ${error.message} 잠시 뒤 다시 시도해 주세요.`;
    } finally { downloadButton.disabled = false; }
  }
  function render(connected, message) {
    document.body.classList.toggle("bridge-approved", connected);
    if (!connected) {
      document.body.classList.remove("bridge-connected");
      document.querySelector("#setup").classList.remove("sr-only");
      restartButton.hidden = true;
      recheckButton.hidden = true;
    }
    panel.classList.toggle("paired", connected); panel.querySelector("#hosted-help").open = !connected;
    approval.hidden = connected; disconnectButton.hidden = !connected; status.textContent = message;
    document.querySelector("#privacy-status-text").textContent = connected ? "로컬 AI 연결 확인 중" : "PC 승인 대기";
    headerSettings.hidden = !connected;
    headerRetry.hidden = !connected;
    document.querySelector("#setup").textContent = connected ? "PC에 연결되었습니다. 준비 상태를 확인하세요." : "도구는 바로 열 수 있습니다. AI 답변을 받으려면 PC 앱 연결과 Ollama가 필요합니다.";
    // 도구 화면(자기이해·진로탐색·진학탐색)은 PC 승인 없이도 열린다. AI 상담 전송만 연결이 필요하다.
    document.body.classList.toggle("bridge-tools-open", !connected);
    document.querySelector("main").inert = false; document.querySelector(".top-nav").inert = false;
    document.querySelector("#new-chat").inert = false;
    window.dispatchEvent(new CustomEvent("jc-bridge-state", {detail:{connected}}));
  }
  function readApprovalToken() {
    try {
      const value = localStorage.getItem(APPROVAL_KEY);
      return value && /^[0-9a-f]{64}$/.test(value) ? value : null;
    } catch (_) { return null; }
  }
  function writeApprovalToken(value) {
    try { if (value) localStorage.setItem(APPROVAL_KEY, value); else localStorage.removeItem(APPROVAL_KEY); }
    catch (_) { /* A private browser may require approval again after reopening. */ }
  }
  function clearConnection(message) {
    ++generation; token = null; pending = null; clearTimeout(claimTimer); writeApprovalToken(null);
    session.abort(); session = new AbortController(); render(false, message);
  }
  function setAppReady(value, message = "") {
    const available = value === true && !!token;
    document.body.classList.toggle("bridge-connected", available);
    restartButton.hidden = available || !token;
    recheckButton.hidden = available || !token;
    headerRetry.hidden = available || !token;
    document.querySelector("#privacy-status-text").textContent = available ? "로컬 AI에 연결됨" : (token ? "로컬 AI 연결 끊김" : "PC 승인 대기");
    if (message) status.textContent = message;
    else if (available) status.textContent = "로컬 AI 연결됨 · 같은 PC에서 처리·저장 · 승인 취소 전까지 유지";
    else if (token) status.textContent = "승인은 유지되어 있습니다. PC 앱을 자동으로 다시 확인하고 있습니다.";
  }
  function restart() {
    if (!token) return false;
    setAppReady(false, "PC 앱 시작을 요청했습니다. 연결되면 이 탭에서 자동으로 이어갑니다.");
    window.dispatchEvent(new CustomEvent("jc-bridge-retry"));
    const launcher = document.createElement("a");
    launcher.href = "jincharo://start";
    launcher.hidden = true;
    document.body.appendChild(launcher);
    launcher.click();
    launcher.remove();
    return true;
  }
  async function disconnect(message = "연결과 승인을 취소했습니다. 다시 연결하려면 PC에 새 승인을 요청하세요.") {
    const previous = token;
    if (previous) {
      const response = await postApproval("revoke", {token:previous});
      if (!response.ok) throw new Error("승인 취소를 완료하지 못했습니다.");
    }
    clearConnection(message);
  }
  const hex = bytes => [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
  async function postApproval(action, body) {
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 15000);
    try { return await fetch(APPROVAL + action, {method:"POST", headers:{"Content-Type":"application/json","X-Career-Approval":"1"}, body:JSON.stringify(body), targetAddressSpace:"loopback", credentials:"omit", cache:"no-store", redirect:"error", referrerPolicy:"no-referrer", signal:controller.signal}); }
    finally { clearTimeout(timeout); }
  }
  async function begin() {
    if (busy || token) return; busy = true; beginButton.disabled = true;
    try {
      if (location.protocol !== "https:" || !window.isSecureContext || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) throw new Error("같은 Windows PC의 HTTPS 브라우저에서만 지원합니다.");
      const proofBytes = crypto.getRandomValues(new Uint8Array(32));
      const challenge = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", proofBytes)));
      const response = await postApproval("begin", {challenge});
      if (!response.ok) throw new Error("PC 앱에 승인 요청을 보내지 못했습니다.");
      const data = await response.json();
      if (!/^apr_[0-9a-f]{32}$/.test(data.request_id) || data.origin !== location.origin) throw new Error("PC 앱의 승인 응답을 확인하지 못했습니다.");
      pending = {requestId:data.request_id, proof:hex(proofBytes)};
      status.textContent = "Windows 승인창에서 사이트 주소를 확인해 주세요. 승인하면 이 화면이 자동으로 연결됩니다.";
      scheduleClaim(350);
    } finally { busy = false; beginButton.disabled = false; }
  }
  function scheduleClaim(delay = 750) {
    clearTimeout(claimTimer);
    if (!pending || token) return;
    claimTimer = setTimeout(() => claim().catch(error => {
      if (pending) {
        status.textContent = "Windows 승인 결과를 기다리고 있습니다…";
        scheduleClaim(1200);
      } else {
        pending = null; status.textContent = error.message;
      }
    }), delay);
  }
  async function claim() {
    if (busy || !pending || token) { scheduleClaim(); return; } busy = true;
    try {
      const response = await postApproval("claim", {request_id:pending.requestId, proof:pending.proof}), data = await response.json();
      if (response.status === 202) { status.textContent = "Windows 승인 결과를 기다리고 있습니다…"; scheduleClaim(); return; }
      if (!response.ok || data.state !== "granted" || !/^[0-9a-f]{64}$/.test(data.token) || data.origin !== location.origin) {
        pending = null;
        throw new Error("승인이 거절되었거나 만료되었습니다. 새로 요청하세요.");
      }
      token = data.token; pending = null; writeApprovalToken(token);
      clearTimeout(claimTimer);
      render(true, "승인이 유지됩니다. PC 앱의 실제 연결 상태를 확인하고 있습니다."); resolveReady();
    } finally { busy = false; }
  }
  async function request(path, options = {}) {
    const method = (options.method || "GET").toUpperCase(), url = new URL(path, BASE);
    const allowed = method === "GET" && (GET.has(url.pathname) || /^\/api\/v1\/history\/[0-9a-f]{32}$/.test(url.pathname) || /^\/api\/v1\/surveys\/(interest|strength|value)\/(short|detailed)$/.test(url.pathname) || /^\/api\/v1\/chat\/recovery\/[0-9a-f-]{36}$/.test(url.pathname)) || method === "POST" && POST.has(url.pathname) || method === "PUT" && PUT.has(url.pathname);
    if (url.origin !== BASE || !allowed || path.includes("\\") || path.includes("#")) throw new Error("이 기능은 PC용 앱에서만 사용할 수 있습니다.");
    if (!token) { clearConnection("PC 승인이 필요합니다."); throw new Error("PC 승인이 필요합니다."); }
    const headers = new Headers(options.headers || {}); headers.set("X-Bridge-Token", token);
    const signal = AbortSignal.any([session.signal, ...(options.signal ? [options.signal] : [])]), epoch = generation;
    const response = await fetch(url.href, {...options, method, headers, targetAddressSpace:"loopback", credentials:"omit", cache:"no-store", redirect:"error", referrerPolicy:"no-referrer", signal});
    if (epoch !== generation) throw new Error("연결이 변경되어 응답을 사용하지 않습니다.");
    if (response.status === 401 || response.status === 403) clearConnection("승인이 유효하지 않습니다. 다시 승인해 주세요.");
    return response;
  }
  beginButton.onclick = () => begin().catch(error => { status.textContent = error.name === "AbortError" || error instanceof TypeError ? "같은 PC에서 Career 앱이 실행 중인지와 브라우저의 로컬 네트워크 접근 허용을 확인하세요." : error.message; });
  disconnectButton.onclick = async () => {
    try { await disconnect(); }
    catch (error) { render(true, error.message || "승인 취소를 완료하지 못했습니다."); }
  };
  downloadButton.onclick = downloadInstaller;
  saveLink.onclick = () => { downloadState.textContent = " 설치 파일 저장을 시작했습니다. 다운로드 목록을 확인해 주세요."; };
  restartButton.onclick = event => { event.preventDefault(); restart(); };
  recheckButton.onclick = () => window.dispatchEvent(new CustomEvent("jc-bridge-retry"));
  headerRetry.onclick = () => restart();
  headerRevoke.onclick = async () => {
    headerSettings.open = false;
    try { await disconnect(); } catch (error) {
      status.textContent = error.message || "승인 취소를 완료하지 못했습니다.";
      const alert = document.querySelector("#app-notice");
      if (alert) { alert.textContent = status.textContent; alert.hidden = false; }
      headerSettings.open = true;
    }
  };
  token = readApprovalToken();
  if (token) {
    render(true, "승인이 유지됩니다. PC 앱의 실제 연결 상태를 확인하고 있습니다."); resolveReady();
  } else {
    render(false, "승인 요청 전에는 로컬 앱을 탐색하지 않습니다. 개인 식별 정보를 입력하지 마세요.");
  }
  window.JCBridge = Object.freeze({ready, request, begin, claim, disconnect, restart, setAppReady});
})();
