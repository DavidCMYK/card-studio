/** Frame measurement and placement: independent of DOM and renderer. */
import type {CardElement,CardTemplate,CardSide} from './types';
import {S,visibleOnCard,cardTextValue} from './model';
import {layoutTextBox} from './text-layout';
export type Rect={x:number;y:number;w:number;h:number};
export const frameEffective=(raw:CardElement,ci:number,mode:'template'|'cards'):CardElement=>
 mode==='cards'?{...raw,...(S.cards[ci]?.overrides?.[raw.id]||{})}:raw;
const n=(value:number|undefined)=>Number.isFinite(value)?Math.max(0,value!):0;
const align=(available:number,used:number,mode:string|undefined)=>Math.max(0,available-used)*(mode==='end'?1:mode==='center'?.5:0);
export function frameChildVisible(raw:CardElement,ci:number,mode:'template'|'cards',template:CardTemplate,side:CardSide):boolean{
 const e=frameEffective(raw,ci,mode);
 return visibleOnCard(raw,ci,mode,template,side)&&(e.kind!=='text'||e.invisibleIfEmpty===false||
  (mode==='cards'?cardTextValue(raw,ci):String(e.text??'')).trim()!=='');
}
export function measureElement(raw:CardElement,ci:number,mode:'template'|'cards',template:CardTemplate,side:CardSide,seen=new Set<string>()):Rect{
 const e=frameEffective(raw,ci,mode);
 if(e.kind==='text')return layoutTextBox(e,mode==='cards'?cardTextValue(raw,ci):String(e.text??''));
 if(e.kind!=='frame'||seen.has(raw.id))return {x:e.x,y:e.y,w:e.w,h:e.h};
 const next=new Set(seen);next.add(raw.id);
 const layout=frameMetrics(raw,ci,mode,template,side,next);
 return {x:e.x,y:e.y,w:e.autoWidth?layout.naturalW:e.w,h:e.autoHeight?layout.naturalH:e.h};
}
function frameMetrics(raw:CardElement,ci:number,mode:'template'|'cards',template:CardTemplate,side:CardSide,seen:Set<string>){
 const e=frameEffective(raw,ci,mode),layout=e.frameLayout||'free',gap=n(e.frameGap);
 const left=n(e.framePaddingLeft),right=n(e.framePaddingRight),top=n(e.framePaddingTop),bottom=n(e.framePaddingBottom);
 const items=template.elements.filter(child=>child.parentId===raw.id&&!seen.has(child.id)&&frameChildVisible(child,ci,mode,template,side))
  .map(child=>({child,r:measureElement(child,ci,mode,template,side,seen)}));
 const rects=items.map(i=>i.r),minX=Math.min(0,...rects.map(r=>r.x)),minY=Math.min(0,...rects.map(r=>r.y));
 const extentX=Math.max(0,...rects.map(r=>r.x+r.w))-minX,extentY=Math.max(0,...rects.map(r=>r.y+r.h))-minY;
 const sumW=rects.reduce((s,r)=>s+r.w,0)+gap*Math.max(0,rects.length-1);
 const sumH=rects.reduce((s,r)=>s+r.h,0)+gap*Math.max(0,rects.length-1);
 const naturalW=left+right+(layout==='horizontal'?sumW:layout==='vertical'&&e.frameAlignX!=='preserve'?Math.max(0,...rects.map(r=>r.w)):extentX);
 const naturalH=top+bottom+(layout==='vertical'?sumH:layout==='horizontal'&&e.frameAlignY!=='preserve'?Math.max(0,...rects.map(r=>r.h)):extentY);
 return {e,layout,gap,left,right,top,bottom,items,minX,minY,sumW,sumH,naturalW,naturalH};
}
export function childRect(raw:CardElement,parent:CardElement,rect:Rect,ci:number,mode:'template'|'cards',template:CardTemplate,side:CardSide):Rect{
 const m=frameMetrics(parent,ci,mode,template,side,new Set([parent.id])),e=m.e;
 const own=measureElement(raw,ci,mode,template,side,new Set([parent.id]));
 const index=m.items.findIndex(i=>i.child.id===raw.id),innerW=Math.max(0,rect.w-m.left-m.right),innerH=Math.max(0,rect.h-m.top-m.bottom);
 let x=own.x-(e.autoWidth?m.minX:0),y=own.y-(e.autoHeight?m.minY:0);
 if(index>=0&&m.layout==='vertical'){
  y=align(innerH,m.sumH,e.frameAlignY)+m.items.slice(0,index).reduce((s,i)=>s+i.r.h+m.gap,0);
  if(e.frameAlignX!=='preserve')x=align(innerW,own.w,e.frameAlignX);
 }else if(index>=0&&m.layout==='horizontal'){
  x=align(innerW,m.sumW,e.frameAlignX)+m.items.slice(0,index).reduce((s,i)=>s+i.r.w+m.gap,0);
  if(e.frameAlignY!=='preserve')y=align(innerH,own.h,e.frameAlignY);
 }
 return {...own,x:rect.x+m.left+x,y:rect.y+m.top+y};
}
