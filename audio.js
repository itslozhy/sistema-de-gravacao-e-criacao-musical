// Sons, efeitos, codificação MP3. Tudo é gerado por código: não há amostras externas.
const SOUNDS=[['kick','Bumbo'],['snare','Caixa'],['hat','Chimbal'],['open','Chimbal aberto'],['clap','Palma'],['tom','Tom'],['cow','Agogô'],['shaker','Ganzá'],['crash','Prato']];
const KITS={acustica:'Acústica',eletronica:'Eletrônica',lofi:'Lo-fi'};
const INSTS={
 piano:{n:'Piano',o:[['triangle',1,.7],['sine',2,.25],['sine',4,.06]],a:.004,d:1.6,s:0,r:.25,cut:3800,g:.55},
 eletrico:{n:'Piano elétrico',o:[['sine',1,.7],['sine',2,.12],['sine',7,.05]],a:.004,d:1.9,s:.08,r:.35,cut:5000,g:.6},
 orgao:{n:'Órgão',o:[['sine',1,.5],['sine',2,.3],['sine',3,.2],['sine',4,.12]],a:.012,d:.1,s:.9,r:.08,cut:6000,g:.38},
 baixo:{n:'Baixo',o:[['sawtooth',1,.4],['sine',1,.7]],a:.006,d:.7,s:.45,r:.1,cut:620,env:1300,g:.75},
 cordas:{n:'Cordas',o:[['sawtooth',.996,.32],['sawtooth',1.004,.32],['sawtooth',2,.08]],a:.16,d:.4,s:.8,r:.5,cut:2600,g:.36},
 pad:{n:'Pad suave',o:[['sawtooth',.994,.3],['triangle',1,.4],['sawtooth',1.006,.3]],a:.4,d:.8,s:.8,r:1.1,cut:1000,g:.42},
 lead:{n:'Solo',o:[['square',1,.3],['sawtooth',1.006,.3]],a:.008,d:.3,s:.65,r:.14,cut:2800,env:2200,g:.38},
 sino:{n:'Sino',o:[['sine',1,.5],['sine',2.76,.25],['sine',5.4,.1]],a:.002,d:2.2,s:0,r:.8,cut:9000,g:.5}
};
const FX={limpo:'Sem efeito',voz:'Voz clara',quente:'Quente',telefone:'Telefone',eco:'Eco',distorcao:'Distorção'};
// Cada caractere é uma semicolcheia de um compasso 4/4
const STYLES={
 pop:{n:'Pop',bpm:104,kit:'acustica',p:{kick:'x.....x.x.......',snare:'....x.......x...',hat:'x.x.x.x.x.x.x.x.'}},
 rock:{n:'Rock',bpm:124,kit:'acustica',p:{kick:'x.......x.x.....',snare:'....x.......x...',hat:'x.x.x.x.x.x.x...',open:'..............x.'}},
 samba:{n:'Samba',bpm:96,kit:'acustica',p:{kick:'x..xx..xx..xx..x',shaker:'xxxxxxxxxxxxxxxx',cow:'x.x..x.x.x..x.x.',snare:'..x..x....x..x..'}},
 bossa:{n:'Bossa nova',bpm:76,kit:'acustica',p:{kick:'x..xx..xx..xx..x',snare:'x..x..x...x..x..',hat:'x.x.x.x.x.x.x.x.'}},
 baiao:{n:'Baião',bpm:108,kit:'acustica',p:{kick:'x..x....x..x....',snare:'......x.......x.',cow:'x.x.x.x.x.x.x.x.',shaker:'xxxxxxxxxxxxxxxx'}},
 funk:{n:'Funk',bpm:130,kit:'eletronica',p:{kick:'x.......x..x....',clap:'...x..x....x..x.',tom:'......x.......xx',hat:'x...x...x...x...'}},
 trap:{n:'Trap',bpm:140,kit:'eletronica',p:{kick:'x......x..x.....',clap:'........x.......',hat:'x.x.x.xxx.x.xxxx',open:'..............x.'}},
 reggae:{n:'Reggae',bpm:76,kit:'lofi',p:{kick:'........x.......',snare:'........x.......',hat:'..x...x...x...x.'}},
 hiphop:{n:'Hip hop',bpm:88,kit:'lofi',p:{kick:'x.x....x..x.....',snare:'....x.......x...',hat:'x.x.x.x.x.x.x.x.'}}
};
const PROGS={'I V vi IV':[0,4,5,3],'vi IV I V':[5,3,0,4],'I vi IV V':[0,5,3,4],'ii V I I':[1,4,0,0],'I IV V IV':[0,3,4,3]};
// graves, médios e agudos em dB; compressor de 0 a 1
const EQS={neutro:['Neutro',0,0,0,0],voz:['Voz',-4,2,3.5,.45],violao:['Violão',-3,-1.5,3,.25],baixo:['Baixo',4,-2,-3,.5],bateria:['Bateria',3,-3,3,.3],fundo:['Ficar no fundo',-3,-3,-5,.2]};
const NOTES=['Dó','Dó#','Ré','Ré#','Mi','Fá','Fá#','Sol','Sol#','Lá','Lá#','Si'];
function progression(name,key,bass){
 const sc=[0,2,4,5,7,9,11],out=[];
 PROGS[name].forEach((deg,b)=>{
  const at=i=>key+sc[(deg+i)%7]+12*Math.floor((deg+i)/7);
  if(bass){const r=36+at(0)%12;[0,1.5,2,3].forEach(t=>out.push({t:b*4+t,d:t===0?1.25:.5,n:r,v:.9}))}
  else [0,2,4].forEach(i=>{let n=60+at(i);while(n>72)n-=12;out.push({t:b*4,d:3.75,n,v:.7})});
 });
 return out;
}

const drumCache=new Map();
function drumBuffer(ctx,kit,name){
 const sr=ctx.sampleRate,k=kit+name+sr;
 if(drumCache.has(k))return drumCache.get(k);
 const E=kit==='eletronica',L=kit==='lofi';
 const dur={kick:E?.75:.4,snare:.28,hat:.07,open:.4,clap:.28,tom:.42,cow:.28,shaker:.09,crash:1.5}[name];
 const n=Math.ceil(dur*sr),b=ctx.createBuffer(1,n,sr),d=b.getChannelData(0);
 let ph=0,ph2=0,lp=0,lp2=0,seed=12345;
 const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x3fffffff-1};
 const hpA=Math.exp(-2*Math.PI*({hat:7000,open:6500,shaker:5000,crash:4000,clap:1000,snare:900}[name]||500)/sr);
 for(let i=0;i<n;i++){
  const t=i/sr,w=rnd();lp=lp*hpA+w*(1-hpA);const hp=w-lp;let x=0;
  if(name==='kick'){const f=(E?44:52)+(E?120:150)*Math.exp(-t*(E?26:38));ph+=2*Math.PI*f/sr;x=Math.sin(ph)*Math.exp(-t*(E?5:10))+(t<.004?w*.35:0)}
  else if(name==='snare'){ph+=2*Math.PI*(E?210:185)/sr;ph2+=2*Math.PI*330/sr;x=(Math.sin(ph)*.45+Math.sin(ph2)*.2)*Math.exp(-t*24)+hp*.75*Math.exp(-t*(E?20:15))}
  else if(name==='hat'||name==='open')x=hp*.6*Math.exp(-t*(name==='hat'?65:10));
  else if(name==='clap'){const e=t<.03?Math.exp(-(t%.01)*220):Math.exp(-(t-.03)*18);x=hp*.75*e}
  else if(name==='tom'){const f=95+75*Math.exp(-t*16);ph+=2*Math.PI*f/sr;x=Math.sin(ph)*Math.exp(-t*9)*.9}
  else if(name==='cow'){ph+=2*Math.PI*800/sr;ph2+=2*Math.PI*1185/sr;x=(Math.sin(ph)*.35+Math.sin(ph2)*.3)*Math.exp(-t*15)}
  else if(name==='shaker')x=hp*.38*Math.sin(Math.PI*t/dur);
  else x=hp*.5*Math.exp(-t*3.2);
  if(L){lp2+=(x-lp2)*.32;x=Math.round(lp2*40)/40*1.15}
  d[i]=x*Math.min(1,(n-i)/(.005*sr));
 }
 drumCache.set(k,b);return b;
}
function playDrum(ctx,dest,kit,name,when,vel=.9){
 const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=drumBuffer(ctx,kit,name);g.gain.value=vel*.85;
 s.connect(g).connect(dest);s.start(when);return s;
}
// dur=null: nota ao vivo, termina com .end(t)
function playNote(ctx,dest,inst,n,when,dur,vel=.8){
 const p=INSTS[inst]||INSTS.piano,f=440*2**((n-69)/12),g=ctx.createGain(),flt=ctx.createBiquadFilter(),pk=p.g*vel*.6;
 flt.type='lowpass';flt.Q.value=.8;flt.frequency.setValueAtTime(p.cut+(p.env||0),when);
 if(p.env)flt.frequency.setTargetAtTime(p.cut,when,.12);
 g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(pk,when+p.a);g.gain.setTargetAtTime(pk*p.s,when+p.a,p.d/3);
 const os=p.o.map(([type,r,a])=>{const o=ctx.createOscillator(),og=ctx.createGain();o.type=type;o.frequency.value=f*r;og.gain.value=a;o.connect(og).connect(flt);o.start(when);return o});
 flt.connect(g).connect(dest);
 const v={onended:null,end(t){const e=Math.max(t,when+p.a+.005);g.gain.setTargetAtTime(0,e,p.r/4);os.forEach(o=>o.stop(e+p.r*1.6))},stop(){os.forEach(o=>{try{o.stop()}catch{}})}};
 os[0].onended=()=>v.onended?.();
 if(dur!=null)v.end(when+dur);
 return v;
}
function makeGraph(ctx){
 const master=ctx.createGain(),lim=ctx.createDynamicsCompressor(),rev=ctx.createConvolver(),n=Math.floor(ctx.sampleRate*2),ir=ctx.createBuffer(2,n,ctx.sampleRate);
 for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**3}
 rev.buffer=ir;lim.threshold.value=-5;lim.knee.value=4;lim.ratio.value=14;lim.attack.value=.003;lim.release.value=.18;
 rev.connect(master);master.connect(lim).connect(ctx.destination);
 const T=new Map();
 return{master,track(tr){
  let t=T.get(tr.id);
  const key=tr.fx+(tr.comp>0);if(t&&t.key!==key){t.gain.disconnect();t.send.disconnect();T.delete(tr.id);t=null}
  if(!t){
   const input=ctx.createGain(),gain=ctx.createGain(),pan=ctx.createStereoPanner?ctx.createStereoPanner():ctx.createGain(),send=ctx.createGain();
   const eq=[['lowshelf',180],['peaking',1100],['highshelf',4500]].map(([ty,f])=>{const x=ctx.createBiquadFilter();x.type=ty;x.frequency.value=f;x.Q.value=.7;return x}),comp=tr.comp>0?ctx.createDynamicsCompressor():null;
   applyFx(ctx,tr.fx,input,eq[0]);eq[0].connect(eq[1]).connect(eq[2]);if(comp){comp.knee.value=12;comp.attack.value=.006;comp.release.value=.18;eq[2].connect(comp).connect(gain)}else eq[2].connect(gain);gain.connect(pan).connect(master);pan.connect(send).connect(rev);
   t={input,gain,pan,send,eq,comp,key};T.set(tr.id,t);
  }
  return t;
 },mix(tracks,only){
  const solo=tracks.some(t=>t.solo);
  for(const tr of tracks){const t=this.track(tr),on=only?tr.id===only:solo?tr.solo:!tr.mute;
   t.gain.gain.setTargetAtTime(on?tr.vol:0,ctx.currentTime,.01);if(t.pan.pan)t.pan.pan.value=tr.pan||0;t.send.gain.value=(tr.rev||0)*.7;
   ['low','mid','high'].forEach((k,i)=>t.eq[i].gain.value=tr[k]||0);if(t.comp){t.comp.threshold.value=-8-30*tr.comp;t.comp.ratio.value=1.5+5*tr.comp}}
 }};
}
function applyFx(ctx,fx,a,b){
 const bq=(type,f,g=0,q=.8)=>{const x=ctx.createBiquadFilter();x.type=type;x.frequency.value=f;x.gain.value=g;x.Q.value=q;return x};
 const chain=(...x)=>x.reduce((p,c)=>(p.connect(c),c),a).connect(b);
 const shape=k=>{const w=ctx.createWaveShaper(),c=new Float32Array(1025);for(let i=0;i<1025;i++){const x=i/512-1;c[i]=Math.tanh(k*x)/Math.tanh(k)}w.curve=c;return w};
 if(fx==='voz'){const c=ctx.createDynamicsCompressor();c.threshold.value=-24;c.ratio.value=3.5;chain(bq('highpass',95),bq('peaking',300,-2.5),bq('highshelf',4200,4),c)}
 else if(fx==='quente')chain(bq('lowshelf',220,4),shape(1.6),bq('lowpass',6500));
 else if(fx==='telefone')chain(bq('highpass',450),bq('lowpass',2900),shape(2.5));
 else if(fx==='distorcao'){const g=ctx.createGain();g.gain.value=.5;chain(bq('highpass',80),shape(14),bq('lowpass',4800),g)}
 else if(fx==='eco'){const d=ctx.createDelay(1),f=ctx.createGain(),w=ctx.createGain();d.delayTime.value=.32;f.gain.value=.38;w.gain.value=.45;a.connect(b);a.connect(d);d.connect(f).connect(d);d.connect(w).connect(b)}
 else a.connect(b);
}

/* ---- MP3 ---- */
let lameP;
const loadLame=()=>lameP??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='lame.min.js';s.onload=ok;s.onerror=()=>{lameP=null;no(new Error('codificador'))};document.head.append(s)});
async function encodeMp3(buffer,kbps,onProgress){
 await loadLame();
 let b=buffer;
 if(b.sampleRate!==44100&&b.sampleRate!==48000){
  const o=new OfflineAudioContext(b.numberOfChannels,Math.ceil(b.duration*44100),44100),s=o.createBufferSource();s.buffer=b;s.connect(o.destination);s.start();b=await o.startRendering();
 }
 const ch=Math.min(2,b.numberOfChannels),enc=new lamejs.Mp3Encoder(ch,b.sampleRate,kbps),out=[],N=1152*24,D=[...Array(ch)].map((_,c)=>b.getChannelData(c));
 const i16=(f,a,z)=>{const r=new Int16Array(z-a);for(let i=a;i<z;i++){const x=Math.max(-1,Math.min(1,f[i]));r[i-a]=x*32767}return r};
 for(let i=0;i<b.length;i+=N){
  const z=Math.min(b.length,i+N),r=enc.encodeBuffer(...D.map(f=>i16(f,i,z)));if(r.length)out.push(new Uint8Array(r));
  onProgress?.(z/b.length);await new Promise(r=>setTimeout(r));
 }
 const e=enc.flush();if(e.length)out.push(new Uint8Array(e));
 return new Blob(out,{type:'audio/mpeg'});
}
// MP3 acrescenta um pequeno atraso no começo, que varia por navegador: medimos com um clique.
let delayP;
const mp3Delay=ctx=>delayP??=(async()=>{
 try{
  const sr=ctx.sampleRate===48000?48000:44100,b=ctx.createBuffer(1,sr/2,sr),k=Math.floor(sr*.2);b.getChannelData(0).fill(.9,k,k+24);
  const d=await ctx.decodeAudioData(await(await encodeMp3(b,128)).arrayBuffer()),x=d.getChannelData(0);let m=0,at=0;
  for(let i=0;i<x.length;i++)if(Math.abs(x[i])>m){m=Math.abs(x[i]);at=i}
  return Math.max(0,Math.min(.08,at/d.sampleRate-(k+12)/sr));
 }catch{return .025}
})();
async function decode(ctx,bytes,ours){
 const b=await ctx.decodeAudioData(bytes);if(!ours)return b;
 const cut=Math.round(await mp3Delay(ctx)*b.sampleRate);if(cut<1||cut>=b.length)return b;
 const r=ctx.createBuffer(b.numberOfChannels,b.length-cut,b.sampleRate);
 for(let c=0;c<b.numberOfChannels;c++)r.copyToChannel(b.getChannelData(c).subarray(cut),c);
 return r;
}
