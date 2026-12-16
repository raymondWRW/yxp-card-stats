/* Every shared pack has exactly one current record per face key. A past face
 * supplies its own text, and either a current background key or its own image. */
(function(g){
'use strict';
function create(base){
  let snapshot;
  const bundles=new Map();
  async function data(path){
    const response=await fetch(new URL(path,base));
    if(!response.ok)throw Error('Card data HTTP '+response.status+': '+path);
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
  }
  function metadata(){
    if(!snapshot)snapshot=(async()=>{
      const response=await fetch(new URL('compact/active.json',base),{cache:'no-cache'});
      if(!response.ok)throw Error('Missing compact card manifest');
      const {format,locations,art,fonts,fontVersion,renderer}=await response.json();
      if(format!==2)throw Error('Unsupported compact card manifest');
      const [files,virtual]=await Promise.all([data(locations),art?data(art):{}]);
      const index=new Map();
      for(const [file,keys] of Object.entries(files))for(const key of keys){
        if(index.has(key))throw Error('Duplicate card location: '+key);
        index.set(key,file);
      }
      return {index,virtual,fonts,fontVersion,renderer};
    })().catch(error=>{snapshot=null;throw error;});
    return snapshot;
  }
  async function load(key,history){
    const {index,virtual,fonts,fontVersion,renderer}=await metadata();
    const common={fonts,fontVersion,renderer};
    if(history?.background){
      const url=new URL(history.background,base);
      if(!/^data:image\/webp;base64,/i.test(url.href)&&url.origin!==new URL(base).origin)throw Error('Invalid history background');
      const {background,base:unused,...type}=history;
      return {...common,background:url.href,type};
    }
    const source=history?history.base:key,file=index.get(source);
    if(!file)throw Error('Missing compact card '+source);
    if(!bundles.has(file)){
      bundles.set(file,data(file).catch(error=>{bundles.delete(file);throw error;}));
      while(bundles.size>16)bundles.delete(bundles.keys().next().value);
    }
    const {n,s,type}=(await bundles.get(file))[source];
    const v=Object.fromEntries(s.filter(a=>virtual[a[0]]).map(a=>[a[0],virtual[a[0]]]));
    return {...common,n,s,v,type:history||type};
  }
  return {load};
}
g.CompactCardLoader={create};
})(globalThis);
