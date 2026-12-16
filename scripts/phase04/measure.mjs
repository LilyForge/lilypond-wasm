export function summary(values){
  if(!values.length||values.some(x=>!Number.isFinite(x)||x<0))throw Error('Invalid sample');
  const a=[...values].sort((a,b)=>a-b);
  return {n:a.length,min:a[0],p50:a[Math.ceil(a.length*.50)-1],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)};
}
export async function svgReady(bytes){
  const doc=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'image/svg+xml');
  if(doc.documentElement.localName!=='svg'||doc.querySelector('parsererror'))throw Error('Invalid SVG');
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/svg+xml'}));
  try{const img=new Image();img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('Empty image');}
  finally{URL.revokeObjectURL(url);}
}
export function pointLinks(text,paths){
  const doc=new DOMParser().parseFromString(text,'image/svg+xml');
  if(doc.querySelector('parsererror'))throw Error('Invalid SVG');
  const links=[];
  for(const a of doc.querySelectorAll('a')){
    const uri=a.getAttributeNS('http://www.w3.org/1999/xlink','href')??a.getAttribute('href');
    if(!uri?.startsWith('textedit:'))continue;
    const m=/^textedit:\/\/(.*):(\d+):(\d+):(\d+)$/.exec(uri);
    if(!m)throw Error('Unexpected textedit URI: '+uri);
    const file=decodeURIComponent(m[1]).replace(/^\/input\//,'');
    if(!paths.includes(file))throw Error('Unexpected source path: '+file);
    const [line,column,character]=m.slice(2).map(Number);
    if(line<1||column<0||character<0)throw Error('Invalid source position');
    links.push({uri,file,line,column,character});
  }
  return links;
}
