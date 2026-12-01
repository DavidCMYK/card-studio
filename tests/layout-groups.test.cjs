const {test}=require('node:test'),assert=require('node:assert/strict');
const model=require('../.build/model.js');
const {elementGeometry}=require('../.build/anchor-layout.js');
const {addLayoutGroup,setGroupMember,moveGroupMember,boundaryEligible}=require('../.build/layout-groups.js');
const {cloneTemplate,removeTemplateElement}=require('../.build/project-collections.js');
function setup(){
 const s=model.initial(),t=s.template;
 const title=model.makeElement('text',{name:'Title',x:10,y:15,w:180,h:30,autoHeight:true,text:'Title'});
 const a=model.makeElement('text',{name:'A',x:10,y:90,w:180,h:40,autoHeight:true,text:'One'});
 const b=model.makeElement('text',{name:'B',x:10,y:140,w:180,h:50,autoHeight:true,text:'Two'});
 t.elements=[title,a,b];model.replaceState(s);
 const g=addLayoutGroup(t);setGroupMember(t,g,a.id,true);setGroupMember(t,g,b.id,true);
 Object.assign(g,{gap:12,topMargin:10,bottomMargin:20,topId:title.id});
 return {s,t,title,a,b,g};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<0.001,`${a} != ${b}`);
test('centres one or two visible boxes, and reserves space for an optional title',()=>{
 const {s,t,title,a,b,g}=setup();s.mode='cards';
 const value=s.cards[0].values;value[title.id]='';value[a.id]='';value[b.id]='Two';
 const h=model.px(t.height,t.unit,t.dpi),bottom=h-g.bottomMargin;
 let br=elementGeometry(b,0,'cards',t);
 near(br.y+br.h/2,(g.topMargin+bottom)/2);
 value[a.id]='First\nSecond';
 let ar=elementGeometry(a,0,'cards',t);br=elementGeometry(b,0,'cards',t);
 near(br.y-ar.y-ar.h,g.gap);near((ar.y+br.y+br.h)/2,(g.topMargin+bottom)/2);
 value[title.id]='Title\nSecond line';
 const tr=elementGeometry(title,0,'cards',t);ar=elementGeometry(a,0,'cards',t);br=elementGeometry(b,0,'cards',t);
 near((ar.y+br.y+br.h)/2,(tr.y+tr.h+g.topMargin+bottom)/2);
 near(br.y-ar.y-ar.h,g.gap);assert.equal(a.y,90);assert.equal(b.y,140);
});
test('ordering, hidden overrides and alignment are respected',()=>{
 const {s,t,a,b,g}=setup();s.mode='cards';g.topId='';g.align='start';
 moveGroupMember(g,b.id,-1);
 let ar=elementGeometry(a,0,'cards',t),br=elementGeometry(b,0,'cards',t);
 near(br.y,g.topMargin);near(ar.y,br.y+br.h+g.gap);
 s.cards[0].overrides[b.id]={hidden:true};ar=elementGeometry(a,0,'cards',t);near(ar.y,g.topMargin);
 g.align='end';ar=elementGeometry(a,0,'cards',t);near(ar.y+ar.h,model.px(t.height,t.unit,t.dpi)-g.bottomMargin);
});
test('cloning remaps member and boundary IDs, deletion removes references',()=>{
 const {t,title,a,b,g}=setup();const c=cloneTemplate(t,'Copy');
 assert.deepEqual(c.layoutGroups[0].members,[c.elements[1].id,c.elements[2].id]);
 assert.equal(c.layoutGroups[0].topId,c.elements[0].id);
 assert.notEqual(c.layoutGroups[0].id,g.id);
 assert.equal(removeTemplateElement(title.id),true);assert.equal(g.topId,'');
 assert.equal(removeTemplateElement(a.id),true);assert.deepEqual(g.members,[b.id]);
});
test('boundary dependency and hidden template values do not create gaps',()=>{
 const {t,title,a,b,g}=setup();title.anchorTargetId=a.id;title.anchorTop=true;
 assert.equal(boundaryEligible(title.id,t),false);
 a.text='';assert.equal(model.visibleOnCard(a,0,'template',t),false);
 const r=elementGeometry(b,0,'template',t);near(r.y+r.h/2,(g.topMargin+model.px(t.height,t.unit,t.dpi)-g.bottomMargin)/2);
});
test('outside anchors follow grouped positions and group controls vertical anchors',()=>{
 const {t,title,a,b,g}=setup();
 g.topId='';a.anchorTargetId=title.id;a.anchorTop=true;a.anchorOffsetTop=99;
 const follower=model.makeElement('shape',{anchorTargetId:a.id,anchorTop:true,anchorTargetTop:'Bottom',anchorOffsetTop:4});
 t.elements.push(follower);
 const ar=elementGeometry(a,0,'template',t),fr=elementGeometry(follower,0,'template',t);
 near(fr.y,ar.y+ar.h+4);assert.notEqual(ar.y,elementGeometry(title,0,'template',t).y+99);
});
