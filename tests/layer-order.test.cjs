const {test}=require('node:test'),assert=require('node:assert/strict');
const model=require('../.build/model.js');
const {moveLayer,canDropLayer,moveLayerStep}=require('../.build/layer-order.js');
const {rowDropPlacement}=require('../.build/layer-drag.js');
const {elementGeometry}=require('../.build/anchor-layout.js');
const {sheetTable}=require('../.build/spreadsheet.js');
const history=require('../.build/history.js');
function setup(){
 const s=model.initial(),t=s.template;
 const make=(kind,name,parts={})=>model.makeElement(kind,{name,x:30,y:40,w:70,h:20,...parts});
 const a=make('text','A'),b=make('text','B'),f=make('frame','Frame',{x:10,y:15,w:180,h:160,autoHeight:false});
 const c=make('text','C',{parentId:f.id,x:5,y:10}),d=make('text','D',{parentId:f.id,x:15,y:60});
 const n=make('frame','Nested',{parentId:f.id,autoHeight:false});
 const e=make('text','E',{parentId:n.id,x:5,y:7});
 t.elements=[a,f,c,d,n,e,b];model.replaceState(s);
 return {s,t,a,b,f,c,d,n,e};
}
const ids=items=>items.map(e=>e.name);
test('canvas reorder follows the visible frontmost-first order and retains the array',()=>{
 const {t,a,b,f}=setup(),array=t.elements;
 assert.deepEqual(ids(model.layerSiblings(t.elements)),['B','Frame','A']);
 assert.equal(moveLayer(t,a.id,{targetId:b.id,placement:'before'}),true);
 assert.equal(t.elements,array);assert.deepEqual(ids(model.layerSiblings(t.elements)),['A','B','Frame']);
 assert.equal(moveLayer(t,a.id,{targetId:b.id,placement:'before'}),false);
 assert.equal(moveLayerStep(t,a.id,1),true);assert.deepEqual(ids(model.layerSiblings(t.elements)),['B','A','Frame']);
 assert.equal(t.elements.find(e=>e.id===a.id).x,30);
});
test('child depth changes do not change positions, dimensions or anchors, including fitted frames',()=>{
 const {s,t,f,c,d,n}=setup();s.cards[0].values[c.id]='C data';f.autoHeight=true;
 const before=new Map(t.elements.map(e=>[e.id,elementGeometry(e)]));
 assert.deepEqual(ids(model.layerSiblings(t.elements,f.id)),['Nested','D','C']);
 assert.equal(moveLayer(t,c.id,{targetId:d.id,placement:'before'}),true);
 assert.deepEqual(ids(model.layerSiblings(t.elements,f.id)),['Nested','C','D']);
 assert.deepEqual(t.elements.map(e=>elementGeometry(e)),t.elements.map(e=>before.get(e.id)));
 assert.ok(model.paintOrder(t.elements).indexOf(c)>model.paintOrder(t.elements).indexOf(d));
 assert.deepEqual(sheetTable().heads,['Card Name','B','E','C','D','A']);
 assert.equal(s.cards[0].values[c.id],'C data');
 assert.equal(n.parentId,f.id);
});
test('nest, unnest, move between frames and preserve nested subtree identity',()=>{
 const {t,a,b,f,c,d,n,e}=setup();
 assert.equal(moveLayer(t,a.id,{targetId:f.id,placement:'inside'}),true);
 assert.equal(a.parentId,f.id);
 assert.deepEqual(ids(model.layerSiblings(t.elements,f.id)),['Nested','D','C','A']);
 assert.equal(moveLayer(t,a.id,{targetId:e.id,placement:'after'}),true);
 assert.equal(a.parentId,n.id);assert.deepEqual(ids(model.layerSiblings(t.elements,n.id)),['E','A']);
 assert.equal(moveLayer(t,n.id,{targetId:b.id,placement:'before'}),true);
 assert.equal(n.parentId,'');assert.equal(a.parentId,n.id);assert.equal(e.parentId,n.id);
 assert.equal(moveLayer(t,c.id,{targetId:'',placement:'canvas'}),true);
 assert.equal(c.parentId,'');assert.equal(model.layerSiblings(t.elements).at(-1),c);
 assert.equal(d.parentId,f.id);
});
test('circular parents, self drops and invalid targets are rejected without mutations',()=>{
 const {t,f,n,e,a}=setup(),snapshot=JSON.stringify(t);
 for(const drop of [{targetId:n.id,placement:'inside'},{targetId:e.id,placement:'after'},{targetId:f.id,placement:'before'},{targetId:a.id,placement:'inside'},{targetId:'missing',placement:'before'}]){
  assert.equal(canDropLayer(t,f.id,drop),false);assert.equal(moveLayer(t,f.id,drop),false);
 }
 assert.equal(JSON.stringify(t),snapshot);
});
test('reparenting a free positioned text element preserves its visual rectangle',()=>{
 const {t,a,n}=setup();a.autoHeight=true;a.h=80;a.valign='middle';n.framePaddingLeft=4;n.framePaddingTop=6;
 // Make the destination a fixed free frame on the canvas.
 moveLayer(t,n.id,{targetId:'',placement:'canvas'});
 const before=elementGeometry(a);
 assert.equal(moveLayer(t,a.id,{targetId:n.id,placement:'inside'}),true);
 assert.deepEqual(elementGeometry(a),before);
 assert.equal(moveLayer(t,a.id,{targetId:'',placement:'canvas'}),true);
 assert.deepEqual(elementGeometry(a),before);
});
test('a drop is one undoable document edit',()=>{
 const {s,t,a,f}=setup();history.resetHistory();
 assert.equal(moveLayer(t,a.id,{targetId:f.id,placement:'inside'}),true);
 assert.equal(history.checkpoint(),true);assert.equal(history.undo(),true);
 assert.equal(model.S.template.elements.find(e=>e.id===a.id).parentId,undefined);
 assert.equal(history.redo(),true);assert.equal(model.S.template.elements.find(e=>e.id===a.id).parentId,f.id);
});
test('drop zones distinguish between reordering and entering a frame',()=>{
 assert.equal(rowDropPlacement(true,.1),'before');assert.equal(rowDropPlacement(true,.5),'inside');assert.equal(rowDropPlacement(true,.9),'after');
 assert.equal(rowDropPlacement(false,.4),'before');assert.equal(rowDropPlacement(false,.6),'after');
});

test('pointer drag commits a single move; touch grip capture transfer does not cancel it',()=>{
 const {s,t,a,f}=setup();
 const events=()=>{const listeners=new Map();return {
  addEventListener(type,fn){const group=listeners.get(type)||[];group.push(fn);listeners.set(type,group);},
  emit(type,event){for(const fn of listeners.get(type)||[])fn(event);}
 };};
 const old={document:global.document,window:global.window,requestAnimationFrame:global.requestAnimationFrame,cancelAnimationFrame:global.cancelAnimationFrame};
 const classes=()=>{const values=new Set();return {add(...x){x.forEach(v=>values.add(v));},remove(...x){x.forEach(v=>values.delete(v));},contains(x){return values.has(x);}};};
 const root={...events(),classList:classes(),contains(){return true;},hasPointerCapture(){return false;},querySelector(){return null;},setPointerCapture(pointerId){this.emit('lostpointercapture',{pointerId,target:grip});}};
 const row=(e)=>({dataset:{layer:e.id,layerKind:e.kind},classList:classes(),hasAttribute(){return false;},getBoundingClientRect(){return {top:100,height:40};},
 closest(selector){if(selector==='[data-layer],[data-layer-root]'||selector==='.layer-draggable[data-layer]'||selector==='#layersScroll')return this;return null;}});
 const source=row(a),target=row(f),grip={closest(selector){if(selector==='.layer-draggable[data-layer]')return source;if(selector==='[data-layer-grip]')return this;return null;}};
 const doc={...events(),elementFromPoint(){return target;},createElement(){return {getContext(){return null;}};}};
 let moves=0;global.document=doc;global.window=events();global.requestAnimationFrame=()=>1;global.cancelAnimationFrame=()=>{};
 try{
  require('../.build/layer-drag.js').installLayerDrag(root,()=>moves++);
  const ev=(parts={})=>({button:0,isPrimary:true,pointerType:'touch',pointerId:1,clientX:10,clientY:100,preventDefault(){},...parts});
  root.emit('pointerdown',ev({target:source}));doc.emit('pointermove',ev({clientY:120}));doc.emit('pointerup',ev({clientY:120}));
  assert.equal(moves,0,'touch scrolling on the body of a row is not a drag');
  root.emit('pointerdown',ev({target:grip}));doc.emit('pointermove',ev({clientY:120}));
  assert.equal(target.classList.contains('layer-drop-inside'),true);
  doc.emit('pointerup',ev({clientY:120}));
  assert.equal(moves,1);assert.equal(a.parentId,f.id);assert.equal(s.selected,a.id);
  assert.equal(root.classList.contains('layer-dragging'),false);
  assert.equal(target.classList.contains('layer-drop-inside'),false);
 }finally{for(const [key,value] of Object.entries(old))if(value===undefined)delete global[key];else global[key]=value;}
});


test('a root layer may enter a frame that references it when the actual anchor dependencies are not circular',()=>{
 const {t,a,b,f}=setup();
 // A is anchored horizontally to an independent canvas element.
 Object.assign(a,{anchorTargetId:b.id,anchorLeft:true,anchorOffsetLeft:12});
 // The frame follows A on the same axis. A does not require the frame's
 // horizontal position, and neither has an anchor on the vertical axis.
 Object.assign(f,{anchorTargetId:a.id,anchorLeft:true,anchorOffsetLeft:4});
 const before=elementGeometry(a);
 const drop={targetId:f.id,placement:'inside'};
 assert.equal(canDropLayer(t,a.id,drop),true);
 assert.equal(moveLayer(t,a.id,drop),true);
 assert.equal(a.parentId,f.id);
 assert.deepEqual(elementGeometry(a),before);
 assert.equal(f.anchorTargetId,a.id);
 assert.equal(a.anchorTargetId,b.id);
});

test('a frame may accept another root layer when it already references an independently anchored child',()=>{
 const {t,a,b,f,c,d}=setup();
 Object.assign(c,{anchorTargetId:b.id,anchorLeft:true,anchorOffsetLeft:5});
 Object.assign(f,{anchorTargetId:c.id,anchorLeft:true,anchorOffsetLeft:2});
 const before=elementGeometry(a);
 assert.equal(moveLayer(t,a.id,{targetId:f.id,placement:'inside'}),true);
 assert.deepEqual(elementGeometry(a),before);
 assert.equal(a.parentId,f.id);
 // A depth-only move cannot be rejected because of the frame's existing
 // anchor relationships.
 assert.equal(moveLayer(t,a.id,{targetId:d.id,placement:'before'}),true);
 assert.deepEqual(elementGeometry(a),before);
});

test('a drop that creates a genuine position cycle leaves membership and coordinates intact',()=>{
 const {t,a,f}=setup();
 Object.assign(f,{anchorTargetId:a.id,anchorLeft:true,anchorOffsetLeft:5});
 const snapshot=JSON.stringify(t);
 const drop={targetId:f.id,placement:'inside'};
 assert.equal(canDropLayer(t,a.id,drop),true);
 assert.equal(moveLayer(t,a.id,drop),false);
 assert.equal(JSON.stringify(t),snapshot);
});
