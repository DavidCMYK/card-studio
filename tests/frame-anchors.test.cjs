const {test}=require('node:test'),assert=require('node:assert/strict');
const model=require('../.build/model.js');
const {elementGeometry,anchorAxisAvailable,offsetsForRect}=require('../.build/anchor-layout.js');
const {patchElement,renderInspector}=require('../.build/interface.js');
const near=(a,b)=>assert.ok(Math.abs(a-b)<.001,`${a} != ${b}`);
function setup(layout='free'){
 const s=model.initial(),t=s.template;
 const frame=model.makeElement('frame',{name:'Parent',x:10,y:15,w:180,h:160,autoWidth:false,autoHeight:false,frameLayout:layout,frameGap:8,frameAlignX:'preserve',frameAlignY:'preserve'});
 const a=model.makeElement('shape',{name:'First',parentId:frame.id,x:20,y:25,w:70,h:30});
 const b=model.makeElement('shape',{name:'Second',parentId:frame.id,x:90,y:70,w:50,h:30});
 t.elements=[frame,a,b];model.replaceState(s);
 return {s,t,frame,a,b};
}
test('free-frame child anchors to parent on both axes and moves/stretches with parent',()=>{
 const {frame,a}=setup();
 patchElement(a.id,{anchorTargetId:frame.id,anchorLeft:true,anchorRight:true,anchorTop:true,anchorBottom:true});
 const start=elementGeometry(a);
 near(start.x,30);near(start.y,40);near(start.w,70);near(start.h,30);
 patchElement(frame.id,{x:40,y:50,w:220,h:200});
 let r=elementGeometry(a);
 near(r.x,start.x+30);near(r.y,start.y+35);near(r.w,start.w+40);near(r.h,start.h+40);
 patchElement(a.id,{x:r.x+6,w:r.w-10});
 r=elementGeometry(a);near(r.x,start.x+36);near(r.w,start.w+30);
});
test('siblings may anchor on either free axis, including opposite edges',()=>{
 const {frame,a,b}=setup();
 patchElement(b.id,{anchorTargetId:a.id,anchorLeft:true,anchorTop:true});
 patchElement(b.id,{anchorTargetLeft:'Right',anchorTargetTop:'Bottom'});
 patchElement(b.id,{anchorOffsetLeft:5,anchorOffsetTop:7});
 let x=elementGeometry(a),y=elementGeometry(b);
 near(y.x,x.x+x.w+5);near(y.y,x.y+x.h+7);
 patchElement(a.id,{x:x.x+10,y:x.y+11,w:90,h:35});
 x=elementGeometry(a);y=elementGeometry(b);
 near(y.x,x.x+x.w+5);near(y.y,x.y+x.h+7);
 const old=b.anchorTargetId;
 patchElement(a.id,{anchorTargetId:b.id,anchorLeft:true});assert.notEqual(a.anchorTargetId,b.id);assert.equal(b.anchorTargetId,old);
});
test('vertical stack permits horizontal anchors, ignores vertical anchor flags, and reflows text before fitting height',()=>{
 const {frame,a,b}=setup('vertical');
 frame.autoHeight=true;frame.frameAlignX='center';
 a.kind='text';a.text='A longer description that wraps when the available width shrinks';a.fontSize=12;a.autoHeight=true;a.valign='top';
 patchElement(a.id,{anchorTargetId:frame.id,anchorLeft:true,anchorRight:true});
 patchElement(a.id,{anchorOffsetLeft:10,anchorOffsetRight:-10});
 a.anchorTop=true;a.anchorOffsetTop=99; // saved flag on stack-controlled axis remains dormant
 assert.equal(anchorAxisAvailable(a,'x'),true);assert.equal(anchorAxisAvailable(a,'y'),false);
 const first=elementGeometry(a),f1=elementGeometry(frame);
 patchElement(frame.id,{w:100});
 const next=elementGeometry(a),f2=elementGeometry(frame),after=elementGeometry(b);
 near(next.x,f2.x+10);near(next.w,80);near(next.y,f2.y);
 assert.ok(next.h>first.h);near(after.y,next.y+next.h+frame.frameGap);
 near(f2.h,next.h+frame.frameGap+after.h);assert.ok(f2.h>f1.h);
});
test('horizontal stack permits vertical anchors and preserves horizontal stacking',()=>{
 const {frame,a,b}=setup('horizontal');
 patchElement(a.id,{anchorTargetId:frame.id,anchorTop:true,anchorBottom:true});
 patchElement(a.id,{anchorOffsetTop:12,anchorOffsetBottom:-14});
 const g=elementGeometry(a),f=elementGeometry(frame);
 near(g.y,f.y+12);near(g.h,f.h-26);near(g.x,f.x);near(elementGeometry(b).x,g.x+g.w+frame.frameGap);
 assert.equal(anchorAxisAvailable(a,'x'),false);assert.equal(anchorAxisAvailable(a,'y'),true);
});
test('nested frames can anchor on their available axis, and children inherit the resolved frame dimensions',()=>{
 const {t,frame,a,b}=setup('vertical');
 const nested=model.makeElement('frame',{parentId:frame.id,frameLayout:'free',autoWidth:false,autoHeight:false,w:70,h:60,x:0,y:0});
 a.parentId=nested.id;t.elements.push(nested);
 patchElement(nested.id,{anchorTargetId:frame.id,anchorLeft:true,anchorRight:true});
 patchElement(nested.id,{anchorOffsetLeft:5,anchorOffsetRight:-5});
 patchElement(a.id,{anchorTargetId:nested.id,anchorLeft:true,anchorRight:true});
 patchElement(a.id,{anchorOffsetLeft:3,anchorOffsetRight:-3});
 const n=elementGeometry(nested),g=elementGeometry(a);
 near(n.w,frame.w-10);near(g.x,n.x+3);near(g.w,n.w-6);
});
test('fit-to-content includes sibling anchored geometry and rejects circular fitted-parent stretch',()=>{
 const {frame,a,b}=setup();frame.autoWidth=true;
 patchElement(b.id,{anchorTargetId:a.id,anchorLeft:true});
 patchElement(b.id,{anchorTargetLeft:'Right',anchorOffsetLeft:8});
 const first=elementGeometry(a),second=elementGeometry(b),f=elementGeometry(frame);
 near(second.x,first.x+first.w+8);near(f.w,second.x+second.w-f.x);
 // A far-edge anchor to the fitted parent requires the dimension that this
 // child itself is contributing to. Reject enabling it without losing data.
 patchElement(a.id,{anchorTargetId:frame.id,anchorRight:true});
 assert.notEqual(a.anchorRight,true);
});
test('free-frame region alignment uses parent edges, and an external target is usable',()=>{
 const {t,frame,a,b}=setup();
 patchElement(a.id,{regionAlignX:'center',regionAlignY:'center'});
 let r=elementGeometry(a),f=elementGeometry(frame);
 near(r.x+r.w/2,f.x+f.w/2);near(r.y+r.h/2,f.y+f.h/2);
 const external=model.makeElement('shape',{x:5,y:7,w:20,h:10});t.elements.push(external);
 patchElement(b.id,{anchorTargetId:external.id,anchorLeft:true});
 patchElement(b.id,{anchorOffsetLeft:12});near(elementGeometry(b).x,external.x+12);
});
test('inspector shows only the stack-compatible anchor axes and includes the parent as a target',()=>{
 const {s,frame,a}=setup('vertical');a.anchorTargetId=frame.id;s.selected=a.id;
 const nodes=new Map(),old=global.document;
 const get=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',style:{},classList:{toggle(){}}});return nodes.get(key);};
 global.document={querySelector:get,createElement(){return {getContext(){return null;}}}};
 try{renderInspector();const html=get('#inspector').innerHTML;
  assert.match(html,/Element anchoring/);assert.match(html,/Anchor left edge/);assert.match(html,/Anchor right edge/);
  assert.doesNotMatch(html,/Anchor top edge|Anchor bottom edge/);assert.ok(html.includes('value="'+frame.id+'"'));
 }finally{global.document=old;}
});

test('unlinking a moved child in a free frame preserves its actual rectangle',()=>{
 const {frame,a}=setup();
 patchElement(a.id,{anchorTargetId:frame.id,anchorRight:true,anchorBottom:true});
 patchElement(frame.id,{w:frame.w+40,h:frame.h+30});
 const before=elementGeometry(a);
 patchElement(a.id,{anchorTargetId:''});
 assert.deepEqual(elementGeometry(a),before);
});
test('orthogonal sibling anchors do not constitute a layout cycle',()=>{
 const {a,b}=setup();
 patchElement(a.id,{anchorTargetId:b.id,anchorLeft:true});
 patchElement(b.id,{anchorTargetId:a.id,anchorTop:true});
 assert.equal(a.anchorTargetId,b.id);assert.equal(b.anchorTargetId,a.id);
 patchElement(a.id,{anchorOffsetLeft:12});
 patchElement(b.id,{anchorOffsetTop:7});
 near(elementGeometry(a).x,elementGeometry(b).x+12);
 near(elementGeometry(b).y,elementGeometry(a).y+7);
});
test('start alignment inside an auto-sized frame does not depend on the far edge',()=>{
 const {frame,a,b}=setup();frame.autoWidth=true;b.hidden=true;
 patchElement(a.id,{regionAlignX:'start',regionLeftMargin:10});
 assert.equal(a.regionAlignX,'start');
 near(elementGeometry(a).x,elementGeometry(frame).x+10);
 near(elementGeometry(frame).w,a.w+10);
});

test('moving an anchored element into a fitted frame cannot introduce a size cycle',()=>{
 const {t,frame,a,b}=setup();frame.autoWidth=true;b.parentId='';
 patchElement(b.id,{anchorTargetId:frame.id,anchorRight:true});
 const {reparentElement}=require('../.build/layer-order.js');
 const saved=JSON.stringify(b);
 assert.equal(reparentElement(t,b,frame.id),false);
 assert.equal(JSON.stringify(b),saved);
});
