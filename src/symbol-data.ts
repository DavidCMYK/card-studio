/** Portable project symbol definitions and shortcode grammar. */
import type {InlineSymbol,CardTemplate} from './types';
export const validSymbolCode=code=>/^[A-Za-z0-9_-]{1,48}$/.test(code);
export function normalizeSymbols(value){
 const result=[],seen=new Set();
 if(!Array.isArray(value))return result;
 for(const v of value){
  if(!v||typeof v.code!=='string'||!validSymbolCode(v.code)||seen.has(v.code))continue;
  if(typeof v.data!=='string'||!/^data:image\/(?:png|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(v.data))continue;
  const width=Number(v.width),height=Number(v.height),scale=Number(v.scale??1),offset=Number(v.offset??0);
  if(!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0||!Number.isFinite(scale)||scale<=0||scale>100||!Number.isFinite(offset)||Math.abs(offset)>10)continue;
  result.push({code:v.code,name:typeof v.name==='string'?v.name:v.code,data:v.data,width,height,scale,offset});
  seen.add(v.code);
 }
 return result;
}
export function parseSymbolCall(raw){
 const m=/^\[([^\[\]\r\n]*)\]$/.exec(raw);
 if(!m)return null;
 const [code,...parameters]=m[1].split(';').map(part=>part.trim());
 if(!validSymbolCode(code)||parameters.length>2)return null;
 let size:number|undefined,unit:string|undefined,color:string|undefined;
 for(const part of parameters){
  const sized=/^(\d+(?:\.\d+)?)\s*(pt|%)$/.exec(part);
  if(sized){
   if(size!==undefined)return null;
   size=Number(sized[1]);unit=sized[2];
   if(!Number.isFinite(size)||size<=0||size>(unit==='pt'?1000:10000))return null;
   continue;
  }
  if(color!==undefined)return null;
  if(/^#(?:[0-9a-f]{6}|[0-9a-f]{3})$/i.test(part)){color=part;continue;}
  if(!/^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(part))return null;
  const rgb=part.split(',').map(Number);
  if(rgb.some(x=>x<0||x>255))return null;
  color='#'+rgb.map(x=>x.toString(16).padStart(2,'0')).join('');
 }
 return {raw,code,size,unit,color};
}
export function symbolTokens(value,library=[]){
 const str=String(value??''),result=[];
 if(!library.length)return str?[{kind:'text',text:str}]:[];
 const byCode=new Map(library.map(s=>[s.code,s]));
 let cursor=0;
 for(const match of str.matchAll(/\[[^\[\]\r\n]*\]/g)){
  const call=parseSymbolCall(match[0]),symbol=call&&byCode.get(call.code);
  if(!call||!symbol)continue;
  const start=match.index;
  if(start>cursor)result.push({kind:'text',text:str.slice(cursor,start)});
  result.push({kind:'symbol',call,symbol});cursor=start+match[0].length;
 }
 if(cursor<str.length)result.push({kind:'text',text:str.slice(cursor)});
 return result;
}
export function hasSymbols(value,library=[]){return symbolTokens(value,library).some(t=>t.kind==='symbol');}
export function rewriteSymbolCodes(value,remap){
 if(!remap.size)return value;
 return String(value??'').replace(/\[[^\[\]\r\n]*\]/g,raw=>{
  const call=parseSymbolCall(raw),next=call&&remap.get(call.code);
  return next?raw.replace(/^(\[\s*)[A-Za-z0-9_-]+/,(_,prefix)=>prefix+next):raw;
 });
}
export function templateSymbols(template,library){
 const used=new Set();
 for(const e of template.elements)if(e.kind==='text')for(const token of symbolTokens(e.text,library))if(token.kind==='symbol')used.add(token.symbol.code);
 return library.filter(s=>used.has(s.code));
}
export function mergeSymbols(existing,incoming,choose){
 const symbols=existing.slice(),remap=new Map(),reserved=new Set([...existing,...incoming].map(s=>s.code));
 for(const next of incoming){
  const i=symbols.findIndex(s=>s.code===next.code);
  if(i<0){symbols.push({...next});continue;}
  const old=symbols[i];
  if(old.data===next.data&&old.width===next.width&&old.height===next.height&&old.scale===next.scale&&old.offset===next.offset)continue;
  const choice=choose(old,next,reserved);
  if(choice.action==='skip')continue;
  if(choice.action==='overwrite'){symbols[i]={...next};continue;}
  const code=choice.code||'';
  if(!validSymbolCode(code)||reserved.has(code))throw Error('Symbol code is already used or invalid: '+code);
  reserved.add(code);symbols.push({...next,code});remap.set(next.code,code);
 }
 return {symbols,remap};
}
export function symbolSize(token,capHeight,fontPx){
 const call=token.call,s=token.symbol;
 const height=call.unit==='pt'?call.size*96/72:capHeight*s.scale*(call.unit==='%'?call.size/100:1);
 return {height,width:height*s.width/s.height,offset:s.offset*fontPx};
}
export function chooseSymbolConflict(old,next,reserved){
 for(;;){
  const answer=prompt('Symbol ['+next.code+'] already exists. Type overwrite, rename or skip. Cancel aborts the import.','rename');
  if(answer===null)throw Error('Symbol import cancelled');
  const action=answer.trim().toLowerCase();
  if(action==='overwrite'||action==='skip')return {action};
  if(action==='rename'){
   let n=2,code=next.code.slice(0,40)+'_'+n;while(reserved.has(code))code=next.code.slice(0,40)+'_'+(++n);
   const entered=prompt('New shortcode (without brackets):',code);
   if(entered===null)throw Error('Symbol import cancelled');
   if(validSymbolCode(entered.trim())&&!reserved.has(entered.trim()))return {action,code:entered.trim()};
   alert('Enter a unique code using letters, numbers, underscores or hyphens.');
  }
 }
}
