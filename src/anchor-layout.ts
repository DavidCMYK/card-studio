/** Shared dynamic edge anchoring for template editor, cards and PNG exports. */
import type { CardElement, CardTemplate, CardSide } from './types';
import { S, cardExtras, parentFrame, px } from './model';
import { layoutTextBox } from './text-layout';
import {measureElement,childRect,frameChildVisible} from './frame-layout';

export type Edge = 'Left'|'Right'|'Top'|'Bottom';
export type Rect = {x:number;y:number;w:number;h:number};
export const anchorEdges: Edge[] = ['Left','Right','Top','Bottom'];
export const hasAnchors=(e:CardElement)=>anchorEdges.some(side=>e['anchor'+side]===true);
/** A saved empty ID deliberately disables the old linkedTextId fallback. */
export const anchorTargetId=(e:CardElement):string=>e.anchorTargetId!==undefined?e.anchorTargetId:(e.linkedTextId||'');
export const sourceEdge=(e:CardElement,side:Edge):Edge=>{
 const requested=e['anchorTarget'+side] as Edge|undefined;
 const valid=side==='Left'||side==='Right'?['Left','Right']:['Top','Bottom'];
 return requested&&valid.includes(requested)?requested:side;
};
const scopedElements=(ci:number,mode:'cards'|'template',template:CardTemplate,side:CardSide)=>
 [...template.elements,...(mode==='cards'?cardExtras(S.cards[ci],side):[])];
const effective=(raw:CardElement,ci:number,mode:'cards'|'template'):CardElement=>
 mode==='cards'?{...raw,...(S.cards[ci]?.overrides?.[raw.id]||{})}:raw;
export function linkedSource(e:CardElement,ci:number,mode:'cards'|'template',template:CardTemplate=S.template,side:CardSide=S.side||'front'):CardElement|null{
 const id=anchorTargetId(e);
 return id&&id!==e.id?scopedElements(ci,mode,template,side).find(item=>item.id===id)||null:null;
}
/** Validate a proposed target even when anchors have not yet been switched on. */
export function wouldAnchorCycle(e:CardElement,targetId:string,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):boolean{
 if(!targetId)return false;
 const all=scopedElements(ci,mode,template,side);
 const visit=(id:string,seen:Set<string>):boolean=>{
  if(!id)return false;
  if(id===e.id||seen.has(id))return true;
  const raw=all.find(item=>item.id===id);if(!raw)return false;
  const next=effective(raw,ci,mode),path=new Set(seen);path.add(id);
  if(raw.parentId)return visit(raw.parentId,path);
  const dependencies=[...(hasAnchors(next)?[anchorTargetId(next)]:[]),
   ...(next.regionAlignX&&next.regionAlignX!=='none'?[next.regionLeftId,next.regionRightId]:[]),
   ...(next.regionAlignY&&next.regionAlignY!=='none'?[next.regionTopId,next.regionBottomId]:[])];
  return dependencies.some(dep=>visit(dep||'',path));
 };
 return visit(targetId,new Set());

}
export function textGeometry(raw:CardElement,ci:number,mode:'cards'|'template'):Rect{
 const e=effective(raw,ci,mode);
 const values=mode==='cards'?S.cards[ci]?.values||{}:{};
 const value=Object.prototype.hasOwnProperty.call(values,raw.id)?values[raw.id]:e.text;
 return layoutTextBox(e,String(value??''));
}
const edge=(r:Rect,side:Edge):number=>side==='Left'?r.x:side==='Right'?r.x+r.w:side==='Top'?r.y:r.y+r.h;
const offset=(e:CardElement,side:Edge,child:Rect,source:Rect):number=>{
 const saved=e['anchorOffset'+side];
 return typeof saved==='number'&&Number.isFinite(saved)?saved:edge(child,side)-edge(source,sourceEdge(e,side));
};
/** Resolve linked elements and frame descendants in canvas coordinates. */
export function elementGeometry(raw:CardElement,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front',ancestors:Set<string>=new Set()):Rect{
 const e=effective(raw,ci,mode),base=measureElement(raw,ci,mode,template,side);
 if(ancestors.has(raw.id))return base;
 const chain=new Set(ancestors);chain.add(raw.id);
 const parent=parentFrame(raw,template);
 if(parent&&!chain.has(parent.id)&&!wouldAnchorCycle(raw,parent.id,ci,mode,template,side))
  return childRect(raw,parent,elementGeometry(parent,ci,mode,template,side,chain),ci,mode,template,side);
 let result=base;
 const sourceRaw=hasAnchors(e)?linkedSource(e,ci,mode,template,side):null;
 if(sourceRaw&&!chain.has(sourceRaw.id)){
  const source=elementGeometry(sourceRaw,ci,mode,template,side,chain);
  const l=edge(source,sourceEdge(e,'Left'))+offset(e,'Left',base,source);
  const r=edge(source,sourceEdge(e,'Right'))+offset(e,'Right',base,source);
  const t=edge(source,sourceEdge(e,'Top'))+offset(e,'Top',base,source);
  const b=edge(source,sourceEdge(e,'Bottom'))+offset(e,'Bottom',base,source);
  const w=e.anchorLeft&&e.anchorRight?Math.max(0,r-l):base.w;
  const x=e.anchorLeft?l:e.anchorRight?r-w:base.x;
  let measured=base;
  if(e.kind==='text'&&e.autoHeight===true&&w!==base.w){
   const values=mode==='cards'?S.cards[ci]?.values||{}:{};
   const value=Object.prototype.hasOwnProperty.call(values,raw.id)?values[raw.id]:e.text;
   const resized=layoutTextBox({...e,w,autoWidth:false},String(value??''));
   measured={...base,h:resized.h,y:resized.y};
  }
  const h=e.anchorTop&&e.anchorBottom?Math.max(0,b-t):measured.h;
  const y=e.anchorTop?t:e.anchorBottom?b-h:measured.y;
  result={x,y,w,h};
 }
 const boundary=(id:string|undefined,sideEdge:Edge,fallback:number)=>{
  if(!id||chain.has(id)||wouldAnchorCycle(e,id,ci,mode,template,side))return fallback;
  const target=scopedElements(ci,mode,template,side).find(item=>item.id===id);
  if(!target||!frameChildVisible(target,ci,mode,template,side))return fallback;
  return edge(elementGeometry(target,ci,mode,template,side,chain),sideEdge);
 };
 const margin=(n:number|undefined)=>Number.isFinite(n)?Math.max(0,n!):0;
 const place=(start:number,end:number,size:number,alignment:string)=>start+Math.max(0,end-start-size)*(alignment==='end'?1:alignment==='center'?.5:0);
 if(e.regionAlignX&&e.regionAlignX!=='none'){
  const left=boundary(e.regionLeftId,'Right',0)+margin(e.regionLeftMargin);
  const right=boundary(e.regionRightId,'Left',px(template.width,template.unit,template.dpi))-margin(e.regionRightMargin);
  result={...result,x:place(left,right,result.w,e.regionAlignX)};
 }
 if(e.regionAlignY&&e.regionAlignY!=='none'){
  const top=boundary(e.regionTopId,'Bottom',0)+margin(e.regionTopMargin);
  const bottom=boundary(e.regionBottomId,'Top',px(template.height,template.unit,template.dpi))-margin(e.regionBottomMargin);
  result={...result,y:place(top,bottom,result.h,e.regionAlignY)};
 }
 return result;
}
/** Capture offsets when an anchor changes or an element is dragged. */
export function offsetsForRect(e:CardElement,rect:Rect,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):Partial<CardElement>{
 if(e.parentId)return {};
 const sourceRaw=linkedSource(e,ci,mode,template,side);
 if(!sourceRaw)return {};
 const source=elementGeometry(sourceRaw,ci,mode,template,side,new Set([e.id]));
 const patch:Partial<CardElement>={};
 for(const current of anchorEdges)if(e['anchor'+current]){
  patch['anchorOffset'+current]=edge(rect,current)-edge(source,sourceEdge(e,current));
 }
 return patch;
}
