/** Shared dynamic edge anchoring for template editor, cards and PNG exports. */
import type { CardElement, CardTemplate, CardSide } from './types';
import { S, cardExtras, parentFrame, px } from './model';
import { layoutTextBox } from './text-layout';
import {frameChildVisible} from './frame-layout';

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
type Axis='x'|'y';
const sizeKey=(axis:Axis)=>axis==='x'?'w':'h';
const nearEdge=(axis:Axis):Edge=>axis==='x'?'Left':'Top';
const farEdge=(axis:Axis):Edge=>axis==='x'?'Right':'Bottom';
const axisOf=(edge:Edge):Axis=>edge==='Left'||edge==='Right'?'x':'y';
const isFar=(edge:Edge)=>edge==='Right'||edge==='Bottom';
const fitKey=(axis:Axis)=>axis==='x'?'autoWidth':'autoHeight';
const nonnegative=(n:number|undefined)=>Number.isFinite(n)?Math.max(0,n!):0;
const alignment=(mode:string|undefined)=>mode==='end'?1:mode==='center'?.5:0;
const padding=(e:CardElement,axis:Axis,end=false)=>nonnegative(e['framePadding'+(end?farEdge(axis):nearEdge(axis))]);
const fitAxis=(e:CardElement,axis:Axis)=>e.kind==='frame'&&e[fitKey(axis)]===true;
const parentAlignment=(e:CardElement,axis:Axis)=>axis==='x'?e.frameAlignX:e.frameAlignY;
const stackAxis=(e:CardElement,axis:Axis)=>e.frameLayout===(axis==='x'?'horizontal':'vertical');
const crossStack=(e:CardElement,axis:Axis)=>e.frameLayout===(axis==='x'?'vertical':'horizontal');
/** Only the direction of a stack owns child positions. Cross-axis anchors
 * override the default frame alignment; free-positioned frames keep both axes. */
export function anchorAxisAvailable(e:CardElement,axis:Axis,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template):boolean{
 const parent=parentFrame(e,template);
 return !parent||!stackAxis(effective(parent,ci,mode),axis);
}
export function activeAnchorEdges(e:CardElement,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template):Edge[]{
 return anchorEdges.filter(edge=>e['anchor'+edge]&&anchorAxisAvailable(e,axisOf(edge),ci,mode,template));
}
/** The hierarchy and active anchor links must not introduce recursive
 * position dependencies. Fit-to-content dimensions are checked separately
 * by the scalar geometry resolver. */
export function wouldAnchorCycle(e:CardElement,targetId:string,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):boolean{
 if(!targetId)return false;
 const all=scopedElements(ci,mode,template,side);
 const visit=(id:string,path:Set<string>):boolean=>{
  if(!id)return false;
  if(id===e.id||path.has(id))return true;
  const raw=all.find(item=>item.id===id);if(!raw)return false;
  const next=effective(raw,ci,mode),seen=new Set(path);seen.add(id);
  const dependencies=[
   raw.parentId,
   ...(activeAnchorEdges(next,ci,mode,template).length?[anchorTargetId(next)]:[]),
   ...(anchorAxisAvailable(next,'x',ci,mode,template)&&next.regionAlignX&&next.regionAlignX!=='none'?[next.regionLeftId,next.regionRightId]:[]),
   ...(anchorAxisAvailable(next,'y',ci,mode,template)&&next.regionAlignY&&next.regionAlignY!=='none'?[next.regionTopId,next.regionBottomId]:[])
  ];
  return dependencies.some(dep=>visit(dep||'',seen));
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

/** Resolve each coordinate and dimension independently. A fitted height can
 * depend on an anchored width without depending on the frame's vertical
 * position. This also keeps parent-relative and sibling-relative anchors
 * meaningful inside nested frames. No stored geometry is changed. */
function resolver(ci:number,mode:'cards'|'template',template:CardTemplate,side:CardSide,proposed?:CardElement){
 const all=scopedElements(ci,mode,template,side);
 const elements=new Map(all.map(raw=>[raw.id,proposed?.id===raw.id?proposed:effective(raw,ci,mode)]));
 const original=new Map(all.map(raw=>[raw.id,raw]));
 const memo=new Map<string,number>(),visiting=new Set<string>(),cycles=new Set<string>();
 const parent=(e:CardElement)=>{const p=elements.get(e.parentId||'');return p?.kind==='frame'&&p.id!==e.id?p:undefined;};
 const children=(e:CardElement)=>all.filter(raw=>elements.get(raw.id)?.parentId===e.id&&raw.id!==e.id&&frameChildVisible(raw,ci,mode,template,side)).map(raw=>elements.get(raw.id)!);
 const allowed=(e:CardElement,a:Axis)=>!parent(e)||!stackAxis(parent(e)!,a);
 const textValue=(e:CardElement)=>{const values=mode==='cards'?S.cards[ci]?.values||{}:{};return String(Object.prototype.hasOwnProperty.call(values,e.id)?values[e.id]:e.text??'');};
 const naturalText=(e:CardElement)=>layoutTextBox(e,textValue(e));
 function scalar(e:CardElement,key:string,calc:()=>number,fallback:number):number{
  const k=e.id+':'+key;
  if(memo.has(k))return memo.get(k)!;
  if(visiting.has(k)){let inCycle=false;for(const active of visiting){if(active===k)inCycle=true;if(inCycle)cycles.add(active);}return fallback;}
  visiting.add(k);
  let result:number;
  try{result=calc();}finally{visiting.delete(k);}
  const v=Number.isFinite(result)?result:fallback;memo.set(k,v);return v;
 }
 const source=(e:CardElement)=>{const target=elements.get(anchorTargetId(e));return target&&target.id!==e.id?target:undefined;};
 const flags=(e:CardElement,a:Axis)=>allowed(e,a)&&source(e)?[!!e['anchor'+nearEdge(a)],!!e['anchor'+farEdge(a)]]:[false,false];
 const region=(e:CardElement,a:Axis)=>allowed(e,a)?(a==='x'?e.regionAlignX:e.regionAlignY):'none';
 const extent=(p:CardElement,a:Axis)=>{
  const items=children(p),gap=nonnegative(p.frameGap);
  if(stackAxis(p,a))return {min:0,max:items.reduce((sum,c)=>sum+size(c,a),0)+gap*Math.max(0,items.length-1)};
  const bounds=items.map(c=>{
   // Aligned cross-axis children contribute their natural extent, rather
   // than depending on the still-unknown width/height of the fitted frame.
   const anchored=flags(c,a).some(Boolean)||!!(region(c,a)&&region(c,a)!=='none');
   const start=crossStack(p,a)&&parentAlignment(p,a)!=='preserve'&&!anchored?0:fitPosition(c,a);
   return {start,end:start+size(c,a)};
  });
  return {min:Math.min(0,...bounds.map(b=>b.start)),max:Math.max(0,...bounds.map(b=>b.end))};
 };
 const intrinsicSize=(e:CardElement,a:Axis):number=>scalar(e,'intrinsic-'+a,()=>{
  if(e.kind==='text'){
   const natural=naturalText(e);
   if(a==='x')return natural.w;
   const width=size(e,'x');
   return e.autoHeight&&width!==natural.w?layoutTextBox({...e,w:width,autoWidth:false},textValue(e)).h:natural.h;
  }
  if(fitAxis(e,a)){
   const r=extent(e,a);return padding(e,a)+padding(e,a,true)+r.max-r.min;
  }
  return e[sizeKey(a)];
 },e[sizeKey(a)]);
 const size=(e:CardElement,a:Axis):number=>scalar(e,'size-'+a,()=>{
  const [first,last]=flags(e,a),target=source(e);
  if(first&&last&&target){
   const f=nearEdge(a),l=farEdge(a);
   const fo=e['anchorOffset'+f],lo=e['anchorOffset'+l];
   // Missing offsets mean "keep the stored size"; the inspector captures
   // both offsets when enabling the anchors.
   if(!Number.isFinite(fo)||!Number.isFinite(lo))return intrinsicSize(e,a);
   const targetWidth=isFar(sourceEdge(e,l))===isFar(sourceEdge(e,f))?0:
    size(target,a)*(isFar(sourceEdge(e,l))?1:-1);
   return Math.max(0,targetWidth+lo!-fo!);
  }
  return intrinsicSize(e,a);
 },e[sizeKey(a)]);
 const storedPosition=(e:CardElement,a:Axis):number=>{
  if(e.kind!=='text')return e[a];
  const natural=naturalText(e);
  if(a==='x')return natural.x;
  const w=size(e,'x');
  return e.autoHeight&&w!==natural.w?layoutTextBox({...e,w,autoWidth:false},textValue(e)).y:natural.y;
 };
 // Position before frame padding and before normalization of negative
 // free-layout offsets. In a fitted cross-axis the natural alignment origin
 // is zero; final positioning uses the resolved frame size.
 const baseLocal=(e:CardElement,p:CardElement,a:Axis,forFit:boolean):number=>{
  if(stackAxis(p,a)){
   const items=children(p),index=items.findIndex(c=>c.id===e.id);
   if(index<0)return storedPosition(e,a);
   const gap=nonnegative(p.frameGap);
   const preceding=items.slice(0,index).reduce((sum,c)=>sum+size(c,a)+gap,0);
   const align=alignment(parentAlignment(p,a));
   if(forFit||!align)return preceding;
   const total=items.reduce((sum,c)=>sum+size(c,a),0)+gap*Math.max(0,items.length-1);
   return preceding+Math.max(0,size(p,a)-padding(p,a)-padding(p,a,true)-total)*align;
  }
  if(crossStack(p,a)&&parentAlignment(p,a)!=='preserve'){
   const align=alignment(parentAlignment(p,a));
   if(!align)return 0;
   return Math.max(0,size(p,a)-padding(p,a)-padding(p,a,true)-size(e,a))*align;
  }
  return storedPosition(e,a);
 };
 const targetEdge=(e:CardElement,a:Axis,which:Edge,p?:CardElement,forFit=false):number=>{
  const delta=isFar(which)?size(e,a):0;
  if(!forFit||!p)return position(e,a)+delta;
  if(e.id===p.id)return delta-padding(p,a);
  if(parent(e)?.id===p.id)return fitPosition(e,a)+delta;
  return position(e,a)+delta-position(p,a)-padding(p,a);
 };
 const anchorPosition=(e:CardElement,a:Axis,base:number,p?:CardElement,forFit=false):number=>{
  const [first,last]=flags(e,a),target=source(e);
  if(!target||(!first&&!last))return base;
  const chosen=first?nearEdge(a):farEdge(a);
  const saved=e['anchorOffset'+chosen];
  if(!Number.isFinite(saved))return base;
  return targetEdge(target,a,sourceEdge(e,chosen),p,forFit)+saved!-(first?0:size(e,a));
 };
 const regionPosition=(e:CardElement,a:Axis,base:number,p?:CardElement,forFit=false):number=>{
  const align=region(e,a);
  if(!align||align==='none')return base;
  const startEdge=nearEdge(a),endEdge=farEdge(a);
  const boundary=(id:string|undefined,which:Edge,end:boolean)=>{
   const t=elements.get(id||''),raw=t&&original.get(t.id);
   if(t&&t.id!==e.id&&raw&&frameChildVisible(raw,ci,mode,template,side))
    return targetEdge(t,a,which,p,forFit);
   if(p)return forFit?(end?size(p,a):0)-padding(p,a):position(p,a)+(end?size(p,a):0);
   return end?px(a==='x'?template.width:template.height,template.unit,template.dpi):0;
  };
  const start=boundary(e['region'+startEdge+'Id'],endEdge,false)+nonnegative(e['region'+startEdge+'Margin']);
  if(align==='start')return start;
  const end=boundary(e['region'+endEdge+'Id'],startEdge,true)-nonnegative(e['region'+endEdge+'Margin']);
  return start+Math.max(0,end-start-size(e,a))*alignment(align);
 };
 const fitPosition=(e:CardElement,a:Axis):number=>scalar(e,'fitpos-'+a,()=>{
  const p=parent(e);
  if(!p)return storedPosition(e,a);
  const reg=region(e,a),[first,last]=flags(e,a);
  if(reg&&reg!=='none')return regionPosition(e,a,0,p,true);
  const explicit=(first||last)&&Number.isFinite(e['anchorOffset'+(first?nearEdge(a):farEdge(a))]);
  return anchorPosition(e,a,explicit?0:baseLocal(e,p,a,true),p,true);
 },e[a]);
 const position=(e:CardElement,a:Axis):number=>scalar(e,'pos-'+a,()=>{
  const p=parent(e);
  const [first,last]=flags(e,a),reg=region(e,a);
  if(reg&&reg!=='none')return regionPosition(e,a,0,p);
  const explicit=(first||last)&&Number.isFinite(e['anchorOffset'+(first?nearEdge(a):farEdge(a))]);
  if(explicit)return anchorPosition(e,a,0);
  let base=storedPosition(e,a);
  if(p){
   const shift=fitAxis(p,a)&&!stackAxis(p,a)&&(!crossStack(p,a)||parentAlignment(p,a)==='preserve')?extent(p,a).min:0;
   base=position(p,a)+padding(p,a)+baseLocal(e,p,a,false)-shift;
  }
  return anchorPosition(e,a,base);
 },e[a]);
 const geometry=(raw:CardElement):Rect=>{
  const e=elements.get(raw.id)||effective(raw,ci,mode);
  return {x:position(e,'x'),y:position(e,'y'),w:size(e,'x'),h:size(e,'y')};
 };
 return {geometry,cycles,all};
}
/** A proposed child anchor is rejected only if it creates a real coordinate/
 * dimension dependency cycle, such as a child defining the fitted width of
 * its parent while also requiring that parent's right edge. */
export function introducesLayoutCycle(proposed:CardElement,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):boolean{
 const next=resolver(ci,mode,template,side,proposed);
 for(const raw of next.all)next.geometry(raw);
 if(!next.cycles.size)return false;
 const previous=resolver(ci,mode,template,side);
 for(const raw of previous.all)previous.geometry(raw);
 return [...next.cycles].some(id=>!previous.cycles.has(id));
}
/** Preview a proposed edit without mutating the document. */
export function proposedElementGeometry(e:CardElement,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):Rect{
 return resolver(ci,mode,template,side,e).geometry(e);
}
export function elementGeometry(raw:CardElement,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front',ancestors:Set<string>=new Set()):Rect{
 return resolver(ci,mode,template,side).geometry(raw);
}
/** Capture offsets using resolved canvas coordinates, including frame children. */
export function offsetsForRect(e:CardElement,rect:Rect,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):Partial<CardElement>{
 const sourceRaw=linkedSource(e,ci,mode,template,side);
 if(!sourceRaw)return {};
 const source=elementGeometry(sourceRaw,ci,mode,template,side);
 const patch:Partial<CardElement>={};
 for(const current of activeAnchorEdges(e,ci,mode,template))patch['anchorOffset'+current]=edge(rect,current)-edge(source,sourceEdge(e,current));
 return patch;
}
