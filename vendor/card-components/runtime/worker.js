'use strict';
const query=new URL(self.location.href).search;
importScripts('resample.js'+query,'render.js'+query,'type.js'+query);
self.onmessage=async({data:{id,recipe,base}})=>{
  try{
    const start=performance.now(),canvas=await CardType.render(recipe,base);
    const drawMs=performance.now()-start;
    const blob=await canvas.convertToBlob({type:'image/png'});
    self.postMessage({id,blob,drawMs});
  }catch(error){self.postMessage({id,error:String(error.stack||error)});}
};
