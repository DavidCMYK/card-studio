const {test}=require('node:test'),assert=require('node:assert/strict');
const model=require('../.build/model.js');
const {elementGeometry,introducesLayoutCycle}=require('../.build/anchor-layout.js');
const {patchElement,renderInspector}=require('../.build/interface.js');
const {imgBox}=require('../.build/image-sets.js');
const near=(a,b)=>assert.ok(Math.abs(a-b)<.001,a+' != '+b);
function setup(){
 const s=model.initial(),t=s.template;
 Object.assign(t,{width:4,height:3,unit:'in',dpi:300});
 const a=model.makeElement('shape',{x:10,y:15,w:40,h:25});
 const b=model.makeElement('shape',{x:330,y:230,w:35,h:25});
 const e=model.makeElement('image',{x:50,y:70,w:90,h:60,imageFit:'contain'});
 t.elements=[a,b,e];model.replaceState(s);
 return {s,t,a,b,e};
}
test('stretch fills gap between separate boundaries on independently selected axes',()=>{
 const {a,b,e}=setup();
 patchElement(e.id,{regionAlignY:'stretch',regionTopId:a.id,regionBottomId:b.id,regionTopMargin:5,regionBottomMargin:10});
 assert.deepEqual(elementGeometry(e),{x:50,y:45,w:90,h:175});
 patchElement(e.id,{regionAlignX:'stretch',regionLeftId:a.id,regionRightId:b.id,regionLeftMargin:4,regionRightMargin:6});
 assert.deepEqual(elementGeometry(e),{x:54,y:45,w:270,h:175});
 a.h=55;b.x=310;
 assert.deepEqual(elementGeometry(e),{x:54,y:75,w:250,h:145});
 assert.deepEqual([e.x,e.y,e.w,e.h],[50,70,90,60]);
 const box=imgBox({...e,...elementGeometry(e)},{naturalWidth:100,naturalHeight:100});
 near(box.w,145);near(box.h,145);near(box.x,52.5);near(box.y,0);
 patchElement(e.id,{regionAlignX:'none',regionAlignY:'none'});
 assert.deepEqual(elementGeometry(e),{x:50,y:70,w:90,h:60});
});
test('hidden boundaries use canvas edges; crossing boundaries collapse rather than invert',()=>{
 const {s,a,b,e}=setup();
 Object.assign(e,{regionAlignY:'stretch',regionTopId:a.id,regionBottomId:b.id,regionTopMargin:5,regionBottomMargin:10});
 s.mode='cards';s.cards[0].overrides[a.id]={hidden:true};
 assert.deepEqual(elementGeometry(e),{x:50,y:5,w:90,h:215});
 s.cards[0].overrides[b.id]={hidden:true};
 assert.deepEqual(elementGeometry(e),{x:50,y:5,w:90,h:273});
 s.cards[0].overrides[a.id]={hidden:false,y:250};
 s.cards[0].overrides[b.id]={hidden:false};
 assert.equal(elementGeometry(e).h,0);
});
test('parent boundaries stretch children and reject fitted-parent size cycles',()=>{
 const {t,e}=setup();
 const parent=model.makeElement('frame',{x:20,y:30,w:250,h:180,autoWidth:false,autoHeight:false});
 t.elements.push(parent);e.parentId=parent.id;
 patchElement(e.id,{regionAlignX:'stretch',regionAlignY:'stretch',regionLeftMargin:6,regionRightMargin:9,regionTopMargin:8,regionBottomMargin:12});
 assert.deepEqual(elementGeometry(e),{x:26,y:38,w:235,h:160});
 parent.w=200;parent.h=150;
 assert.deepEqual(elementGeometry(e),{x:26,y:38,w:185,h:130});
 assert.ok(introducesLayoutCycle({...parent,autoWidth:true}));
 patchElement(parent.id,{autoWidth:true});assert.equal(parent.autoWidth,false);
});
test('stretch between siblings is legal in a fitted parent and does not change its extent',()=>{
 const {t,a,b,e}=setup();
 const parent=model.makeElement('frame',{x:20,y:30,w:250,h:180,autoWidth:true,autoHeight:false});
 t.elements.push(parent);a.parentId=b.parentId=e.parentId=parent.id;
 Object.assign(a,{x:10,w:40});Object.assign(b,{x:150,w:35});Object.assign(e,{x:60,w:90});
 patchElement(e.id,{regionAlignX:'stretch',regionLeftId:a.id,regionRightId:b.id,regionLeftMargin:5,regionRightMargin:5});
 assert.equal(e.regionAlignX,'stretch');
 const r=elementGeometry(e),left=elementGeometry(a),right=elementGeometry(b);
 near(r.x,left.x+left.w+5);near(r.x+r.w,right.x-5);
 near(elementGeometry(parent).w,175);
});
test('stretch takes precedence over same-axis anchors and text auto width; text auto height reflows',()=>{
 const {a,b,e}=setup();
 Object.assign(e,{kind:'text',text:'One two three four five six seven eight nine ten',fontSize:12,autoWidth:true,autoHeight:true,valign:'top',
  anchorTargetId:a.id,anchorLeft:true,anchorRight:true,anchorOffsetLeft:0,anchorOffsetRight:0,
  regionAlignX:'stretch',regionLeftId:a.id,regionRightId:b.id,regionLeftMargin:5,regionRightMargin:5});
 const wide=elementGeometry(e);near(wide.w,270);
 b.x=100;const narrow=elementGeometry(e);near(narrow.w,40);assert.ok(narrow.h>wide.h);
});
test('all four element kinds can stretch, other alignment modes preserve size',()=>{
 const {e}=setup();
 for(const kind of ['shape','image','frame','text']){
  Object.assign(e,{kind,autoWidth:false,autoHeight:false,regionAlignX:'stretch',regionAlignY:'stretch',regionLeftMargin:12,regionRightMargin:8,regionTopMargin:10,regionBottomMargin:5});
  assert.deepEqual(elementGeometry(e),{x:12,y:10,w:364,h:273});
  e.regionAlignX='center';e.regionAlignY='end';
  assert.deepEqual(elementGeometry(e),{x:149,y:223,w:90,h:60});
 }
});
test('inspector offers Stretch for both axes',()=>{
 const {s,e}=setup();s.selected=e.id;
 const nodes=new Map(),old=global.document;
 const get=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',style:{},classList:{toggle(){}}});return nodes.get(key);};
 global.document={querySelector:get,createElement(){return {getContext(){return null;}}}};
 try{renderInspector();const html=get('#inspector').innerHTML;
  assert.equal((html.match(/<option value="stretch"[^>]*>Stretch<\/option>/g)||[]).length,2);
 }finally{global.document=old;}
});
