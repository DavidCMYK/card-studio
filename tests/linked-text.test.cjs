const {test}=require('node:test'),assert=require('node:assert/strict');
const model=require('../.build/model.js');
const {elementGeometry,flowTextFor}=require('../.build/anchor-layout.js');
const {splitTextForBox}=require('../.build/text-layout.js');
const {textFlowGraph,canLinkTextFlow}=require('../.build/text-flow.js');
const {patchElement,renderInspector}=require('../.build/interface.js');
const {cloneTemplate,removeTemplateElement}=require('../.build/project-collections.js');
const {spreadsheetColumns,sheetTable}=require('../.build/spreadsheet.js');
const {renderStage}=require('../.build/preview.js');
const {canvasCard}=require('../.build/png-renderer.js');
const {scanDeck}=require('../.build/preflight.js');

function dom(){
 const nodes=new Map(),draws=[];
 const get=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',style:{},classList:{toggle(){}}});return nodes.get(key);};
 global.document={querySelector:get,createElement(){
  const ctx={save(){},restore(){},scale(){},beginPath(){},clip(){},rect(){},roundRect(){},ellipse(){},
   fillRect(){},stroke(){},drawImage(){},fillText(text,x,y){draws.push({text,x,y});},
   measureText(text){return {width:[...String(text)].length*8,actualBoundingBoxAscent:10,fontBoundingBoxAscent:13,fontBoundingBoxDescent:3}}};
  return {width:0,height:0,getContext(){return ctx;}};
 }};
 return {nodes,draws};
}
function setup(){
 const d=dom(),s=model.initial(),t=s.template;
 const make=(name,x,y,w,h,extra={})=>model.makeElement('text',{name,x,y,w,h,font:'Georgia',fontSize:12,lineHeight:1.25,align:'left',valign:'top',autoWidth:false,autoHeight:false,...extra});
 const a=make('First',10,10,40,40,{text:'one two three four five six'});
 const b=make('Second',100,10,80,20,{text:'old B'});
 const c=make('Third',10,100,200,40,{text:'old C'});
 a.textFlowNextId=b.id;b.textFlowNextId=c.id;
 t.elements=[a,b,c];model.replaceState(s);
 return {s,t,a,b,c,...d};
}
const part=(el,ci=0,mode='template')=>flowTextFor(el,ci,mode);
test('three-box flow wraps again at each width, retains original source and reacts to resize',()=>{
 const {a,b,c}=setup();
 assert.deepEqual(part(a),{text:'one two',overflow:'three four five six'});
 assert.deepEqual(part(b),{text:'three four',overflow:'five six'});
 assert.deepEqual(part(c),{text:'five six',overflow:''});
 a.h=20;assert.equal(part(b).text,'two three');assert.equal(part(c).text,'four five six');
 a.h=120;assert.equal(part(b).text,'');assert.equal(part(c).text,'');
 assert.equal(a.text,'one two three four five six');assert.equal(b.text,'old B');assert.equal(c.text,'old C');
});
test('unconstrained auto-height remains active in the first and intermediate boxes',()=>{
 const {a,b,c}=setup();a.autoHeight=true;
 assert.equal(elementGeometry(a).h,120);
 assert.equal(part(a).overflow,'');assert.equal(part(b).text,'');
 a.autoHeight=false;a.h=20;b.autoHeight=true;
 assert.equal(part(b).overflow,'');assert.equal(part(c).text,'');
 assert.ok(elementGeometry(b).h>20);
});
test('auto-height is capped by vertical alignment boundaries and grows/shrinks dynamically in all alignment modes',()=>{
 const {t,a,b}=setup();
 const top=model.makeElement('shape',{x:0,y:0,w:100,h:10});
 const bottom=model.makeElement('shape',{x:0,y:55,w:100,h:10});
 t.elements.push(top,bottom);
 Object.assign(a,{autoHeight:true,regionTopId:top.id,regionBottomId:bottom.id,regionTopMargin:2,regionBottomMargin:3});
 for(const mode of ['start','center','end','stretch']){
  a.regionAlignY=mode;
  assert.equal(elementGeometry(a).h,40);
  assert.equal(elementGeometry(a).y,12);
  assert.equal(part(a).text,'one two');
  assert.equal(part(b).text,'three four');
 }
 a.regionAlignY='end';bottom.y=95;
 assert.equal(elementGeometry(a).h,80);assert.equal(part(a).text,'one two three four');
 a.text='one';assert.equal(elementGeometry(a).h,20);assert.equal(elementGeometry(a).y,72);assert.equal(part(b).text,'');
 bottom.y=25;a.text='one two';assert.equal(elementGeometry(a).h,10);assert.equal(part(a).text,'');assert.equal(part(b).text,'one two');
});
test('opposing edge anchors constrain auto-height and changing the anchor target changes overflow',()=>{
 const {t,a,b}=setup();
 const target=model.makeElement('shape',{x:0,y:0,w:100,h:40});t.elements.push(target);
 Object.assign(a,{autoHeight:true,anchorTargetId:target.id,anchorTop:true,anchorBottom:true,anchorOffsetTop:0,anchorOffsetBottom:0});
 assert.equal(elementGeometry(a).h,40);assert.equal(part(a).overflow,'three four five six');
 target.h=80;assert.equal(elementGeometry(a).h,80);assert.equal(part(b).text,'five six');
 target.h=120;assert.equal(part(b).text,'');
});
test('auto-sized parent is not an implicit vertical maximum for its own child',()=>{
 const {t,a,b}=setup();
 const frame=model.makeElement('frame',{x:10,y:15,w:100,h:20,autoWidth:false,autoHeight:true});
 t.elements.push(frame);Object.assign(a,{parentId:frame.id,x:0,y:0,autoHeight:true,regionAlignY:'start',regionTopMargin:5});
 assert.equal(elementGeometry(a).h,120);assert.equal(elementGeometry(frame).h,125);assert.equal(part(b).text,'');
});
test('each card has its own overflow and empty or hidden continuations do not consume text',()=>{
 const {s,a,b,c}=setup();s.mode='cards';a.h=20;
 s.cards[0].values[a.id]='one two three';
 s.cards.push({id:'two',name:'Two',setId:s.cardSets[0].id,values:{[a.id]:'cat dog fish bird'},overrides:{},extraElements:[]});
 assert.equal(part(b,0,'cards').text,'two three');assert.equal(part(b,1,'cards').text,'dog fish');
 s.cards[0].overrides[b.id]={hidden:true};
 assert.equal(part(c,0,'cards').text,'two three');
 s.cards[0].overrides[b.id]={hidden:false};s.cards[0].values[a.id]='one';
 assert.equal(part(b,0,'cards').text,'');assert.equal(model.visibleOnCard(b,0,'cards'),false);
});
test('inline symbols remain whole, long words can break, and explicit paragraph breaks remain intact',()=>{
 const {s,a}=setup();
 s.symbols=[{code:'C',name:'C',width:20,height:20,scale:1,offset:0,data:'data:image/png;base64,AAAA'}];
 const box={...a,w:32,h:20};
 assert.equal(splitTextForBox(box,'one [C; 0, 0, 255] two').overflow,'[C; 0, 0, 255] two');
 assert.deepEqual(splitTextForBox({...box,w:24},'longword'),{text:'lon',overflow:'gword'});
 assert.deepEqual(splitTextForBox({...box,w:40,h:40},'one\n\nthree four'),{text:'one\n',overflow:'three four'});
 assert.deepEqual(splitTextForBox({...box,h:1},'one two'),{text:'',overflow:'one two'});
});
test('preview and PNG paint the same per-box text; preflight only flags terminal overflow',async()=>{
 const {s,a,b,c,nodes,draws}=setup();s.mode='cards';s.cards[0].values[a.id]=a.text;
 renderStage();const html=nodes.get('#stage').innerHTML;
 for(const word of ['one','two','three four','five six'])assert.ok(html.includes(word),word);
 assert.ok(!html.includes('old B'));assert.ok(!html.includes('old C'));
 await canvasCard(0,'cards');
 assert.deepEqual(draws.map(d=>d.text),['one','two','three four','five six']);
 let report=await scanDeck();assert.ok(!report.findings.some(f=>f.code==='text-overflow'));
 c.h=1;report=await scanDeck();
 assert.deepEqual(report.findings.filter(f=>f.code==='text-overflow').map(f=>f.elementName),['Third']);
});
test('links persist, clone correctly, disallow loops and multiple predecessors, and export one data field',()=>{
 const {s,t,a,b,c}=setup();
 assert.equal(canLinkTextFlow(t.elements,c.id,a.id),false);
 assert.equal(canLinkTextFlow(t.elements,a.id,c.id),false);
 patchElement(c.id,{textFlowNextId:a.id});assert.ok(!c.textFlowNextId);
 assert.deepEqual(spreadsheetColumns(s.cardSets[0].id).map(x=>x.id),[a.id]);
 assert.deepEqual(sheetTable(s.cardSets[0].id).rows[0].slice(1),[a.text]);
 const copy=cloneTemplate(t,'Copy');assert.equal(copy.elements[0].textFlowNextId,copy.elements[1].id);
 assert.equal(copy.elements[1].textFlowNextId,copy.elements[2].id);
 assert.equal(textFlowGraph(copy.elements).next.size,2);
 removeTemplateElement(b.id);assert.equal(a.textFlowNextId,c.id);
 const saved=JSON.parse(JSON.stringify(s));model.replaceState(model.loadedProject(saved));
 assert.equal(model.S.template.elements[0].textFlowNextId,c.id);
});
test('inspector allows auto-height on linked text and offers next-box selection',()=>{
 const {s,a,nodes}=setup();s.selected=a.id;a.autoHeight=true;
 renderInspector();const html=nodes.get('#inspector').innerHTML;
 assert.match(html,/Auto height \(expand vertically\)/);assert.match(html,/Flow overflow to/);
 assert.doesNotMatch(html,/Auto height is suspended/);
});
