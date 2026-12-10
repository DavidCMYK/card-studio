import { S, loadedProject, replaceState, safeFile,selectProjectTemplate,templateById,normalizeProject,uid } from './model';
import {cloneTemplate,uniqueTemplateName} from './project-collections';
import { $, jsonDownload, download, toast } from './dom';
import { imageCache } from './image-sets';
import { repaint } from './interface';
import {activateProjectFonts,unbundledFontFamilies} from './project-fonts';
import {resetHistory,historyRevision,checkpoint} from './history';
import {recordProjectSaved,recordProjectReplaced} from './recovery';
import {normalizeSymbols,mergeSymbols,chooseSymbolConflict,templateSymbols,rewriteSymbolCodes} from './symbol-data';

// File handles are deliberately kept out of saved project JSON. They are only
// valid for the browser session and must be granted by the user via a picker.
type SavedFileHandle = {name: string; createWritable: () => Promise<{write: (data: string) => Promise<void>; close: () => Promise<void>; abort?: () => Promise<void>}>; getFile?: () => Promise<File>};
let projectFileHandle: SavedFileHandle | null = null;
const templateFileHandles = new Map<string,SavedFileHandle>();
export function resetFileHandles() { projectFileHandle = null; templateFileHandles.clear(); }

const projectName = () => safeFile(S.projectName) + '.cardstudio.json';
const templateName = () => safeFile(S.template.name) + '.template.json';
const projectContents = () => ({...S, template:(S.templates||[S.template])[0],templates:S.templates||[S.template],cardSets:S.cardSets,type:'cardstudio-project',version:2});
const templateContents = (template=S.template) => ({
 type:'cardstudio-template',version:2,template,fonts:S.fonts||[],symbols:templateSymbols(template,S.symbols||[]),
 // Include the artwork sets referenced by this template so it can be
 // imported into a different project without orphaning its image frames.
 sets:S.sets.filter(set=>template.elements.some(e=>e.kind==='image'&&(e.autoSet===set.id||e.autoSet===set.name)))
});
const filePicker = (type: 'project'|'template', name: string) => ({
 suggestedName: name,
 types:[{description: type==='project'?'Card Studio project':'Card Studio template',accept:{'application/json':['.json']}}]
});
function isCancel(error: any) { return error?.name === 'AbortError'; }

async function saveDocument(type: 'project'|'template', saveAs = false): Promise<boolean> {
 const isProject=type==='project';
 const handle=isProject?projectFileHandle:templateFileHandles.get(S.template.id||'')||null;
 const name=isProject?projectName():templateName();
 const data=isProject?projectContents():templateContents();
 const revisionWhenSaving=historyRevision();
 const picker=(window as any).showSaveFilePicker;
 if (typeof picker!=='function' && (!handle || saveAs)) {
  // Downloads cannot replace an existing local file. Do not claim otherwise.
  jsonDownload(data,name);
  toast('Downloaded a copy. To overwrite files directly, use Chrome or Edge with file access enabled.');
  return false;
 }
 try {
  // Call the picker synchronously at the start of this user-triggered action.
  const destination = !saveAs && handle ? handle : await picker.call(window,filePicker(type,name));
  const writable=await destination.createWritable();
  try { await writable.write(JSON.stringify(data,null,2)); await writable.close(); }
  catch(err) { try { await writable.abort?.(); } catch {} throw err; }
  if(isProject)projectFileHandle=destination;else templateFileHandles.set(S.template.id!,destination);
  if(isProject)await recordProjectSaved(revisionWhenSaving);
  toast(`${isProject?'Project':'Template'} saved to ${destination.name}`);
  return true;
 } catch(error) {
  if (!isCancel(error)) alert('Could not save '+type+': '+(error as Error).message);
  return false;
 }
}
/** Save every template separately. Known file handles always retain their own
 * destinations; new templates use a chosen folder or a portable ZIP fallback. */
async function writeTemplateFile(handle:SavedFileHandle,data:unknown):Promise<void>{
 const writable=await handle.createWritable();
 try{await writable.write(JSON.stringify(data,null,2));await writable.close();}
 catch(error){try{await writable.abort?.();}catch{}throw error;}
}
export async function saveAllTemplates():Promise<void>{
 const templates=S.templates||[S.template],contents=templates.map(t=>({t,data:templateContents(t)}));
 const filenames=new Set<string>();
 const entries=contents.map(({t,data})=>{
  const stem=safeFile(t.name);let name=stem+'.template.json',index=2;
  while(filenames.has(name.toLowerCase()))name=stem+'_'+(index++)+'.template.json';
  filenames.add(name.toLowerCase());return {template:t,name,data};
 });
 const known=entries.filter(entry=>templateFileHandles.has(entry.template.id!));
 const missing=entries.filter(entry=>!templateFileHandles.has(entry.template.id!));
 const directoryPicker=(window as any).showDirectoryPicker;
 // Ask for a destination for new templates before touching existing files.
 if(missing.length&&typeof directoryPicker==='function'){
  try{
   const directory=await directoryPicker.call(window,{mode:'readwrite'});
   const newHandles=new Map<string,SavedFileHandle>();
   for(const entry of missing)
    newHandles.set(entry.template.id!,await directory.getFileHandle(entry.name,{create:true}));
   for(const entry of entries)
    await writeTemplateFile(templateFileHandles.get(entry.template.id!)||newHandles.get(entry.template.id!)!,entry.data);
   for(const [id,handle] of newHandles)templateFileHandles.set(id,handle);
   toast('Saved '+entries.length+' templates to their individual files');
  }catch(error){if(!isCancel(error))alert('Could not save templates: '+(error as Error).message);}
  return;
 }
 try{
  for(const entry of known)
   await writeTemplateFile(templateFileHandles.get(entry.template.id!)!,entry.data);
  if(!missing.length){
   toast('Saved '+entries.length+' templates to their existing files');
   return;
  }
  // Non-Chromium browsers cannot choose a folder. Keep a full ZIP backup,
  // even if some known template files were also overwritten directly.
  const zip=new JSZip();
  for(const entry of entries)zip.file(entry.name,JSON.stringify(entry.data,null,2));
  const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:4}});
  download(blob,safeFile(S.projectName)+'_templates.zip');
  toast(known.length?'Saved '+known.length+' existing template files and downloaded all '+entries.length+' templates in ZIP':
   'Downloaded '+entries.length+' separate template files in ZIP');
 }catch(error){alert('Could not save all templates: '+(error as Error).message);}
}
export const saveProject=()=>saveDocument('project');
export const saveProjectAs=()=>saveDocument('project',true);
export const saveTemplate=()=>saveDocument('template');
export const saveTemplateAs=()=>saveDocument('template',true);

export async function openFromDisk(type: 'project'|'template') {
 const picker=(window as any).showOpenFilePicker;
 if(typeof picker!=='function') {
  $(type==='project'?'#openProjectFile':'#openTemplateFile').click();
  return;
 }
 try {
  const [handle]=await picker.call(window,{multiple:false,types:filePicker(type,'').types});
  if(!handle)return;
  await openJSON(await handle.getFile(),type==='template',handle);
 } catch(error) {
  if(!isCancel(error))alert('Could not open '+type+': '+(error as Error).message);
 }
}

// Version 1 treated pixel-sized templates as CSS-pixel layouts and bypassed
// DPI when exporting. Scale stored geometry to preserve legacy appearance.
export function migrateProjectUnits(obj: any) {
 if(Number(obj.version??1)>=2 || obj.template?.unit!=='px')return obj;
 const dpi=Number(obj.template.dpi)||300, scale=96/dpi;
 const fields=['x','y','w','h','fontSize','borderWidth','radius','letterSpacing','imgOffsetX','imgOffsetY'];
 const scaleFields=(e: any)=>{
  if(!e)return;
  for(const name of fields)if(typeof e[name]==='number')e[name]*=scale;
  if(e.imageFit==='free'&&typeof e.imgScale==='number')e.imgScale*=scale;
 };
 for(const e of obj.template.elements)scaleFields(e);
 for(const c of obj.cards||[]){
  for(const e of c.extraElements||[])scaleFields(e);
  for(const override of Object.values(c.overrides||{}))scaleFields(override);
 }
 obj.version=2;
 return obj;
}

// Old card-only opacity overrides must take precedence over newer defaults.
export function migrateComponentOpacities(obj: any) {
 for(const c of obj.cards||[])for(const override of Object.values(c.overrides||{}) as any[]){
  if(typeof override.opacity==='number')for(const part of ['fillOpacity','borderOpacity','textOpacity']){
   if(override[part]===undefined)override[part]=override.opacity;
  }
 }
 return obj;
}

export async function openJSON(file: {text: () => Promise<string>}, onlyTemplate=false, handle: SavedFileHandle | null=null) {
 try {
  const obj=migrateComponentOpacities(migrateProjectUnits(JSON.parse(await file.text())));
  if(!obj.template?.elements||!Array.isArray(obj.template.elements))throw Error('Not a Card Studio project or template');
  if(onlyTemplate && obj.type==='cardstudio-project')throw Error('This is a project file, not a template. Use Open project instead.');
  if(onlyTemplate||obj.type==='cardstudio-template'){
   // Importing a template adds a new independent template without replacing
   // any existing template or clearing cards/data. Remap element IDs so a
   // separately loaded template cannot accidentally share field IDs.
   const incomingSymbols=normalizeSymbols(obj.symbols);
   if(obj.symbols!==undefined&&(!Array.isArray(obj.symbols)||incomingSymbols.length!==obj.symbols.length))throw Error('Template contains invalid symbol definitions');
   const mergedSymbols=mergeSymbols(S.symbols||[],incomingSymbols,chooseSymbolConflict);
   normalizeProject(S);
   const added=cloneTemplate(obj.template,uniqueTemplateName(obj.template.name||'Imported template'));
   for(const element of added.elements)if(element.kind==='text')element.text=rewriteSymbolCodes(element.text,mergedSymbols.remap);
   S.symbols=mergedSymbols.symbols;
   // Keep imported image assets independent from existing image sets.
   const importedSets=Array.isArray(obj.sets)?obj.sets:[];
   const remap=new Map<string,string>();
   for(const assetSet of importedSets){
    if(!Array.isArray(assetSet.images))continue;
    const newSet={...structuredClone(assetSet),id:uid()};
    S.sets.push(newSet);
    if(assetSet.id)remap.set(String(assetSet.id),newSet.id);
    if(assetSet.name)remap.set(String(assetSet.name),newSet.id);
   }
   for(const element of added.elements){
    if(element.kind==='image'&&element.autoSet&&remap.has(element.autoSet))
     element.autoSet=remap.get(element.autoSet)!;
   }
   S.templates!.push(added);
   imageCache.clear();
   const incoming=Array.isArray(obj.fonts)?obj.fonts:[];
   S.fonts??=[];
   for(const font of incoming){
    if(!S.fonts.some(f=>f.family===font.family&&f.weight===font.weight&&f.style===font.style))
     S.fonts.push(font);
   }
   selectProjectTemplate(added.id!);
   if(handle)templateFileHandles.set(added.id!,handle);
   toast('Template added: '+added.name);
  }else{
   if(!Array.isArray(obj.cards)||!Array.isArray(obj.sets))throw Error('Project does not contain cards and image sets');
   replaceState(loadedProject({...obj,fonts:Array.isArray(obj.fonts)?obj.fonts:[],mode:'template',selected:null,cardIndex:0}));
   imageCache.clear();projectFileHandle=handle;templateFileHandles.clear();
   toast('Project loaded');
  }
  // Adding a template is an ordinary undoable edit, not a new project.
  // Only opening a whole project resets history and the recovery document.
  if(onlyTemplate||obj.type==='cardstudio-template')checkpoint();
  else{resetHistory();recordProjectReplaced();}
  await activateProjectFonts();
  repaint();
  // Even familiar system fonts (Georgia, Arial, etc.) are not guaranteed to
  // render identically on Android, iOS and desktop. Only packaged fonts travel.
  const missing=unbundledFontFamilies();
  if(missing.length)toast('Project uses fonts not included in the file: '+missing.slice(0,3).join(', ')+(missing.length>3?'…':''));
  return true;
 }catch(err){alert('Could not open file: '+(err as Error).message);return false;}
}
