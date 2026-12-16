const target=document.getElementById('result'), comparisons=[];
const get=async path=>{const r=await fetch(new URL(path,import.meta.url));if(!r.ok)throw Error('Missing '+path);return r;};
async function render(path){
  const source=await (await get(path)).text();
  const xml=new DOMParser().parseFromString(source,'image/svg+xml'),root=xml.documentElement;
  if(root.localName!=='svg'||xml.querySelector('parsererror'))throw Error('Invalid SVG '+path);
  const mm=key=>{const value=root.getAttribute(key);if(!/^\d+(?:\.\d+)?mm$/.test(value))throw Error('Expected physical millimetre dimensions: '+path);return Number(value.slice(0,-2));};
  const width=Math.round(mm('width')*144/25.4),height=Math.round(mm('height')*144/25.4);
  if(width<1||height<1||width*height>16_000_000)throw Error('Invalid canvas dimensions');
  // SVG image mode is deliberately inert. All three use the same Chrome fallback
  // fonts and renderer; this is not a test of native text font selection.
  const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}));
  try{
    const img=new Image();img.src=url;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const c=canvas.getContext('2d',{willReadFrequently:true});c.fillStyle='white';c.fillRect(0,0,width,height);c.drawImage(img,0,0,width,height);
    const rgba=c.getImageData(0,0,width,height).data, gray=new Uint8Array(width*height);
    for(let i=0;i<gray.length;i++)gray[i]=Math.round((rgba[i*4]*299+rgba[i*4+1]*587+rgba[i*4+2]*114)/1000);
    return {width,height,gray};
  }finally{URL.revokeObjectURL(url);}
}
function diff(a,b){
  if(a.width!==b.width||a.height!==b.height)throw Error('Physical page geometry changed');
  let ink=0,absolute=0,different=0,threshold=0,minX=a.width,minY=a.height,maxX=-1,maxY=-1;
  for(let i=0;i<a.gray.length;i++){
    const x=a.gray[i],y=b.gray[i],d=Math.abs(x-y);ink+=255-x;absolute+=d;
    if(d){different++;const col=i%a.width,row=Math.floor(i/a.width);minX=Math.min(minX,col);minY=Math.min(minY,row);maxX=Math.max(maxX,col);maxY=Math.max(maxY,row);}
    if((x<128)!==(y<128))threshold++;
  }
  if(!ink)throw Error('Blank native page');
  return {width:a.width,height:a.height,nativeInk:ink,absoluteGrayDifference:absolute,
          relativeToNativeInk: absolute/ink,differentPixels:different,thresholdDifferentPixels:threshold,
          changedBoundingBox:different?[minX,minY,maxX,maxY]:null};
}
try{
  const cases=await (await get('./cases.json')).json();
  for(const item of cases)for(const page of item.pages){
    const read=n=>render('./scores/'+n+'/'+item.id+'/'+page);
    const native=await read('native');
    for(const engine of ['candidate','reference'])comparisons.push({fixture:item.id,page,engine,...diff(native,await read(engine))});
  }
  if(!comparisons.length)throw Error('Empty visual comparison');
  target.textContent=JSON.stringify({status:'PASS',meaning:'Raster measurement completed; not equivalence approval',dpi:144,renderer:navigator.userAgent,fontPolicy:'Common browser fallback; native font selection not inferred',comparisons});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),comparisons});target.dataset.status='FAIL';}
