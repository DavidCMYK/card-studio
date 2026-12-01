const {test}=require('node:test'),assert=require('node:assert/strict');
const {stagePointerElement}=require('../.build/stage-hit.js');
const node=(id,bounds,classes=[])=>({dataset:{id},classList:{contains:c=>classes.includes(c)},getBoundingClientRect:()=>bounds});
const rect={left:100,top:200,right:260,bottom:300,width:160,height:100};
const front=node('front',rect),back=node('back',rect);
const target={closest:()=>front};
const stage=selected=>({querySelector:()=>selected});
test('selected layer wins a pointer inside its rendered bounds regardless of paint order',()=>{
 assert.equal(stagePointerElement(stage(back),target,120,240,'back'),back);
 assert.equal(stagePointerElement(stage(back),target,300,240,'back'),front);
 assert.equal(stagePointerElement(stage(back),target,120,240,null),front);
});
test('hidden, stale, and zero-sized selections do not intercept other layers',()=>{
 assert.equal(stagePointerElement(stage(null),target,120,240,'back'),front);
 assert.equal(stagePointerElement(stage(back),target,120,240,'different'),front);
 const empty=node('back',{...rect,width:0});
 assert.equal(stagePointerElement(stage(empty),target,120,240,'back'),front);
});
test('locked layers do not intercept selection, but an active image reposition gesture does',()=>{
 assert.equal(stagePointerElement(stage(node('back',rect,['locked'])),target,120,240,'back'),front);
 const active=node('back',rect,['locked','repositioning']);
 assert.equal(stagePointerElement(stage(active),target,120,240,'back'),active);
});
test('the original hit on a selected layer, including its resize handles outside the body, is retained',()=>{
 const selectedTarget={closest:()=>back};
 assert.equal(stagePointerElement(stage(back),selectedTarget,95,195,'back'),back);
});
