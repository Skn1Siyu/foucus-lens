export const DEADLOCK_API = 'https://api.deadlock-api.com/v1/matches/';

const MAX_RESPONSE_BYTES = 64 * 1024;
const INVALID_URL = '录像地址不是该对局的 Valve 录像服务器地址。';
const INVALID_RESPONSE = '对局查询服务返回了无效的数据，请稍后重试。';
const RESPONSE_TOO_LARGE = '对局查询服务返回的数据超过 64 KiB，请稍后重试。';

export function matchId(value) {
  const id = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  if (!/^[1-9]\d{0,15}$/.test(id) || BigInt(id) > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('请输入有效的纯数字对局 ID。');
  }
  return id;
}

export function replayUrl(value, id) {
  const path = new RegExp(`^/1422450/${matchId(id)}_[0-9]+\\.dem\\.bz2$`);
  // Check the raw authority and path before URL normalization can hide a port or resolve dot segments.
  const parts = typeof value === 'string'
    ? /^(https?:\/\/replay[0-9]+\.valve\.net)(\/[^\s?#]+)$/i.exec(value)
    : null;
  if (!parts || parts[0] !== value || !path.test(parts[2])) throw new Error(INVALID_URL);
  return new URL(value).href;
}

async function responseText(response, signal) {
  if (!response.body) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > MAX_RESPONSE_BYTES) throw new Error(RESPONSE_TOO_LARGE);
    return text;
  }

  const reader = response.body.getReader();
  const cancelRead = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancelRead, { once: true });
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) {
        cancelRead();
        throw new Error(RESPONSE_TOO_LARGE);
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    signal.removeEventListener('abort', cancelRead);
    reader.releaseLock();
  }
}

/**
 * @param {string | number} value
 * @param {{signal?: AbortSignal, fetcher?: typeof fetch, timeoutMs?: number}} [options]
 */
export async function resolveReplayLink(value, { signal, fetcher = fetch, timeoutMs = 15000 } = {}) {
  const id = matchId(value);
  const controller = new AbortController();
  const combined = controller.signal;
  const cancel = () => controller.abort(new Error('已取消查询。'));
  if (signal?.aborted) cancel();
  combined.throwIfAborted();
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(() => {
    controller.abort(new Error('查询超时，请检查网络连接后重试。'));
  }, timeoutMs);
  let onAbort;
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(combined.reason);
    combined.addEventListener('abort', onAbort, { once: true });
  });

  async function query() {
    let response;
    try {
      response = await fetcher(`${DEADLOCK_API}${id}/salts`, {
        signal: combined,
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      });
    } catch {
      combined.throwIfAborted();
      throw new Error('无法连接对局查询服务，请检查网络连接后重试。');
    }

    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After');
      throw new Error(retryAfter ? `服务请求过于频繁，请稍后重试（Retry-After：${retryAfter}）。` : '服务请求过于频繁，请稍后重试。');
    }
    if (response.status === 404 || response.status === 410) {
      throw new Error('未找到该对局的录像资料；可能尚未收录、未生成或已不可用。');
    }
    if (!response.ok) throw new Error(`对局查询服务返回 HTTP ${response.status}，请稍后重试。`);

    combined.throwIfAborted();
    const text = await responseText(response, combined);
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(INVALID_RESPONSE);
    }
    if (String(data?.match_id) !== id) throw new Error('对局查询服务返回的对局 ID 不匹配，请稍后重试。');
    if (!data.demo_url) {
      throw new Error('该对局目前没有可下载的录像地址。可能尚在处理、未被社区服务收录或已过期；有对局统计不代表有录像，请稍后重试或使用桌面版 Steam 直连。');
    }
    const url = replayUrl(data.demo_url, id);
    return {
      id,
      url,
      fileName: new URL(url).pathname.split('/').pop(),
      clusterId: data.cluster_id ?? null,
      provider: 'deadlock-api.com',
      resolvedAt: new Date().toISOString(),
    };
  }

  try {
    return await Promise.race([query(), aborted]);
  } finally {
    clearTimeout(timeout);
    combined.removeEventListener('abort', onAbort);
    signal?.removeEventListener('abort', cancel);
  }
}
