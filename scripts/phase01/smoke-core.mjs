// Shared smoke for Node and browser. Only original, trusted fixtures, not a public API.
export async function smoke(compile, read, save, checkSvg) {
  const source = await read('score.ly');
  const files = Object.fromEntries(await Promise.all(['nested/music.ily','nested/deeper/notes.ily'].map(async name=>[name,await read(name)])));
  const results=[];
  for (const format of ['svg','pdf','midi']) {
    const r=await compile(source,{files,includePaths:['nested'],format});
    if (r.exitCode!==0) throw Error(`${format}: exit ${r.exitCode}\n${r.logs.join('\n')}`);
    const entries=Object.entries(r.files);
    const found=entries.filter(([n,b])=>b.length && (format==='midi'?/\.mid(i)?$/.test(n):n.endsWith('.'+format)));
    if (!found.length) throw Error(`Missing ${format}: ${r.logs.join('\n')}`);
    for(const [name,bytes] of found) {
      if(format==='svg') checkSvg(bytes);
      if(format==='pdf') {
        const head=new TextDecoder().decode(bytes.subarray(0,8));const tail=new TextDecoder().decode(bytes.subarray(-1024));
        if(!head.startsWith('%PDF-')||!tail.includes('%%EOF')) throw Error('Invalid PDF framing');
      }
      if(format==='midi') {
        const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), text=(o,n)=>new TextDecoder().decode(bytes.subarray(o,o+n));
        if(bytes.length<14||text(0,4)!=='MThd'||d.getUint32(4)!==6) throw Error('Invalid MIDI header');
        const count=d.getUint16(10);let offset=14;
        if(!count) throw Error('Empty MIDI');
        for(let i=0;i<count;i++) {
          if(offset+8>bytes.length||text(offset,4)!=='MTrk') throw Error('Invalid MIDI track');
          const length=d.getUint32(offset+4);offset+=8+length;
          if(length<4||offset>bytes.length||bytes[offset-3]!==255||bytes[offset-2]!==47||bytes[offset-1]!==0) throw Error('Invalid MIDI track end');
        }
        if(offset!==bytes.length) throw Error('Trailing MIDI bytes');
      }
      await save(format+'/'+name,bytes);
    }
    results.push({format,exitCode:r.exitCode,outputs:found.map(([name,bytes])=>({name,bytes:bytes.length})),logs:r.logs});
  }
  const bad=await compile(await read('broken.ly'),{format:'svg'});
  if(bad.exitCode===0||!bad.logs.some(x=>/error/i.test(x))) throw Error('Invalid input did not produce error diagnostic');
  results.push({format:'syntax-error',exitCode:bad.exitCode,logs:bad.logs});
  return results;
}
