import { packaged } from './android';
import { identify } from './providers';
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
// Session-only credentials. Never forward an existing key to a changed base.
export const loopback = 'http://127.0.0.1:4173';
export function localRoute(base: string) {
  const p = identify(base);
  return p && (p.id === 'zhipu' || p.id === 'silicon') ? '/_study/' + p.id : undefined;
}
let local = false;
export function localActive(base: string) {
  return bound === base && local;
}
export function setLocal(base: string, enabled: boolean) {
  if (bound === base) local = enabled;
}
let key = '',
  bound = '';
export function unlock(base: string, secret: string, viaLocal = false) {
  local = viaLocal;
  bound = base;
  key = secret.trim();
}
export function locked(base: string) {
  return base !== bound || !key;
}
export function secretIn(v: string) {
  return !!key && v.includes(key);
}
class ServiceError extends Error {}
export function failure(status: number, code: unknown) {
  const prefix = status >= 400 ? 'HTTP ' + status + ' · ' : '';
  const tag = typeof code === 'string' || typeof code === 'number' ? String(code) : '';
  let label = '请求被拒绝，请检查模型、输入长度和流式设置';
  if (status === 401 || /^(100[0-5]|invalid_api_key|authentication_error)$/i.test(tag)) {
    label = '认证失败，请核对密钥、地域和服务商';
  } else if (/RateQuota|rate_limit|^130[25]$/i.test(tag)) {
    label = '调用过于频繁，请稍后再试';
  } else if (
    status === 402 ||
    /quota|balance|arrear|insufficient|overdue|^(1113|1308|1310|1316|1317)$/i.test(tag)
  ) {
    label = '额度不足或账户欠费，请到费用管理核对，未切换模型';
  } else if (status === 404 || /model|^121[12]$/i.test(tag)) {
    label = '模型或接口不可用，请核对型号、权限和地址';
  } else if (status === 403) {
    label = '无权调用，请检查实名认证及模型授权';
  } else if (status === 429) {
    label = '调用过于频繁或达到限额，请检查额度后再试';
  } else if (status === 408 || status === 504) {
    label = '服务响应超时，请稍后再试';
  } else if (status >= 500) {
    label = '服务暂时不可用，请稍后再试';
  }
  return new ServiceError(prefix + label);
}
export function safeConfig(c: Config, secret: string) {
  const serialized = JSON.stringify(c);
  try {
    const decoded = decodeURIComponent(serialized);
    return (
      !(secret && decoded.includes(secret)) &&
      !secretIn(decoded) &&
      !/(?:sk-|pk-)[a-z0-9_-]{12,}|bearer\s|[a-f0-9]{24,}\.[a-z0-9]{8,}/i.test(decoded)
    );
  } catch {
    return false;
  }
}
type Message = { role: 'system' | 'user' | 'assistant'; content: string };
export async function chat(
  c: Config,
  messages: Message[],
  signal: AbortSignal,
  show: (t: string) => void,
  trial?: { key?: string; local: boolean },
) {
  if (packaged && !c.base.toLowerCase().startsWith('https://'))
    throw Error('安卓应用仅允许 HTTPS 模型接口');
  const timeout = AbortSignal.timeout(60000);
  if (!config.safeParse(c).success) throw Error('仅支持 HTTPS 或本机地址，请移除凭据和查询参数');
  const token = trial?.key ?? (locked(c.base) ? '' : key);
  if (!token && identify(c.base)) throw Error('请先在设置中填写本页密钥');
  if (token && messages.some((m) => m.content.includes(token))) throw Error('请勿发送密钥');
  const localMode = trial?.local ?? localActive(c.base);
  const route = localRoute(c.base);
  if (localMode && (!route || globalThis.location?.origin !== loopback)) throw Error('仅支持本机启动包');
  const endpoint = localMode ? loopback + route : c.base.replace(/\/+$/, '') + '/chat/completions';
  let responding = false;
  let text = '',
    tokens: number | undefined;
  try {
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: localMode ? 'same-origin' : 'no-referrer',
      signal: AbortSignal.any([timeout, signal]),
      body: JSON.stringify({ model: c.model, stream: c.stream, messages }),
    });
    if (!r.ok) {
      const failed = await r.json().catch(() => null);
      throw failure(r.status, failed?.error?.code ?? failed?.code ?? failed?.error?.type);
    }
    responding = true;
    let done = false;
    function consume(raw: string) {
      if (raw === '[DONE]') {
        done = true;
        return;
      }
      const x = JSON.parse(raw);
      if (x.error || (x.code && !x.choices))
        throw failure(200, x.error?.code ?? x.code ?? x.error?.type);
      const part = x.choices?.[0]?.delta?.content ?? x.choices?.[0]?.message?.content;
      if (Number.isSafeInteger(x.usage?.total_tokens) && x.usage.total_tokens >= 0)
        tokens = x.usage.total_tokens;
      if (typeof part === 'string') {
        text += part;
        if (text.length > 40000 || (token && text.includes(token))) throw Error();
        // Keep a possible prefix private if a server echoes the key in several SSE chunks.
        let held = 0;
        for (let i = 1; i < Math.min(token.length, text.length + 1); i++) {
          if (text.endsWith(token.slice(0, i))) held = i;
        }
        if (text.length > held) show(text.slice(0, text.length - held));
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
    if (!text.trim() || timeout.aborted || signal.aborted) throw Error();
    return { text, tokens, stream };
  } catch (e) {
    if (e instanceof ServiceError && !signal.aborted && !timeout.aborted) throw e;
    throw Error(
      signal.aborted
        ? '已取消'
        : timeout.aborted
          ? '请求超时'
          : responding
            ? '响应异常或传输中断，未写入本轮'
            : '网络或浏览器跨域限制，请检查网络和服务地址。未自动重试',
    );
  }
}
