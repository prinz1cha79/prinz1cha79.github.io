import { questions } from './questions.mjs';

const button = document.querySelector('#pilot-start');
const status = document.querySelector('#pilot-status');
const chat = document.querySelector('#chat');
const capability = location.hash.slice(1);
if (location.hash) history.replaceState(null, '', location.pathname);

async function phone(path, body) {
  const response = await fetch('http://127.0.0.1:18081/pocketpal/' + path, {
    method: 'POST',
    targetAddressSpace: 'loopback',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(78000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + capability },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('phone_response');
  return response.json();
}

function show(role, text) {
  const row = document.createElement('div');
  row.className = 'message-row ' + role;
  const content = document.createElement('div');
  content.className = 'message-content';
  const speaker = document.createElement('span');
  speaker.className = 'speaker';
  speaker.textContent = role === 'user' ? '가상학생' : '이 휴대폰의 진로상담 AI';
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  bubble.textContent = text;
  content.append(speaker, bubble);
  row.append(content);
  chat.append(row);
}

if (window.top === window && /^[a-f0-9]{32}$/.test(capability)) {
  button.disabled = false;
  status.textContent = '시작을 누르고 Chrome에서 기기 접근을 묻는 경우에만 허용해 주세요.';
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = '휴대폰 로컬 모델을 확인하는 중…';
    try {
      if (!(await phone('prepare', {})).ready) throw new Error('not_ready');
      for (const question of questions) {
        show('user', question);
        status.textContent = '휴대폰에서 답변을 생성하는 중…';
        const { text, reason } = await phone('chat', { question });
        if (reason !== 'stop' || typeof text !== 'string' || !text.trim() || text.length > 3500) {
          throw new Error('incomplete');
        }
        show('assistant', text);
      }
      // Allow the browser to render the two answers before emitting the device-only receipt.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const answers = [...chat.querySelectorAll('.assistant .message-bubble')];
      if (answers.length !== 2 || answers.some(answer => !answer.getClientRects().length)) throw new Error('display');
      if (!(await phone('pilot-report', { visibleCompletedTurns: 2 })).verified) throw new Error('receipt');
      status.textContent = '가상 상담 두 턴을 완료했습니다.';
    } catch {
      status.textContent = '시험을 완료하지 못했습니다. Chrome 기기 접근과 모델 상태를 확인해 주세요. 다시 시험하려면 진차로AI 앱에서 시험 연결을 끈 뒤 상담을 다시 여세요.';
    }
  }, { once: true });
}
