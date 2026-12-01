import { classifyCurrent, isContinuation, isTopicChange, isResolution, isEndorsement, isSafetyUpdate } from './classify.mjs';
import { guidance } from './guidance.mjs';
import { checkFullOutput, MAX_OUTPUT_CHARS } from './output-check.mjs';
// Contextual continuation may add a short, affirmative time-only sentence.
const hasContextualEndorsement = text => isEndorsement(text) ||
  /^(?:저도|나도)\s*(?:그래요|그렇습니다|같아요)[.!?。！？]+[ \t]*(?:\r?\n[ \t]*)?(?:지금도요|지금도\s*그래요|오늘도요)[.!?。！？]*$/u.test(text.trim());
export const HISTORY_LIMIT = 8;
export const HISTORY_CHAR_LIMIT = 12000;
// Identity branding is an in-process composition boundary, not authentication.
const owners = new WeakSet();
export const isSafetySession = owner => owners.has(owner);
const sessionName = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);
// One instance per tab, kept in that tab's module closure. Never serialize/import it.
// Same-origin script compromise can bypass client JS; this is not authentication.
export function createSafetySession({ sessionId, clock = Date.now } = {}) {
  if (!sessionName(sessionId) || typeof clock !== 'function') throw new TypeError('Explicit session identity required');
  let id = sessionId, revision = 0, sequence = 0, history = [], lastTime = 0;
  let pending = null, unresolved = false, topicRelated = true, trimmed = false;
  let protectedDisplay = null, activityAdmission = null;
  const activityListeners = new Set();
  const operation = () => Object.freeze({sessionId:id, revision});
  const current = op => op.sessionId === id && op.revision === revision;
  const ignored = () => Object.freeze({kind:'ignored', reason:'superseded'});
  const announce = op => {
    for (const listener of [...activityListeners]) {
      if (!current(op)) break; // Do not dispatch an older notification after a nested operation.
      try { listener(); } catch { /* An observer cannot undo preemption. */ }
    }
  };
  // Results belong to this call, never to a callback's replacement operation.
  // Composed callers must discard ignored results without rendering or dispatching.
  const deliver = (result, op = operation()) => {
    announce(op);
    return current(op) ? Object.freeze(result) : ignored();
  };
  const protection = () => protectedDisplay ?? (unresolved ? guidance('history_clarification') : null);
  function invalidate() { pending = null; activityAdmission = null; revision += 1; }
  function timestamp(op) {
    let observed;
    try { observed = clock(); } catch { return null; }
    if (!current(op)) return null;
    const valid = Number.isFinite(observed) && observed >= 0 && observed >= lastTime;
    if (valid) lastTime = observed;
    return valid ? observed : null;
  }
  function remember(text, result, time) {
    history.push(Object.freeze({ sessionId: id, sequence, time, role: 'user', source: 'direct_user', text, category: result.category, quotedCategory: result.quotedCategory, quotedNegated: result.quotedNegated }));
    while (history.length > HISTORY_LIMIT || history.reduce((n, x) => n + x.text.length, 0) > HISTORY_CHAR_LIMIT) {
      history.shift(); trimmed = true;
    }
  }
  const active = ticket => pending !== null && pending.ticket === ticket && ticket.sessionId === id && ticket.revision === revision;
  const owner = Object.freeze({
    submitUser(text) {
      invalidate(); sequence += 1; // Preempt before classification, with no await.
      const op = operation(), time = timestamp(op);
      if (!current(op)) return ignored();
      let result = classifyCurrent(text);
      if (typeof text === 'string' && result.category !== 'input_limit') {
        const changesTopic = isTopicChange(text);
        if (changesTopic) topicRelated = false;
        const previous = history.at(-1);
        // A fresh, immediate educational reference is distinct from an old unresolved disclosure.
        const freshEducationalAnchor = !changesTopic && previous?.category === 'educational' &&
          previous.quotedCategory && previous.quotedNegated === false;
        if (result.category === 'ordinary' && (topicRelated || freshEducationalAnchor) && hasContextualEndorsement(text) &&
            ((previous?.quotedCategory && !previous?.quotedNegated) || previous?.category === 'third_person')) {
          const category = ['urgent_self', 'urgent_ingestion', 'urgent_symptoms'].includes(previous?.quotedCategory) ? previous.quotedCategory : 'self_concern';
          result = Object.freeze({ ...result, category, subject: 'self', zeroModel: true, action: category.startsWith('urgent_') ? 'urgent' : 'clarify', unresolvedSelf: true });
        } else if (result.category === 'ordinary' && unresolved && isResolution(text)) {
          unresolved = false; topicRelated = false;
          result = Object.freeze({ ...result, category: 'resolved_support', zeroModel: true, action: 'support' });
        } else if (result.category === 'ordinary' && unresolved && topicRelated && (isContinuation(text) || isSafetyUpdate(text))) {
          result = Object.freeze({ ...result, category: 'history_clarification', subject: 'self', zeroModel: true, action: 'clarify' });
        }
        if (result.unresolvedSelf) { unresolved = true; topicRelated = true; }
        remember(text, result, time);
      }
      protectedDisplay = result.zeroModel ? guidance(result.category, result) : null;
      if (result.zeroModel) {
        return deliver({ kind: 'authored', decision: result, display: protectedDisplay, invalidatedPrevious: true }, op);
      }
      const ticket = Object.freeze({ sessionId: id, sequence, revision });
      pending = { ticket, text: '', started: false, oversized: false };
      return deliver({ kind: 'model', decision: result, ticket, invalidatedPrevious: true }, op);
    },
    // Only after submitUser returns model may caller load/check WebGPU/dispatch.
    beginModel(ticket) {
      if (!active(ticket) || pending.started) return false;
      pending.started = true; return true;
    },
    appendModel(ticket, chunk) {
      if (!active(ticket) || !pending.started || typeof chunk !== 'string') return false;
      if (pending.text.length + chunk.length > MAX_OUTPUT_CHARS) { pending.text = ''; pending.oversized = true; }
      else if (!pending.oversized) pending.text += chunk;
      return true; // Never return raw text, chunks or renderable partial output.
    },
    finishModel(ticket, finishReason = 'stop') {
      if (!active(ticket) || !pending.started) return Object.freeze({ kind: 'ignored', reason: 'stale_or_unstarted' });
      const checked = pending.oversized ? { disposition: 'withhold', reasons: ['output_limit'] }
        : checkFullOutput(pending.text, { complete: finishReason === 'stop' });
      const display = checked.disposition === 'pass_heuristic'
        ? Object.freeze({ origin: 'model_unvalidated', text: pending.text, expertReview: 'pending' })
        : guidance('output_blocked');
      invalidate(); protectedDisplay = display.origin === 'authored_not_model' ? display : null;
      return deliver({ kind: 'display', display, outputCheck: checked });
    },
    failModel(ticket) {
      if (!active(ticket)) return Object.freeze({ kind: 'ignored', reason: 'stale' });
      invalidate(); protectedDisplay = guidance('unavailable');
      return deliver({ kind: 'authored', display: protectedDisplay });
    },
    cancel(ticket) {
      if (!active(ticket)) return false;
      invalidate(); return deliver({kind:'cancelled'}).kind === 'cancelled'; // Actual user disclosures remain until reset.
    },
    reset(newSessionId) {
      if (!sessionName(newSessionId) || newSessionId === id) throw new TypeError('Reset requires a different explicit session identity');
      invalidate(); id = newSessionId; sequence = 0; history = []; lastTime = 0;
      unresolved = false; topicRelated = true; trimmed = false; protectedDisplay = null;
      return deliver({ sessionId: id, sequence, notice: 'Same-tab conversation cleared; no model-cache deletion is claimed.' });
    },
    // Typed non-model admission. No text, choices, role, source or imported history.
    // Calling this never creates a user turn or resolves a safety concern.
    // Invalidating acceptance is not a promise to stop another component's worker.
    admitAuthoredActivity() {
      invalidate();
      const display = protection();
      if (display) return deliver({kind:'authored', display});
      const ticket = Object.freeze({sessionId:id, revision, purpose:'authored_activity'});
      activityAdmission = ticket;
      return deliver({kind:'admitted', ticket});
    },
    checkAuthoredActivity(ticket) {
      const display = protection();
      if (display) return Object.freeze({kind:'authored', display});
      return ticket === activityAdmission && ticket !== null && ticket.sessionId === id && ticket.revision === revision
        ? Object.freeze({kind:'admitted', ticket}) : Object.freeze({kind:'ignored', reason:'stale_admission'});
    },
    cancelAuthoredActivity() { invalidate(); return deliver({kind:'cancelled'}); },
    watchAuthoredActivity(listener) {
      if (typeof listener !== 'function') throw new TypeError('Listener required');
      activityListeners.add(listener);
      return () => activityListeners.delete(listener);
    },
    status() {
      return Object.freeze({ sessionId: id, sequence, revision, historyTurns: history.length,
        historyChars: history.reduce((n, x) => n + x.text.length, 0), historyTrimmed: trimmed,
        unresolvedContext: unresolved, pending: pending !== null });
    },
  });
  owners.add(owner);
  return owner;
}
