/* The studio and the wiki use the same TMP line breaking, sizing, SDF
 * sampling and styles. Only the fixed illustration is stored as draw layers. */
(function(g){
'use strict';
const fonts=new Map(),backgrounds=new Map();
function once(map,key,build){
  if(!map.has(key))map.set(key,build().catch(error=>{map.delete(key);throw error;}));
  return map.get(key);
}
async function font(module,base,path,characters,kind){
  const url=new URL(path,base).href;
  const native=await once(fonts,url,async()=>{
    const response=await fetch(url);
    if(!response.ok)throw Error('Missing native card font '+response.status);
    const {meta,glyphs}=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
    return new module.NativeText(meta,glyphs);
  });
  // Old names and rules may use characters absent from any current card.
  // Fetch only the affected Unicode blocks from the studio's complete font.
  const missing=new Set();
  for(const c of characters)if(!native.glyphs[c]&&!/[ \n\r\v\f\u001c-\u001e\u0085\u2028\u2029]/u.test(c))missing.add(c);
  if(missing.size){
    const other=await module.loadNativeText(new URL('../custom-card/',base),[...missing].join(''),kind);
    for(const c of missing)native.glyphs[c]=other.glyph(c);
  }
  return native;
}
async function layout(recipe,base){
  const {type,fonts,renderer}=recipe;
  const mod=await import(new URL('../custom-card/native-text.mjs?v='+renderer,base).href);
  const state={...type,cn:type.cn??type.name};
  const [body,title]=await Promise.all([
    font(mod,base,fonts.body,state.text+(state.sigil?'':state.name+state.cn),'default'),
    state.sigil?font(mod,base,fonts.sigil,state.name,'huiwen'):null
  ]);
  // Studio text auto-highlights English keywords. On game cards only
  // bracketed keywords and explicit color spans carry those colors.
  state.text=state.text.replace(/<(?:color=)?#[a-fA-F0-9]{6}>.*?<\/color>|\[[^\]]+\]|[A-Za-z]+/gs,
    word=>/^(Continuous|Consumption|Growth|Chase|Injured)$/.test(word)?'[plain|'+word+']':word);
  const layers=title?body.sigilLayers(state,1,title):body.layers(state,1);
  return {mod,layers};
}
async function background(recipe,base){
  if(!recipe.background)return CardScene.render(recipe.n,base,recipe.s,recipe.v);
  const url=recipe.background;
  const source=await once(backgrounds,url,async()=>{
    if(typeof Image!=='undefined'){
      const image=new Image();image.src=url;await image.decode();return image;
    }
    const response=await fetch(url);
    if(!response.ok)throw Error('History background HTTP '+response.status);
    return createImageBitmap(await response.blob());
  });
  while(backgrounds.size>32)backgrounds.delete(backgrounds.keys().next().value);
  const canvas=CardScene.surface(source.width,source.height);
  canvas.getContext('2d').drawImage(source,0,0);
  return canvas;
}
function surface(image){
  const canvas=CardScene.surface(image.width,image.height);
  canvas.getContext('2d').putImageData(new ImageData(image.data,image.width,image.height),0,0);
  return canvas;
}
function drawDescription(ctx,layers,mod){
  const rows=layers.description;
  if(!rows.length)return;
  const scale=layers.blockScale;
  if(Math.abs(scale-1)<1e-6){
    for(const {image,x,y} of rows)ctx.drawImage(surface(image),x,y);
    return;
  }
  // The English block transform is centered in card space. Keep the Sharp
  // kernel's full transparent margin but omit the illustration above it.
  const top=Math.max(0,Math.min(...rows.map(r=>r.y))-8);
  const bottom=Math.min(ctx.canvas.height,Math.max(...rows.map(r=>r.y+r.image.height))+8);
  const block=mod.bitmap(ctx.canvas.width,bottom-top);
  for(const {image,x,y} of rows)mod.composite(block,image,x,y-top);
  const [cx,cy]=layers.blockCenter;
  const image=CardResample(block,block.width,block.height,scale,scale,cx*(1-scale),(cy-top)*(1-scale),'magic_kernel_sharp_resample_translate');
  ctx.drawImage(surface(image),0,top);
}
async function render(recipe,base){
  const [canvas,{layers,mod}]=await Promise.all([background(recipe,base),layout(recipe,base)]);
  const ctx=canvas.getContext('2d');
  for(const {image,x,y,downsample} of layers.layers){
    const source=surface(image);
    if(downsample){
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(source,x,y,Math.round(image.width/downsample),Math.round(image.height/downsample));
    }else ctx.drawImage(source,x,y);
  }
  drawDescription(ctx,layers,mod);
  return canvas;
}
g.CardType={render,layout};
})(globalThis);
