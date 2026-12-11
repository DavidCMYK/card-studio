/** Shared dynamic edge anchoring for template editor, cards and PNG exports. */
import type { CardElement, CardTemplate, CardSide } from './types';
import { S, cardExtras, parentFrame, px, visibleOnCard, cardTextValue,frameAncestorsVisible } from './model';
import { layoutTextBox,splitTextForBox,FlowTextPart } from './text-layout';
import {textFlowGraph,flowMember} from './text-flow';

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
const isFar=(edge:Edge)=>edge==='Right'||edge==='Bottom';
const fitKey=(axis:Axis)=>axis==='x'?'autoWidth':'autoHeight';
const nonnegative=(n:number|undefined)=>Number.isFinite(n)?Math.max(0,n!):0;
const alignment=(mode:string|undefined)=>mode==='end'?1:mode==='center'?.5:0;
const padding=(e:CardElement,axis:Axis,end=false)=>nonnegative(e['framePadding'+(end?farEdge(axis):nearEdge(axis))]);
const fitAxis=(e:CardElement,axis:Axis)=>e.kind==='frame'&&e[fitKey(axis)]===true;
/** Visibility of a child or boundary target during fit-to-contents. */
function frameChildVisible(raw:CardElement,ci:number,mode:'template'|'cards',template:CardTemplate,side:CardSide,valueFor?:(e:CardElement)=>string):boolean{
 const e=effective(raw,ci,mode);
 return visibleOnCard(raw,ci,mode,template,side,valueFor)&&(e.kind!=='text'||e.invisibleIfEmpty===false||
  (valueFor?valueFor(e):mode==='cards'?cardTextValue(e,ci):String(e.text??'')).trim()!=='');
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
   ...(hasAnchors(next)?[anchorTargetId(next)]:[]),
   ...(next.regionAlignX&&next.regionAlignX!=='none'?[next.regionLeftId,next.regionRightId]:[]),
   ...(next.regionAlignY&&next.regionAlignY!=='none'?[next.regionTopId,next.regionBottomId]:[])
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
 const graph=textFlowGraph(template.elements.map(raw=>proposed?.id===raw.id?proposed:raw));
 const memo=new Map<string,unknown>(),visiting=new Set<string>(),cycles=new Set<string>();
 const parent=(e:CardElement)=>{const p=elements.get(e.parentId||'');return p?.kind==='frame'&&p.id!==e.id?p:undefined;};
 const children=(e:CardElement)=>all.filter(raw=>elements.get(raw.id)?.parentId===e.id&&raw.id!==e.id&&frameChildVisible(raw,ci,mode,template,side,valueFor)).map(raw=>elements.get(raw.id)!);
 const ownText=(e:CardElement)=>{const values=mode==='cards'?S.cards[ci]?.values||{}:{};return String(Object.prototype.hasOwnProperty.call(values,e.id)?values[e.id]:e.text??'');};
 const textValue=(e:CardElement):string=>{
  const previous=elements.get(graph.previous.get(e.id)||'');
  return previous?flow(previous).overflow:ownText(e);
 };
 const autoHeight=(e:CardElement)=>e.autoHeight===true;
 const naturalText=(e:CardElement)=>layoutTextBox({...e,autoHeight:autoHeight(e)},textValue(e));
 function resolve<T>(e:CardElement,key:string,calc:()=>T,fallback:T):T{
  const k=e.id+':'+key;
  if(memo.has(k))return memo.get(k) as T;
  if(visiting.has(k)){let inCycle=false;for(const active of visiting){if(active===k)inCycle=true;if(inCycle)cycles.add(active);}return fallback;}
  visiting.add(k);
  let result:T;
  try{result=calc();}finally{visiting.delete(k);}
  memo.set(k,result);return result;
 }
 function scalar(e:CardElement,key:string,calc:()=>number,fallback:number):number{
  return resolve(e,key,()=>{const result=calc();return Number.isFinite(result)?result:fallback;},fallback);
 }
 function flow(e:CardElement):FlowTextPart{
  if(e.kind!=='text')return {text:'',overflow:''};
  if(!flowMember(graph,e.id))return {text:ownText(e),overflow:''};
  return resolve(e,'flow',()=>{
   const value=textValue(e);
   if(e.hidden||e.includeInExport===false||original.get(e.id)?.includeInExport===false||!frameAncestorsVisible(e,template,ci,mode))
    return {text:'',overflow:value};
   return splitTextForBox({...e,w:size(e,'x'),h:size(e,'y')},value);
  },{text:'',overflow:ownText(e)});
 }
 const valueFor=(raw:CardElement)=>flow(elements.get(raw.id)||raw).text;
 const source=(e:CardElement)=>{const target=elements.get(anchorTargetId(e));return target&&target.id!==e.id?target:undefined;};
 // Visibility affects the applied offset only; never modify its saved value
 // or substitute a different target rectangle.
 const appliedOffset=(e:CardElement,target:CardElement,sideEdge:Edge):number|undefined=>{
  const saved=e['anchorOffset'+sideEdge];
  const raw=original.get(target.id);
  if(Number.isFinite(saved)&&e['anchorIgnoreOffsetWhenHidden'+sideEdge]===true&&raw&&
    !frameChildVisible(raw,ci,mode,template,side,valueFor))return 0;
  return saved;
 };
 const flags=(e:CardElement,a:Axis)=>source(e)?[!!e['anchor'+nearEdge(a)],!!e['anchor'+farEdge(a)]]:[false,false];
 const region=(e:CardElement,a:Axis)=>a==='x'?e.regionAlignX:e.regionAlignY;
 // Only explicit anchors to the parent or an external reference require
 // the saved frame origin. Ordinary local coordinates and sibling links
 // can be translated together, including links through invisible siblings.
 const needsOrigin=(e:CardElement,p:CardElement,a:Axis,seen=new Set<string>()):boolean=>{
  if(seen.has(e.id))return false;
  seen.add(e.id);
  const follows=(target:CardElement|undefined):boolean=>!target||parent(target)?.id!==p.id||needsOrigin(target,p,a,seen);
  const align=region(e,a);
  if(align&&align!=='none'){
   const boundary=(which:Edge)=>{
    const target=elements.get(e['region'+which+'Id']||''),raw=target&&original.get(target.id);
    return target&&raw&&target.id!==e.id&&frameChildVisible(raw,ci,mode,template,side,valueFor)?target:undefined;
   };
   return follows(boundary(nearEdge(a)))||(align!=='start'&&follows(boundary(farEdge(a))));
  }
  const [first,last]=flags(e,a);
  if((first||last)&&Number.isFinite(e['anchorOffset'+(first?nearEdge(a):farEdge(a))]))return follows(source(e));
  return false;
 };
 // Fit the union of visible child bounds, not the original coordinate
 // origin. Otherwise a hidden leading/trailing child can leave blank space
 // even though its rectangle is no longer included in the calculation.
 const extent=(p:CardElement,a:Axis)=>{
  const items=children(p);
  if(!items.length)return {min:0,max:0};
  const bounds=items.map(c=>{const start=fitPosition(c,a);return {start,end:start+size(c,a)};});
  const min=Math.min(...bounds.map(b=>b.start)),max=Math.max(...bounds.map(b=>b.end));
  return items.some(c=>needsOrigin(c,p,a))?{min:Math.min(0,min),max:Math.max(0,max)}:{min,max};
 };
 const intrinsicSize=(e:CardElement,a:Axis):number=>scalar(e,'intrinsic-'+a,()=>{
  if(e.kind==='text'){
   const natural=naturalText(e);
   if(a==='x')return natural.w;
   const width=size(e,'x');
   return autoHeight(e)&&width!==natural.w?layoutTextBox({...e,w:width,autoWidth:false},textValue(e)).h:natural.h;
  }
  if(fitAxis(e,a)){
   const r=extent(e,a);return padding(e,a)+padding(e,a,true)+r.max-r.min;
  }
  return e[sizeKey(a)];
 },e[sizeKey(a)]);
 const size=(e:CardElement,a:Axis):number=>scalar(e,'size-'+a,()=>{
  // Stretch owns the dimension as well as the position on this axis.
  // Within a parent, measure in local coordinates so sibling boundaries
  // do not depend on the parent's fitted origin unnecessarily.
  if(region(e,a)==='stretch'){
   const p=parent(e);
   return Math.max(0,regionBoundary(e,a,true,p,!!p)-regionBoundary(e,a,false,p,!!p));
  }
  const [first,last]=flags(e,a),target=source(e);
  if(first&&last&&target){
   const f=nearEdge(a),l=farEdge(a);
   const fo=appliedOffset(e,target,f),lo=appliedOffset(e,target,l);
   // Missing offsets mean "keep the stored size"; the inspector captures
   // both offsets when enabling the anchors.
   if(!Number.isFinite(fo)||!Number.isFinite(lo))return intrinsicSize(e,a);
   const targetWidth=isFar(sourceEdge(e,l))===isFar(sourceEdge(e,f))?0:
    size(target,a)*(isFar(sourceEdge(e,l))?1:-1);
   return Math.max(0,targetWidth+lo!-fo!);
  }
  const natural=intrinsicSize(e,a);
  // A threaded auto-height box grows to fit its incoming text, but an
  // explicit vertical alignment region is a maximum, even for Start,
  // Centre and End. Stretch and opposing anchors remain exact sizes.
  const align=region(e,a);
  if(a==='y'&&e.kind==='text'&&autoHeight(e)&&flowMember(graph,e.id)&&align&&align!=='none'){
   const p=parent(e);
   // A parent whose height is itself fitted to its children cannot impose
   // a maximum via its implicit bottom edge. An independent visible bottom
   // boundary can still constrain the child inside such a parent.
   if(p&&fitAxis(p,a)){
    const far=original.get(e.regionBottomId||'');
    if(!far||far.id===e.id||!frameChildVisible(far,ci,mode,template,side,valueFor))return natural;
   }
   const available=Math.max(0,regionBoundary(e,a,true,p,!!p)-regionBoundary(e,a,false,p,!!p));
   return Math.min(natural,available);
  }
  return natural;
 },e[sizeKey(a)]);
 const storedPosition=(e:CardElement,a:Axis):number=>{
  if(e.kind!=='text')return e[a];
  const natural=naturalText(e);
  if(a==='x')return natural.x;
  const w=size(e,'x');
  return autoHeight(e)&&w!==natural.w?layoutTextBox({...e,w,autoWidth:false},textValue(e)).y:natural.y;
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
  const saved=appliedOffset(e,target,chosen);
  if(!Number.isFinite(saved))return base;
  return targetEdge(target,a,sourceEdge(e,chosen),p,forFit)+saved!-(first?0:size(e,a));
 };
 const regionBoundary=(e:CardElement,a:Axis,end:boolean,p?:CardElement,forFit=false):number=>{
  const sideEdge=end?farEdge(a):nearEdge(a),which=end?nearEdge(a):farEdge(a);
  const t=elements.get(e['region'+sideEdge+'Id']||''),raw=t&&original.get(t.id);
  let edge:number;
  if(t&&t.id!==e.id&&raw&&frameChildVisible(raw,ci,mode,template,side,valueFor))
   edge=targetEdge(t,a,which,p,forFit);
  else if(p)edge=forFit?(end?size(p,a):0)-padding(p,a):position(p,a)+(end?size(p,a):0);
  else edge=end?px(a==='x'?template.width:template.height,template.unit,template.dpi):0;
  return edge+(end?-1:1)*nonnegative(e['region'+sideEdge+'Margin']);
 };
 const regionPosition=(e:CardElement,a:Axis,base:number,p?:CardElement,forFit=false):number=>{
  const align=region(e,a);
  if(!align||align==='none')return base;
  const start=regionBoundary(e,a,false,p,forFit);
  if(align==='start'||align==='stretch')return start;
  const end=regionBoundary(e,a,true,p,forFit);
  return start+Math.max(0,end-start-size(e,a))*alignment(align);
 };
 const fitPosition=(e:CardElement,a:Axis):number=>scalar(e,'fitpos-'+a,()=>{
  const p=parent(e);
  if(!p)return storedPosition(e,a);
  const reg=region(e,a),[first,last]=flags(e,a);
  if(reg&&reg!=='none')return regionPosition(e,a,0,p,true);
  const explicit=(first||last)&&Number.isFinite(e['anchorOffset'+(first?nearEdge(a):farEdge(a))]);
  return anchorPosition(e,a,explicit?0:storedPosition(e,a),p,true);
 },e[a]);
 const position=(e:CardElement,a:Axis):number=>scalar(e,'pos-'+a,()=>{
  const p=parent(e);
  const [first,last]=flags(e,a),reg=region(e,a);
  if(reg&&reg!=='none')return regionPosition(e,a,0,p);
  const explicit=(first||last)&&Number.isFinite(e['anchorOffset'+(first?nearEdge(a):farEdge(a))]);
  if(explicit)return anchorPosition(e,a,0);
  let base=storedPosition(e,a);
  if(p){
   const shift=fitAxis(p,a)?extent(p,a).min:0;
   base=position(p,a)+padding(p,a)+base-shift;
  }
  return anchorPosition(e,a,base);
 },e[a]);
 const geometry=(raw:CardElement):Rect=>{
  const e=elements.get(raw.id)||effective(raw,ci,mode);
  return {x:position(e,'x'),y:position(e,'y'),w:size(e,'x'),h:size(e,'y')};
 };
 return {geometry,cycles,all,flow:(raw:CardElement)=>flow(elements.get(raw.id)||effective(raw,ci,mode)),graph};
}
/** A proposed child anchor is rejected only if it creates a real coordinate/
 * dimension dependency cycle, such as a child defining the fitted width of
 * its parent while also requiring that parent's right edge. */
export function introducesLayoutCycle(proposed:CardElement,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):boolean{
 const next=resolver(ci,mode,template,side,proposed);
 for(const raw of next.all){next.geometry(raw);if(flowMember(next.graph,raw.id))next.flow(raw);}
 if(!next.cycles.size)return false;
 const previous=resolver(ci,mode,template,side);
 for(const raw of previous.all){previous.geometry(raw);if(flowMember(previous.graph,raw.id))previous.flow(raw);}
 return [...next.cycles].some(id=>!previous.cycles.has(id));
}
/** Preview a proposed edit without mutating the document. */
export function proposedElementGeometry(e:CardElement,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):Rect{
 return resolver(ci,mode,template,side,e).geometry(e);
}
export function elementGeometry(raw:CardElement,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front',ancestors:Set<string>=new Set()):Rect{
 return resolver(ci,mode,template,side).geometry(raw);
}
/** Shared text content after threading, using the same geometry resolver as export. */
export function flowTextFor(raw:CardElement,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):FlowTextPart{
 const e=effective(raw,ci,mode);
 if(raw.kind!=='text')return {text:'',overflow:''};
 if(!template.elements.some(t=>t.kind==='text'&&(t.id===raw.id&&t.textFlowNextId||t.textFlowNextId===raw.id)))
  return {text:mode==='cards'?cardTextValue(e,ci):String(e.text??''),overflow:''};
 return resolver(ci,mode,template,side).flow(raw);
}
/** Capture offsets using resolved canvas coordinates, including frame children. */
export function offsetsForRect(e:CardElement,rect:Rect,ci=S.cardIndex,mode:'cards'|'template'=S.mode,template:CardTemplate=S.template,side:CardSide=S.side||'front'):Partial<CardElement>{
 const sourceRaw=linkedSource(e,ci,mode,template,side);
 if(!sourceRaw)return {};
 const source=elementGeometry(sourceRaw,ci,mode,template,side);
 const patch:Partial<CardElement>={};
 for(const current of anchorEdges.filter(edge=>e['anchor'+edge]))patch['anchorOffset'+current]=edge(rect,current)-edge(source,sourceEdge(e,current));
 return patch;
}
