// The shell receives only a fixed pack ID and readiness, never questions or records.
const packs = Object.freeze({
  'adm-struct-2028-u0000149': './packs/adm-struct-2028-u0000149.json',
  'major-placement-2026-konkuk-seoul': './packs/major-placement-2026-konkuk-seoul.json',
});
const launch = /^(\d{4,5})\.([a-f0-9]{32})$/.exec(location.hash.slice(1));
if (location.hash) history.replaceState(null, '', location.pathname);
if (window.top === window && launch && Number(launch[1]) >= 1024 && Number(launch[1]) <= 65535) {
  const status = document.querySelector('#status');
  const button = document.querySelector('#connect');
  const phone = 'http://127.0.0.1:' + Number(launch[1]);
  const inflight = new Map();
  document.querySelector('#guide').textContent = '질문과 기록은 휴대폰 안에서만 처리합니다. 필요한 공개 입시 자료팩은 자동으로 내려받아 휴대폰에서 검증합니다.';
  button.disabled = false;
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = '휴대폰 상담을 여는 중… Chrome에서 기기 접근을 묻는 경우에만 허용해 주세요.';
    try {
      // Ask Chrome from the top-level user click. This endpoint returns no
      // model, token, question, history, or mutable app state.
      const health = await fetch(phone + '/counsel-health', {
        targetAddressSpace: 'loopback', method: 'GET', credentials: 'omit', redirect: 'error',
        cache: 'no-store', signal: AbortSignal.timeout(35000),
      });
      if (!health.ok || (await health.json()).available !== true) throw new Error('bridge_unavailable');
    } catch {
      status.textContent = '기기 접근을 허용하거나, 진차로AI 앱에서 ‘휴대폰 내부 상담’으로 열어 주세요.';
      button.disabled = false;
      return;
    }
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    frame.setAttribute('allow', 'loopback-network; local-network');
    frame.title = '이 휴대폰에서 실행하는 진차로 상담';
    frame.referrerPolicy = 'no-referrer';
    const timeout = setTimeout(() => {
      status.textContent = '연결되지 않았어요. 진차로AI 앱에서 ‘휴대폰 내부 상담’으로 열거나 Chrome의 기기 접근을 확인해 주세요.';
    }, 16000);
    window.addEventListener('message', event => {
      if (event.origin !== phone || event.source !== frame.contentWindow || !event.data) return;
      const { type, id } = event.data;
      if (type === 'jincharo.ready') {
        clearTimeout(timeout);
        status.textContent = '이 휴대폰에서 상담을 열었어요.';
        document.querySelector('#guide').hidden = true;
        button.hidden = true;
      } else if (type === 'jincharo.pack.get' && Object.hasOwn(packs, id)) {
        if (!inflight.has(id)) {
          const pull = fetch(packs[id], {
            method: 'GET', cache: 'no-store', credentials: 'same-origin', referrerPolicy: 'no-referrer',
            redirect: 'error', signal: AbortSignal.timeout(8000),
          }).then(async response => {
            if (!response.ok) return null;
            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8', { fatal: true });
            let total = 0, value = '';
            for (;;) {
              const part = await reader.read();
              if (part.done) return value + decoder.decode();
              total += part.value.length;
              if (total > 16000) { await reader.cancel(); return null; }
              value += decoder.decode(part.value, { stream: true });
            }
          }).catch(() => null);
          inflight.set(id, pull);
        }
        void inflight.get(id).then(text => {
          frame.contentWindow?.postMessage({ type: 'jincharo.pack.envelope', id, text }, phone);
        });
      }
    });
    frame.src = phone + '/counsel/#' + launch[2];
    document.querySelector('#slot').append(frame);
  });
}
