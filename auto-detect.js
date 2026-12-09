/* 승인 전 화면에서만: 같은 PC의 Career 앱이 실행 중인지 데이터 없는 요청 1회로 감지한다.
   승인창은 생략하지 않는다 — 버튼은 기존 'PC에 승인 요청'(Windows 승인창)을 그대로 누를 뿐이다.
   앱이 꺼져 있으면 조용히 아무것도 하지 않는다. 자동 반복 폴링 없음(탭이 다시 보일 때 최대 1회/3분, 총 3회). */
(() => {
  "use strict";
  if (window.JC_HOSTED_CONFIG?.enabled !== true || window.JC_AUTO_DETECT) return;
  const BASE = "http://127.0.0.1:8010", MIN_GAP = 3 * 60 * 1000, MAX_AUTO = 3, HEADS_UP_MS = 1800;
  const panel = document.querySelector("#hosted-connection");
  const begin = document.querySelector("#hosted-begin");
  if (!panel || !begin) return;
  const line = document.createElement("div");
  line.id = "hosted-detect"; line.hidden = true; line.setAttribute("role", "status"); line.setAttribute("aria-live", "polite");
  line.style.cssText = "margin:8px 0;padding:8px 12px;border-radius:8px;background:#eef6ff;border:1px solid #a9c4ec;font-size:13px;line-height:1.6";
  const text = document.createElement("span");
  const connect = document.createElement("button");
  connect.type = "button"; connect.textContent = "이 브라우저 연결"; connect.hidden = true;
  const retry = document.createElement("button");
  retry.type = "button"; retry.textContent = "내 PC 앱 다시 찾기"; retry.hidden = true;
  line.append(text, connect, retry);
  panel.querySelector("#hosted-approval").before(line);
  let tries = 0, last = 0, busy = false, found = false;
  const unapproved = () => document.body.classList.contains("bridge-tools-open");
  // 응답 내용은 읽지 않는다(no-cors). 연결이 되었는지(앱이 떠 있는지)만 알 수 있다.
  async function ping(base = BASE) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 2500);
    try { await fetch(base + "/api/v1/bridge/status", {mode: "no-cors", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", targetAddressSpace: "loopback", signal: controller.signal}); return true; }
    catch (_) { return false; }
    finally { clearTimeout(timer); }
  }
  async function detect(manual = false, base = BASE) {
    if (busy || found || !unapproved() || document.hidden && !manual) return found;
    if (!manual && (tries >= MAX_AUTO || Date.now() - last < MIN_GAP)) return found;
    busy = true; tries += manual ? 0 : 1; last = Date.now(); retry.hidden = true;
    line.hidden = false; connect.hidden = true;
    text.textContent = "이 PC에서 Career 앱을 찾는 중입니다. 브라우저가 ‘로컬 네트워크의 기기 접근’ 허용을 물으면 같은 PC의 앱을 찾기 위한 것이니 ‘허용’을 눌러 주세요. ";
    await new Promise(r => setTimeout(r, HEADS_UP_MS));
    const ok = await ping(base);
    busy = false;
    if (ok && unapproved()) {
      found = true; line.hidden = false; connect.hidden = false;
      text.textContent = "이 PC에서 Career 앱이 실행 중입니다. 연결하면 Windows 승인창이 나타납니다. 사이트 주소를 확인해 승인해 주세요. ";
    } else {
      line.hidden = manual ? false : true;
      if (manual) { text.textContent = "앱을 찾지 못했습니다. PC에서 Career 앱을 실행했는지, 브라우저의 로컬 네트워크 접근이 막혀 있지 않은지 확인해 주세요. "; retry.hidden = false; }
      else retry.hidden = true;
      const hint = document.querySelector("#hosted-help");
      if (!manual) { /* 조용히: 기존 안내 그대로 */ }
    }
    return found;
  }
  connect.onclick = () => begin.click();
  retry.onclick = () => { found = false; detect(true); };
  window.addEventListener("jc-bridge-state", event => { if (event.detail.connected) { line.hidden = true; found = false; } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) detect(false); });
  window.JC_AUTO_DETECT = Object.freeze({ping, detect});
  setTimeout(() => detect(false), 600);
})();
