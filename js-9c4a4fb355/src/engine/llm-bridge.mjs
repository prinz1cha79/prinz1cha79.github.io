// 로컬 LLM ↔ 계산 함수 연결. 모델은 {chat(messages, tools)} 만 있으면 된다(실제 모델·가짜 모델 모두).
// 안전 규칙: 알 수 없는 도구·필수 인자 빠진 호출은 실행하지 않고 오류를 모델에 돌려준다. 단계 제한. 점수는 도구 결과로만 전달.
import { toolSpecs, callTool } from './tools.mjs';
export async function runToolLoop(model, messages, ctx, { maxSteps = 6 } = {}) {
  const msgs = [...messages], used = [], runs = []; let steps = 0;
  while (steps < maxSteps) {
    steps++; const reply = await model.chat(msgs, toolSpecs);
    if (!reply.tool_calls || !reply.tool_calls.length) return { content: reply.content ?? '', steps, toolsUsed: used, runs, messages: msgs };
    msgs.push({ role: 'assistant', content: reply.content ?? '', tool_calls: reply.tool_calls });
    for (const tc of reply.tool_calls) {
      const spec = toolSpecs.find(t => t.name === tc.name); let result;
      if (!spec) result = { error: '알 수 없는 도구: ' + tc.name };
      else { const miss = (spec.input_schema.required || []).filter(k => tc.arguments == null || tc.arguments[k] == null); result = miss.length ? { error: '필수 인자가 없습니다: ' + miss.join(', ') } : callTool(tc.name, tc.arguments, ctx); if (!miss.length) used.push(tc.name); }
      runs.push({ name: tc.name, result }); msgs.push({ role: 'tool', name: tc.name, content: JSON.stringify(result) });
    }
  }
  return { content: '', steps, toolsUsed: used, runs, stopped: 'max-steps', messages: msgs };
}
// 시험용 가짜 모델: 미리 정한 응답을 순서대로 돌려준다. 함수형 응답은 직전 도구 결과를 받는다.
export function fakeModel(script) {
  let i = 0;
  return { async chat(messages) {
    const r = script[Math.min(i++, script.length - 1)]; const last = [...messages].reverse().find(m => m.role === 'tool');
    return typeof r === 'function' ? r({ messages, lastToolResult: last ? JSON.parse(last.content) : null }) : r;
  } };
}
