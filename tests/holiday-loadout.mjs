import {expect} from '@playwright/test';

// Run with a local replay that reaches all four Broker slots and all twelve shop slots.
export async function checkHolidayLoadout(page, end) {
  const time = page.getByRole('slider',{name:'录像时间'});
  const cards = page.locator('.roster .player-row');
  const gifts = cards.locator('.broker-items .item-icon');
  await page.getByRole('button',{name:'全员详情'}).click();
  await time.fill('60');
  await expect(gifts).toHaveCount(0);
  await time.fill(end);
  await expect(gifts.first()).toBeVisible({timeout:15000});
  await expect.poll(() => cards.locator('.item-icon').evaluateAll(nodes =>
    nodes.every(node => node.querySelector('img')?.naturalWidth > 0))).toBe(true);
  const rows = await cards.evaluateAll(nodes => nodes.map(node => ({
    regular:node.querySelectorAll('.regular-items .item-icon').length,
    broker:node.querySelectorAll('.broker-items .item-icon').length,
    labels:[...node.querySelectorAll('.broker-items .item-icon')].every(el =>
      el.title.includes('圣诞装备') && /[A-Za-z]/.test(el.title) && /[1-4] 阶/.test(el.title)),
  })));
  const full = rows.findIndex(row => row.regular === 12 && row.broker === 4);
  expect(full).toBeGreaterThanOrEqual(0);
  expect(rows.every(row => row.labels)).toBe(true);
  const original = page.viewportSize();
  for (const size of [original, {width:1100,height:740}].filter(Boolean)) {
    await page.setViewportSize(size);
    await expect.poll(() => cards.evaluateAll(nodes => nodes.every(card => {
      const box = card.getBoundingClientRect();
      return [...card.querySelectorAll('.item-icon')].every(icon => {
        const r = icon.getBoundingClientRect();
        return r.width >= 12 && r.height >= 12 && r.left >= box.left && r.right <= box.right + 1 && r.bottom <= box.bottom + 1;
      });
    }))).toBe(true);
    await expect(time).toBeInViewport({ratio:1});
  }
  if (original) await page.setViewportSize(original);
  const count = await gifts.count();
  await cards.nth(full).click();
  await page.getByRole('button',{name:'收起阵容'}).click();
  await expect(page.locator('.hero-body .broker-items .item-icon')).toHaveCount(4);
  await time.fill('60');
  await expect(page.locator('.hero-body .broker-items')).toHaveCount(0);
  await time.fill(end);
  await expect(page.locator('.hero-body .broker-items .item-icon')).toHaveCount(4);
  console.log(`Holiday loadout passed: 12 + 4 slots, ${count} visible gifts, seek and hero details.`);
}
