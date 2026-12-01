/** Template hierarchy mutations shared by the Layers panel and inspector.
 * Element IDs, card data, and the authoritative elements array are retained. */
import type {CardElement,CardTemplate} from './types';
import {S,canParent,parentFrame,layerSiblings} from './model';
import {elementGeometry,wouldAnchorCycle,offsetsForRect,introducesLayoutCycle} from './anchor-layout';
import {measureElement} from './frame-layout';
export type DropPlacement='before'|'after'|'inside'|'canvas';
export type LayerDrop={targetId:string;placement:DropPlacement};
type MovePlan={source:CardElement;parentId:string;neighbor?:CardElement;before:boolean;unchanged:boolean};
function parentIdOf(e:CardElement,t:CardTemplate):string{return parentFrame(e,t)?.id||'';}
/** Resolve a visual drop to an insertion in the persistent back-to-front array. */
function planMove(template:CardTemplate,id:string,drop:LayerDrop):MovePlan|null{
 const source=template.elements.find(e=>e.id===id);
 const target=template.elements.find(e=>e.id===drop.targetId);
 if(!source||drop.placement!=='canvas'&&(!target||target===source))return null;
 if(drop.placement==='inside'&&target?.kind!=='frame')return null;
 const parentId=drop.placement==='canvas'?'':drop.placement==='inside'?target!.id:parentIdOf(target!,template);
 if(!canParent(source,parentId,template)||parentId&&wouldAnchorCycle(source,parentId,0,'template',template,'front'))return null;
 const prior=parentIdOf(source,template),all=layerSiblings(template.elements,parentId);
 const siblings=all.filter(e=>e.id!==id);
 let at=siblings.length;
 if(drop.placement==='before'||drop.placement==='after'){
  const index=siblings.indexOf(target!);if(index<0)return null;
  at=index+(drop.placement==='after'?1:0);
 }
 const parent=template.elements.find(e=>e.id===parentId);
 const forward=parent?.frameLayout==='horizontal'||parent?.frameLayout==='vertical';
 const neighbor=at<siblings.length?siblings[at]:siblings[at-1];
 const before=at<siblings.length?forward:!forward;
 const unchanged=prior===parentId&&all.indexOf(source)===at;
 return {source,parentId,neighbor,before,unchanged};
}
export function canDropLayer(template:CardTemplate,id:string,drop:LayerDrop):boolean{
 const p=planMove(template,id,drop);return !!p&&!p.unchanged;
}
/** Reparent only when membership changes; same-parent reorder does not touch
 * geometry. Auto layout can intentionally reposition a moved child. */
export function reparentElement(template:CardTemplate,child:CardElement,id:string):boolean{
 if(parentIdOf(child,template)===id||!canParent(child,id,template)||
   id&&wouldAnchorCycle(child,id,0,'template',template,'front'))return false;
 const visible=elementGeometry(child,0,'template',template,'front');
 const intrinsic=measureElement(child,0,'template',template,'front');
 const parent=template.elements.find(e=>e.id===id&&e.kind==='frame');
 const origin=parent?elementGeometry(parent,0,'template',template,'front'):{x:0,y:0};
 const proposed={...child,parentId:id,
  x:visible.x-origin.x-(parent?.framePaddingLeft||0)+(child.x-intrinsic.x),
  y:visible.y-origin.y-(parent?.framePaddingTop||0)+(child.y-intrinsic.y)};
 // Preserve the canvas rectangle for active anchors on the newly allowed axes.
 Object.assign(proposed,offsetsForRect(proposed,visible,0,'template',template,'front'));
 if(introducesLayoutCycle(proposed,0,'template',template,'front'))return false;
 Object.assign(child,proposed);
 return true;
}
export function moveLayer(template:CardTemplate,id:string,drop:LayerDrop):boolean{
 const p=planMove(template,id,drop);
 if(!p||p.unchanged)return false;
 const elements=template.elements;
 if(parentIdOf(p.source,template)!==p.parentId&&!reparentElement(template,p.source,p.parentId))return false;
 elements.splice(elements.indexOf(p.source),1);
 const parent=elements.find(e=>e.id===p.parentId);
 const at=p.neighbor?elements.indexOf(p.neighbor)+(p.before?0:1):parent?elements.indexOf(parent)+1:0;
 elements.splice(Math.max(0,at),0,p.source);
 return true;
}
export function moveLayerStep(template:CardTemplate,id:string,delta:-1|1):boolean{
 const source=template.elements.find(e=>e.id===id);if(!source)return false;
 const siblings=layerSiblings(template.elements,parentIdOf(source,template));
 const target=siblings[siblings.indexOf(source)+delta];
 return !!target&&moveLayer(template,id,{targetId:target.id,placement:delta<0?'before':'after'});
}
