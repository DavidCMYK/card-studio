/** Shared element paint operations for PNG export and alpha-accurate shadows. */
import type { CardElement } from './types';
import { opacityFor } from './model';
import { imgBox } from './image-sets';
import { layoutTextBox, TextLayout } from './text-layout';
import {paintInlineSymbol} from './symbol-paint';

export function shapePath(ctx:CanvasRenderingContext2D,e:CardElement){
 ctx.beginPath();
 if(e.shape==='ellipse')ctx.ellipse(e.x+e.w/2,e.y+e.h/2,e.w/2,e.h/2,0,0,2*Math.PI);
 else if(e.radius>0&&ctx.roundRect)ctx.roundRect(e.x,e.y,e.w,e.h,Math.min(e.radius,e.w/2,e.h/2));
 else ctx.rect(e.x,e.y,e.w,e.h);
}
function fillCanvas(ctx:CanvasRenderingContext2D,e:CardElement){
 if(e.fillMode==='none')return;
 ctx.save();
 if(e.fillMode==='solid')ctx.fillStyle=e.fill1;
 else{
  const a=(Number(e.gradientAngle)-90)*Math.PI/180,dx=Math.cos(a),dy=Math.sin(a);
  const extent=(Math.abs(e.w*dx)+Math.abs(e.h*dy))/2;
  const g=ctx.createLinearGradient(e.x+e.w/2-dx*extent,e.y+e.h/2-dy*extent,e.x+e.w/2+dx*extent,e.y+e.h/2+dy*extent);
  g.addColorStop(0,e.fill1);g.addColorStop(1,e.fill2);ctx.fillStyle=g;
 }
 ctx.fillRect(e.x,e.y,e.w,e.h);ctx.restore();
}
function drawText(ctx:CanvasRenderingContext2D,e:CardElement,value:string,layout:TextLayout){
 ctx.save();ctx.beginPath();ctx.rect(e.x+layout.left,e.y+layout.top,layout.innerW,layout.innerH);ctx.clip();
 ctx.font=`${e.italic?'italic ':''}${e.fontWeight||400} ${layout.fontPx}px "${String(e.font||'Georgia').replace(/"/g,'')}"`;
 ctx.fillStyle=e.color;ctx.textBaseline='top';
 if('letterSpacing' in ctx)ctx.letterSpacing=(e.letterSpacing||0)+'px';
 const {lines,linePx,fontPx}=layout;
 let y=e.y+layout.top+(e.valign==='bottom'?layout.innerH-layout.textHeight:e.valign==='middle'?(layout.innerH-layout.textHeight)/2:0);
 if(layout.inlineLines){
  ctx.textBaseline='alphabetic';ctx.textAlign='left';
  for(const line of layout.inlineLines){
   const start=e.x+layout.left+(e.align==='center'?(layout.innerW-line.width)/2:e.align==='right'?layout.innerW-line.width:0);
   const baseline=y+line.baseline;let x=start;
   if(y+line.height>e.y+layout.top&&y<e.y+e.h-layout.bottom){
    for(const run of line.runs){
     if(run.kind==='text'){ctx.fillText(run.text,x,baseline);x+=run.width;}
     else{paintInlineSymbol(ctx,run,x,baseline,e.color);x+=run.advance;}
    }
    if(e.underline){ctx.beginPath();ctx.moveTo(start,baseline+fontPx*.09);ctx.lineTo(start+line.width,baseline+fontPx*.09);ctx.lineWidth=Math.max(.6,fontPx/18);ctx.strokeStyle=e.color;ctx.stroke();}
   }
   y+=line.height;
  }
  ctx.restore();return;
 }
 let x=e.x+layout.left;
 ctx.textAlign=e.align==='center'?'center':e.align==='right'?'right':'left';
 if(e.align==='center')x+=layout.innerW/2;else if(e.align==='right')x+=layout.innerW;
 for(const line of lines){
  if(y+linePx>e.y+layout.top&&y<e.y+e.h-layout.bottom){
   ctx.fillText(line,x,y);
   if(e.underline){
    const tw=ctx.measureText(line).width,ux=e.align==='center'?x-tw/2:e.align==='right'?x-tw:x;
    ctx.beginPath();ctx.moveTo(ux,y+fontPx*1.02);ctx.lineTo(ux+tw,y+fontPx*1.02);
    ctx.lineWidth=Math.max(.6,fontPx/18);ctx.strokeStyle=e.color;ctx.stroke();
   }
  }
  y+=linePx;
 }
 ctx.restore();
}
/** Paint glyphs in the already-computed text box; never auto-size a second time. */
export function paintTextContent(ctx:CanvasRenderingContext2D,e:CardElement,value:string){
 const finalBox={...e,autoWidth:false,autoHeight:false};
 ctx.save();ctx.globalAlpha=opacityFor(e,'textOpacity');
 drawText(ctx,finalBox,value,layoutTextBox(finalBox,value));
 ctx.restore();
}
/** Render the real visible composite. Transparent pixels contribute no shadow mask. */
export function paintElement(ctx:CanvasRenderingContext2D,e:CardElement,value:string,img:CanvasImageSource|null,layout?:TextLayout|null){
 ctx.save();
 ctx.globalAlpha=opacityFor(e,'fillOpacity');
 ctx.save();shapePath(ctx,e);ctx.clip();fillCanvas(ctx,e);ctx.restore();
 if(e.kind==='image'&&img){
  ctx.save();shapePath(ctx,e);ctx.clip();const bb=imgBox(e,img);
  const angle=Number(e.imgRotation)||0,sx=e.imgFlipX===true?-1:1,sy=e.imgFlipY===true?-1:1;
  if(angle||sx<0||sy<0){
   ctx.translate(e.x+e.w/2,e.y+e.h/2);ctx.rotate(angle*Math.PI/180);ctx.scale(sx,sy);
   ctx.drawImage(img,bb.x-e.w/2,bb.y-e.h/2,bb.w,bb.h);
  }else ctx.drawImage(img,e.x+bb.x,e.y+bb.y,bb.w,bb.h);
  ctx.restore();
 }
 if(e.kind==='text')paintTextContent(ctx,e,value);
 if(e.borderWidth>0){
  ctx.globalAlpha=opacityFor(e,'borderOpacity');
  // CSS borders sit INSIDE their frame. Centered Canvas strokes used to extend
  // beyond the frame, making the shadow spread look stronger outside than in.
  const inset=Math.min(e.borderWidth/2,e.w/2,e.h/2);
  shapePath(ctx,{...e,x:e.x+inset,y:e.y+inset,w:Math.max(0,e.w-2*inset),h:Math.max(0,e.h-2*inset),radius:Math.max(0,(e.radius||0)-inset)});
  ctx.lineWidth=e.borderWidth;ctx.strokeStyle=e.borderColor;ctx.stroke();
 }
 ctx.restore();
}
