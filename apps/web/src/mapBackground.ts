import {Texture} from 'pixi.js';
import mid from '../../../assets/cursed-apple-mid.png';
import tunnels from '../../../assets/cursed-apple-tunnels.png';
import rat from '../../../assets/cursed-apple-rat.png';
import frame from '../../../assets/cursed-apple-frame.png';
import {loadMapImage} from './mapAssets';

const backgroundImages = new Map<string, Promise<HTMLImageElement>>();
function load(src: string) {
  let image = backgroundImages.get(src);
  if (!image) {
    image = loadMapImage(src).catch(error => {
      backgroundImages.delete(src);
      throw error;
    });
    backgroundImages.set(src, image);
  }
  return image;
}

export async function mapTextures(){
 const images=await Promise.all([mid,tunnels,rat,frame].map(load));
 return images.slice(0,3).map(image=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
  const context=canvas.getContext('2d')!;
  context.drawImage(image,0,0,1024,1024);
  context.globalCompositeOperation='source-in';context.fillStyle='#a39d8c';context.fillRect(0,0,1024,1024);
  // Only the printed map gets a backdrop. Preserve the transparent corners.
  context.save();
  context.beginPath();context.arc(512,512,512,0,Math.PI*2);context.clip();
  context.globalCompositeOperation='destination-over';context.fillStyle='#302e29';context.fillRect(0,0,1024,1024);
  context.globalCompositeOperation='multiply';context.drawImage(images[3],0,0,1024,1024);
  context.restore();
  context.globalCompositeOperation='source-over';
  context.strokeStyle='#9b8052';context.lineWidth=1.6;
  for(const radius of [501,511]){
    context.beginPath();context.arc(512,512,radius,0,Math.PI*2);context.stroke();
  }
  context.translate(512,512);
  context.beginPath();
  for(let i=0;i<180;i++){
    context.moveTo(0,510);context.lineTo(0,i%5===0?494:505);
    context.rotate(Math.PI/90);
  }
  context.stroke();
  return Texture.from(canvas);
 });
}
