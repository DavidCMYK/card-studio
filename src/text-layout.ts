/** Text measurement and auto-fit geometry shared by preview, inspector and PNG export. */
import type { CardElement } from './types';
import {S} from './model';
import {inlineTextLayout} from './symbol-layout';
export interface TextLayout {
 x:number;y:number;w:number;h:number;
 left:number;right:number;top:number;bottom:number;
 innerW:number;innerH:number;fontPx:number;linePx:number;lines:string[];textHeight:number;inlineLines?:ReturnType<typeof inlineTextLayout>['natural'];
}
const margin=(n:number|undefined)=>Math.max(0,Number(n)||0);
function fontCSS(e:CardElement,size:number){
 const name=String(e.font||'Georgia').replace(/["\\]/g,'');
 return `${e.italic?'italic ':''}${e.fontWeight||400} ${size}px "${name}"`;
}
const canvasCache=new WeakMap<object,CanvasRenderingContext2D>();
function measureContext():CanvasRenderingContext2D|null{
 if(typeof document==='undefined')return null;
 let ctx=canvasCache.get(document);
 if(!ctx){ctx=document.createElement('canvas')?.getContext?.('2d')||null;if(ctx)canvasCache.set(document,ctx);}
 return ctx||null;
}
function widthOf(text:string,ctx:CanvasRenderingContext2D|null,size:number,spacing:number){
 const base=ctx?.measureText?.(text)?.width??[...text].length*size*.53;
 const extra=ctx&&'letterSpacing' in ctx?0:Math.max(0,[...text].length-1)*spacing;
 return Math.max(0,base+extra);
}
function lineWrap(value:string,maxWidth:number,width:(text:string)=>number):string[]{
 const result:string[]=[];
 for(const para of String(value??'').replace(/\r\n?/g,'\n').split('\n')){
  if(!para){result.push('');continue;}
  let line='';
  for(const word of para.split(/\s+/)){
   if(width(word)>maxWidth){
    if(line){result.push(line);line='';}
    let part='';
    for(const ch of [...word]){if(part&&width(part+ch)>maxWidth){result.push(part);part=ch;}else part+=ch;}
    line=part;
   }else if(line&&width(line+' '+word)>maxWidth){result.push(line);line=word;}
   else line+=(line?' ':'')+word;
  }
  result.push(line);
 }
 return result;
}
/** Stored x/y/w/h define the anchor rectangle; computed geometry is per-card and temporary. */
export function layoutTextBox(e:CardElement,value:string):TextLayout{
 const fontPx=Math.max(1,Number(e.fontSize)||16)*96/72;
 const linePx=fontPx*(Number.isFinite(Number(e.lineHeight))&&Number(e.lineHeight)>0?Number(e.lineHeight):1.2);
 const left=margin(e.gutterLeft),right=margin(e.gutterRight),top=margin(e.gutterTop),bottom=margin(e.gutterBottom);
 const ctx=measureContext(),spacing=Number(e.letterSpacing)||0;
 if(ctx){ctx.font=fontCSS(e,fontPx);if('letterSpacing' in ctx)ctx.letterSpacing=spacing+'px';}
 const measure=(t:string)=>widthOf(t,ctx,fontPx,spacing);
 const str=String(value??'').replace(/\r\n?/g,'\n');
 const empty=str.trim()==='';
 const autoW=e.autoWidth===true,autoH=e.autoHeight===true;
 const naturalLines=empty?[]:str.split('\n');
 const inline=empty?null:inlineTextLayout(str,S.symbols||[],fontPx,linePx,spacing,ctx,measure);
 const maxLine=Math.max(0,...(inline?inline.natural.map(l=>l.width):naturalLines.map(measure)));
 const w=autoW?(empty?0:Math.max(1,Math.ceil(maxLine+left+right+2))):Math.max(1,e.w);
 const innerW=w===0?0:Math.max(1,w-left-right);
 const inlineLines=inline?(autoW?inline.natural:inline.wrap(innerW)):undefined;
 const lines=inlineLines?inlineLines.map(l=>l.raw):empty?[]:autoW?naturalLines:lineWrap(str,innerW,measure);
 const textHeight=inlineLines?inlineLines.reduce((sum,l)=>sum+l.height,0):lines.length*linePx;
 const h=autoH?(empty?0:Math.max(1,Math.ceil(textHeight+top+bottom))):Math.max(1,e.h);
 const x=e.x+(autoW?(e.align==='right'?e.w-w:e.align==='center'?(e.w-w)/2:0):0);
 const y=e.y+(autoH?(e.valign==='bottom'?e.h-h:e.valign==='middle'?(e.h-h)/2:0):0);
 return {x,y,w,h,left,right,top,bottom,innerW,innerH:h===0?0:Math.max(1,h-top-bottom),fontPx,linePx,lines,textHeight,...(inlineLines?{inlineLines}:{})};
}


export interface FlowTextPart {text:string;overflow:string;}
/** Resolve the original source boundary of complete wrapped lines, including
 * paragraph breaks and whitespace inside atomic inline symbol shortcodes.
 * Never join already wrapped lines with newlines: downstream boxes rewrap. */
export function splitTextForBox(e:CardElement,value:string):FlowTextPart{
 const source=String(value??'').replace(/\r\n?/g,'\n');
 if(!source.trim())return {text:source,overflow:''};
 if(e.w<=0||e.h<=0)return {text:'',overflow:source};
 const layout=layoutTextBox({...e,autoWidth:false,autoHeight:false},source);
 const capacity=Math.max(0,e.h-layout.top-layout.bottom);
 if(layout.innerW<=0||e.w<=layout.left+layout.right)return {text:'',overflow:source};
 let count=0,height=0;
 for(let i=0;i<layout.lines.length;i++){
  const h=layout.inlineLines?.[i]?.height??layout.linePx;
  if(height+h>capacity+1e-7)break;
  height+=h;count++;
 }
 if(!count)return {text:'',overflow:source};
 if(count===layout.lines.length)return {text:source,overflow:''};
 const horizontal=(c:string|undefined)=>!!c&&c!=='\n'&&/\s/.test(c);
 const cuts:{end:number;next:number}[]=[];
 let cursor=0;
 for(let i=0;i<count;i++){
  for(const char of layout.lines[i]){
   if(horizontal(char)){while(horizontal(source[cursor]))cursor++;continue;}
   while(horizontal(source[cursor]))cursor++;
   // Fail closed on any unexpected mismatch rather than lose source text.
   if(!source.startsWith(char,cursor))return {text:'',overflow:source};
   cursor+=char.length;
  }
  const end=cursor;
  while(horizontal(source[cursor]))cursor++;
  if(source[cursor]==='\n')cursor++;
  cuts.push({end,next:cursor});
 }
 // Removing later symbols can change the font metrics used for ordinary
 // lines. Verify that the actual substring still fits the destination.
 for(let i=cuts.length-1;i>=0;i--){
  const {end,next}=cuts[i];
  if(next===0)continue;
  const text=source.slice(0,end);
  if(layoutTextBox({...e,autoWidth:false,autoHeight:false},text).textHeight<=capacity+1e-7)
   return {text,overflow:source.slice(next)};
 }
 return {text:'',overflow:source};
}
