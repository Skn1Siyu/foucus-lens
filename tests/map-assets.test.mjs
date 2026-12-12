import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const icons = readdirSync(new URL('../assets/tactical/icons/',import.meta.url));
const portraits = readdirSync(new URL('../assets/tactical/portraits/',import.meta.url));
const sources = Object.fromEntries([['icons',icons],['portraits',portraits]].flatMap(([kind,files]) =>
  files.map(name => [`../../../assets/tactical/${kind}/${name}`,`/${kind}/${name}`])));
const compiled = Object.fromEntries(['mapAssets','mapBackground'].map(name => {
  const code = readFileSync(new URL(`../apps/web/src/${name}.ts`,import.meta.url),'utf8');
  return [name,ts.transpileModule(code.replace('import.meta.glob','assetGlob'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},
  }).outputText];
}));

function harness(fail = () => false, catalog = sources) {
  const images = [], reloads = [], delays = [], revoked = [];
  let active = 0, peak = 0, nextBlob = 0;
  const canvasContext = {
    beginPath(){}, arc(){}, clip(){}, fillRect(){}, save(){}, restore(){},
    translate(){}, rotate(){}, stroke(){}, moveTo(){}, lineTo(){},
    drawImage(_source,...dimensions){assert.ok(dimensions.every(Number.isFinite));},
  };
  const globals = {
    assetGlob: () => catalog,
    document: {baseURI:'https://example.test/',createElement:() => ({getContext:() => canvasContext})},
    Image: class {
      set src(url) {
        images.push(url);
        peak = Math.max(peak,++active);
        setImmediate(() => {
          active--;
          if (fail(url,'image')) this.onerror();
          else this.onload();
        });
      }
    },
    fetch: async (url,options) => {
      assert.equal(options.cache,'reload');
      reloads.push(url);
      if (fail(url,'fetch')) throw new TypeError('Network error');
      return {ok:true,blob:async () => ({url})};
    },
    URL: class extends URL {
      static createObjectURL(){return `blob:https://example.test/${++nextBlob}`;}
      static revokeObjectURL(url){revoked.push(url);}
    },
    setTimeout(callback,delay){delays.push(delay);queueMicrotask(callback);},
  };
  const pixi = {Texture:{from: canvas => ({source:{canvas},destroy(destroySource){if (destroySource) this.source.canvas = null;}})}};
  const load = (name,require) => {
    const exports = {};
    runInNewContext(compiled[name],{...globals,exports,require},{filename:`${name}.ts`});
    return exports;
  };
  const assets = load('mapAssets',() => pixi);
  const backgrounds = load('mapBackground',specifier => {
    if (specifier === './mapAssets') return assets;
    if (specifier === 'pixi.js') return pixi;
    return `/${specifier.split('/').at(-1)}`;
  });
  return {...assets,...backgrounds,images,reloads,delays,revoked,get peak(){return peak;}};
}

const shop = '/icons/shop_psd.png';
const frame = '/cursed-apple-frame.png';
const heroIds = portraits.slice(0,2).map(name => Number.parseInt(name));
const portraitLoads = harness => harness.images.filter(url => url.startsWith('/portraits/'));

test('Loads only needed icons and unique match portraits, sharing six workers with backgrounds',async () => {
  const h = harness();
  const [backgrounds,assets] = await Promise.all([h.mapTextures(),h.tacticalTextures(new Set([...heroIds,999999]))]);
  assert.equal(backgrounds.length,3);
  assert.equal(assets.failed.length,0);
  assert.equal(Object.keys(assets.textures).filter(key => !key.startsWith('hero:')).length,27);
  assert.deepEqual(portraitLoads(h).sort(),heroIds.map(id => `/portraits/${id}.png`).sort());
  assert.ok(h.images.includes('/icons/minimap_icon_koth.png'));
  assert.ok(!h.images.includes('/icons/minimap_icon_koth.svg'));
  assert.ok(!h.images.includes('/icons/ammo_box_psd.png'));
  assert.equal(h.images.length,4+27+heroIds.length);
  assert.equal(h.peak,6);

  const canvas = assets.textures.shop_psd.source.canvas;
  Object.values(assets.textures).forEach(texture => texture.destroy(true));
  backgrounds.forEach(texture => texture.destroy(true));
  const [,reopened] = await Promise.all([h.mapTextures(),h.tacticalTextures([...heroIds,...heroIds])]);
  assert.equal(h.images.length,4+27+heroIds.length);
  assert.notEqual(reopened.textures.shop_psd.source.canvas,canvas);
  assert.equal(reopened.textures.shop_psd.source.canvas.width,128);
  await h.portraitTextures([Number.parseInt(portraits[2])]);
  assert.equal(portraitLoads(h).length,3);
});

test('Empty or omitted hero IDs load all portraits; a nonempty list of unknown IDs loads none',async () => {
  for (const ids of [[],undefined,[999999]]) {
    const h = harness();
    const assets = await h.tacticalTextures(ids);
    assert.equal(assets.failed.length,0);
    assert.equal(portraitLoads(h).length,ids?.length ? 0 : portraits.length);
  }
});

test('Retries HTTP icons and backgrounds via reload and releases successful and failed blob URLs',async () => {
  const h = harness((url,kind) => kind === 'image' && [shop,frame,'blob:https://example.test/1'].includes(url));
  const [,assets] = await Promise.all([h.mapTextures(),h.tacticalTextures(heroIds)]);
  assert.equal(assets.failed.length,0);
  assert.equal(h.reloads.filter(url => url === shop || url === frame).length,3);
  assert.deepEqual([...h.delays].sort(),[250,250,600]);
  assert.deepEqual([...h.revoked].sort(),h.images.filter(url => url.startsWith('blob:')).sort());
});

test('Reports one persistent failure, retries it on the next mount and loads non-HTTP retries directly',async () => {
  const svg = 'data:image/svg+xml,test';
  let shopDown = true, svgLoads = 0;
  const h = harness(url => (url === shop && shopDown) || (url === svg && ++svgLoads === 1),{
    ...sources,'../../../assets/tactical/icons/powerup_magic.svg':svg,
  });
  const failed = await h.tacticalTextures(heroIds);
  assert.deepEqual([...failed.failed],['shop_psd']);
  assert.deepEqual(h.reloads,[shop,shop]);
  assert.equal(svgLoads,2);
  shopDown = false;
  const recovered = await h.tacticalTextures(heroIds);
  assert.equal(recovered.failed.length,0);
  assert.ok(recovered.textures.shop_psd);
  assert.equal(h.images.filter(url => url === shop).length,2);
});
