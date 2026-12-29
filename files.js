// WAV de 24 bits e arquivos ZIP (usados no backup)
async function encodeWav(b,onProgress){
 const ch=Math.min(2,b.numberOfChannels),n=b.length,bytes=n*ch*3,h=new DataView(new ArrayBuffer(44)),D=[...Array(ch)].map((_,c)=>b.getChannelData(c)),out=[h.buffer];
 const tx=(o,s)=>[...s].forEach((c,i)=>h.setUint8(o+i,c.charCodeAt(0)));
 tx(0,'RIFF');h.setUint32(4,36+bytes,true);tx(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,ch,true);h.setUint32(24,b.sampleRate,true);h.setUint32(28,b.sampleRate*ch*3,true);h.setUint16(32,ch*3,true);h.setUint16(34,24,true);tx(36,'data');h.setUint32(40,bytes,true);
 for(let i=0,N=1<<18;i<n;i+=N){
  const z=Math.min(n,i+N),u=new Uint8Array((z-i)*ch*3);let o=0;
  for(let j=i;j<z;j++)for(let c=0;c<ch;c++){const v=Math.round(Math.max(-1,Math.min(1,D[c][j]))*8388607);u[o++]=v;u[o++]=v>>8;u[o++]=v>>16}
  out.push(u);onProgress?.(z/n);await new Promise(r=>setTimeout(r));
 }
 return new Blob(out,{type:'audio/wav'});
}
const CRC=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
function crc32(u){let c=0xffffffff;for(let i=0;i<u.length;i++)c=CRC[(c^u[i])&255]^(c>>>8);return(c^0xffffffff)>>>0}
// files: [{name,blob}], sem compressão (áudio quase não encolhe)
async function makeZip(files,onProgress){
 const out=[],cen=[];let off=0;
 for(const[i,f]of files.entries()){
  const name=new TextEncoder().encode(f.name),u=new Uint8Array(await f.blob.arrayBuffer()),crc=crc32(u);
  const head=(sig,extra)=>{const v=new DataView(new ArrayBuffer(extra?46:30));let o=0;const w2=x=>{v.setUint16(o,x,true);o+=2},w4=x=>{v.setUint32(o,x,true);o+=4};w4(sig);if(extra)w2(20);w2(20);w2(0x800);w2(0);w2(0);w2(0x21);w4(crc);w4(u.length);w4(u.length);w2(name.length);w2(0);if(extra){w2(0);w2(0);w2(0);w4(0);w4(off)}return v.buffer};
  out.push(head(0x04034b50),name,f.blob);cen.push(head(0x02014b50,true),name);off+=30+name.length+u.length;
  if(off>4e9)throw new Error('grande');
  onProgress?.((i+1)/files.length);
 }
 const e=new DataView(new ArrayBuffer(22)),sz=cen.reduce((a,x)=>a+x.byteLength,0);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,sz,true);e.setUint32(16,off,true);
 return new Blob([...out,...cen,e.buffer],{type:'application/zip'});
}
// devolve Map nome → função que lê o arquivo como Blob
async function readZip(file){
 const base=Math.max(0,file.size-65557),t=new DataView(await file.slice(base).arrayBuffer());let p=t.byteLength-22;
 while(p>=0&&t.getUint32(p,true)!==0x06054b50)p--;if(p<0)throw new Error('zip');
 const n=t.getUint16(p+10,true),size=t.getUint32(p+12,true),at=t.getUint32(p+16,true),c=new DataView(await file.slice(at,at+size).arrayBuffer()),m=new Map();let o=0;
 for(let i=0;i<n;i++){
  if(c.getUint32(o,true)!==0x02014b50)throw new Error('zip');
  const method=c.getUint16(o+10,true),len=c.getUint32(o+20,true),nl=c.getUint16(o+28,true),off=c.getUint32(o+42,true),name=new TextDecoder().decode(new Uint8Array(c.buffer,o+46,nl));
  m.set(name,async()=>{const h=new DataView(await file.slice(off,off+30).arrayBuffer()),s=off+30+h.getUint16(26,true)+h.getUint16(28,true),b=file.slice(s,s+len);return method===8?new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob():b});
  o+=46+nl+c.getUint16(o+30,true)+c.getUint16(o+32,true);
 }
 return m;
}
