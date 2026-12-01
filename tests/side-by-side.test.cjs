const {test}=require('node:test'),assert=require('node:assert/strict');
const model=require('../.build/model.js');
const {renderStage}=require('../.build/preview.js');
const {renderCardControl}=require('../.build/interface.js');
// The preview emits one span per wrapped line; compare the rendered words,
// not the incidental line breaks determined by the font metrics.
const renderedText=html=>Array.from(html.matchAll(/<span class="txt-line">([^<]*)<\/span>/g),m=>m[1]).join(' ');
function setup(){
 const s=model.initial(),front=s.template,back={...structuredClone(front),id:'back',name:'Back',elements:[model.makeElement('text',{text:'BACK DEFAULT'})]};
 front.elements=[model.makeElement('text',{text:'FRONT DEFAULT'})];
 s.templates.push(back);s.cardSets[0].backTemplateId=back.id;s.mode='cards';
 s.cards[0].values[front.elements[0].id]='FRONT CARD VALUE';
 s.cards[0].values[back.elements[0].id]='BACK CARD VALUE';
 model.replaceState(s);return {s,front,back};
}
test('both is a display mode, independent from the active edit and export side',()=>{
 const {s,front,back}=setup();
 assert.equal(model.setCardView('both'),true);assert.equal(model.cardView(),'both');assert.equal(s.side,'front');assert.equal(s.template,front);
 assert.equal(model.activateOtherSide(),true);assert.equal(s.side,'back');assert.equal(s.template,back);assert.equal(model.cardView(),'both');
 assert.equal(model.activateOtherSide(),true);assert.equal(s.template,front);
 assert.equal(model.setCardView('back'),true);assert.equal(model.cardView(),'back');assert.equal(s.template,back);
 assert.equal(model.setCardView('both'),true);assert.equal(s.side,'back');
 delete s.cardSets[0].backTemplateId;model.syncEditorTemplate();
 assert.equal(model.cardView(),'front');assert.equal(s.template,front);assert.equal(model.setCardView('both'),false);
});
test('paired preview renders actual assigned front and back data at the same zoom; switching sides does not swap their visual order',()=>{
 const {s,front,back}=setup();
 const nodes=new Map(),old=global.document;
 const node=selector=>{if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',textContent:'',style:{},dataset:{},hidden:false,classList:{toggle(){}}});return nodes.get(selector);};
 global.document={querySelector:node,createElement(){return {getContext(){return null;}}}};
 try{
  model.setCardView('both');renderStage();renderCardControl();
  const a=node('#stage'),b=node('#secondaryStage');
  assert.equal(renderedText(a.innerHTML),'FRONT CARD VALUE');assert.equal(renderedText(b.innerHTML),'BACK CARD VALUE');
  assert.equal(a.style.width,b.style.width);assert.equal(a.style.height,b.style.height);
  assert.equal(a.style.order,'0');assert.equal(b.style.order,'1');assert.equal(b.hidden,false);
  assert.match(node('#cardControl').innerHTML,/value="both" selected/);
  assert.equal(model.cardViewSize().w,2*model.sizePx().w);
  model.activateOtherSide();renderStage();
  assert.equal(renderedText(a.innerHTML),'BACK CARD VALUE');assert.equal(renderedText(b.innerHTML),'FRONT CARD VALUE');
  assert.equal(a.style.order,'1');assert.equal(b.style.order,'0');
  model.setCardView('front');renderStage();assert.equal(b.hidden,true);assert.equal(b.innerHTML,'');
  model.setCardView('both');s.mode='template';model.syncEditorTemplate();renderStage();assert.equal(b.hidden,true);
 }finally{global.document=old;}
});
