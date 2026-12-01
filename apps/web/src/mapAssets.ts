import {Texture} from 'pixi.js';

const sources = import.meta.glob('../../../assets/tactical/{portraits,icons}/*.{png,svg}', {eager:true, query:'?url', import:'default'}) as Record<string,string>;
const requiredIcons = [
  'boss_health_final_psd', 'boss_health_t2_psd', 'npc_tower_enemy_psd', 'npc_tower_friend_psd', 'boss_health_psd',
  'neutral_small_psd', 'neutral_medium_psd', 'neutral_large_psd', 'npc_marker_neutral_psd',
  'super_neutral_marker_psd', 'rejuv_crystal_psd', 'soul_jar_marker_return_psd', 'minimap_icon_koth',
  'neutral_vault_psd', 'escort_enemy_psd', 'escort_friendly_psd', 'npc_marker_enemy_psd', 'npc_marker_friend_psd',
  'powerup_weapon', 'powerup_health', 'powerup_magic', 'powerup_movement', 'powerup_souls', 'powerup_generic',
  'item_crate_spawn_psd', 'gold_psd', 'shop_psd',
];
const portraitIds = Object.keys(sources).flatMap(path => {
  const match = path.match(/\/portraits\/(\d+)\.png$/);
  return match ? [Number(match[1])] : [];
});

export const iconUrl = (key:string) => Object.entries(sources).find(([path]) => path.endsWith(`/icons/${key}.png`) || path.endsWith(`/icons/${key}.svg`))?.[1];
export const portraitUrl = (id:number) => sources[`../../../assets/tactical/portraits/${id}.png`];

function loadImage(url:string) {
  return new Promise<HTMLImageElement>((resolve,reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('内置地图素材加载失败'));
    image.src = url;
  });
}

const retryDelays = [250, 600];

async function loadWithRetry(url:string) {
  const protocol = new URL(url, document.baseURI).protocol;
  const isHttp = protocol === 'http:' || protocol === 'https:';
  for (let attempt = 0; ; attempt++) {
    try {
      if (attempt === 0 || !isHttp) return await loadImage(url);

      const response = await fetch(url,{cache:'reload'});
      if (!response.ok) throw new Error('内置地图素材加载失败');
      const objectUrl = URL.createObjectURL(await response.blob());
      try {
        return await loadImage(objectUrl);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (error) {
      const delay = retryDelays[attempt];
      if (delay === undefined) throw error;
      await new Promise(resolve => setTimeout(resolve,delay));
    }
  }
}

const imageJobs: (() => Promise<void>)[] = [];
let imageWorkers = 0;

async function runImageWorker() {
  imageWorkers++;
  try {
    for (let job; (job = imageJobs.shift());) await job();
  } finally {
    imageWorkers--;
  }
}

// Backgrounds, icons and portraits share the same six workers across map mounts.
export function loadMapImage(url:string) {
  return new Promise<HTMLImageElement>((resolve,reject) => {
    imageJobs.push(() => loadWithRetry(url).then(resolve,reject));
    if (imageWorkers < 6) void runImageWorker();
  });
}

function textureCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  return canvas;
}

async function prepareCanvas(url:string, portrait:boolean) {
  const image = await loadMapImage(url);
  const canvas = textureCanvas(), ctx = canvas.getContext('2d')!;
  if (portrait) {
    ctx.beginPath();
    ctx.arc(64,64,64,0,Math.PI*2);
    ctx.clip();
  }
  const width = image.naturalWidth || image.width || 128;
  const height = image.naturalHeight || image.height || 128;
  const ratio = Math.min(128/width,128/height);
  ctx.drawImage(image,(128-width*ratio)/2,(128-height*ratio)/2,width*ratio,height*ratio);
  if (!portrait) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,128,128);
  }
  return canvas;
}

const preparedCanvases = new Map<string,Promise<HTMLCanvasElement>>();

async function makeTexture(key:string, url:string) {
  let prepared = preparedCanvases.get(key);
  if (!prepared) {
    prepared = prepareCanvas(url,key.startsWith('hero:')).catch(error => {
      preparedCanvases.delete(key);
      throw error;
    });
    preparedCanvases.set(key,prepared);
  }
  const pixels = await prepared;
  // Give each mount its own Pixi TextureSource so destroy(true) leaves cached pixels reusable.
  const canvas = textureCanvas();
  canvas.getContext('2d')!.drawImage(pixels,0,0);
  return Texture.from(canvas);
}

function portraitEntries(heroIds:Iterable<number>): [string,string][] {
  return [...new Set(heroIds)].flatMap(id => {
    const url = portraitUrl(id);
    return url ? [[`hero:${id}`,url]] : [];
  });
}

async function loadTextures(entries: [string,string | undefined][]) {
  const textures:Record<string,Texture> = {}, failed:string[] = [];
  await Promise.all(entries.map(async ([key,url]) => {
    if (url) {
      try {
        textures[key] = await makeTexture(key,url);
        return;
      } catch {
        // The renderer uses its fallback marker for this key.
      }
    }
    failed.push(key);
  }));
  return {textures,failed};
}

export function portraitTextures(heroIds:Iterable<number>) {
  return loadTextures(portraitEntries(heroIds));
}

export function tacticalTextures(heroIds?:Iterable<number>) {
  const ids = heroIds ? [...heroIds] : [];
  const icons = requiredIcons.map((key): [string,string | undefined] => [key,
    sources[`../../../assets/tactical/icons/${key}.png`] ?? sources[`../../../assets/tactical/icons/${key}.svg`],
  ]);
  return loadTextures([...icons,...portraitEntries(ids.length ? ids : portraitIds)]);
}
