export const protocolVersion = 1;
export const lilypondVersion = '2.26.0';
export const limits = Object.freeze({maxFiles:256,maxInputBytes:32*1024*1024,maxOutputBytes:64*1024*1024,maxLogBytes:1024*1024,maxOutputs:1024});
export const formats = Object.freeze(['svg','pdf','midi']);
export class CompilerError extends Error { constructor(kind,message){super(message);this.name='CompilerError';this.kind=kind;} }
const fail = message=>{throw new CompilerError('input',message)};
export function relativePath(p){
  if(typeof p!=='string'||!p||p.length>1024||/[\\\u0000-\u001f:]/u.test(p)||p.split('/').some(x=>!x||x==='.'||x==='..')) fail('Invalid relative path');
  // Preserve exact Unicode names rather than rewriting the user's includes.
  if(p!==p.normalize('NFC')||/[\uD800-\uDFFF\u007F]/u.test(p))fail('Path must be NFC Unicode without lone surrogates or DEL');
  const enc=new TextEncoder();
  if(enc.encode(p).length>1024||p.split('/').some(x=>enc.encode(x).length>255))fail('Path byte limit');
  return p;
}
export function normalizeRequest(r,jobId,copy=true){
  if(!r||!Array.isArray(r.files)||!r.files.length||r.files.length>limits.maxFiles) fail('Invalid file count');
  if(typeof jobId!=='string'||!jobId||jobId.length>128||r.revision!==undefined&&(typeof r.revision!=='string'||r.revision.length>256)) fail('Invalid job/revision ID');
  if(r.projectId!==undefined&&(typeof r.projectId!=='string'||!r.projectId||r.projectId.length>128||!r.revision))fail('Project synchronization requires a project ID and revision');
  const entry=relativePath(r.entry), seen=new Set();let total=0;
  const files=r.files.map(f=>{const path=relativePath(f?.path);if(seen.has(path)) fail('Duplicate path');seen.add(path);if(!(f.bytes instanceof Uint8Array)) fail('Expected Uint8Array');total+=f.bytes.byteLength;if(total>limits.maxInputBytes) fail('Input byte limit');return {path,bytes:copy?new Uint8Array(f.bytes):f.bytes};});
  for(const path of seen){const parts=path.split('/');for(let i=1;i<parts.length;i++)if(seen.has(parts.slice(0,i).join('/')))fail('File/directory collision');}
  if(!seen.has(entry)||!entry.endsWith('.ly')) fail('Missing .ly entry');
  if(!Array.isArray(r.formats)||!r.formats.length||r.formats.length>3||r.formats.some(f=>!formats.includes(f))||new Set(r.formats).size!==r.formats.length)fail('Invalid formats');
  if(!Number.isInteger(r.timeoutMs)||r.timeoutMs<1||r.timeoutMs>300000)fail('Invalid timeout');
  if(typeof r.pointAndClick!=='boolean')fail('pointAndClick must be boolean');
  const includePaths=r.includePaths??[];if(!Array.isArray(includePaths)||includePaths.length>64)fail('Invalid include paths');
  return {jobId,revision:r.revision,projectId:r.projectId,entry,files,formats:[...r.formats],includePaths:includePaths.map(relativePath),timeoutMs:r.timeoutMs,pointAndClick:r.pointAndClick};
}
export function envelope(generation,type,fields={}){return {version:protocolVersion,generation,type,...fields};}
export function diagnostics(logs){return logs.map(raw=>{const m=/^(?:(?:\/input\/)?([^\n]+?):(\d+):(\d+):\s*)?(error|warning|fatal error|info):\s*(.*)$/i.exec(raw);return m?{severity:/error/i.test(m[4])?'error':m[4].toLowerCase(),message:m[5],...(m[1]?{path:m[1],line:Number(m[2]),column:Number(m[3]),columnEncoding:'unknown'}:{}),raw}:{severity:'unknown',message:raw,raw};});}
