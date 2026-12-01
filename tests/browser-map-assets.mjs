import {chromium,expect} from '@playwright/test';

const baseURL = process.env.REVIEW_URL || 'http://127.0.0.1:4180/';
const origin = new URL(baseURL).origin;
const fixture = process.env.REVIEW_FILE;
if (!fixture) throw new Error('Set REVIEW_FILE to a read-only .dlreview fixture.');

const shop = /\/assets\/shop_psd-[\w-]+\.png$/;
const frame = /\/assets\/cursed-apple-frame-[\w-]+\.png$/;
const backgrounds = /\/assets\/cursed-apple-(mid|tunnels|rat|frame)-[\w-]+\.png$/;
const unusedIcons = /\/assets\/(?:(?:ammo_box_psd|minimap_shop_psd|boss_marker_enemy_psd)-[\w-]+\.png|minimap_icon_koth-[\w-]+\.svg)$/;
const preferredKoth = /\/assets\/minimap_icon_koth-[\w-]+\.png$/;
const browser = await chromium.launch({channel:'chrome',headless:true});

async function verify(scenario) {
  const context = await browser.newContext({viewport:{width:1510,height:1050}});
  try {
    // Track detached images, including inlined assets that do not generate network requests.
    await context.addInitScript(() => {
      const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
      const stats = window.mapAssetStats = {urls:[],peak:0,active:0,reloads:[]};
      window.Image = new Proxy(window.Image,{
        construct(target,args) {
          const image = Reflect.construct(target,args);
          let pending = false;
          const finish = () => {
            if (!pending) return;
            pending = false;
            stats.active--;
          };
          image.addEventListener('load',finish);
          image.addEventListener('error',finish);
          Object.defineProperty(image,'src',{
            ...src,
            set(value) {
              if (!pending) {
                pending = true;
                stats.active++;
                stats.peak = Math.max(stats.active,stats.peak);
              }
              src.set.call(this,value);
              stats.urls.push(src.get.call(this));
            },
          });
          return image;
        },
      });
      const fetch = window.fetch.bind(window);
      window.fetch = (url,options) => {
        if (options?.cache === 'reload') stats.reloads.push(new URL(url,document.baseURI).href);
        return fetch(url,options);
      };
    });
    const page = await context.newPage(), requests = [], errors = [], attempts = {shop:[],frame:[]};
    context.on('request',request => requests.push({url:request.url(),method:request.method()}));
    page.on('pageerror',error => errors.push(error.message));
    await context.route('**/*',route => {
      const request = route.request(), url = new URL(request.url());
      if (!['GET','HEAD'].includes(request.method()) || (url.origin !== origin && !['blob:','data:'].includes(url.protocol))) return route.abort();
      const target = shop.test(url.pathname) ? 'shop' : frame.test(url.pathname) ? 'frame' : null;
      if (!target) return route.continue();
      attempts[target].push(request.resourceType());
      const abort = (scenario === 'persistent' && target === 'shop') || (scenario === 'transient' && attempts[target].length === 1);
      return abort ? route.abort() : route.continue();
    });
    await page.goto(baseURL);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button',{name:'导入 .dem / .dlreview',exact:true}).click();
    await (await chooser).setFiles(fixture);
    const map = page.getByTestId('tactical-map'), banner = page.locator('.map-error');
    await expect(map).toHaveAttribute('data-ready','true',{timeout:60_000});
    await expect(page.locator('.player-row')).toHaveCount(12);

    const stats = await page.evaluate(() => window.mapAssetStats);
    const roster = new Set(await page.locator('.player-row .hero-avatar img').evaluateAll(images => images.map(image => image.src)));
    expect(roster.size).toBe(12);
    expect(stats.urls.filter(url => roster.has(url))).toHaveLength(12);
    expect(stats.urls.filter(url => backgrounds.test(url))).toHaveLength(4);
    expect(stats.urls.filter(url => unusedIcons.test(url))).toHaveLength(0);
    expect(stats.urls.filter(url => preferredKoth.test(url))).toHaveLength(1);
    expect(stats.peak).toBeLessThanOrEqual(6);
    expect(stats.active).toBe(0);
    const originalLoads = stats.urls.filter(url => !url.startsWith('blob:'));
    expect(originalLoads).toHaveLength(27 + roster.size + 4);

    if (scenario === 'transient') {
      expect(attempts).toEqual({shop:['image','fetch'],frame:['image','fetch']});
      expect(stats.reloads.filter(url => shop.test(url) || frame.test(url))).toHaveLength(2);
      expect(stats.urls.length - originalLoads.length).toBe(2);
    } else if (scenario === 'persistent') {
      expect(attempts).toEqual({shop:['image','fetch','fetch'],frame:['image']});
      expect(stats.reloads.filter(url => shop.test(url))).toHaveLength(2);
      await expect(banner).toHaveAttribute('role','alert');
      await expect(banner.locator('span')).toHaveText('部分内置图标加载失败（1）；已使用替代标记');
      await banner.getByRole('button',{name:'关闭地图提示',exact:true}).click();
      await expect(banner).toHaveCount(0);
      await map.locator('canvas').hover();
      await page.mouse.wheel(0,-300);
      await expect(page.locator('.map-controls span')).toHaveText(/1\.3×/);
    } else {
      expect(attempts).toEqual({shop:['image'],frame:['image']});
      expect(stats.reloads).toHaveLength(0);
    }
    await expect(banner).toHaveCount(0);
    expect(errors).toEqual([]);
    const externalRequests = requests.filter(({url}) => !url.startsWith('blob:') && !url.startsWith('data:') && new URL(url).origin !== origin).length;
    const nonReadRequests = requests.filter(({method}) => method !== 'GET' && method !== 'HEAD').length;
    expect(externalRequests).toBe(0);
    expect(nonReadRequests).toBe(0);
    console.log(JSON.stringify({scenario,originalLoads:originalLoads.length,mapAssetRequests:originalLoads.filter(url => new URL(url).origin === origin).length,peakImageLoads:stats.peak,attempts,banners:0,externalRequests,nonReadRequests}));
  } finally {
    await context.close();
  }
}

try {
  for (const scenario of ['normal','transient','persistent']) await verify(scenario);
} finally {
  await browser.close();
}
