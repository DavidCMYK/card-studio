/** Text threads are template-local, single-in/single-out and acyclic. */
import type {CardElement} from './types';
export interface TextFlowGraph {next:Map<string,string>;previous:Map<string,string>;}
export function textFlowGraph(elements:CardElement[]):TextFlowGraph{
 const text=new Set(elements.filter(e=>e.kind==='text').map(e=>e.id)),next=new Map<string,string>(),previous=new Map<string,string>();
 for(const e of elements){
  const to=e.textFlowNextId;
  if(e.kind!=='text'||!to||!text.has(to)||to===e.id||previous.has(to))continue;
  let cursor=to;const seen=new Set<string>();
  while(cursor&&cursor!==e.id&&!seen.has(cursor)){seen.add(cursor);cursor=next.get(cursor);}
  if(cursor===e.id||cursor)continue;
  next.set(e.id,to);previous.set(to,e.id);
 }
 return {next,previous};
}
export function canLinkTextFlow(elements:CardElement[],from:string,to:string):boolean{
 if(!elements.some(e=>e.id===from&&e.kind==='text'))return false;
 if(!to)return true;
 if(from===to||!elements.some(e=>e.id===to&&e.kind==='text'))return false;
 const graph=textFlowGraph(elements.map(e=>e.id===from?{...e,textFlowNextId:''}:e));
 if(graph.previous.has(to))return false;
 for(let cursor=to;cursor;cursor=graph.next.get(cursor))if(cursor===from)return false;
 return true;
}
export function flowHeadId(graph:TextFlowGraph,id:string):string{
 let cursor=id;while(graph.previous.has(cursor))cursor=graph.previous.get(cursor)!;return cursor;
}
export function flowMember(graph:TextFlowGraph,id:string):boolean{return graph.next.has(id)||graph.previous.has(id);}
