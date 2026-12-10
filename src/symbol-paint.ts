/** Recolour transparent artwork as an alpha mask at target output resolution. */
import {cacheImage,loadedImage} from './image-sets';
import {S} from './model';
import {symbolTokens} from './symbol-data';
const tintCache=new WeakMap<object,Map<string,HTMLCanvasElement>>();
export async function waitForTextSymbols(value:string):Promise<void>{
 const sources=new Set<string>(symbolTokens(value,S.symbols||[]).flatMap(t=>t.kind==='symbol'?[t.symbol.data]:[]));
 await Promise.all([...sources].map(src=>loadedImage(src)));
}
export function paintInlineSymbol(ctx:CanvasRenderingContext2D,run,x:number,baseline:number,color:string){
 const asset=cacheImage(run.token.symbol.data);
 if(!asset?.loaded||run.width<=0||run.height<=0)return;
 const transform=ctx.getTransform?.();
 const ratio=transform?Math.max(Math.hypot(transform.a,transform.b),Math.hypot(transform.c,transform.d)):1;
 const reduction=Math.min(1,8192/Math.max(1,run.width*ratio,run.height*ratio),Math.sqrt(16000000/Math.max(1,run.width*run.height*ratio*ratio)));
 const w=Math.max(1,Math.ceil(run.width*ratio*reduction)),h=Math.max(1,Math.ceil(run.height*ratio*reduction));
 const tint=run.token.call.color||color,key=w+'x'+h+':'+tint;
 let entries=tintCache.get(asset.im);
 if(!entries){entries=new Map();tintCache.set(asset.im,entries);}
 let mask=entries.get(key);
 if(!mask){
  mask=document.createElement('canvas');mask.width=w;mask.height=h;
  const m=mask.getContext('2d');if(!m)return;
  m.imageSmoothingEnabled=true;m.imageSmoothingQuality='high';
  m.drawImage(asset.im,0,0,w,h);
  m.globalCompositeOperation='source-in';m.fillStyle=tint;m.fillRect(0,0,w,h);
  if(w*h<=1000000){entries.set(key,mask);if(entries.size>8)entries.delete(entries.keys().next().value);}
 }
 ctx.drawImage(mask,x,baseline-run.height-run.offset,run.width,run.height);
}
