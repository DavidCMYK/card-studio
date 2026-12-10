/** Atomic inline-symbol layout. Plain-text boxes retain their original layout path. */
import {symbolTokens,symbolSize} from './symbol-data';
export function inlineTextLayout(value,library,fontPx,linePx,spacing,ctx,measure){
 if(!library.length)return null;
 const paragraphs=value.split('\n').map(p=>symbolTokens(p,library));
 if(!paragraphs.some(p=>p.some(t=>t.kind==='symbol')))return null;
 if(ctx)ctx.textBaseline='alphabetic';
 const metrics=ctx?.measureText?.('H');
 const positive=(n,fallback)=>Number.isFinite(n)&&n>0?n:fallback;
 const cap=positive(metrics?.actualBoundingBoxAscent,fontPx*.72);
 const fontAscent=positive(metrics?.fontBoundingBoxAscent,fontPx*.8);
 const fontDescent=positive(metrics?.fontBoundingBoxDescent,fontPx*.2);
 const nativeSpacing=!!ctx&&'letterSpacing' in ctx;
 function line(tokens){
  const merged=[];
  for(const token of tokens){
   const last=merged[merged.length-1];
   if(token.kind==='text'&&last?.kind==='text')merged[merged.length-1]={kind:'text',text:last.text+token.text};
   else merged.push(token);
  }
  let ascent=fontAscent,descent=fontDescent,width=0;
  const runs=merged.map((token,i)=>{
   const extra=!nativeSpacing&&i<merged.length-1?spacing:0;
   if(token.kind==='text'){
    const w=Math.max(0,measure(token.text)+extra);width+=w;return {kind:'text',text:token.text,width:w};
   }
   const size=symbolSize(token,cap,fontPx),advance=Math.max(0,size.width+(nativeSpacing?spacing:extra));
   ascent=Math.max(ascent,size.height+size.offset);descent=Math.max(descent,-size.offset);width+=advance;
   return {kind:'symbol',token,...size,advance};
  });
  return {runs,width,height:Math.max(linePx,ascent+descent),baseline:ascent,raw:merged.map(t=>t.kind==='text'?t.text:t.call.raw).join('')};
 }
 const natural=paragraphs.map(line);
 function wrap(maxWidth){
  const result=[];
  for(const tokens of paragraphs){
   const words=[];let word=[];
   const finish=()=>{if(word.length){words.push(word);word=[];}};
   for(const t of tokens){
    if(t.kind==='symbol'){word.push(t);continue;}
    for(const chunk of t.text.split(/(\s+)/)){
     if(!chunk)continue;
     if(/^\s+$/.test(chunk))finish();else word.push({kind:'text',text:chunk});
    }
   }
   finish();
   let current=[];
   const push=()=>{if(current.length){result.push(line(current));current=[];}};
   for(const w of words){
    if(line(w).width>maxWidth){
     push();
     for(const t of w){
      const parts=t.kind==='symbol'?[t]:[...t.text].map(text=>({kind:'text',text}));
      for(const part of parts){
       if(current.length&&line([...current,part]).width>maxWidth)push();
       current.push(part);
      }
     }
    }else{
     const candidate=current.length?[...current,{kind:'text',text:' '},...w]:w;
     if(current.length&&line(candidate).width>maxWidth){push();current=w.slice();}
     else current=candidate.slice();
    }
   }
   if(current.length)push();else if(!words.length)result.push(line([]));
  }
  return result;
 }
 return {natural,wrap};
}
