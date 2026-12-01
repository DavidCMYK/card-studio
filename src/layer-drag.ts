/** Pointer-based tree dragging works with a mouse, pen or touch handle.
 * The persistent sidebar root owns the gesture; repaints can replace its rows. */
import {S} from './model';
import {canDropLayer,moveLayer} from './layer-order';
import type {LayerDrop,DropPlacement} from './layer-order';

export function rowDropPlacement(isFrame:boolean,fraction:number):DropPlacement{
 return isFrame?(fraction<.25?'before':fraction>.75?'after':'inside'):(fraction<.5?'before':'after');
}
export function installLayerDrag(root:HTMLElement,onMoved:()=>void,onRejected?:()=>void):void{
 type Gesture={id:string;pointer:number;template:typeof S.template;x:number;y:number;startX:number;startY:number;active:boolean;row:HTMLElement|null};
 let gesture:Gesture|null=null,marked:HTMLElement|null=null,drop:LayerDrop|null=null,raf=0,suppressUntil=0;
 const marks=['layer-drop-before','layer-drop-after','layer-drop-inside','layer-drop-root'];
 function clearMark(){marked?.classList.remove(...marks);marked=null;drop=null;}
 function clear(){
  const g=gesture;gesture=null;
  if(raf)cancelAnimationFrame(raf);raf=0;clearMark();
  root.classList.remove('layer-dragging');g?.row?.classList.remove('layer-drag-source');
  if(g?.active&&root.hasPointerCapture?.(g.pointer)){try{root.releasePointerCapture(g.pointer)}catch{}}
 }
 function update(){
  const g=gesture;if(!g?.active)return;
  clearMark();
  if(S.mode!=='template'||S.template!==g.template){clear();return;}
  const hit=document.elementFromPoint(g.x,g.y)?.closest<HTMLElement>('[data-layer],[data-layer-root]');
  if(!hit||!root.contains(hit)||!hit.closest('#layersScroll'))return;
  let candidate:LayerDrop;
  if(hit.hasAttribute('data-layer-root'))candidate={targetId:'',placement:'canvas'};
  else{
   const rect=hit.getBoundingClientRect();
   candidate={targetId:hit.dataset.layer||'',placement:rowDropPlacement(hit.dataset.layerKind==='frame',(g.y-rect.top)/Math.max(1,rect.height))};
  }
  if(!canDropLayer(g.template,g.id,candidate))return;
  marked=hit;drop=candidate;
  hit.classList.add(candidate.placement==='canvas'?'layer-drop-root':'layer-drop-'+candidate.placement);
 }
 function scrollTick(){
  raf=0;const g=gesture;if(!g?.active)return;
  const panel=root.querySelector<HTMLElement>('#layersScroll');
  if(panel){
   const b=panel.getBoundingClientRect();
   if(g.x>=b.left&&g.x<=b.right&&g.y>=b.top&&g.y<=b.bottom){
    const edge=Math.min(40,b.height/4);
    const speed=g.y<b.top+edge?-Math.ceil((b.top+edge-g.y)/edge*12):
     g.y>b.bottom-edge?Math.ceil((g.y-b.bottom+edge)/edge*12):0;
    if(speed){const previous=panel.scrollTop;panel.scrollTop+=speed;if(previous!==panel.scrollTop)update();}
   }
  }
  if(gesture?.active)raf=requestAnimationFrame(scrollTick);
 }
 root.addEventListener('pointerdown',(event:PointerEvent)=>{
  if(gesture||S.mode!=='template'||event.button!==0||event.isPrimary===false)return;
  const target=event.target as HTMLElement,row=target.closest<HTMLElement>('.layer-draggable[data-layer]');
  if(!row||target.closest('button,input,select,textarea,a'))return;
  const grip=target.closest('[data-layer-grip]');
  // Touch can scroll the sidebar normally; only the grip initiates a drag.
  if(event.pointerType==='touch'&&!grip)return;
  suppressUntil=0;
  gesture={id:row.dataset.layer||'',pointer:event.pointerId,template:S.template,x:event.clientX,y:event.clientY,
   startX:event.clientX,startY:event.clientY,active:false,row};
 });
 document.addEventListener('pointermove',(event:PointerEvent)=>{
  const g=gesture;if(!g||event.pointerId!==g.pointer)return;
  g.x=event.clientX;g.y=event.clientY;
  if(!g.active){
   if(Math.hypot(g.x-g.startX,g.y-g.startY)<6)return;
   if(S.mode!=='template'||S.template!==g.template){clear();return;}
   g.active=true;root.classList.add('layer-dragging');g.row?.classList.add('layer-drag-source');
   try{root.setPointerCapture(event.pointerId)}catch{}
   raf=requestAnimationFrame(scrollTick);
  }
  event.preventDefault();update();
 },{passive:false});
 document.addEventListener('pointerup',(event:PointerEvent)=>{
  const g=gesture;if(!g||event.pointerId!==g.pointer)return;
  if(!g.active){clear();return;}
  g.x=event.clientX;g.y=event.clientY;update();
  const destination=drop;clear();
  suppressUntil=performance.now()+350;
  event.preventDefault();
  if(destination&&S.mode==='template'&&S.template===g.template){
   if(moveLayer(g.template,g.id,destination)){
    S.selected=g.id;onMoved();
   }else onRejected?.();
  }
 });
 document.addEventListener('pointercancel',(event:PointerEvent)=>{if(gesture?.pointer===event.pointerId)clear();});
 // Touch browsers initially capture to the grip itself. Its bubbling
 // lostpointercapture when capture transfers to the sidebar is not a cancellation.
 root.addEventListener('lostpointercapture',(event:PointerEvent)=>{if(event.target===root&&gesture?.pointer===event.pointerId)clear();});
 window.addEventListener('blur',clear);
 window.addEventListener('click',event=>{
  if(suppressUntil&&performance.now()<suppressUntil&&root.contains(event.target as Node)){
   suppressUntil=0;event.preventDefault();event.stopImmediatePropagation();
  }
 },true);
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&gesture?.active){clear();suppressUntil=performance.now()+350;event.preventDefault();event.stopImmediatePropagation();}
 },true);
}
