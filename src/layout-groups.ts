/** Template-level vertical layout groups. Pure document helpers; no DOM dependencies. */
import type {CardTemplate,CardElement,LayoutGroup} from './types';
import {S,uid,visibleOnCard,px} from './model';

export function groupsFor(template:CardTemplate=S.template):LayoutGroup[]{
 return Array.isArray(template.layoutGroups)?template.layoutGroups.filter(g=>g&&Array.isArray(g.members)):[]; 
}
export function groupFor(id:string,template:CardTemplate=S.template):LayoutGroup|undefined{
 return groupsFor(template).find(g=>g.members.includes(id));
}
export function groupVisible(raw:CardElement,ci:number,mode:'template'|'cards',template:CardTemplate,side:'front'|'back'):boolean{
 return visibleOnCard(raw,ci,mode,template,side)&&
  (mode!=='template'||raw.kind!=='text'||raw.invisibleIfEmpty===false||String(raw.text??'').trim()!=='');
}
export function addLayoutGroup(template:CardTemplate):LayoutGroup{
 const group:LayoutGroup={id:uid(),name:'Layout group '+(groupsFor(template).length+1),members:[],gap:8,topMargin:8,bottomMargin:8,topId:'',bottomId:'',align:'center'};
 template.layoutGroups=[...groupsFor(template),group];
 return group;
}
/** Boundary elements must be independent of all groups, including through anchors.
 * This avoids a group depending on its own output, even through a chain. */
export function boundaryEligible(id:string,template:CardTemplate,ci?:number):boolean{
 const seen=new Set<string>();
 while(id){
  if(seen.has(id)||groupFor(id,template))return false;
  seen.add(id);
  const raw=template.elements.find(e=>e.id===id);
  if(!raw)return false;
  const e=ci===undefined?raw:{...raw,...(S.cards[ci]?.overrides?.[id]||{})};
  if(!e.anchorLeft&&!e.anchorRight&&!e.anchorTop&&!e.anchorBottom)return true;
  id=e.anchorTargetId??e.linkedTextId??'';
 }
 return true;
}
export function setGroupMember(template:CardTemplate,group:LayoutGroup,id:string,enabled:boolean):void{
 if(!template.elements.some(e=>e.id===id))return;
 if(enabled){
  const existing=groupFor(id,template);
  if(existing&&existing!==group)return;
  if(!group.members.includes(id))group.members.push(id);
  // A grouped element (or an anchor chain following it) cannot bound a group.
  for(const g of groupsFor(template)){
   if(g.topId&&!boundaryEligible(g.topId,template))g.topId='';
   if(g.bottomId&&!boundaryEligible(g.bottomId,template))g.bottomId='';
  }
 }else group.members=group.members.filter(member=>member!==id);
}
export function moveGroupMember(group:LayoutGroup,id:string,delta:number):void{
 const i=group.members.indexOf(id),j=i+delta;
 if(i<0||j<0||j>=group.members.length)return;
 [group.members[i],group.members[j]]=[group.members[j],group.members[i]];
}
const nonnegative=(n:number)=>Number.isFinite(n)?Math.max(0,n):0;
export function stackPositions(heights:number[],group:LayoutGroup,top:number,bottom:number):number[]{
 const gap=nonnegative(group.gap),total=heights.reduce((sum,h)=>sum+h,0)+gap*Math.max(0,heights.length-1);
 const spare=Math.max(0,bottom-top-total);
 let y=top+(group.align==='end'?spare:group.align==='start'?0:spare/2);
 return heights.map(h=>{const pos=y;y+=h+gap;return pos});
}
export function groupBounds(group:LayoutGroup,template:CardTemplate,topEdge?:number,bottomEdge?:number):[number,number]{
 const h=px(template.height,template.unit,template.dpi);
 const top=Math.max(0,Math.min(h,(topEdge??0)+nonnegative(group.topMargin)));
 const bottom=Math.max(top,Math.min(h,(bottomEdge??h)-nonnegative(group.bottomMargin)));
 return [top,bottom];
}
