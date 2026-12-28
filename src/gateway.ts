import { z } from 'zod';
export function valid(base: string) {
  try {
    const u = new URL(base);
    return (
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash &&
      (u.protocol === 'https:' ||
        (u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)))
    );
  } catch {
    return false;
  }
}
export const config = z.strictObject({
  base: z.string().trim().refine(valid),
  model: z.string().trim().min(1).max(120),
  stream: z.boolean(),
});
export type Config = z.infer<typeof config>;
let key = '',
  bound = '';
export function unlock(base: string, secret: string) {
  bound = base;
  key = secret.trim();
}
export function locked(base: string) {
  return base !== bound || !key;
}
export function secretIn(v: string) {
  return !!key && v.includes(key);
}
type Message = { role: 'system' | 'user' | 'assistant'; content: string };
export async function chat(
  c: Config,
  messages: Message[],
  signal: AbortSignal,
  show: (t: string) => void,
) {
  const timeout = AbortSignal.timeout(60000);
  if (!config.safeParse(c).success) throw Error('仅支持 HTTPS 或本机地址，请移除凭据和查询参数');
  const token = locked(c.base) ? '' : key;
  let text = '',
    tokens: number | undefined;
  try {
    const r = await fetch(c.base.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([timeout, signal]),
      body: JSON.stringify({ model: c.model, stream: c.stream, messages }),
    });
    if (!r.ok) return Promise.reject(Error('服务返回 HTTP ' + r.status + '，请核对地址、权限与模型'));
    let done = false;
    function consume(raw: string) {
      if (raw === '[DONE]') {
        done = true;
        return;
      }
      const x = JSON.parse(raw);
      if (x.error) throw Error();
      const part = x.choices?.[0]?.delta?.content ?? x.choices?.[0]?.message?.content;
      if (Number.isSafeInteger(x.usage?.total_tokens)) tokens = x.usage.total_tokens;
      if (typeof part === 'string') {
        text += part;
        if (text.length > 40000 || (token && text.includes(token))) throw Error();
        show(text);
      }
    }
    const stream = r.headers.get('content-type')?.includes('text/event-stream') || false;
    if (stream) {
      const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '';
      try {
        while (!done) {
          const chunk = await reader.read();
          buf += chunk.value || '';
          const lines = buf.split('\n');
          buf = lines.pop()!;
          if (chunk.done) lines.push(buf);
          for (const l of lines)
            if (l.startsWith('data:')) {
              consume(l.slice(5).trim());
              if (done) break;
            }
          if (chunk.done || buf.length > 1000000) break;
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
      if (!done) throw Error();
    } else consume(await r.text());
    if (!text.trim() || signal.aborted) throw Error();
    return { text, tokens, stream };
  } catch {
    throw Error(
      signal.aborted ? '已取消' : timeout.aborted ? '请求超时' : '网络、跨域或响应异常，未写入本轮',
    );
  }
}
