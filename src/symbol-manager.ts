/** Project symbol library, portable individual/library files, and global edits. */
import {S,escapeHTML,safeFile} from './model';
import {jsonDownload,toast} from './dom';
import {repaint} from './interface';
import {normalizeSymbols,validSymbolCode,mergeSymbols,chooseSymbolConflict,rewriteSymbolCodes} from './symbol-data';
import type {InlineSymbol,CardElement} from './types';

const library=()=>S.symbols??=[];
const exportSymbols=(symbols:InlineSymbol[],name:string)=>jsonDownload({type:'cardstudio-symbol-library',version:1,symbols},safeFile(name)+'.symbols.json');
function dimensions(data:string):Promise<{width:number;height:number}>{
 return new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>image.naturalWidth>0&&image.naturalHeight>0?resolve({width:image.naturalWidth,height:image.naturalHeight}):reject(Error('Image has no dimensions'));
  image.onerror=()=>reject(Error('Could not decode symbol artwork'));
  image.src=data;
 });
}
async function readArtwork(file:File){
 const ext=file.name.toLowerCase().split('.').pop(),mime=ext==='svg'||file.type==='image/svg+xml'?'image/svg+xml':ext==='png'||file.type==='image/png'?'image/png':'';
 if(!mime)throw Error('Choose a transparent PNG or SVG file.');
 const data=await new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result).replace(/^data:[^,]*;base64,/,'data:'+mime+';base64,'));
  reader.onerror=()=>reject(Error('Could not read '+file.name));reader.readAsDataURL(file);
 });
 const size=await dimensions(data);
 // An SVG without explicit intrinsic dimensions may otherwise report the
 // browser's default 300x150 box rather than the artwork's viewBox ratio.
 if(mime==='image/svg+xml'){
  const doc=new DOMParser().parseFromString(await file.text(),'image/svg+xml'),svg=doc.documentElement;
  const vb=(svg.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
  if(svg.localName!=='svg')throw Error('Invalid SVG document');
  if((!svg.hasAttribute('width')||!svg.hasAttribute('height'))&&vb.length===4&&vb.every(Number.isFinite)&&vb[2]>0&&vb[3]>0){size.width=vb[2];size.height=vb[3];}
 }
 return {data,...size};
}
export function renameSymbolReferences(oldCode:string,newCode:string){
 if(oldCode===newCode)return;
 const map=new Map([[oldCode,newCode]]),textIds=new Set<string>();
 const edit=(e:CardElement)=>{
  if(e.kind==='text'){textIds.add(e.id);e.text=rewriteSymbolCodes(e.text,map);}
 };
 for(const template of S.templates||[S.template])for(const e of template.elements)edit(e);
 for(const card of S.cards){
  for(const e of [...(card.extraElements||[]),...(card.backExtraElements||[])])edit(e);
 }
 for(const card of S.cards)for(const id of textIds){
  if(typeof card.values?.[id]==='string')card.values[id]=rewriteSymbolCodes(card.values[id],map);
  if(typeof card.overrides?.[id]?.text==='string')card.overrides[id].text=rewriteSymbolCodes(card.overrides[id].text,map);
 }
}
export function parseLibraryDocument(obj:any):InlineSymbol[]{
 if(obj?.type!=='cardstudio-symbol-library'||!Array.isArray(obj.symbols)||obj.version!==1)throw Error('Not a Card Studio symbol library');
 const symbols=normalizeSymbols(obj.symbols);
 if(symbols.length!==obj.symbols.length)throw Error('Library contains invalid or duplicate symbols');
 return symbols;
}
export function openSymbolManager(){
 const root=document.querySelector<HTMLElement>('#dialogHolder');if(!root)return;
 const project=S;
 root.innerHTML='<div class="image-manager-backdrop"><section class="image-manager symbol-manager" role="dialog" aria-modal="true" aria-label="Inline symbols">'+
 '<header class="image-manager-header"><div><h2>Inline symbols</h2><span>'+library().length+' symbols · shared across all templates and cards</span></div><button class="secondary" data-symbol-action="close">Close</button></header>'+
 '<div class="image-manager-tools symbol-tools"><button class="secondary" data-symbol-action="add">＋ Add PNG/SVG</button><button class="secondary" data-symbol-action="import">Import library…</button><button class="secondary" data-symbol-action="export-all">Save library…</button></div>'+
 '<div class="symbol-help">Type <code>[C]</code> in any text field. Optional overrides: <code>[C;0,0,255]</code>, <code>[C;24pt]</code>, <code>[C;150%;#0000FF]</code>. Separate parameters with semicolons; commas are only for RGB values. Size defaults to the capital height of the text; a positive baseline offset raises the symbol.</div>'+
 '<input type="file" data-symbol-artwork accept=".png,.svg,image/png,image/svg+xml" hidden><input type="file" data-symbol-library accept=".json,application/json" hidden>'+
 '<div class="image-manager-list">'+(library().length?library().map(s=>
 '<div class="symbol-row" data-symbol-row="'+escapeHTML(s.code)+'"><div class="symbol-art" title="'+escapeHTML(s.name)+'"><div style="mask-image:url('+escapeHTML(s.data)+');-webkit-mask-image:url('+escapeHTML(s.data)+')"></div></div>'+
 '<div class="symbol-fields"><label>Shortcode<input data-symbol-code value="'+escapeHTML(s.code)+'" maxlength="48" spellcheck="false"></label><label>Name<input data-symbol-name value="'+escapeHTML(s.name)+'"></label>'+
 '<label>Default size (%)<input type="number" data-symbol-scale min="1" max="10000" step="1" value="'+s.scale*100+'"></label><label>Baseline offset (% of font size)<input type="number" data-symbol-offset min="-1000" max="1000" step="1" value="'+s.offset*100+'"></label></div>'+
 '<div class="image-manager-actions symbol-actions"><button class="secondary" data-symbol-action="apply">Apply</button><button class="secondary" data-symbol-action="replace">Replace artwork</button><button class="secondary" data-symbol-action="export-one">Save symbol…</button><button class="secondary danger" data-symbol-action="remove">Remove</button></div></div>').join(''):
 '<div class="image-manager-empty">No symbols yet. Add a transparent PNG or SVG to create your first shortcode.</div>')+'</div></section></div>';
 const panel=root.querySelector<HTMLElement>('.symbol-manager')!;
 const artwork=panel.querySelector<HTMLInputElement>('[data-symbol-artwork]')!,importInput=panel.querySelector<HTMLInputElement>('[data-symbol-library]')!;
 const stillHere=()=>S===project&&panel.isConnected;
 const refresh=(message:string)=>{repaint();openSymbolManager();toast(message);};
 panel.addEventListener('click',event=>{
  const button=(event.target as HTMLElement).closest<HTMLElement>('[data-symbol-action]');if(!button)return;
  event.stopPropagation();
  const action=button.dataset.symbolAction,row=button.closest<HTMLElement>('[data-symbol-row]'),code=row?.dataset.symbolRow;
  const symbol=library().find(s=>s.code===code);
  try{
   if(action==='close'){root.innerHTML='';return;}
   if(action==='add'||action==='replace'){artwork.dataset.replaceCode=action==='replace'?code||'':'';artwork.click();return;}
   if(action==='import'){importInput.click();return;}
   if(action==='export-all'){exportSymbols(library(),S.projectName);return;}
   if(!symbol||!row)return;
   if(action==='export-one'){exportSymbols([symbol],symbol.code);return;}
   if(action==='remove'){
    if(confirm('Remove ['+symbol.code+']? Existing references will show as literal text until this symbol is restored.')){
     S.symbols=library().filter(s=>s!==symbol);refresh('Symbol removed');
    }
    return;
   }
   if(action==='apply'){
    const input=(key:string)=>row.querySelector<HTMLInputElement>('[data-symbol-'+key+']')!.value.trim();
    const nextCode=input('code'),scale=Number(input('scale'))/100,offset=Number(input('offset'))/100;
    if(!validSymbolCode(nextCode))throw Error('Use 1–48 letters, numbers, underscores or hyphens for the shortcode.');
    if(nextCode!==symbol.code&&library().some(s=>s.code===nextCode))throw Error('That shortcode is already used.');
    if(!input('scale')||!Number.isFinite(scale)||scale<=0||scale>100||!input('offset')||!Number.isFinite(offset)||Math.abs(offset)>10)throw Error('Enter a valid positive size and baseline offset.');
    renameSymbolReferences(symbol.code,nextCode);
    Object.assign(symbol,{code:nextCode,name:input('name')||nextCode,scale,offset});
    refresh('Symbol updated');
   }
  }catch(error){alert((error as Error).message);}
 });
 artwork.addEventListener('change',async()=>{
  const file=artwork.files?.[0],replaceCode=artwork.dataset.replaceCode;artwork.value='';if(!file)return;
  try{
   const asset=await readArtwork(file);if(!stillHere())return;
   if(replaceCode){
    const symbol=library().find(s=>s.code===replaceCode);if(!symbol)return;
    Object.assign(symbol,asset);refresh('Symbol artwork replaced');return;
   }
   const name=file.name.replace(/\.[^.]+$/,''),suggested=name.replace(/[^A-Za-z0-9_-]/g,'_').slice(0,48)||'symbol';
   const answer=prompt('Shortcode for '+name+' (without brackets):',suggested);
   if(answer===null)return;
   const code=answer.trim();
   if(!validSymbolCode(code)||library().some(s=>s.code===code))throw Error('Enter a unique code using 1–48 letters, numbers, underscores or hyphens.');
   library().push({code,name,...asset,scale:1,offset:0});refresh('Symbol added: ['+code+']');
  }catch(error){alert((error as Error).message);}
 });
 importInput.addEventListener('change',async()=>{
  const file=importInput.files?.[0];importInput.value='';if(!file)return;
  try{
   const incoming=parseLibraryDocument(JSON.parse(await file.text()));
   await Promise.all(incoming.map(s=>dimensions(s.data)));if(!stillHere())return;
   const merged=mergeSymbols(library(),incoming,chooseSymbolConflict);
   S.symbols=merged.symbols;refresh('Symbol library imported');
  }catch(error){if((error as Error).message!=='Symbol import cancelled')alert((error as Error).message);}
 });
 panel.querySelector<HTMLElement>('[data-symbol-action="close"]')?.focus();
}
