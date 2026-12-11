import {
  AlphaFilter, Application, BlurFilter, Container, Rectangle, Sprite, Texture
} from './vendor/pixi.min.mjs';

const PAGE=1024;
const INSET=2;

async function makeAtlas(images,resolution,waitForSetup){
  const sheets=[];
  let sheet=null,x=0,y=0,row=0;
  // Rasterize one SVG sheet per atlas. Decoding a separate SVG document
  // for every hinge leaves hundreds of image jobs competing with input.
  for(const art of [...images].sort((a,b)=>b.height-a.height)){
    const w=Math.ceil(art.width*resolution),h=Math.ceil(art.height*resolution);
    if(w+2*INSET>PAGE||h+2*INSET>PAGE)throw new Error('Plant sprite exceeds the atlas size');
    if(x+w+2*INSET>PAGE){x=0;y+=row;row=0;}
    if(!sheet||y+h+2*INSET>PAGE){
      sheet=[];sheets.push(sheet);
      x=y=row=0;
    }
    sheet.push({art,x:x+INSET,y:y+INSET,w,h});
    x+=w+2*INSET;row=Math.max(row,h+2*INSET);
  }
  const sources=[],textures=new Map();
  try{
    for(const parts of sheets){
      await waitForSetup();
      const vector=parts.map(({art,x,y,w,h})=>{
        const svg=decodeURIComponent(art.href.slice('data:image/svg+xml,'.length));
        const content=svg.slice(svg.indexOf('>')+1,svg.lastIndexOf('</svg>'));
        return `<svg x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"
          viewBox="${art.x} ${art.y} ${art.width} ${art.height}">${content}</svg>`;
      }).join('');
      const sheetSvg=`<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE}" height="${PAGE}">${vector}</svg>`;
      const url=URL.createObjectURL(new Blob([sheetSvg],{type:'image/svg+xml'}));
      const image=new Image();
      try{
        image.src=url;
        await image.decode();
        await waitForSetup();
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=PAGE;
        canvas.getContext('2d').drawImage(image,0,0);
        const source=Texture.from(canvas).source;
        sources.push(source);
        for(const {art,x,y,w,h} of parts){
          textures.set(art.href,new Texture({source,frame:new Rectangle(x,y,w,h)}));
        }
      }finally{URL.revokeObjectURL(url);}
    }
    return {sources,textures};
  }catch(error){
    for(const source of sources)source.destroy();
    throw error;
  }
}

function nodeMatrix(node){
  const transforms=node.transform?.baseVal;
  let matrix=new DOMMatrix();
  for(let i=0;i<(transforms?.numberOfItems||0);i++){
    const {a,b,c,d,e,f}=transforms.getItem(i).matrix;
    matrix=matrix.multiply(new DOMMatrix([a,b,c,d,e,f]));
  }
  return matrix;
}

function plantModel(plant,chains,leaves,images){
  const svg=plant.holder.children[1];
  const [vx,vy,vw,vh]=svg.getAttribute('viewBox').split(' ').map(Number);
  const w=Number(svg.getAttribute('width')),h=Number(svg.getAttribute('height'));
  const scale=Math.min(w/vw,h/vh);
  const left=parseFloat(plant.holder.style.left)+parseFloat(svg.style.left)+(w-vw*scale)/2-vx*scale;
  const top=parseFloat(plant.holder.style.top)+parseFloat(svg.style.top)+(h-vh*scale)/2-vy*scale;
  const articulations=new Map();
  for(const chain of chains||[]){
    chain.joints.forEach((joint,i)=>articulations.set(joint,{chain,i}));
  }
  for(const leaf of leaves||[])articulations.set(leaf.node,{leaf});
  function collect(node){
    if(node.tagName.toLowerCase()==='image'){
      const href=node.dataset.art;
      const [x,y,width,height]=['x','y','width','height'].map(k=>Number(node.getAttribute(k)));
      if(!images.has(href))images.set(href,{href,x,y,width,height});
      return {href,x,y,width,height};
    }
    return {matrix:nodeMatrix(node),joint:articulations.get(node),children:[...node.children].map(collect)};
  }
  return {plant,scale,left,top,parts:[...svg.children].map(collect)};
}

function mount(part,target,atlas,shadow,updates){
  if(part.href){
    const sprite=new Sprite(atlas.textures.get(part.href));
    sprite.position.set(part.x,part.y);sprite.width=part.width;sprite.height=part.height;
    if(shadow)sprite.tint=0;
    target.addChild(sprite);
    return;
  }
  const group=new Container(), m=part.matrix;
  group.position.set(m.e,m.f);
  group.rotation=Math.atan2(m.b,m.a);
  if(part.joint)updates.push({group,joint:part.joint,baseAngle:part.joint.leaf?part.joint.leaf.base*Math.PI/180:group.rotation});
  target.addChild(group);
  for(const child of part.children)mount(child,group,atlas,shadow,updates);
}

export async function createFoliageRenderer({viewport,plants,articulated,onFallback,shouldPause}){
  const app=new Application();
  const canvas=document.createElement('canvas');
  let atlas,renderer,disposed=false;
  function destroy(){
    canvas.removeEventListener('webglcontextlost',fallback);
    try{if(app.renderer)app.destroy(true,{children:true});}
    finally{if(atlas)for(const source of atlas.sources)source.destroy();}
  }
  function fallback(){
    if(disposed)return;
    disposed=true;
    // While setup is in progress its catch block owns cleanup.
    if(!renderer)return;
    try{onFallback(renderer);}
    finally{canvas.remove();setTimeout(destroy,0);}
  }
  async function waitForSetup(){
    while(!disposed&&shouldPause())await new Promise(resolve=>setTimeout(resolve,100));
    if(disposed||app.renderer?.context.isLost)throw new Error('WebGL context lost during foliage setup');
  }
  canvas.addEventListener('webglcontextlost',fallback,{once:true});
  try{
    await waitForSetup();
    const images=new Map(), models=plants.map(p=>{
      const model=articulated.get(p.holder);
      return plantModel(p,model?.chains,model?.leaves,images);
    });
    const lowPower=(navigator.deviceMemory||8)<=4;
    const resolution=Math.min(devicePixelRatio||1,lowPower?1:1.5);
    await app.init({
      canvas,preference:['webgl'],width:innerWidth,height:innerHeight,resolution,
      autoStart:false,backgroundAlpha:0,antialias:false,autoDensity:true
    });
    atlas=await makeAtlas(images.values(),resolution,waitForSetup);
    await waitForSetup();
    const shadowLayer=new Container(),plantLayer=new Container();
    const blur=new BlurFilter({strength:3,quality:2,kernelSize:5,resolution:lowPower?.5:1});
    shadowLayer.filters=[blur,new AlphaFilter({alpha:.5})];
    app.stage.addChild(shadowLayer,plantLayer);
    const visiblePlants=models.map(model=>{
      const {left,top,scale,parts}=model;
      const face=new Container(),shadow=new Container(),updates=[];
      face.position.set(left,top);face.scale.set(scale);
      shadow.position.set(left+6,top+10);shadow.scale.set(scale);
      plantLayer.addChild(face);shadowLayer.addChild(shadow);
      for(const part of parts){
        mount(part,face,atlas,false,updates);
        mount(part,shadow,atlas,true,updates);
      }
      return {model,face,shadow,updates};
    });
    canvas.id='gpu-foliage';
    canvas.setAttribute('aria-hidden','true');
    canvas.style.visibility='hidden';
    renderer={
      canvas,
      stats:{atlases:atlas.sources.length,atlasBytes:atlas.sources.length*PAGE*PAGE*4,images:images.size,resolution},
      draw({x,y,zoom,width,height,perspective}){
        if(disposed)return false;
        try{
          if(app.renderer.context.isLost)throw new Error('WebGL context lost');
          if(app.screen.width!==width||app.screen.height!==height)app.renderer.resize(width,height);
          const scale=zoom*perspective;
          const tx=width*.5+(x-width*.5)*perspective;
          const ty=height*.46+(y-height*.46)*perspective;
          app.stage.position.set(tx,ty);app.stage.scale.set(scale);
          blur.strength=3*scale;
          for(const {model,face,shadow,updates} of visiblePlants){
            const {plant}=model;
            const sx=plant.x*scale+tx,sy=plant.y*scale+ty;
            const visible=sx+(plant.padX+20)*scale>0&&sx-(plant.padX+20)*scale<width&&
              sy+(plant.padY+35)*scale>0&&sy-115*scale<height;
            face.visible=shadow.visible=visible;
            if(!visible)continue;
            for(const {group,joint,baseAngle} of updates){
              if(joint.leaf)group.rotation=baseAngle+joint.leaf.angle*Math.PI/180;
              else if(joint.chain.started)group.rotation=joint.chain.a[joint.i]*Math.PI/180;
            }
          }
          app.render();
          if(disposed||app.renderer.context.isLost)throw new Error('WebGL context lost');
          return true;
        }catch(error){
          console.info('Using SVG foliage',error.message);
          fallback();
          return false;
        }
      }
    };
    viewport.append(canvas);
    return renderer;
  }catch(error){
    destroy();
    throw error;
  }
}
