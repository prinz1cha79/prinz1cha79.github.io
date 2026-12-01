/* Viewing is read-only. Explicit continuation selects a version, never copies transcript text. */
(() => {
  'use strict';
  // Web mode removes local elements; keep references so lifecycle cleanup is safe.
  const elements = new Map([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
  const byId = id => elements.get(id);
  const openButton = byId('history-open'), dialog = byId('history-dialog');
  if (!openButton || !dialog) return;
  let epoch = 0, active = null, selected = null, revision = null;
  let nextOffset = null, before = null, suspended = false, uncertain = false;
  let windowed = false, detailStale = false;
  const MAX_MESSAGES = 500, MAX_CHARACTERS = 2000000;
  // Transport admission matches LocalStore.conversation_history UTF-8 limits.
  // MAX_CHARACTERS is only a soft boundary between complete display pages.
  const MAX_PAGE_BYTES = 2 * 1024 * 1024, MAX_MESSAGE_BYTES = 400000;
  const utf8 = new TextEncoder();
  const ready = () => !suspended && state.modeReady &&
    (hostedLocal ? hostedConnected && hostedAppReady
      : !state.web && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname));
  const status = text => { byId('history-status').textContent = text + (detailStale ? ' 화면은 이전에 확인한 내용이며 최신 상태가 아닐 수 있습니다. 선택한 대화를 새로 확인하세요.' : ''); };
  const valid = op => active === op && epoch === op.epoch && dialog.open && ready();
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const count = value => Number.isSafeInteger(value) && value >= 0;
  const text = value => typeof value === 'string';
  const revisionValid = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
  function messageId(value) {
    if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return BigInt(value);
    if (typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n) return BigInt(value);
    throw new Error('invalid-message-id');
  }
  function checkConversation(value) {
    if (!record(value) || !text(value.id) || !value.id.trim() || !text(value.created_at) ||
        !text(value.updated_at) || !count(value.message_count)) throw new Error('invalid-conversation');
    // Ensure the exact identifier is usable without silently repairing it.
    encodeURIComponent(value.id);
  }
  function checkList(data, offset) {
    if (!record(data) || !Array.isArray(data.items) || data.items.length > 30 || !count(data.total) ||
        typeof data.has_more !== 'boolean') throw new Error('invalid-list');
    const ids = new Set();
    for (const item of data.items) {
      checkConversation(item);
      if (ids.has(item.id)) throw new Error('duplicate-conversation');
      ids.add(item.id);
    }
    if (data.has_more ? (!data.items.length || !count(data.next_offset) || data.next_offset <= offset || data.next_offset > 100000) : data.next_offset !== null)
      throw new Error('invalid-list-cursor');
  }
  function checkDetail(data, id, older, cursor, expected) {
    if (!record(data)) throw new Error('invalid-detail');
    checkConversation(data.conversation);
    if (data.conversation.id !== id || !revisionValid(data.revision) ||
        (older && data.revision !== expected) || !Array.isArray(data.messages) || data.messages.length > 50 ||
        typeof data.has_more !== 'boolean' || data.conversation.message_count < data.messages.length)
      throw new Error('invalid-detail');
    let previous = 0n, size = 0, pageBytes = 0;
    for (const message of data.messages) {
      if (!record(message) || !['user', 'assistant', 'system'].includes(message.role) ||
          !text(message.content) || !text(message.created_at)) throw new Error('invalid-message');
      const current = messageId(message.id);
      if (current <= previous || (older && current >= messageId(cursor))) throw new Error('invalid-message-order');
      previous = current;
      size += message.content.length;
      const messageBytes = utf8.encode(message.content).length;
      pageBytes += messageBytes;
      if (messageBytes > MAX_MESSAGE_BYTES || pageBytes > MAX_PAGE_BYTES) throw new Error('invalid-message-size');
    }
    if (data.has_more ? (!data.messages.length || messageId(data.next_before_id) !== messageId(data.messages[0].id)) : data.next_before_id !== null)
      throw new Error('invalid-detail-cursor');
    return size;
  }
  function staleDetail() {
    revision = null; before = null; detailStale = selected !== null;
    // Retain the last verified display, but require a fresh detail before actions.
  }
  function controls() {
    // The visible entry lives in the recent-conversation panel. Keep this
    // internal button for the existing dialog action without duplicating UI.
    openButton.hidden = true;
    openButton.disabled = state.sending;
    dialog.setAttribute('aria-busy', String(!!active));
    dialog.querySelectorAll('[data-history-action]').forEach(el => { el.disabled = !!active; });
    byId('history-more').hidden = nextOffset === null;
    byId('history-older').hidden = before === null;
    byId('history-delete').disabled = !!active || !revision || !selected;
    byId('history-delete').hidden = hostedLocal;
    byId('history-continue').disabled = !!active || !/^[0-9a-f]{64}$/.test(revision || '') || !selected;
    byId('history-refresh-detail').disabled = !!active || !selected;
  }
  function invalidate() {
    ++epoch;
    if (active) {
      if (active.deleting) uncertain = true;
      clearTimeout(active.timer);
      active.controller.abort();
    }
    active = null;
  }
  function clearDetail() {
    selected = null; revision = null; before = null; windowed = false; detailStale = false;
    byId('history-transcript').replaceChildren();
    byId('history-summary').textContent = '';
  }
  function close() {
    invalidate(); clearDetail(); nextOffset = null;
    byId('history-list').replaceChildren();
    dialog.close(); controls();
    if (uncertain) {
      byId('history-notice').textContent = '삭제 요청의 완료 여부를 확인하지 못했습니다. 기록을 다시 열어 상태를 확인하세요. 자동 재시도하지 않습니다.';
    }
    const panel = byId('history-sidebar-panel');
    const target = panel?.querySelector('summary');
    (target?.getClientRects().length ? target : byId('chat-input'))?.focus();
  }
  async function request(path, deleting, consume) {
    if (!ready() || !dialog.open || active || state.sending) return;
    const op = {epoch: ++epoch, deleting, controller: new AbortController()};
    active = op; controls(); status(deleting ? '선택한 대화 삭제 중…' : '저장된 기록을 읽는 중…');
    op.timer = setTimeout(() => {
      if (!valid(op)) return;
      invalidate();
      staleDetail();
      controls();
      status(deleting ? '대기 시간이 초과되었습니다. 삭제 완료 여부는 알 수 없습니다. 새로 확인하세요.' : '대기 시간이 초과되었습니다. 다시 확인하려면 새로고침을 선택하세요.');
      if (!deleting) status('기록을 다시 확인하지 못했습니다. 다시 확인하세요.');
    }, 30000);
    try {
      const response = await productFetch('/api/v1/history' + path, {
        method: deleting ? 'DELETE' : 'GET', signal: op.controller.signal,
        cache: 'no-store', credentials: 'same-origin', redirect: 'error',
        ...(deleting ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify({expected_revision: revision, confirmed: true})} : {}),
      });
      if (!valid(op)) return;
      if (!response.ok) {
        if (path.split('?')[0] === `/${encodeURIComponent(selected)}` && (response.status === 409 || response.status === 404)) {
          revision = null; before = null; detailStale = false;
          byId('history-transcript').replaceChildren();
          byId('history-summary').textContent = '';
          status(response.status === 409 ? '기록이 변경되었습니다. 선택한 대화를 새로 확인하세요. 이전 내용과 섞지 않습니다.' : '이 대화는 삭제되었거나 찾을 수 없습니다. 목록을 새로 확인하세요.');
          return;
        }
        throw new Error('request-failed');
      }
      const data = deleting ? null : await response.json();
      if (!valid(op)) return;
      consume(data);
    } catch (_) {
      if (!valid(op)) return;
      if (deleting) { uncertain = true; revision = null; } else staleDetail();
      status(deleting ? '삭제 완료 여부를 확인하지 못했습니다. 자동 재시도하지 않습니다. 목록을 새로 확인하세요.' : '기록을 읽지 못했습니다. 새로 확인하세요.');
      if (!deleting) status('기록을 다시 확인하지 못했습니다. 다시 확인하세요.');
    } finally {
      clearTimeout(op.timer);
      if (valid(op)) { active = null; controls(); }
    }
  }
  function loadList(more = false) {
    if (active) return;
    const offset = more ? nextOffset : 0;
    if (offset === null) return;
    return request(`?offset=${offset}&limit=30`, false, data => {
      checkList(data, offset);
      const list = byId('history-list'), fragment = document.createDocumentFragment();
      for (const item of data.items) {
        if (more && [...list.children].some(el => el.dataset.id === item.id)) continue;
        const li = document.createElement('li'); li.dataset.id = item.id;
        const button = document.createElement('button'); button.type = 'button';
        button.dataset.historyAction = '';
        button.textContent = `${item.updated_at} · 저장된 메시지 ${item.message_count}개 · ${item.id}`;
        button.addEventListener('click', () => loadDetail(item.id)); li.append(button); fragment.append(li);
      }
      if (!more) { clearDetail(); list.replaceChildren(fragment); } else list.append(fragment);
      nextOffset = data.has_more ? data.next_offset : null;
      status(`대화 ${list.children.length}개 표시 / 조회 시 전체 ${data.total}개. 목록은 다른 창의 변경으로 달라질 수 있습니다.${uncertain ? ' 이전 삭제 요청의 결과는 이 목록에서 확인하세요.' : ''}`);
    });
  }
  function loadDetail(id, older = false) {
    if (active) return;
    const cursor = before, expected = revision;
    if (older && (cursor === null || !expected || id !== selected)) return;
    return request(`/${encodeURIComponent(id)}?limit=50${older ? `&before_id=${encodeURIComponent(cursor)}&expected_revision=${encodeURIComponent(expected)}` : ''}`, false, data => {
      const incomingSize = checkDetail(data, id, older, cursor, expected);
      const fragment = document.createDocumentFragment(), transcript = byId('history-transcript');
      // Keep a bounded display window; older navigation never grows DOM forever.
      const replaceWindow = older && (transcript.children.length + data.messages.length > MAX_MESSAGES ||
        transcript.textContent.length + incomingSize > MAX_CHARACTERS);
      for (const message of data.messages) {
        if (older && !replaceWindow && [...transcript.children].some(el => el.dataset.id === String(message.id))) continue;
        const entry = document.createElement('li'); entry.dataset.id = String(message.id);
        entry.dataset.role = message.role;
        const label = document.createElement('strong'); label.textContent = `${message.role} · ${message.created_at}`;
        const content = document.createElement('p'); content.style.whiteSpace = 'pre-wrap'; content.style.overflowWrap = 'anywhere';
        content.textContent = message.content; entry.append(label, content);
        if (message.role === "assistant") citationReviewNote(entry, message.content);
        fragment.append(entry);
      }
      if (!older || replaceWindow) transcript.replaceChildren(fragment); else transcript.prepend(fragment);
      selected = id; detailStale = false;
      windowed = older ? (windowed || replaceWindow) : false;
      revision = data.revision; before = data.has_more ? data.next_before_id : null;
      byId('history-summary').textContent = `저장된 메시지 ${data.conversation.message_count}개 중 ${transcript.children.length}개 표시.${windowed ? ' 메모리 제한으로 최근 표시한 메시지는 접고 현재의 오래된 구간만 표시합니다. 선택한 대화 새로 확인으로 최신 페이지를 볼 수 있습니다.' : ''}${data.has_more ? ' 더 오래된 메시지가 있습니다.' : ' 이전 페이지가 더 없습니다.'} 본문만 표시하며 도구 결과와 출처 메타데이터는 포함하지 않습니다. 이 기록 조회에서는 답변별 출처 제목·버전을 확인할 수 없으며, 현재 답변의 출처를 대신 연결하지 않습니다.`;
      status(replaceWindow ? '표시 한도에 도달하여 이번 오래된 페이지로 화면을 바꿨습니다. 기록을 삭제한 것은 아닙니다. 최신 페이지는 선택한 대화 새로 확인으로 볼 수 있습니다.' : '보는 동안에는 기록을 보내거나 바꾸지 않습니다. 이어 쓰기를 선택하고 확인한 뒤 새 질문을 전송하면 이 상담에 저장됩니다.');
    });
  }
  openButton.addEventListener('click', () => {
    if (!ready() || state.sending || dialog.open) return;
    dialog.showModal(); byId('history-close').focus(); loadList();
  });
  byId('history-close').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  byId('history-refresh').addEventListener('click', () => loadList());
  byId('history-more').addEventListener('click', () => loadList(true));
  byId('history-refresh-detail').addEventListener('click', () => { if (selected) loadDetail(selected); });
  byId('history-older').addEventListener('click', () => loadDetail(selected, true));
  byId('history-continue').addEventListener('click', () => {
    if (!ready() || active || state.sending || !selected || !/^[0-9a-f]{64}$/.test(revision || '')) return;
    if (!confirm('선택한 과거 상담에서 이어 쓸까요? 다음에 직접 보내는 질문부터 이 상담에 저장되고 로컬 AI가 저장된 맥락 일부를 참고합니다. 다른 상담 기록·작성 중인 질문·도구 결과는 보존됩니다. 이전 전송 결과가 불명확했다면 중복 질문이 없는지 먼저 확인하세요.')) return;
    const id = selected, expected = revision;
    // Copy only the already validated and displayed DOM text before close clears
    // the dialog. It is display-only; the server remains the prompt authority.
    const transcript = byId('history-transcript');
    const displayed = [...transcript.children].map(entry => ({
      role: entry.dataset.role,
      content: entry.querySelector(':scope > p')?.textContent || '',
    })).filter(entry => entry.role === 'user' || entry.role === 'assistant');
    const incomplete = before !== null || windowed || displayed.length !== transcript.children.length;
    state.conversationId = id; state.conversationRevision = expected; state.chatAttempt = null;
    clearChatRecovery();
    close();
    // Browser Back/Forward may have changed the tab beneath this modal.
    // Only confirmed continuation brings the preserved composer into view.
    tab('chat');
    byId('messages').replaceChildren();
    byId('tool-cards').replaceChildren();
    if (incomplete) {
      const notice = document.createElement('p');
      notice.className = 'history-display-notice';
      notice.textContent = '저장된 대화의 일부만 표시하고 있습니다. 전체 내용은 저장된 대화 보기에서 확인할 수 있습니다.';
      byId('messages').append(notice);
    }
    for (const item of displayed) {
      const row = createMessageRow(item.role);
      const bubble = row.querySelector('.message-bubble');
      if (item.role === 'assistant') renderAnswerText(bubble, item.content, item.citation_sources);
      else bubble.textContent = item.content;
    }
    if (!displayed.length) message('선택한 상담에서 이어 쓸 수 있습니다. 아직 질문은 전송하지 않았습니다.');
    byId('messages').lastElementChild?.scrollIntoView({block: 'end'});
    byId('chat-meta').textContent = `이어 쓸 상담: ${id} · 질문과 도구 결과를 확인하고 직접 전송하세요.`;
    byId('chat-input').focus();
  });
  byId('history-delete').addEventListener('click', () => {
    if (hostedLocal || !ready() || active || state.sending || !selected || !revision) return;
    const id = selected;
    if (!confirm(`선택한 대화 ${id}만 영구 삭제할까요? 되돌릴 수 없습니다. 현재 작성 중인 내용은 유지됩니다.`)) return;
    request(`/${encodeURIComponent(id)}`, true, () => {
      for (const el of byId('history-list').children) { if (el.dataset.id === id) { el.remove(); break; } }
      clearDetail(); nextOffset = null; uncertain = false;
      byId('history-notice').textContent = '';
      status('선택한 대화를 삭제했습니다. 다른 대화는 삭제하지 않았습니다. 목록을 새로 확인하세요.');
    });
  });
  // Compact recent list shares the same owner-scoped API and validators as the
  // full dialog. Viewing or selecting never sends a chat request.
  const sidebar = byId('history-sidebar'), sideList = byId('history-sidebar-list');
  let sideEpoch = 0, sideController = null, sideTimer = null, sideNextOffset = null;
  if (sidebar && sideList) {
    const resize = byId('history-resize');
    const setWidth = value => {
      const width = Math.max(150, Math.min(400, Math.round(value)));
      sidebar.style.setProperty('--history-width', width + 'px');
      resize.setAttribute('aria-valuenow', String(width));
    };
    resize.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      const origin = event.clientX, width = sidebar.getBoundingClientRect().width;
      resize.setPointerCapture(event.pointerId);
      const move = e => setWidth(width + e.clientX - origin);
      const end = () => { resize.removeEventListener('pointermove', move); resize.removeEventListener('pointerup', end); resize.removeEventListener('pointercancel', end); };
      resize.addEventListener('pointermove', move);
      resize.addEventListener('pointerup', end);
      resize.addEventListener('pointercancel', end);
    });
    resize.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      setWidth(sidebar.getBoundingClientRect().width + (event.key === 'ArrowRight' ? 10 : -10));
    });
    const sideStatus = text => { byId('history-sidebar-status').textContent = text; };
    const sideCancel = () => {
      ++sideEpoch;
      sideController?.abort();
      sideController = null;
    };
    const mobile = window.matchMedia('(max-width: 850px)');
    if (mobile.matches) byId('history-sidebar-panel').open = false;
    async function sideFetch(path, controller) {
      const response = await productFetch('/api/v1/history' + path, {
        method: 'GET', signal: controller.signal, cache: 'no-store',
        credentials: 'same-origin', redirect: 'error',
      });
      if (!response.ok) throw new Error('history unavailable');
      return response.json();
    }
    async function selectRecent(id) {
      if (!ready() || state.sending || dialog.open) return;
      if (chatRecoveryRequired || chatRecoveryStorageFailed || pendingChatRecovery || state.chatAttempt?.uncertain) {
        sideStatus('이전 전송 결과를 먼저 확인해 주세요. 상담 기록을 바꾸지 않았습니다.');
        return;
      }
      if ((byId('chat-input').value.trim() || state.pendingTool) &&
          !confirm('상담을 바꾸어도 작성 중인 질문과 도구 결과는 유지됩니다. 선택한 상담으로 전환할까요?')) return;
      clearTimeout(sideTimer);
      sideCancel();
      const controller = new AbortController(), epochAtStart = sideEpoch;
      const previousId = state.conversationId, previousRevision = state.conversationRevision;
      sideController = controller;
      sideStatus('선택한 상담을 불러오는 중…');
      try {
        const data = await sideFetch('/' + encodeURIComponent(id) + '?limit=50', controller);
        if (controller.signal.aborted || epochAtStart !== sideEpoch || !ready() || state.sending ||
            state.conversationId !== previousId || state.conversationRevision !== previousRevision) return;
        checkDetail(data, id, false, null, null);
        const fragment = document.createDocumentFragment();
        if (data.has_more || data.messages.some(item => item.role === 'system')) {
          const note = document.createElement('p');
          note.className = 'history-display-notice';
          note.textContent = '저장된 대화의 일부만 표시하고 있습니다.';
          fragment.append(note);
        }
        for (const item of data.messages) {
          if (!['user', 'assistant'].includes(item.role)) continue;
          const row = document.createElement('div');
          row.className = 'message-row ' + item.role;
          if (item.role === 'assistant') {
            const avatar = document.createElement('div');
            avatar.className = 'avatar'; avatar.textContent = 'J'; row.append(avatar);
          }
          const content = document.createElement('div');
          content.className = 'message-content';
          if (item.role === 'assistant') {
            const label = document.createElement('span');
            label.className = 'speaker'; label.textContent = '진로상담 AI'; content.append(label);
          }
          const bubble = document.createElement('div');
          bubble.className = 'message-bubble';
          if (item.role === 'assistant') renderAnswerText(bubble, item.content, item.citation_sources);
          else bubble.textContent = item.content;
          content.append(bubble); row.append(content); fragment.append(row);
        }
        state.conversationId = id; state.conversationRevision = data.revision; state.chatAttempt = null;
        byId('messages').replaceChildren(fragment);
        byId('tool-cards').replaceChildren();
        sideList.querySelectorAll('button').forEach(button =>
          button.setAttribute('aria-current', String(button.dataset.id === id)));
        sideStatus('');
        if (mobile.matches) byId('history-sidebar-panel').open = false;
        tab('chat');
        byId('messages').lastElementChild?.scrollIntoView({block: 'end'});
      } catch (_) {
        if (!controller.signal.aborted && epochAtStart === sideEpoch)
          sideStatus('상담을 불러오지 못했습니다. 기존 상담과 초안은 그대로 유지됩니다.');
      } finally {
        if (sideController === controller) sideController = null;
      }
    }
    async function refreshRecent(append = false) {
      if (!ready() || state.sending || dialog.open) return;
      if (append && (sideController || sideNextOffset === null)) return;
      const offset = append ? sideNextOffset : 0;
      clearTimeout(sideTimer);
      if (!append) sideCancel();
      const controller = new AbortController(), epochAtStart = sideEpoch;
      sideController = controller;
      sideStatus('최근 상담을 확인하는 중…');
      try {
        const data = await sideFetch('?offset=' + offset + '&limit=30', controller);
        if (controller.signal.aborted || epochAtStart !== sideEpoch || !ready()) return;
        checkList(data, offset);
        const fragment = document.createDocumentFragment();
        const existing = new Set(append ? [...sideList.querySelectorAll('button')].map(button => button.dataset.id) : []);
        data.items.forEach((item, index) => {
          if (existing.has(item.id)) return;
          existing.add(item.id);
          const li = document.createElement('li'), button = document.createElement('button');
          button.type = 'button'; button.dataset.id = item.id;
          button.setAttribute('aria-current', String(item.id === state.conversationId));
          const title = typeof item.title === 'string' ? item.title.replace(/\s+/g, ' ').trim() : '';
          button.textContent = title || `상담 ${offset + index + 1} · ${item.updated_at.slice(0, 10)}`;
          button.addEventListener('click', () => selectRecent(item.id));
          li.append(button); fragment.append(li);
        });
        if (append) sideList.append(fragment); else sideList.replaceChildren(fragment);
        sideNextOffset = data.has_more ? data.next_offset : null;
        sideStatus(sideList.children.length ? '' : '아직 저장된 상담이 없어요.');
      } catch (_) {
        if (!controller.signal.aborted && epochAtStart === sideEpoch) {
          if (!append) sideNextOffset = 0;
          const status = byId('history-sidebar-status');
          status.textContent = '목록을 불러오지 못했습니다. ';
          const retry = document.createElement('button');
          retry.type = 'button'; retry.textContent = '다시 시도';
          retry.addEventListener('click', () => refreshRecent(append));
          status.append(retry);
        }
      } finally {
        if (sideController === controller) sideController = null;
      }
    }
    function sidebarSync() {
      sidebar.hidden = !ready();
      resize.hidden = sidebar.hidden;
      if (!ready()) { sideCancel(); sideNextOffset = null; sideList.replaceChildren(); sideStatus(''); return; }
      clearTimeout(sideTimer);
      sideTimer = setTimeout(refreshRecent, 150);
    }
    const sideBody = sidebar.querySelector('.history-sidebar-body');
    const loadAtBottom = event => {
      const scroller = event.currentTarget;
      if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 64) refreshRecent(true);
    };
    sidebar.addEventListener('scroll', loadAtBottom);
    sideBody.addEventListener('scroll', loadAtBottom);
    new MutationObserver(sidebarSync).observe(document.body, {attributes: true, attributeFilter: ['class']});
    new MutationObserver(sidebarSync).observe(byId('chat-form'), {attributes: true, attributeFilter: ['aria-busy']});
    window.addEventListener('pagehide', () => { clearTimeout(sideTimer); sideCancel(); });
    window.addEventListener('pageshow', sidebarSync);
    sidebarSync();
  }
  new MutationObserver(() => { if (!ready() && dialog.open) close(); controls(); }).observe(document.body, {attributes: true, attributeFilter: ['class']});
  new MutationObserver(controls).observe(byId('chat-form'), {attributes: true, attributeFilter: ['aria-busy']});
  window.addEventListener('pagehide', () => { suspended = true; close(); });
  window.addEventListener('pageshow', () => { suspended = false; controls(); });
  controls();
})();
