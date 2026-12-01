/** Selection affects interaction priority, never drawing depth. */
export function stagePointerElement(stage:HTMLElement,target:HTMLElement,clientX:number,clientY:number,selectedId:string|null):HTMLElement|null{
 const hit=target.closest<HTMLElement>('.element');
 if(!selectedId||hit?.dataset.id===selectedId)return hit;
 const selected=stage.querySelector?.<HTMLElement>('.element.selected');
 if(!selected||selected.dataset.id!==selectedId)return hit;
 // A locked selection cannot be moved; allow normal selection of other layers.
 if(selected.classList.contains('locked')&&!selected.classList.contains('repositioning'))return hit;
 const rect=selected.getBoundingClientRect();
 return rect.width>0&&rect.height>0&&clientX>=rect.left&&clientX<=rect.right&&clientY>=rect.top&&clientY<=rect.bottom?selected:hit;
}
