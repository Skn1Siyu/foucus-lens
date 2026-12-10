import {useEffect, useRef, useState} from 'react';
import type {FormEvent} from 'react';
import {resolveReplayLink} from '../../../core/replay-link.mjs';

type ReplayLink = Awaited<ReturnType<typeof resolveReplayLink>>;

export default function ReplayLinkLookup({onClose}: {onClose: () => void}) {
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReplayLink | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => {
    const pending = request.current;
    request.current = null;
    pending?.abort();
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;

    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setResult(null);
    setCopied(false);
    try {
      const link = await resolveReplayLink(id, {signal: controller.signal});
      if (request.current === controller) setResult(link);
    } catch (error) {
      if (request.current === controller) setError(error instanceof Error ? error.message : String(error));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  async function copyLink() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.url);
      setError('');
      setCopied(true);
    } catch {
      setError('无法访问剪贴板，请选中上方地址后手动复制。');
    }
  }

  return <section id="replay-link-lookup" className="download-panel replay-link-panel" aria-labelledby="replay-link-title">
    <div className="download-description">
      <h2 id="replay-link-title">获取录像直链</h2>
      <p>仅向社区接口 deadlock-api.com 查询公开录像地址，不经过本站中转、不上传录像、不需要 Steam 登录。</p>
    </div>
    <form className="download-input" onSubmit={lookup}>
      <input aria-label="查询对局 ID" placeholder="输入数字对局 ID" inputMode="numeric"
        value={id} onChange={event => setId(event.target.value)} disabled={busy}/>
      <button className="primary" type="submit" disabled={busy}>查询直链</button>
      {busy && <button type="button" onClick={() => request.current?.abort()}>取消</button>}
      <button type="button" onClick={onClose}>收起</button>
    </form>
    {busy && <p className="replay-link-outcome" role="status">正在查询录像地址…</p>}
    {result && <div className="replay-link-result replay-link-outcome">
      <code>{result.url}</code>
      <div className="action-row">
        <a className="primary repo-link" href={result.url} target="_blank"
          rel="noopener noreferrer" download={result.fileName}>从 Valve 直链下载</a>
        <button onClick={() => void copyLink()}>{copied ? '已复制' : '复制直链'}</button>
      </div>
      <p>Valve 录像服务器当前使用 HTTP。浏览器如提示「不安全下载」，可选择保留。</p>
      <p>下载得到的 <code>.dem.bz2</code> 多为 Zstandard（或 bzip2）压缩。Windows 可用 7-Zip 或 NanaZip，
        macOS 可用 Keka 或 <code>zstd -d</code>。解压出 <code>.dem</code> 后，点击「导入录像」进行本地复盘。</p>
    </div>}
    {error && <div className="banner error replay-link-outcome" role="alert">
      <span>{error}</span><button onClick={() => setError('')}>关闭</button>
    </div>}
  </section>;
}
