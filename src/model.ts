// Shared document model. Stored card overrides never mutate template elements.
import type { CardElement, ElementKind, StudioProject, Units, CardTemplate, CardSet, CardSide, StagedCard } from './types';
import {DEFAULT_GUIDES} from './card-guides';
import {normalizeSymbols} from './symbol-data';
import {flowTextFor} from './anchor-layout';
export const uid=()=>Math.random().toString(36).slice(2,10);
export const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const escapeXML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const safeFile=s=>String(s||'card').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim().slice(0,95)||'card';
export const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
// Geometry uses 96 CSS/design pixels per inch internally. The 'px' unit shown in
// controls means *export image pixels* at the selected DPI, never screen pixels.
export const perUnit: Record<Units, number>={mm:96/25.4,in:96,px:1};
export const unitFactor=(unit: Units,dpi: number)=>unit==='px'?96/dpi:perUnit[unit];
export const px=(value: number,unit: Units = 'mm',dpi: number = 300)=>Number(value||0)*unitFactor(unit,dpi);
export const exportPixels=(designPixels: number,dpi: number = S.template.dpi)=>Math.round(designPixels*dpi/96);
export const sizePx=()=>({w:px(S.template.width,S.template.unit,S.template.dpi),h:px(S.template.height,S.template.unit,S.template.dpi)});
export const templateExportSize=()=>{const {w,h}=sizePx();return {w:exportPixels(w),h:exportPixels(h)}};

export const fmt=v=>String(Math.round(v*100)/100);
export type OpacityComponent = 'fillOpacity'|'borderOpacity'|'textOpacity';
export const opacityFor=(e: CardElement,component: OpacityComponent)=>clamp(Number(e[component]??e.opacity??100)||0,0,100)/100;
export const textKinds=['text','image'];
export const makeElement=(kind: ElementKind,parts: Partial<CardElement> = {}): CardElement =>({id:uid(),kind,name:kind==='text'?'Text':kind==='image'?'Artwork':kind==='frame'?'Frame':'Shape',x:22,y:35,w:195,h:55,locked:false,hidden:false,includeInExport:true,includeInDataExport:true,invisibleIfEmpty:true,linkedTextId:'',anchorLeft:false,anchorRight:false,anchorTop:false,anchorBottom:false,shape:'rect',radius:0,fillMode:kind==='shape'?'solid':'none',fill1:'#ffffff',fill2:'#dde5f1',gradientAngle:90,borderWidth:0,borderColor:'#233b58',shadowEnabled:false,shadowColor:'#000000',shadowOpacity:65,shadowOffsetX:0,shadowOffsetY:0,shadowSpread:0,opacity:100,fillOpacity:100,borderOpacity:100,textOpacity:100,text:'Text',font:'Georgia',fontSize:19,fontWeight:400,italic:false,underline:false,color:'#152b43',align:'left',valign:'middle',lineHeight:1.18,letterSpacing:0,autoWidth:false,autoHeight:false,...(kind==='frame'?{framePaddingLeft:0,framePaddingRight:0,framePaddingTop:0,framePaddingBottom:0,autoHeight:true,invisibleIfEmpty:true,includeInDataExport:false}:{}),gutterLeft:0,gutterRight:0,gutterTop:0,gutterBottom:0,imageFit:'cover',imgScale:1,imgOffsetX:0,imgOffsetY:0,imgFlipX:false,imgFlipY:false,imgRotation:0,autoSet:'',autoMode:'cycle',singleImage:'',...parts});
export const initialElements=()=>[
makeElement('shape',{name:'Card background',x:0,y:0,w:px(63,'mm'),h:px(88,'mm'),fillMode:'gradient',fill1:'#fcfaf4',fill2:'#dce7ed',gradientAngle:180}),
makeElement('shape',{name:'Artwork surround',x:8,y:42,w:222,h:169,fillMode:'solid',fill1:'#fdfdfc',borderWidth:1.5,borderColor:'#6c8297'}),
makeElement('image',{name:'Artwork',x:12,y:46,w:214,h:161,imageFit:'cover',borderWidth:0}),
makeElement('text',{name:'Card Title',x:13,y:9,w:213,h:32,text:'THE HOLLOW GATE',font:'Georgia',fontSize:16,fontWeight:700,align:'center',color:'#1b3852'}),
makeElement('shape',{name:'Text panel',x:8,y:217,w:222,h:103,fillMode:'solid',fill1:'#fdfcf8',borderWidth:1,borderColor:'#8da0af',radius:6}),
makeElement('text',{name:'Description',x:18,y:223,w:201,h:83,text:'Beyond the old stones, the road descends into darkness.',font:'Georgia',fontSize:11,fontWeight:400,valign:'top',color:'#324358',lineHeight:1.3})
];
/** One template object may be referenced by any number of card sets. */
export function initial():StudioProject{
 const template:CardTemplate={id:uid(),name:'Standard game card',width:63,height:88,unit:'mm',dpi:300,guides:structuredClone(DEFAULT_GUIDES),background:'#ffffff',shadowOverlapMode:'add',elements:initialElements()};
 const set:CardSet={id:uid(),name:'Default set',frontTemplateId:template.id!};
 return {type:'cardstudio-project',version:2,projectName:'Untitled deck',fonts:[],symbols:[],template,templates:[template],cardSets:[set],selectedTemplateId:template.id,side:'front',sets:[],cards:[{id:uid(),setId:set.id,name:'Card 001',values:{},overrides:{},extraElements:[]}],mode:'template',cardIndex:0,selected:null,zoom:1.55};
}
/** Apply defaults without accidentally replacing a legacy project's own template.
 * Previous single-template files have no templates/cardSets/selectedTemplateId;
 * leaving these fields inherited from initial() would silently show a blank
 * default design and orphan the saved card values and image frames. */
export function loadedProject(value:Partial<StudioProject>):StudioProject{
 const defaults=initial();
 return {
  ...defaults,...value,
  templates:Array.isArray(value.templates)&&value.templates.length?value.templates:[value.template||defaults.template],
  cardSets:Array.isArray(value.cardSets)?value.cardSets:[],
  selectedTemplateId:value.selectedTemplateId
 };
}
/** Discard obsolete test-build stacking settings, without changing the saved
 * positions, anchors, depth order, membership or per-card data. */
function removeObsoleteFrameSettings(e:Partial<CardElement>):void{
 const legacy=e as unknown as Record<string,unknown>;
 for(const key of ['frameLayout','frameGap','frameAlignX','frameAlignY'])delete legacy[key];
}
/** Convert former test-only group records to ordinary frames. */
export function migrateLayoutGroups(template:CardTemplate):void{
 for(const e of template.elements)removeObsoleteFrameSettings(e);
 if(!Array.isArray(template.layoutGroups))return;
 for(const g of template.layoutGroups){
  if(!g||!Array.isArray(g.members))continue;
  const members=g.members.map(id=>template.elements.find(e=>e.id===id&&!e.parentId)).filter(Boolean) as CardElement[];
  if(!members.length)continue;
  const frame=makeElement('frame',{name:g.name||'Frame',x:0,y:0,w:px(template.width,template.unit,template.dpi),h:1,
   autoWidth:false,autoHeight:true,
   regionAlignY:g.align||'center',regionTopId:g.topId||'',regionBottomId:g.bottomId||'',regionTopMargin:g.topMargin,regionBottomMargin:g.bottomMargin});
  const first=Math.min(...members.map(e=>template.elements.indexOf(e)));
  for(const member of members)member.parentId=frame.id;
  template.elements.splice(first,0,frame);
 }
 delete template.layoutGroups;
}
/** Resolve legacy projects without mutating artwork, IDs of existing elements, or card data.
 * The template alias ALWAYS points to one of templates[] in memory. */
export function normalizeProject(value:StudioProject):StudioProject{
 value.symbols=normalizeSymbols(value.symbols);
 if(!Array.isArray(value.templates)||!value.templates.length)value.templates=[value.template];
 value.templates=value.templates.filter(t=>t&&Array.isArray(t.elements));
 if(!value.templates.length)value.templates=[value.template];
 const templateIds=new Set<string>();
 for(const template of value.templates){
  migrateLayoutGroups(template);
  if(!template.id||templateIds.has(template.id))template.id=uid();
  templateIds.add(template.id);
 }
 if(!Array.isArray(value.cardSets)||!value.cardSets.length){
  value.cardSets=[{id:uid(),name:'Default set',frontTemplateId:value.templates[0].id!}];
 }
 const setIds=new Set<string>();
 for(const set of value.cardSets){
  if(!set.id||setIds.has(set.id))set.id=uid();
  setIds.add(set.id);
  if(!templateIds.has(set.frontTemplateId))set.frontTemplateId=value.templates[0].id!;
  if(set.backTemplateId&&!templateIds.has(set.backTemplateId))delete set.backTemplateId;
 }
 for(const card of value.cards||[]){
  if(!card.setId||!setIds.has(card.setId))card.setId=value.cardSets[0].id;
  card.values??={};card.overrides??={};card.extraElements??=[];
  for(const e of [...card.extraElements,...(card.backExtraElements||[]),...Object.values(card.overrides)])removeObsoleteFrameSettings(e);
 }
 if(!templateIds.has(value.selectedTemplateId||''))value.selectedTemplateId=value.templates[0].id;
 if(value.side!=='back')value.side='front';
 const current=value.cards?.[value.cardIndex]||value.cards?.[0],set=value.cardSets.find(x=>x.id===current?.setId)||value.cardSets[0];
 if(!set.backTemplateId)value.showBothSides=false;
 if(value.mode==='cards'){
  const selectedId=value.side==='back'?set.backTemplateId:set.frontTemplateId;
  if(!selectedId)value.side='front';
  value.template=value.templates.find(x=>x.id===(value.side==='back'?set.backTemplateId:set.frontTemplateId))||value.templates[0];
 }else value.template=value.templates.find(x=>x.id===value.selectedTemplateId)||value.templates[0];
 return value;
}
export let S: StudioProject = initial();
export function replaceState(value: StudioProject) { S = normalizeProject(value); }
export function templateById(id?:string):CardTemplate|undefined {return S.templates?.find(t=>t.id===id);}
export function cardSetFor(card:StagedCard|undefined):CardSet|undefined{
 return S.cardSets?.find(set=>set.id===card?.setId)||S.cardSets?.[0];
}
export function assignedTemplate(ci:number,side:CardSide='front'):CardTemplate|undefined{
 const set=cardSetFor(S.cards[ci]);
 return templateById(side==='front'?set?.frontTemplateId:set?.backTemplateId);
}
export function syncEditorTemplate():void{
 normalizeProject(S);
 S.selected=null;
}
export function selectProjectTemplate(id:string):boolean{
 const target=templateById(id);if(!target)return false;
 S.selectedTemplateId=id;S.mode='template';S.template=target;S.selected=null;return true;
}
export type CardView='front'|'back'|'both';
export function cardView():CardView{
 return S.showBothSides&&assignedTemplate(S.cardIndex,'back')?'both':S.side||'front';
}
export function setCardSide(side:CardSide):boolean{
 if(side==='back'&&!assignedTemplate(S.cardIndex,'back'))return false;
 S.side=side;S.showBothSides=false;
 if(S.mode==='cards')syncEditorTemplate();
 return true;
}
export function setCardView(view:CardView):boolean{
 if(view==='both'){
  if(!assignedTemplate(S.cardIndex,'back'))return false;
  S.showBothSides=true;return true;
 }
 if(view==='front'||view==='back')return setCardSide(view);
 return false;
}
/** Clicking the other preview switches the editing side, not the view. */
export function activateOtherSide():boolean{
 if(S.mode!=='cards'||cardView()!=='both')return false;
 S.side=S.side==='back'?'front':'back';syncEditorTemplate();return true;
}
export const BOTH_SIDES_GAP=24;
export function cardViewSize(){
 const current=sizePx(),other=S.mode==='cards'&&cardView()==='both'?assignedTemplate(S.cardIndex,S.side==='back'?'front':'back'):undefined;
 return other?{w:current.w+px(other.width,other.unit,other.dpi),h:Math.max(current.h,px(other.height,other.unit,other.dpi)),gap:BOTH_SIDES_GAP}:{...current,gap:0};
}

export const card=()=>S.cards[S.cardIndex]||null;
export const cardExtras=(c:StagedCard|undefined,side:CardSide=S.side||'front')=>side==='back'?(c?.backExtraElements||[]):(c?.extraElements||[]);
export function ensureCardExtras(c:StagedCard,side:CardSide=S.side||'front'){if(side==='back')return c.backExtraElements??=[];return c.extraElements??=[];}
export const templateEl=(id: string | null)=>S.template.elements.find(e=>e.id===id)||(S.mode==='cards'?cardExtras(card()).find(e=>e.id===id):null);
export const layerEls=()=>[...S.template.elements,...(S.mode==='cards'?cardExtras(card()):[])];
export const isExported=(e: CardElement)=>e.includeInExport !== false;
export const isDataExported=(e: CardElement)=>e.includeInDataExport !== false;
export const isExtra=(id: string | null)=>cardExtras(card()).some(e=>e.id===id);
export const effective=(e: CardElement)=>S.mode==='cards'&&card()&&!isExtra(e.id)?{...e,...(card().overrides?.[e.id]||{})}:e;
export const actualValue=(e: CardElement)=>S.mode==='cards'&&card()&&Object.prototype.hasOwnProperty.call(card().values||{},e.id)?card().values[e.id]:(e.kind==='text'?e.text:'');
/** Resolve spreadsheet/card data for any card index, without changing the UI selection. */
export function cardTextValue(e: CardElement, cardIndex: number): string {
 const values=S.cards[cardIndex]?.values||{};
 return String(Object.prototype.hasOwnProperty.call(values,e.id)?values[e.id]:e.text??'');
}
/** Template editing keeps empty text selectable, but elements following its visibility
 * must still disappear when its default text is empty. This is independent of anchors. */
export function linkedTextVisibleInTemplate(raw:CardElement,template:CardTemplate=S.template):boolean{
 if((raw.kind!=='shape'&&raw.kind!=='image')||!raw.linkedTextId)return true;
 const source=template.elements.find(item=>item.id===raw.linkedTextId&&item.kind==='text');
 return !source||(!source.hidden&&(source.invisibleIfEmpty===false||flowTextFor(source,S.cardIndex,'template',template).text.trim()!==''));
}
/** Paint order: frame background, then its child subtree. The document remains flat
 * so existing spreadsheet IDs, cards, and independent element overrides survive. */
export function paintOrder(elements:CardElement[]):CardElement[]{
 const ids=new Set(elements.filter(e=>e.kind==='frame').map(e=>e.id)),seen=new Set<string>(),out:CardElement[]=[];
 const visit=(e:CardElement)=>{if(seen.has(e.id))return;seen.add(e.id);out.push(e);
  if(e.kind==='frame')for(const child of elements)if(child.parentId===e.id)visit(child);
 };
 for(const e of elements)if(!e.parentId||!ids.has(e.parentId))visit(e);
 for(const e of elements)visit(e); // malformed cycles cannot drop layers or recurse forever
 return out;
}
/** Every layer list is frontmost-first, including the children of a frame. */
export function layerSiblings(elements:CardElement[],parentId=''):CardElement[]{
 const ids=new Set(elements.filter(e=>e.kind==='frame').map(e=>e.id));
 const siblings=elements.filter(e=>(e.parentId&&ids.has(e.parentId)?e.parentId:'')===parentId);
 return siblings.reverse();
}
export function layerDisplayOrder(elements:CardElement[]):CardElement[]{
 const result:CardElement[]=[],seen=new Set<string>();
 const visit=(element:CardElement)=>{
  if(seen.has(element.id))return;seen.add(element.id);result.push(element);
  if(element.kind==='frame')for(const child of layerSiblings(elements,element.id))visit(child);
 };
 for(const root of layerSiblings(elements))visit(root);
 for(const element of elements)visit(element);
 return result;
}
export function parentFrame(raw:CardElement,template:CardTemplate=S.template):CardElement|undefined{
 return template.elements.find(e=>e.kind==='frame'&&e.id===raw.parentId&&e.id!==raw.id);
}
export function canParent(raw:CardElement,id:string,template:CardTemplate=S.template):boolean{
 if(!id)return true;
 const seen=new Set([raw.id]);let current=template.elements.find(e=>e.id===id&&e.kind==='frame');
 if(!current)return false;
 while(current){if(seen.has(current.id))return false;seen.add(current.id);current=parentFrame(current,template);}
 return true;
}
/** A frame can be a visible editor-only guide. Hidden ancestors, unlike export-only
 * settings, hide the subtree in every preview. */
export function frameAncestorsVisible(raw:CardElement,template:CardTemplate=S.template,ci=S.cardIndex,mode:'template'|'cards'=S.mode,forExport=true):boolean{
 const seen=new Set([raw.id]);let parent=parentFrame(raw,template);
 while(parent){
  if(seen.has(parent.id))return false;
  seen.add(parent.id);const e=mode==='cards'?{...parent,...(S.cards[ci]?.overrides?.[parent.id]||{})}:parent;
  if(e.hidden||(forExport&&(!isExported(parent)||!isExported(e))))return false;
  parent=parentFrame(parent,template);
 }
 return true;
}
/** Parent hiding and empty content are resolved separately to avoid parent/child
 * visibility recursion. An empty frame may be hidden, including nested frames. */
export function visibleOnCard(raw:CardElement,cardIndex:number,mode:'template'|'cards'='cards',template:CardTemplate=S.template,side:CardSide=S.side||'front',valueFor:(e:CardElement)=>string=e=>flowTextFor(e,cardIndex,mode,template,side).text):boolean{
 const all=[...template.elements,...(mode==='cards'?cardExtras(S.cards[cardIndex],side):[])];
 const eff=(r:CardElement)=>mode==='cards'?{...r,...(S.cards[cardIndex]?.overrides?.[r.id]||{})}:r;
 const basic=(r:CardElement,seen:Set<string>):boolean=>{
  if(seen.has(r.id))return false;
  const e=eff(r),next=new Set(seen);next.add(r.id);
  if(e.hidden||!isExported(r)||!isExported(e))return false;
  if(e.kind==='text')return (mode==='template'&&!r.parentId)||e.invisibleIfEmpty===false||
   valueFor(e).trim()!=='';
  if(e.kind==='frame'&&e.invisibleIfEmpty!==false)
   return all.some(child=>child.parentId===r.id&&basic(child,next));
  if((e.kind==='shape'||e.kind==='image')&&e.linkedTextId){
   const source=all.find(item=>item.id===e.linkedTextId&&item.kind==='text');
   if(source){const t=eff(source);return frameAncestorsVisible(source,template,cardIndex,mode)&&!t.hidden&&(mode==='template'||(isExported(source)&&isExported(t)))&&(t.invisibleIfEmpty===false||
    valueFor(t).trim()!=='');}
  }
  return true;
 };
 if(!basic(raw,new Set()))return false;
 return frameAncestorsVisible(raw,template,cardIndex,mode);
}
export const uniqName=(name: string,exclude?: string)=>{let base=String(name||'Element').trim()||'Element',str=base,n=2;while(layerEls().some(x=>x.id!==exclude&&x.name.toLowerCase()===str.toLowerCase()))str=base+' '+n++;return str};
