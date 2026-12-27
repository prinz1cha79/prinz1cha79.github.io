// 로컬 Ollama(/api/chat)를 llm-bridge 의 model 형태({chat})로 감싼다. 이 컴퓨터(127.0.0.1/localhost) 주소만 허용한다.
export function assertLocal(url) { const u = new URL(url); if (!['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) throw new Error('로컬 주소만 허용합니다: ' + u.hostname); return u.origin; }
export const toOllamaTools = specs => specs.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));
export function toOllamaMessages(msgs) {
  return msgs.map(m => m.role === 'tool' ? { role: 'tool', tool_name: m.name, content: m.content }
    : m.tool_calls ? { role: 'assistant', content: m.content || '', tool_calls: m.tool_calls.map(c => ({ function: { name: c.name, arguments: c.arguments || {} } })) } : { role: m.role, content: m.content });
}
export function ollamaModel({ baseUrl = 'http://127.0.0.1:11434', model, fetchImpl = fetch, options = {} }) {
  const origin = assertLocal(baseUrl);
  return { async chat(messages, specs) {
    const r = await fetchImpl(origin + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, stream: false, messages: toOllamaMessages(messages), tools: toOllamaTools(specs), options }) });
    if (!r.ok) throw new Error('Ollama 응답 오류 ' + r.status);
    const j = await r.json(), m = j.message || {};
    const calls = (m.tool_calls || []).map(c => ({ name: c.function.name, arguments: typeof c.function.arguments === 'string' ? JSON.parse(c.function.arguments || '{}') : (c.function.arguments || {}) }));
    return calls.length ? { content: m.content || '', tool_calls: calls } : { content: m.content || '' };
  } };
}
