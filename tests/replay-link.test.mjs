import test from 'node:test';
import assert from 'node:assert/strict';
import {DEADLOCK_API, matchId, replayUrl, resolveReplayLink} from '../core/replay-link.mjs';

// All lookup fixtures are synthetic. No network requests are needed.
const id = '9876543210';
const salt = '111222333';
const fileName = `${id}_${salt}.dem.bz2`;
const url = `http://replay433.valve.net/1422450/${fileName}`;
const payload = {match_id: Number(id), cluster_id: 433, demo_url: url};
const resolveWith = (response, options) => resolveReplayLink(id, {fetcher: async () => response, ...options});

test('match IDs must be positive safe integers written entirely as digits', () => {
  assert.equal(matchId(`  ${id}\n`), id);
  assert.equal(matchId(Number(id)), id);
  assert.equal(matchId('9007199254740991'), '9007199254740991');
  for (const input of ['', '0', '01', '+1', '1.0', '1e8', '98 76543210', '１２', '9007199254740992',
    '10000000000000000', '1/2', undefined, [1]]) {
    assert.throws(() => matchId(input), /请输入有效的纯数字对局 ID/);
  }
});

test('Valve replay URL must have the exact host and file path for the queried match', () => {
  assert.equal(replayUrl(url, id), url);
  assert.equal(replayUrl(url.replace('http:', 'https:'), id), url.replace('http:', 'https:'));
  const invalid = [
    url.replace('valve.net', 'example.com'),
    url.replace('valve.net', 'valve.net.example.com'),
    url.replace('replay433', 'replay'),
    url.replace('valve.net', 'valve.net.'),
    url.replace(id, '9876543211'),
    url.replace('1422450', '570'),
    url.replace('1422450/', '1422450/other/../'),
    url.replace(id, '%39' + id.slice(1)),
    url.replace(salt, 'salt'),
    url.replace('.dem.bz2', '.dem'),
    url.replace('.dem.bz2', '.DEM.BZ2'),
    url.replace('valve.net', 'valve.net:8080'),
    url.replace('valve.net', 'valve.net:80'),
    url.replace('http://', 'http://user:pass@'),
    url.replace('http://', 'http://@'),
    url.replace('http:', 'ftp:'),
    url.slice('http:'.length),
    url + '?download=1',
    url + '?',
    url + '#fragment',
    url + '#',
    url + '\n',
    null,
  ];
  for (const input of invalid) {
    assert.throws(() => replayUrl(input, id), /录像地址不是该对局的 Valve 录像服务器地址/, String(input));
  }
});

test('lookup requests the public salts endpoint and returns a validated link', async () => {
  const result = await resolveReplayLink(` ${id} `, {
    fetcher: async (target, options) => {
      assert.equal(target, `${DEADLOCK_API}${id}/salts`);
      assert.equal(options.headers.Accept, 'application/json');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      assert.equal(options.signal.aborted, false);
      return Response.json(payload);
    },
  });
  const {resolvedAt, ...link} = result;
  assert.deepEqual(link, {
    id, url, fileName, clusterId: 433, provider: 'deadlock-api.com',
  });
  assert.equal(new Date(resolvedAt).toISOString(), resolvedAt);
  const stringId = await resolveWith(Response.json({match_id: id, demo_url: url}));
  assert.equal(stringId.clusterId, null);
});

test('lookup handles unsuccessful HTTP responses', async () => {
  for (const status of [404, 410]) {
    await assert.rejects(resolveWith(new Response(null, {status})), /未找到该对局的录像资料/);
  }
  await assert.rejects(resolveWith(new Response(null, {status: 429, headers: {'Retry-After': '60'}})),
    /服务请求过于频繁.*Retry-After：60/);
  await assert.rejects(resolveWith(new Response(null, {status: 429})), /服务请求过于频繁/);
  await assert.rejects(resolveWith(new Response(null, {status: 503})), /HTTP 503/);
});

test('lookup rejects missing, malformed, mismatched, and foreign replay data', async () => {
  await assert.rejects(resolveWith(Response.json({match_id: id})), /没有可下载的录像地址/);
  await assert.rejects(resolveWith(Response.json({...payload, demo_url: ''})), /没有可下载的录像地址/);
  await assert.rejects(resolveWith(Response.json({...payload, match_id: 123})), /对局 ID 不匹配/);
  await assert.rejects(resolveWith(new Response('<html>')), /返回了无效的数据/);
  await assert.rejects(resolveWith(Response.json({...payload, demo_url: 'https://example.com'})), /Valve 录像服务器地址/);
  await assert.rejects(resolveReplayLink(id, {fetcher: () => Promise.reject(new TypeError('Failed to fetch'))}),
    /无法连接对局查询服务/);
});

test('lookup enforces the 64 KiB cap in bytes and cancels oversized streams', async () => {
  const limit = 64 * 1024;
  const body = JSON.stringify(payload);
  assert.equal((await resolveWith(new Response(body.padEnd(limit)))).url, url);
  await assert.rejects(resolveWith(new Response(JSON.stringify({...payload, extra: '字'.repeat(limit / 2)}))), /超过 64 KiB/);

  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(limit));
      controller.enqueue(new Uint8Array(1));
    },
    cancel() { cancelled = true; },
  });
  await assert.rejects(resolveWith(new Response(stream)), /超过 64 KiB/);
  assert.equal(cancelled, true);
});

test('invalid input and already cancelled lookups never fetch', async () => {
  let calls = 0;
  const fetcher = () => { calls++; };
  await assert.rejects(resolveReplayLink('0', {fetcher}), /有效的纯数字对局 ID/);
  await assert.rejects(resolveReplayLink(id, {fetcher, signal: AbortSignal.abort()}), /已取消查询/);
  assert.equal(calls, 0);
});

test('an external cancellation and a timeout abort the outstanding request', async () => {
  const cancelled = new AbortController();
  let requestSignal;
  const fetcher = (_, {signal}) => {
    requestSignal = signal;
    return new Promise(() => {});
  };
  const pending = resolveReplayLink(id, {signal: cancelled.signal, fetcher});
  cancelled.abort();
  await assert.rejects(pending, /已取消查询/);
  assert.equal(requestSignal.aborted, true);
  await assert.rejects(resolveReplayLink(id, {fetcher, timeoutMs: 5}), /查询超时/);
  assert.equal(requestSignal.aborted, true);
});

test('the timeout also cancels a response with a stalled body', async () => {
  let cancelled = false;
  const stream = new ReadableStream({cancel() { cancelled = true; }});
  await assert.rejects(resolveWith(new Response(stream), {timeoutMs: 5}), /查询超时/);
  assert.equal(cancelled, true);
});
