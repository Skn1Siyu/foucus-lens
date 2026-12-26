import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium, expect} from '@playwright/test';
import initSql from 'sql.js';
import {SqlAdapter} from '../core/sql-adapter.mjs';
import {ReviewStore} from '../core/store.mjs';
import {anonymizeStore, pack} from '../core/web-package.mjs';

// Optionally set CHAT_DEMO_FILE to a local demo with both public and team messages.
const {version} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const baseURL = process.env.REVIEW_URL || 'http://127.0.0.1:4180/';
const origin = new URL(baseURL).origin;
// Synthetic ID and salt are used only by the mocked lookup.
const id = '9876543210';
const apiURL = `https://api.deadlock-api.com/v1/matches/${id}/salts`;
const valveURL = `http://replay433.valve.net/1422450/${id}_111222333.dem.bz2`;
const teamText = 'Synthetic team message';
const publicText = 'Synthetic <b>public message</b>';
const SQL = await initSql();
const fixtureId = (version, state = 'normal') => `${id}${version}${['normal', 'empty', 'anonymous'].indexOf(state)}`;

async function fixture(version, state = 'normal') {
  const store = new ReviewStore(new SqlAdapter(new SQL.Database()));
  try {
    const players = [
      {id: 'warden', name: 'Fixture Warden', team: 2, heroId: 25, slot: 10},
      {id: 'bebop', name: 'Fixture Bebop', team: 3, heroId: 15, slot: 9},
    ];
    const events = [
      {id: 'e1', time: 24, clock: 14, kind: 'chat', source: 'ChatMsg', actor: 'warden', team: 2,
        detail: {text: teamText, allChat: false, playerSlot: 9, laneColor: 'KElaneColorYellow'}},
      {id: 'e2', time: 42, clock: 32, kind: 'chat', source: 'ChatMsg', actor: 'bebop', team: 3,
        detail: {text: publicText, allChat: true, playerSlot: 8}},
      {id: 'e3', time: 56, clock: 46, kind: 'chat', source: 'ChatMsg',
        detail: {text: 'Unknown speaker', allChat: true, playerSlot: 0}},
    ];
    const hasChat = version >= 8;
    const includeEvents = hasChat && state !== 'empty';
    const metadata = {
      schemaVersion: 1, matchId: fixtureId(version, state), build: 10932, mapVersion: 'build-10932',
      parserVersion: `demofile-net-0.44.1+deadlock-review.${version}`,
      source: {fileName: 'fixture.dem', sha256: `fixture-${version}-${state}`},
      capabilities: {...(hasChat ? {chat: true} : {}), abilityClock: true, items: true},
      duration: 60, winner: 2, decodeErrors: 0, frames: 1,
      events: includeEvents ? events.length : 0, positionCoverage: 0,
      bounds: {min: [-1, -1], max: [1, 1]}, quality: {notes: [], humanVerified: false},
    };
    store.set('metadata', metadata);
    const insertPlayer = store.db.prepare('INSERT INTO players VALUES (?,?)');
    const insertEvent = store.db.prepare('INSERT INTO events VALUES (?,?,?,?)');
    for (const player of players) insertPlayer.run(player.id, JSON.stringify(player));
    store.db.prepare('INSERT INTO frames VALUES (?,?,?)').run(0, 0, JSON.stringify({time: 0, clock: -10, players: []}));
    if (includeEvents) {
      for (const event of events) insertEvent.run(event.id, event.time, event.kind, JSON.stringify(event));
    }
    if (state === 'anonymous') anonymizeStore(store);
    return {
      name: `review.${version}-${state}.dlreview`,
      mimeType: 'application/octet-stream',
      buffer: Buffer.from(await pack(store.db.database.export(), store.get('metadata'), state === 'anonymous')),
    };
  } finally {
    store.close();
  }
}

const browser = await chromium.launch({channel: process.env.REVIEW_CHANNEL || 'chrome', headless: true});
try {
  const context = await browser.newContext({viewport: {width: 1510, height: 1050}});
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin});
  const page = await context.newPage();
  const external = [];
  let uploads = 0;
  let pageErrors = 0;
  page.on('pageerror', () => { pageErrors++; });
  page.on('request', request => {
    if (!['GET', 'HEAD'].includes(request.method()) || request.postData() !== null) uploads++;
    if (!request.url().startsWith(origin + '/') && !/^(blob:|data:)/.test(request.url())) external.push(request.url() === apiURL ? apiURL : 'unexpected origin');
  });
  let status = 200;
  let response = {match_id: Number(id), cluster_id: 433, demo_url: valveURL};
  await page.route(apiURL, route => route.fulfill({
    status, json: response, headers: {'Access-Control-Allow-Origin': '*'},
  }));

  const button = name => page.getByRole('button', {name, exact: true});
  const chat = page.getByRole('region', {name: '游戏内聊天'});
  const rows = chat.locator('.chat-row');
  async function importFile(file, matchId) {
    const chooser = page.waitForEvent('filechooser');
    await button('＋ 导入录像').click();
    await (await chooser).setFiles(file);
    if (matchId) {
      await expect(page.getByText(`对局 #${matchId}`, {exact: true})).toBeVisible({timeout: 600_000});
    } else {
      // The local demo must replace the anonymous fixture without disclosing its ID in failures.
      await page.waitForFunction(previous => [...document.querySelectorAll('header strong')].some(
        node => /^对局 #\d+$/.test(node.textContent) && node.textContent !== previous
      ), `对局 #${fixtureId(8, 'anonymous')}`, {timeout: 600_000});
    }
    await expect(button('＋ 导入录像')).toBeEnabled({timeout: 600_000});
    await expect(page.locator('.roster')).toBeVisible();
    await expect(page.locator('.workspace > .banner.error')).toHaveCount(0);
  }
  async function assertTabsFit(width) {
    await page.setViewportSize({width, height: 1050});
    const tabs = page.locator('.tabs');
    await expect(tabs.getByRole('button')).toHaveCount(7);
    assert.equal(await tabs.evaluate(nav => nav.scrollWidth <= nav.clientWidth
      && [...nav.querySelectorAll('button')].every(tab => tab.scrollWidth <= tab.clientWidth
        && getComputedStyle(tab).whiteSpace === 'nowrap')), true);
  }

  await page.goto(baseURL);
  await expect(page.locator('.web-privacy')).toContainText(`WEB ${version} ·`);
  await expect(page.locator('.author-credit strong')).toHaveText(/^Deadlock 游戏 QQ\s群 1062198581$/);
  await button('获取录像直链').click();
  const lookup = page.getByRole('region', {name: '获取录像直链'});
  await expect(lookup).toBeVisible();
  await button('收起').click();
  assert.deepEqual(external, []);

  await importFile(await fixture(8), fixtureId(8));
  await assertTabsFit(1510);
  await assertTabsFit(1100);
  await button('事件').click();
  await expect(page.getByText('关键事件', {exact: true})).toBeVisible();
  await expect(page.locator('.event-row')).toHaveCount(0);
  await expect(page.locator('.timeline-markers button')).toHaveCount(0);
  await button('聊天').click();
  await expect(chat.getByText('3 条', {exact: true})).toBeVisible();
  const teamRow = rows.filter({hasText: teamText});
  await expect(teamRow).toContainText('Fixture Warden');
  await expect(teamRow).toContainText('00:14');
  await expect(rows.filter({hasText: publicText})).toBeVisible();
  await expect(rows.filter({hasText: '玩家 #1'})).toBeVisible();

  await chat.getByRole('button', {name: '全体', exact: true}).click();
  await expect(rows).toHaveCount(2);
  await expect(teamRow).toHaveCount(0);
  await chat.getByRole('button', {name: '队内', exact: true}).click();
  await expect(rows).toHaveCount(1);
  await expect(teamRow).toBeVisible();
  await chat.getByRole('button', {name: '琥珀之手', exact: true}).click();
  await expect(rows).toHaveCount(1);
  await expect(teamRow).toBeVisible();
  await chat.getByRole('button', {name: '蓝焰', exact: true}).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(publicText);
  await chat.getByRole('button', {name: '全部', exact: true}).click();

  const search = chat.getByRole('searchbox', {name: '筛选聊天'});
  await search.fill('FIXTURE WARDEN');
  await expect(rows).toHaveCount(1);
  await search.fill('public message');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(publicText);
  await search.fill('unmatched');
  await expect(chat.getByText('没有匹配的聊天记录。')).toBeVisible();
  await search.clear();
  await expect(teamRow).not.toHaveClass(/\bactive\b/);
  await teamRow.click();
  const playback = page.getByRole('slider', {name: '录像时间'});
  await expect(playback).toHaveValue('24');
  await expect(teamRow).toHaveClass(/\bactive\b/);
  await playback.fill('35');
  await expect(teamRow).not.toHaveClass(/\bactive\b/);
  await teamRow.press('Space');
  await expect(playback).toHaveValue('24');

  const showChat = async () => {
    if (!await chat.isVisible()) await button('聊天').click();
  };
  await importFile(await fixture(6), fixtureId(6));
  await showChat();
  await expect(chat.getByText('此旧工程未包含聊天记录字段。重新导入原始 .dem 后即可查看游戏内文字聊天。')).toBeVisible();
  await importFile(await fixture(8, 'empty'), fixtureId(8, 'empty'));
  await showChat();
  await expect(chat.getByText('本局未观测到游戏内文字聊天。')).toBeVisible();
  await importFile(await fixture(8, 'anonymous'), fixtureId(8, 'anonymous'));
  await showChat();
  await expect(chat.getByText('匿名工程已清除游戏内聊天记录。')).toBeVisible();
  await expect(rows).toHaveCount(0);
  if (process.env.CHAT_DEMO_FILE) {
    await importFile(process.env.CHAT_DEMO_FILE);
    await showChat();
    await chat.getByRole('button', {name: '队内', exact: true}).click();
    await expect(rows.first()).toBeVisible();
    await chat.getByRole('button', {name: '全体', exact: true}).click();
    await expect(rows.first()).toBeVisible();
  }
  assert.deepEqual(external, []);

  await button('↓ 获取录像链接').click();
  await lookup.getByRole('textbox', {name: '查询对局 ID'}).fill(id);
  assert.deepEqual(external, []);
  await button('查询直链').click();
  const link = lookup.getByRole('link', {name: '从 Valve 直链下载'});
  await expect(link).toHaveAttribute('href', valveURL);
  await expect(link).toHaveAttribute('download', valveURL.split('/').pop());
  await button('复制直链').click();
  await expect(button('已复制')).toBeVisible();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), valveURL);

  status = 404;
  await button('查询直链').click();
  await expect(lookup.getByRole('alert')).toContainText('未找到该对局的录像资料');
  await expect(link).toHaveCount(0);
  status = 200;
  response = {...response, demo_url: null};
  await button('查询直链').click();
  await expect(lookup.getByRole('alert')).toContainText('该对局目前没有可下载的录像地址');
  await expect(link).toHaveCount(0);
  await button('收起').click();
  await expect(chat).toBeVisible();
  assert.deepEqual(external, [apiURL, apiURL, apiURL]);
  assert.equal(uploads, 0);
  assert.equal(pageErrors, 0);
  console.log('Chat filters, seeking, legacy and anonymous states, Valve link lookup, clipboard, HTTP errors, and request privacy passed.');
} finally {
  await browser.close();
}
