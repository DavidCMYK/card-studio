const {test}=require('node:test'),assert=require('node:assert/strict');
const model=require('../.build/model.js');
const {elementGeometry,wouldAnchorCycle}=require('../.build/anchor-layout.js');
const {cloneTemplate,removeTemplateElement}=require('../.build/project-collections.js');
function setup(){
 const s=model.initial(),t=s.template;
 const title=model.makeElement('text',{name:'Title',x:10,y:15,w:180,h:30,autoHeight:true,text:'Title'});
 const frame=model.makeElement('frame',{name:'Body',x:10,y:0,w:180,h:1,autoHeight:true,regionAlignY:'center',regionTopId:title.id,regionTopMargin:10,regionBottomMargin:20});
 const a=model.makeElement('text',{name:'A',parentId:frame.id,x:0,y:0,w:180,h:40,autoHeight:true,valign:'top',text:'One'});
 const b=model.makeElement('text',{name:'B',parentId:frame.id,x:0,y:0,w:180,h:50,autoHeight:true,valign:'top',text:'Two'});
 a.anchorTargetId=b.id;a.anchorBottom=true;a.anchorTargetBottom='Top';a.anchorOffsetBottom=-12;
 t.elements=[title,frame,a,b];model.replaceState(s);
 return {s,t,title,frame,a,b};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<0.001,`${a} != ${b}`);
test('fit-height frame centres visible body boxes with optional title',()=>{
 const {s,t,title,frame,a,b}=setup();s.mode='cards';const value=s.cards[0].values;
 value[title.id]='';value[a.id]='';value[b.id]='Two';
 const h=model.px(t.height,t.unit,t.dpi),bottom=h-20;
 let fr=elementGeometry(frame,0,'cards',t),br=elementGeometry(b,0,'cards',t);
 near(fr.h,br.h);near(br.y+br.h/2,(10+bottom)/2);
 value[a.id]='First\nSecond';
 let ar=elementGeometry(a,0,'cards',t);br=elementGeometry(b,0,'cards',t);
 near(br.y-ar.y-ar.h,12);near((ar.y+br.y+br.h)/2,(10+bottom)/2);
 value[title.id]='Title\nSecond line';
 const tr=elementGeometry(title,0,'cards',t);ar=elementGeometry(a,0,'cards',t);br=elementGeometry(b,0,'cards',t);
 near((ar.y+br.y+br.h)/2,(tr.y+tr.h+10+bottom)/2);near(br.y-ar.y-ar.h,12);
 assert.equal(a.y,0);assert.equal(b.y,0);
});
test('nested fitted frames measure visible child bounds and padding without layout order',()=>{
 const {s,t,frame,a,b}=setup();frame.regionAlignY='none';frame.autoWidth=true;
 frame.framePaddingLeft=4;frame.framePaddingRight=6;
 a.anchorTargetId='';a.anchorBottom=false;a.x=0;a.y=0;a.w=60;
 const inner=model.makeElement('frame',{parentId:frame.id,x:72,y:0,autoHeight:true,autoWidth:true,framePaddingTop:5});
 b.parentId=inner.id;b.x=0;b.y=0;b.w=45;t.elements.push(inner);
 const ar=elementGeometry(a),br=elementGeometry(b),ir=elementGeometry(inner),fr=elementGeometry(frame);
 near(ir.x,ar.x+72);near(br.y,ir.y+5);near(fr.w,4+72+ir.w+6);
 s.mode='cards';s.cards[0].values[b.id]='';assert.equal(model.visibleOnCard(inner,0,'cards'),false);
 near(elementGeometry(frame).w,4+elementGeometry(a).w+6);
});
test('free frames position children relative to frame and hide descendants',()=>{
 const {s,t,frame,a,b}=setup();frame.regionAlignY='none';frame.autoHeight=false;frame.h=150;
 a.anchorTargetId='';a.anchorBottom=false;a.x=12;a.y=20;let r=elementGeometry(a);near(r.x,frame.x+12);near(r.y,frame.y+20);
 frame.x+=30;near(elementGeometry(a).x,r.x+30);
 frame.hidden=true;assert.equal(model.visibleOnCard(a,0,'cards'),false);assert.equal(model.visibleOnCard(b,0,'cards'),false);
});
test('template duplication remaps frame and boundary IDs; removing frame retains children',()=>{
 const {t,title,frame,a,b}=setup();const c=cloneTemplate(t,'Copy');
 assert.equal(c.elements[2].parentId,c.elements[1].id);assert.equal(c.elements[1].regionTopId,c.elements[0].id);
 assert.equal(model.canParent(frame,frame.id,t),false);assert.equal(wouldAnchorCycle(frame,a.id),true);
 assert.equal(removeTemplateElement(frame.id),true);assert.ok(t.elements.includes(a));assert.ok(t.elements.includes(b));assert.equal(a.parentId,'');
});
test('legacy groups migrate to ordinary frames with stable card field IDs',()=>{
 const {t,title,frame,a,b}=setup();a.parentId='';b.parentId='';t.elements.splice(1,1);
 t.layoutGroups=[{id:'old',name:'Old',members:[a.id,b.id],gap:12,topMargin:10,bottomMargin:20,topId:title.id,bottomId:'',align:'center'}];
 model.migrateLayoutGroups(t);const migrated=t.elements.find(e=>e.kind==='frame');
 assert.ok(migrated);assert.equal(a.parentId,migrated.id);assert.equal(b.parentId,migrated.id);assert.equal(migrated.regionTopId,title.id);assert.equal(t.layoutGroups,undefined);
});

test('frame paint order puts a frame background behind its nested children',()=>{
 const {t,frame,a,b,title}=setup();t.elements=[a,title,frame,b];
 assert.deepEqual(model.paintOrder(t.elements).map(e=>e.id),[title.id,frame.id,a.id,b.id]);
});
test('centre alignment is available on either axis for independent elements',()=>{
 const {t,title}=setup();title.regionAlignX='center';title.regionLeftMargin=10;title.regionRightMargin=20;
 const r=elementGeometry(title),width=model.px(t.width,t.unit,t.dpi);
 near(r.x+r.w/2,(10+width-20)/2);
});
test('linked artwork cannot remain visible when its source is inside a hidden frame',()=>{
 const {t,frame,a}=setup();const image=model.makeElement('shape',{linkedTextId:a.id});t.elements.push(image);
 assert.equal(model.visibleOnCard(image,0,'cards'),true);
 frame.hidden=true;assert.equal(model.visibleOnCard(image,0,'cards'),false);
});

test('obsolete stacking preferences are discarded without touching positions or layer depth',()=>{
 const {s,t,frame,a,b}=setup();
 frame.frameLayout='vertical';frame.frameGap=99;frame.frameAlignX='center';frame.frameAlignY='end';
 s.cards[0].overrides[frame.id]={frameLayout:'horizontal',frameGap:50};
 const coordinates=t.elements.map(e=>({id:e.id,x:e.x,y:e.y,parentId:e.parentId}));
 model.replaceState(s);
 assert.deepEqual(t.elements.map(e=>({id:e.id,x:e.x,y:e.y,parentId:e.parentId})),coordinates);
 for(const key of ['frameLayout','frameGap','frameAlignX','frameAlignY']){
  assert.equal(Object.hasOwn(frame,key),false);
  assert.equal(Object.hasOwn(s.cards[0].overrides[frame.id],key),false);
 }
});
