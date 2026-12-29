{
const $=i=>document.getElementById(i),COL=['#ff7a66','#ffc42e','#4fbdf0','#f58ac0','#b3a5fa','#ff9f45'];
// Tempo máximo por música, em minutos → faixas disponíveis. São cerca de 80 minutos somados, o que mantém o uso de memória seguro.
const LIMITS={2:40,3:26,4:20,5:16,8:10,10:8,15:5};
let MAX=300;
const maxOpts=v=>opt(Object.entries(LIMITS).map(([m,n])=>[m,`${m} min · ${n} faixas`]),String(v));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),clone=x=>JSON.parse(JSON.stringify(x));
const opt=(o,v)=>o.map(([k,n])=>`<option value="${esc(k)}"${k===v?' selected':''}>${esc(n)}</option>`).join('');
const fmt=t=>{t=Math.max(0,t);return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')};
const pref=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem('est-'+k));localStorage.setItem('est-'+k,JSON.stringify(v))}catch{return null}};
let toastT;const toast=(m,ms=4500)=>{$('toast').textContent=m;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').textContent='',ms)};
// Caixa de diálogo: devolve os campos do formulário, ou null
const ask=(title,html,ok='Salvar',danger)=>new Promise(res=>{
 const d=$('dlg');d.innerHTML=`<form><h2>${esc(title)}</h2>${html}<div class="e"><button type="button" class="no">Cancelar</button><button class="ok ${danger?'pri':''}" ${danger?'':'style="background:var(--ink);color:var(--bg)"'}>${esc(ok)}</button></div></form>`;
 let r=null;const f=d.querySelector('form');f.onsubmit=e=>{e.preventDefault();r=Object.fromEntries(new FormData(f));d.close()};
 d.querySelector('.no').onclick=()=>d.close();d.onclose=()=>res(r);d.showModal();d.querySelector('input,select')?.select?.();
});

/* ---------- biblioteca ---------- */
let folder=pref('folder')||'*';
const songLen=s=>Math.max(0,...s.tracks.flatMap(t=>t.clips.map(c=>t.kind==='audio'?c.s+c.dur:(c.s+c.len)*60/s.bpm)));
const folderOpts=v=>opt([['','Sem pasta'],...Store.all('f').sort((a,b)=>a.name.localeCompare(b.name)).map(f=>[f.id,f.name])],v);
const k7=(name,sub,c)=>`<div class="lab" style="--c:${c}"><b>${esc(name)}</b><div class="win"><i></i><i></i></div><span>${esc(sub)}</span></div>`;
function drawLib(){
 const fs=Store.all('f').sort((a,b)=>a.name.localeCompare(b.name)),ss=Store.all('s').sort((a,b)=>b.updated-a.updated);
 if(folder!=='*'&&folder!==''&&!fs.some(f=>f.id===folder))folder='*';
 const inF=(s,f)=>f==='*'||(f===''?!fs.some(x=>x.id===s.folder):s.folder===f);
 const tabs=[['*','Todas'],...fs.map(f=>[f.id,f.name])];if(fs.length&&ss.some(s=>inF(s,'')))tabs.push(['','Sem pasta']);
 $('folders').innerHTML=tabs.map(([k,n])=>`<button data-f="${esc(k)}" aria-current="${k===folder}">${esc(n)}<small>${ss.filter(s=>inF(s,k)).length}</small></button>`).join('');
 const q=$('q').value.trim().toLowerCase(),list=ss.filter(s=>inF(s,folder)&&s.name.toLowerCase().includes(q)),cur=fs.find(f=>f.id===folder);
 $('shelf').innerHTML=(cur?`<div class="fh"><h2>${esc(cur.name)}</h2><button data-a="fren">Renomear pasta</button><button data-a="fdel">Excluir pasta</button></div>`:'')+
 (list.length?`<div class="k7s">${list.map(s=>`<div class="k7" data-s="${esc(s.id)}"><button class="t" data-a="open">${k7(s.name,`${fmt(songLen(s))} · ${s.tracks.length} ${s.tracks.length===1?'faixa':'faixas'}`,COL[(s.color|0)%6])}</button><div class="m"><button data-a="edit">Editar</button><button data-a="dup">Duplicar</button><button data-a="del">Excluir</button></div></div>`).join('')}</div>`
 :q?'<div class="empty"><h2>Nada encontrado</h2><p>Nenhuma música tem esse nome aqui.</p></div>'
 :`<div class="empty"><div class="k7"><div class="t">${k7('Sua primeira música','Grave, toque e misture',COL[1])}</div></div><h2>${cur?'Esta pasta está vazia':'Nenhuma música ainda'}</h2><p>Crie uma música em branco ou com uma base de bateria, baixo e acordes já pronta para gravar por cima.</p><button class="pri" data-a="new">Nova música</button></div>`);
}
async function newSong(){
 const r=await ask('Nova música',`<label>Nome<input name="name" id="nName" maxlength="80" value="Música ${Store.all('s').length+1}" required></label><label>Pasta<select name="folder" id="nFolder">${folderOpts(folder==='*'?'':folder)}</select></label><label>Tempo máximo<select name="max" id="nMax">${maxOpts(pref('max')||5)}</select><small>Quanto mais longa a música, menos faixas. Dá para mudar depois.</small></label><label>Começar com<select name="style" id="nStyle"><option value="">Em branco</option>${opt(Object.entries(STYLES).map(([k,s])=>[k,'Base de '+s.n]))}</select><small>A base traz bateria, baixo e acordes. Dá para mudar tudo depois.</small></label>`,'Criar');
 if(!r)return;
 pref('max',+r.max);const st=STYLES[r.style],s={id:uid(),t:'s',max:+r.max,name:r.name.trim()||'Sem nome',folder:r.folder,bpm:st?.bpm||100,color:Store.all('s').length%6,created:Date.now(),tracks:[],audio:{}};
 if(st){
  const d=mkTrack(s,'drum'),b=mkTrack(s,'synth'),c=mkTrack(s,'synth');d.kit=st.kit;b.inst='baixo';b.name='Baixo';c.name='Acordes';c.inst='eletrico';c.rev=.25;c.vol=.7;
  d.clips.push({id:uid(),s:0,len:32,pl:4,ph:0,pat:{...st.p}});
  b.clips.push({id:uid(),s:0,len:32,pl:16,ph:0,notes:progression('I V vi IV',0,true)});
  c.clips.push({id:uid(),s:0,len:32,pl:16,ph:0,notes:progression('I V vi IV',0)});
 }
 Store.save(s);openSong(s.id);
}
$('newSong').onclick=newSong;$('q').oninput=drawLib;
$('newFolder').onclick=async()=>{const r=await ask('Nova pasta','<label>Nome<input name="name" id="fName" maxlength="60" required></label>','Criar');if(r?.name.trim()){const f={id:uid(),t:'f',name:r.name.trim()};folder=f.id;pref('folder',folder);Store.save(f);drawLib()}};
$('folders').onclick=e=>{const b=e.target.closest('button');if(b){folder=b.dataset.f;pref('folder',folder);drawLib()}};
$('shelf').onclick=async e=>{
 const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;
 if(a==='new')return newSong();
 const f=Store.items.get(folder);
 if(a==='fren'){const r=await ask('Renomear pasta',`<label>Nome<input name="name" id="fName" maxlength="60" value="${esc(f.name)}" required></label>`);if(r?.name.trim())Store.save({...f,name:r.name.trim()})}
 else if(a==='fdel'){if(await ask('Excluir a pasta?',`<p>As músicas de “${esc(f.name)}” não são apagadas: elas ficam em “Sem pasta”.</p>`,'Excluir pasta',1)){for(const s of Store.all('s'))if(s.folder===f.id)Store.save({...clone(s),folder:''});Store.remove(f.id);folder='*'}}
 else{
  const s=Store.items.get(e.target.closest('[data-s]').dataset.s);
  if(a==='open')return openSong(s.id);
  if(a==='edit'){const r=await ask('Editar música',`<label>Nome<input name="name" id="nName" maxlength="80" value="${esc(s.name)}" required></label><label>Pasta<select name="folder" id="nFolder">${folderOpts(s.folder)}</select></label>`);if(r)Store.save({...clone(s),name:r.name.trim()||s.name,folder:r.folder})}
  if(a==='dup')Store.save({...clone(s),id:uid(),name:s.name+' (cópia)',created:Date.now()});
  if(a==='del'&&await ask('Excluir a música?',`<p>“${esc(s.name)}” e as gravações dela serão apagadas para sempre.</p>`,'Excluir música',1))Store.remove(s.id);
 }
 drawLib();
};

/* ---------- estado do estúdio ---------- */
let S=null,sel=null,selC=null,pps=pref('pps')||40,ctx=null,G=null,undoS=[],redoS=[],saveT,loopOn=false,loopR=null,snap=true,met=false,phPos=0,dur16=1,oct=60;
const bufs=new Map(),peaks=new Map(),pendA=new Set(),missing=new Set();
const mic=Object.assign({dev:'',echo:false,lat:0,count:true},pref('mic')||{});
const spb=()=>60/S.bpm,isA=t=>t.kind==='audio';
const cs=(t,c)=>isA(t)?c.s:c.s*spb(),cd=(t,c)=>isA(t)?c.dur:c.len*spb();
const tOf=id=>S.tracks.find(t=>t.id===id),cOf=()=>{const t=tOf(sel),c=t?.clips.find(c=>c.id===selC);return c?[t,c]:[t,null]};
const ac=()=>{if(!ctx){ctx=new(window.AudioContext||webkitAudioContext)({latencyHint:'interactive'});G=makeGraph(ctx)}if(ctx.state!=='running')ctx.resume();return ctx};
function mkTrack(s,kind,name){
 const base={audio:'Áudio',drum:'Bateria',synth:'Sintetizador'}[kind],n=s.tracks.filter(t=>t.kind===kind).length;
 const used=s.tracks.map(t=>t.color),t={id:uid(),kind,name:name||(kind==='audio'?`${base} ${n+1}`:n?`${base} ${n+1}`:base),color:[0,1,2,3,4,5].find(c=>!used.includes(c))??s.tracks.length%6,vol:.8,pan:0,rev:0,mute:false,solo:false,fx:'limpo',clips:[]};
 if(kind==='drum')t.kit='acustica';if(kind==='synth')t.inst='piano';s.tracks.push(t);return t;
}
const snapState=()=>JSON.stringify([S.tracks,S.bpm,S.max]);
const room=()=>LIMITS[S.max]-S.tracks.length;
const full=()=>room()>0?false:(toast(`Com ${S.max} minutos, a música aceita até ${LIMITS[S.max]} faixas. Diminua o tempo máximo ou exclua uma faixa.`,7000),true);
function setMax(){MAX=S.max*60;$('max').innerHTML=maxOpts(S.max);$('maxT').textContent='de '+fmt(MAX);if(loopR&&loopR[1]*spb()>MAX+spb()*4){loopR=null;loopOn=false}phPos=Math.min(phPos,MAX)}
const mark=()=>{undoS.push(snapState());if(undoS.length>80)undoS.shift();redoS=[];btns()};
const btns=()=>{$('undo').disabled=!undoS.length;$('redo').disabled=!redoS.length};
function changed(audio=true,panel=true){save();drawTracks();if(panel)drawPanel();if(G)G.mix(S.tracks);if(audio&&P&&!R)play(pos())}
function save(){clearTimeout(saveT);$('st2').textContent='Salvando…';saveT=setTimeout(flush,600)}
async function flush(){clearTimeout(saveT);saveT=0;const s=S;if(!s)return;while(pendA.size)await Promise.allSettled([...pendA]);delete s.fresh;await Store.save(s)}
function hist(from,to){if(!from.length||R)return;to.push(snapState());[S.tracks,S.bpm,S.max]=JSON.parse(from.pop());setMax();drawRuler();setPh();if(!tOf(sel))sel=S.tracks[0]?.id;$('bpm').value=S.bpm;btns();loadAudio();changed()}
$('undo').onclick=()=>hist(undoS,redoS);$('redo').onclick=()=>hist(redoS,undoS);

function openSong(id){
 const it=Store.items.get(id);if(!it||it.deleted)return;
 S=clone(it);S.audio||={};if(!LIMITS[S.max])S.max=5;undoS=[];redoS=[];selC=null;sel=S.tracks[0]?.id;phPos=0;loopOn=false;loopR=null;setMax();missing.clear();G=ctx?makeGraph(ctx):null;
 $('lib').hidden=true;$('studio').hidden=false;$('sName').value=S.name;$('bpm').value=S.bpm;pref('open',id);$('tl').scrollTo(0,0);
 btns();drawRuler();drawTracks();drawPanel();setPh();loadAudio();
}
async function closeSong(){
 if(R)await stopRec();stop();if(saveT||pendA.size)await flush();
 const s=S;S=null;pref('open',null);bufs.clear();peaks.clear();$('studio').hidden=true;$('lib').hidden=false;drawLib();
 // apaga gravações que não são mais usadas
 const c=clone(Store.items.get(s.id));let ch=false;for(const[a,m]of Object.entries(c.audio||{}))if(!s.tracks.some(t=>t.clips.some(x=>x.aud===a))){await Store.dropAudio(a,m);delete c.audio[a];ch=true}
 if(ch&&!S)Store.save(c);
}
$('back').onclick=closeSong;$('sName').oninput=e=>{S.name=e.target.value.trim()||'Sem nome';save()};
async function loadAudio(){
 const s=S;
 for(const id of new Set(s.tracks.flatMap(t=>t.clips.map(c=>c.aud).filter(Boolean)))){
  if(bufs.has(id))continue;
  try{const m=s.audio[id]||{},x=await Store.getAudio(id,m);const b=await decode(ctx||(ctx=new(window.AudioContext||webkitAudioContext)({latencyHint:'interactive'}),G=makeGraph(ctx),ctx),await x.blob.arrayBuffer(),x.lame);if(S!==s)return;bufs.set(id,b);missing.delete(id);mkPeaks(id,b)}
  catch{if(S!==s)return;missing.add(id)}
  drawTracks();if(P&&!R)play(pos());
 }
}
function mkPeaks(id,b){const d=b.getChannelData(0),st=b.sampleRate/100,n=Math.ceil(d.length/st),p=new Float32Array(n);for(let i=0;i<n;i++){let m=0;for(let j=Math.floor(i*st),e=Math.min(d.length,(i+1)*st);j<e;j+=3)m=Math.max(m,Math.abs(d[j]));p[i]=m}peaks.set(id,p)}

/* ---------- reprodução ---------- */
let P=null;// {segs,cur,live,timer,metG}
const outLat=()=>ctx.outputLatency||ctx.baseLatency||0;
function pos(){if(!P)return phPos;const n=ctx.currentTime-outLat();let g=P.segs[0];for(const s of P.segs)if(s.at<=n)g=s;return clamp(g.p+Math.max(0,n-g.at),0,g.e)}
function* events(t,c,a,b,held){// eventos entre a e b, em batidas
 const S0=c.s-c.ph,E=Math.min(b,c.s+c.len),A=Math.max(a,c.s);if(E<=A)return;
 const evs=t.kind==='drum'?Object.entries(c.pat).flatMap(([k,p])=>[...p].map((x,i)=>x==='x'?{t:i/4,k,d:0}:0).filter(Boolean)):c.notes;
 for(let k=Math.floor((A-S0)/c.pl)-(held?1:0);S0+k*c.pl<E;k++)for(const v of evs){
  if(v.t>=c.pl)continue;let b0=S0+k*c.pl+v.t,d=Math.min(v.d,c.s+c.len-b0);
  if(held&&b0<A&&b0+d>A+.05&&b0>=c.s-1e-6&&v.d){d-=A-b0;b0=A}
  if(b0>=A-1e-6&&b0<E-1e-6)yield{...v,b:b0,d};
 }
}
function clipSrc(cx,g,c,from,to,at,keep){// agenda o pedaço do áudio c dentro de [from,to)
 const b=bufs.get(c.aud);if(!b)return;const a=Math.max(from,c.s),z=Math.min(to,c.s+c.dur);if(z-a<.005)return;
 const s=cx.createBufferSource(),v=cx.createGain(),w=at+a-from,d=z-a,f=Math.min(.008,d/3),gn=c.gain??1;s.buffer=b;
 v.gain.setValueAtTime(0,w);v.gain.linearRampToValueAtTime(gn,w+f);v.gain.setValueAtTime(gn,w+d-f);v.gain.linearRampToValueAtTime(0,w+d);
 s.connect(v).connect(g);s.start(w,c.off+a-c.s,d);keep?.(s);
}
function patEvents(cx,gr,t,c,a,b,seg,held,keep){
 const sp=spb(),g=gr.track(t).input;
 for(const v of events(t,c,a/sp,b/sp,held)){const w=Math.max(cx.currentTime,seg.at+v.b*sp-seg.p);const s=t.kind==='drum'?playDrum(cx,g,t.kit,v.k,w):playNote(cx,g,t.inst,v.n,w,Math.max(.05,v.d*sp),v.v);keep?.(s)}
}
function play(from,o={}){
 ac();stop(true);G.mix(S.tracks);
 const lp=loopOn&&loopR&&!o.rec,L=lp&&{a:loopR[0]*spb(),b:Math.min(MAX,loopR[1]*spb())};
 let p=from;if(L&&(p>=L.b-.02||p<L.a))p=L.a;
 const end=o.rec?MAX:L?L.b:songLen(S);if(!o.rec&&!L&&p>=end-.02)p=0;
 if(end<=0&&!o.rec){toast('A música ainda está vazia. Grave um áudio ou adicione uma bateria.');btnPlay();return}
 const live=new Set(),keep=s=>{live.add(s);s.onended=()=>live.delete(s)},mg=ctx.createGain();mg.gain.value=.5;mg.connect(ctx.destination);
 const at=ctx.currentTime+.08+(o.count||0)*spb();
 const click=(w,hi)=>{const os=ctx.createOscillator(),g=ctx.createGain();os.frequency.value=hi?1500:1000;g.gain.setValueAtTime(.6,w);g.gain.exponentialRampToValueAtTime(.001,w+.05);os.connect(g).connect(mg);os.start(w);os.stop(w+.06);keep(os)};
 for(let i=0;i<(o.count||0);i++)click(at-(o.count-i)*spb(),i%4===0);
 const seg=(p,e,at)=>{const s={p,e,at};for(const t of S.tracks)if(isA(t))for(const c of t.clips)clipSrc(ctx,G.track(t).input,c,p,e,at,keep);return s};
 const me=P={segs:[seg(p,end,at)],cur:p,live,mg,at};let first=true;
 const tick=()=>{
  if(P!==me)return;const hor=ctx.currentTime+(document.hidden?1.6:.22);
  for(let guard=0;guard<50;guard++){
   const g=me.segs.at(-1),to=Math.min(g.e,g.p+hor-g.at);
   if(to>me.cur){
    for(const t of S.tracks)if(!isA(t))for(const c of t.clips)patEvents(ctx,G,t,c,me.cur,to,g,first,keep);first=false;
    if(met)for(let b=Math.ceil(me.cur/spb()-1e-6);b*spb()<to-1e-6;b++)click(Math.max(ctx.currentTime,g.at+b*spb()-g.p),b%4===0);
    me.cur=to;
   }
   if(me.cur>=g.e-1e-9&&L&&L.b-L.a>.2){if(me.segs.length>3)me.segs.shift();me.segs.push(seg(L.a,L.b,g.at+g.e-g.p));me.cur=L.a;first=true;continue}
   if(!L&&ctx.currentTime-outLat()>g.at+g.e-g.p+.02){if(R)stopRec();else{stop();phPos=0;setPh()}}
   break;
  }
 };
 tick();me.timer=setInterval(tick,40);btnPlay();
}
function stop(keepPos){
 if(P){if(!keepPos)phPos=pos();clearInterval(P.timer);for(const s of P.live)try{s.stop()}catch{}P.mg.disconnect();P=null}
 btnPlay();
}
const btnPlay=()=>{$('play').innerHTML=`<i class="i-${P?'stop':'play'}"></i>`;$('play').ariaLabel=P?'Parar':'Tocar'};
const toggle=()=>R?stopRec():P?stop():play(phPos);
const seek=t=>{if(R)return;phPos=clamp(t,0,MAX);if(P)play(phPos);setPh()};
$('play').onclick=toggle;$('home').onclick=()=>{seek(0);$('tl').scrollLeft=0};
const hw=()=>parseInt(getComputedStyle(document.documentElement).getPropertyValue('--hw'));
let lastT='';
function setPh(){const p=pos(),x=p*pps;$('ph').style.transform=`translateX(${x}px)`;const s=fmt(p)+','+Math.floor(p%1*10);if(s!==lastT)$('time').firstChild.textContent=lastT=s;return x}
function frame(){
 if(S&&P){
  const x=setPh(),tl=$('tl'),w=tl.clientWidth-hw();if(!dragging&&(x-tl.scrollLeft>w*.9||x<tl.scrollLeft))tl.scrollLeft=Math.max(0,x-w*.15);
  const[t,c]=cOf();if(c&&t.kind==='drum'){const b=pos()/spb()-c.s,i=b>=0&&b<c.len?Math.floor(((b+c.ph)%c.pl)*4):-1;if(i!==frame.i){document.querySelectorAll('.seq .now').forEach(e=>e.classList.remove('now'));if(i>=0)document.querySelectorAll(`.seq [data-i="${i}"]`).forEach(e=>e.classList.add('now'));frame.i=i}}
  if(R?.kind==='audio')drawRec();
 }
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- gravação ---------- */
let R=null,starting=false;
const WK=`registerProcessor('cap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}process(i){const c=i[0][0];if(c){if(!this.n)this.t=currentTime;this.b.set(c,this.n);this.n+=c.length;if(this.n>=2048){this.port.postMessage({t:this.t,d:this.b.slice()});this.n=0}}return true}})`;
async function capture(stream,on){
 const src=ctx.createMediaStreamSource(stream),z=ctx.createGain();z.gain.value=0;let node;
 try{const u=URL.createObjectURL(new Blob([WK],{type:'text/javascript'}));if(!ctx.wk){await ctx.audioWorklet.addModule(u);ctx.wk=true}node=new AudioWorkletNode(ctx,'cap');node.port.onmessage=e=>on(e.data.t,e.data.d)}
 catch{node=ctx.createScriptProcessor(2048,1,1);node.onaudioprocess=e=>on(e.playbackTime-2*2048/ctx.sampleRate,e.inputBuffer.getChannelData(0).slice())}
 src.connect(node).connect(z).connect(ctx.destination);return()=>{src.disconnect();node.disconnect();z.disconnect();stream.getTracks().forEach(t=>t.stop())};
}
async function startRec(forceAudio){
 if(R||starting)return;ac();starting=true;
 let t=tOf(sel);const p0=P?pos():phPos;if(p0>=MAX-.5){starting=false;return toast('A gravação chegou ao tempo máximo. Aumente o tempo máximo ou volte o cursor.')}
 if(t?.kind==='synth'&&!forceAudio){
  stop();phPos=p0;R={kind:'synth',tr:t.id,p0,notes:[],on:new Map()};starting=false;recUI();play(p0,{rec:1,count:mic.count?4:0});R.at=P.at;return;
 }
 const fits=t=>t&&isA(t)&&!t.clips.some(c=>c.s+c.dur>p0+.05);
 if(!fits(t)&&full()){starting=false;return}
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('x');
  if(saveT)flush();// a permissão pode recarregar a página
  const c={echoCancellation:mic.echo,noiseSuppression:mic.echo,autoGainControl:false};if(mic.dev)c.deviceId={ideal:mic.dev};
  const stream=await navigator.mediaDevices.getUserMedia({audio:c});if(!S){stream.getTracks().forEach(t=>t.stop());starting=false;return}
  stop();phPos=p0;t=tOf(sel);
  mark();
  if(!fits(t)){t=mkTrack(S,'audio');sel=t.id}
  selC=null;const r={kind:'audio',tr:t.id,p0,blocks:[],pk:[]};
  r.lat=outLat()+(stream.getAudioTracks()[0].getSettings().latency||.01)+mic.lat/1000;
  r.close=await capture(stream,(at,d)=>{if(R!==r)return;r.blocks.push([at,d]);let m=0;for(let i=0;i<d.length;i+=4)m=Math.max(m,Math.abs(d[i]));if(r.at!=null&&at-r.lat>=r.at)r.pk.push(m)});
  R=r;starting=false;recUI();drawTracks();drawPanel();play(p0,{rec:1,count:mic.count?4:0});r.at=P.at;
 }catch(e){
  starting=false;
  toast(e?.name==='NotFoundError'?'Nenhum microfone encontrado. Conecte um ou use “Importar áudio”.':'O microfone não foi liberado. Permita o acesso, ou abra o estúdio no navegador do computador se estiver no aplicativo. “Importar áudio” funciona sem microfone.',9000);
 }
}
async function stopRec(){
 const r=R;if(!r||r.ending)return;r.ending=true;
 if(r.kind==='synth'){
  const e=pos();for(const n of[...r.on.keys()])liveOff(n);R=null;stop();phPos=r.p0;recUI();
  if(!r.notes.length){setPh();return toast('Nenhuma nota foi tocada.')}
  mark();const t=tOf(r.tr),s=Math.floor(r.p0/spb()/4)*4,len=Math.max(4,Math.min(Math.ceil((e/spb()-s)/4-.05)*4,Math.floor(MAX/spb())-s));
  const c={id:uid(),s,len,pl:len,ph:0,notes:r.notes.map(n=>{let a=n.a/spb()-s,d=(n.z-n.a)/spb();if(snap){a=Math.round(a*4)/4;d=Math.max(.25,Math.round(d*4)/4)}return{t:Math.max(0,a),d,n:n.n,v:.8}}).filter(n=>n.t<len)};
  t.clips.push(c);sel=t.id;selC=c.id;changed();setPh();return;
 }
 const e=Math.min(MAX,pos()),want=e-r.p0;
 await new Promise(ok=>setTimeout(ok,r.lat*1000+90));r.close();R=null;stop();phPos=r.p0;recUI();setPh();
 const sr=ctx.sampleRate,z=r.at+r.lat,n=Math.floor(want*sr);
 if(want<.15||!r.blocks.length){hist(undoS,[]);return toast('Gravação muito curta.')}
 const b=ctx.createBuffer(1,n,sr),out=b.getChannelData(0);let w=Math.round((r.blocks[0][0]-z)*sr),m=0;
 for(const[,d]of r.blocks){for(let i=Math.max(0,-w);i<d.length&&w+i<n;i++){out[w+i]=d[i];const v=Math.abs(d[i]);if(v>m)m=v}w+=d.length}
 if(m<.002)toast('A gravação saiu em silêncio. Confira o microfone escolhido.',7000);
 addAudio(tOf(r.tr),b,r.p0,{gain:m>.002?+clamp(.75/m,.5,6).toFixed(2):1});
}
// Guarda o original (WAV de 24 bits ou o arquivo importado). O MP3 menor só é feito onde existe nuvem.
async function keepAudio(id,b,raw,prog){
 navigator.storage?.persist?.().catch(()=>{});raw||=await encodeWav(b);
 if(!window.claude?.use){await Store.putAudio(id,undefined,raw);return{n:Store.chunks(raw.size),type:raw.type,lame:false}}
 const mp3=await encodeMp3(b,b.numberOfChannels>1?160:96,prog);await Store.putAudio(id,mp3,raw);return{n:Store.chunks(mp3.size),type:'audio/mpeg',lame:true};
}
// Coloca o som na faixa na hora e guarda o arquivo em segundo plano
function addAudio(t,b,s,o={}){
 const id=uid(),c={id:uid(),aud:id,s,off:0,dur:Math.min(b.duration,MAX-s),gain:o.gain??1};
 bufs.set(id,b);mkPeaks(id,b);t.clips.push(c);sel=t.id;selC=c.id;const song=S;
 const job=(async()=>{
  song.audio[id]=await keepAudio(id,b,o.raw);
 })();
 pendA.add(job);job.catch(()=>toast('Não foi possível guardar este áudio. Baixe a música antes de fechar.',9000)).finally(()=>pendA.delete(job));
 changed();
}
function recUI(){$('rec').classList.toggle('on',!!R);$('recL').textContent=R?'Parar gravação':tOf(sel)?.kind==='synth'?'Gravar teclado':'Gravar áudio';for(const i of['bpm','max','exp','undo','redo','home'])$(i).disabled=!!R;if(!R)btns()}
function drawRec(){
 const e=document.querySelector('.rc');if(!e||R.at==null)return;const w=Math.max(4,(pos()-R.p0)*pps);e.style.width=w+'px';
 if(R.pk.length===R.dn)return;R.dn=R.pk.length;drawWave(e.querySelector('canvas'),w,i=>R.pk[Math.floor(i*R.pk.length)]*2||0,'#fff');
}
$('rec').onclick=()=>R?stopRec():startRec();
addEventListener('beforeunload',e=>{if(R||pendA.size||saveT)e.preventDefault()});
addEventListener('pagehide',()=>{if(S&&saveT&&!pendA.size)Store.save(S)});

/* ---------- linha do tempo ---------- */
function drawRuler(){
 const bar=spb()*4*pps,every=[1,2,4,8,16].find(k=>k*bar>=46)||32;let h='';
 if(loopOn&&loopR)h=`<div class="lp" style="left:${loopR[0]*spb()*pps}px;width:${(loopR[1]-loopR[0])*spb()*pps}px"></div>`;
 for(let i=0;i*bar<MAX*pps;i+=every)h+=`<span style="left:${i*bar}px">${i+1}</span>`;
 $('rul').innerHTML=h;$('inner').style.width=hw()+MAX*pps+'px';$('tl').style.setProperty('--bar',bar+'px');$('loop').ariaPressed=loopOn;
}
function drawWave(cv,w,f,col='#2b0a1b'){
 const W=cv.width=Math.min(6000,Math.max(8,Math.round(w))),H=cv.height=60,g=cv.getContext('2d');g.fillStyle=col;
 for(let x=0;x<W;x+=3){const v=Math.min(1,f(x/W));g.fillRect(x,30-v*29,2,Math.max(1.5,v*58))}
}
function drawPat(cv,t,c,w){
 const W=cv.width=Math.min(6000,Math.max(8,Math.round(w))),H=cv.height=60,g=cv.getContext('2d');g.fillStyle='#2b0a1b';
 const ns=t.kind==='synth'?c.notes.map(n=>n.n):[],lo=Math.min(...ns),hi=Math.max(...ns,lo+8),ks=SOUNDS.map(s=>s[0]);
 for(const v of events(t,c,c.s,c.s+c.len)){const x=(v.b-c.s)/c.len*W;if(v.k)g.fillRect(x,54-ks.indexOf(v.k)*6.3,Math.max(2,Math.min(6,.18/c.len*W)),5);else g.fillRect(x,54-(v.n-lo)/(hi-lo)*48,Math.max(2,v.d/c.len*W-1.5),4)}
}
function drawTracks(){
 if(!S)return;const solo=S.tracks.some(t=>t.solo);
 $('tracks').innerHTML=S.tracks.map(t=>`<div class="tr ${t.id===sel?'sel':''} ${(solo?!t.solo:t.mute)?'off':''}" data-t="${esc(t.id)}" style="--c:${COL[t.color%6]}"><div class="hd"><button class="nm" title="Abrir opções da faixa">${esc(t.name)}</button><div><button class="so" aria-pressed="${!!t.solo}" title="Ouvir só esta faixa">Só</button><button class="mu" aria-pressed="${!!t.mute}" title="Silenciar esta faixa">Mudo</button><input class="vol" type="range" min="0" max="1.2" step=".01" value="${+t.vol}" aria-label="Volume de ${esc(t.name)}"></div></div><div class="lane" style="background-size:var(--bar) 100%">${t.clips.map(c=>`<div class="cl ${c.id===selC?'s':''}" data-c="${esc(c.id)}" style="left:${cs(t,c)*pps}px;width:${Math.max(6,cd(t,c)*pps)}px"><canvas></canvas><em>${isA(t)?missing.has(c.aud)?'Áudio não encontrado':!bufs.has(c.aud)?'Carregando…':esc(t.name):esc(t.kind==='drum'?KITS[t.kit]:INSTS[t.inst]?.n||'')}</em><u class="l"></u><u class="r"></u></div>`).join('')}${R?.kind==='audio'&&R.tr===t.id?`<div class="cl rc" style="left:${R.p0*pps}px;width:4px"><canvas></canvas><em>Gravando</em></div>`:''}</div></div>`).join('')||'<div class="hint"><b>Comece por aqui</b><p>Toque em “Gravar áudio” para a primeira voz ou instrumento. Cada nova gravação vira outra barra, e você ouve as anteriores enquanto grava.</p><p>Use fones para o som das outras faixas não entrar no microfone.</p></div>';
 for(const t of S.tracks)for(const c of t.clips)paint(t,c);
 recUI();
}
function paint(t,c){
 const e=document.querySelector(`[data-c="${c.id}"] canvas`);if(!e)return;const w=cd(t,c)*pps;
 if(!isA(t))return drawPat(e,t,c,w);const p=peaks.get(c.aud);if(!p)return;
 const st=c.dur*100/Math.max(1,Math.min(6000,w));drawWave(e,w,x=>{const i=Math.floor((c.off+x*c.dur)*100);let m=0;for(let j=i;j<i+Math.max(1,st*3);j++)m=Math.max(m,p[j]||0);return m*(c.gain??1)});
}
let dragging=null;
const grid=t=>snap?Math.round(t/spb())*spb():t;
$('tracks').addEventListener('click',e=>{
 const row=e.target.closest('.tr');if(!row)return;const t=tOf(row.dataset.t);
 if(e.target.closest('.so')){t.solo=!t.solo;return changed(false,false)}
 if(e.target.closest('.mu')){t.mute=!t.mute;return changed(false,false)}
 if(e.target.closest('.nm')){sel=t.id;if(!t.clips.some(c=>c.id===selC))selC=t.clips[0]?.id;drawTracks();drawPanel()}
});
$('tracks').addEventListener('input',e=>{if(e.target.matches('.vol')){const t=tOf(e.target.closest('.tr').dataset.t);t.vol=+e.target.value;if(G)G.mix(S.tracks);save()}});
$('tracks').addEventListener('pointerdown',e=>{
 const lane=e.target.closest('.lane');if(!lane||e.button||R)return;const row=lane.closest('.tr'),t=tOf(row.dataset.t),el=e.target.closest('.cl'),sx=e.clientX,sy=e.clientY;
 if(!el){const up=u=>{removeEventListener('pointerup',up);removeEventListener('pointercancel',up);if(u.type==='pointerup'&&Math.hypot(u.clientX-sx,u.clientY-sy)<6){sel=t.id;selC=null;seek(grid((u.clientX-lane.getBoundingClientRect().left)/pps));drawTracks();drawPanel()}};addEventListener('pointerup',up);addEventListener('pointercancel',up);return}
 const c=t.clips.find(c=>c.id===el.dataset.c),was=clone(c),wasS=snapState(),side=e.target.matches('.l')?'l':e.target.matches('.r')?'r':'m',touchPick=e.pointerType==='touch'&&selC!==c.id,s0=cs(t,was),d0=cd(t,was),k=isA(t)?1:spb();let moved=false;
 dragging=c;
 const mv=u=>{
  if(touchPick)return;const dx=(u.clientX-sx)/pps;if(!moved&&Math.abs(u.clientX-sx)<4)return;moved=true;
  if(side==='m')c.s=clamp(grid(s0+dx),0,MAX-d0)/k;
  else if(side==='r'){let z=grid(s0+d0+dx);z=clamp(z,s0+Math.max(.1,isA(t)?.1:spb()/4),MAX);if(isA(t))c.dur=Math.min(z-s0,(bufs.get(c.aud)?.duration||was.off+was.dur)-was.off);else c.len=(z-s0)/k}
  else{let a=clamp(grid(s0+dx),Math.max(0,isA(t)?s0-was.off:0),s0+d0-.1);const d=a-s0;c.s=a/k;if(isA(t)){c.off=was.off+d;c.dur=was.dur-d}else{c.len=was.len-d/k;c.ph=(((was.ph+d/k)%c.pl)+c.pl)%c.pl}}
  el.style.left=cs(t,c)*pps+'px';el.style.width=cd(t,c)*pps+'px';if(side!=='m')paint(t,c);
 };
 const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);dragging=null;
  sel=t.id;selC=c.id;if(moved){undoS.push(wasS);redoS=[];btns();changed()}else{drawTracks();drawPanel()}};
 addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
});
$('rul').addEventListener('pointerdown',e=>{
 if(R)return;const L=$('rul').getBoundingClientRect().left,b=x=>clamp((x-L)/pps,0,MAX)/spb(),x0=e.clientX;let m=false;dragging=1;
 const mv=u=>{if(!m&&Math.abs(u.clientX-x0)<8)return;m=true;const a=b(x0),z=b(u.clientX);loopR=[Math.floor(Math.min(a,z)/4)*4,Math.ceil(Math.max(a,z)/4)*4];loopOn=true;drawRuler()};
 const up=u=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);dragging=null;if(!m&&u.type==='pointerup')seek(grid(b(x0)*spb()));else if(m&&P)play(pos())};
 addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
});
const zoom=f=>{const tl=$('tl'),c=tl.scrollLeft/pps;pps=clamp(pps*f,3,160);pref('pps',pps);drawRuler();drawTracks();setPh();tl.scrollLeft=c*pps};
$('zi').onclick=()=>zoom(1.5);$('zo').onclick=()=>zoom(1/1.5);
$('met').onclick=()=>{met=!met;$('met').ariaPressed=met};
$('snap').onclick=()=>{snap=!snap;$('snap').ariaPressed=snap};
$('loop').onclick=()=>{if(R)return;loopOn=!loopOn;if(loopOn&&!loopR){const[t,c]=cOf(),a=c?Math.floor(cs(t,c)/spb()/4)*4:0;loopR=[a,a+(c?Math.max(4,Math.ceil(cd(t,c)/spb()/4)*4):16)]}drawRuler();if(P)play(pos())};
$('bpm').onchange=e=>{const v=clamp(Math.round(+e.target.value)||S.bpm,40,220);e.target.value=v;if(v===S.bpm)return;const over=S.tracks.some(t=>!isA(t)&&t.clips.some(c=>(c.s+c.len)*60/v>MAX+.01));if(over){e.target.value=S.bpm;return toast('Nesse tempo a música passaria do tempo máximo. Aumente o tempo máximo ou encurte as barras.')}mark();S.bpm=v;drawRuler();changed();if(S.tracks.some(t=>isA(t)&&t.clips.length))toast('Os áudios gravados continuam na velocidade original.')};
async function devs(){try{return(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'&&d.deviceId)}catch{return[]}}
$('max').onchange=e=>{
 const m=+e.target.value,n=S.tracks.length,len=songLen(S),back=t=>{e.target.value=S.max;toast(t,7000)};
 if(m*60<len-.01)return back(`A música já tem ${fmt(len)}. Encurte as barras antes de escolher ${m} minutos.`);
 if(m>S.max&&n>LIMITS[m])return back(`Com ${m} minutos cabem ${LIMITS[m]} faixas, e esta música tem ${n}. Exclua ${n-LIMITS[m]} para aumentar.`);
 mark();S.max=m;setMax();drawRuler();setPh();changed();
};
$('opts').onclick=async()=>{
 const d=await devs(),r=await ask('Microfone e gravação',`<label>Microfone<select name="dev" id="mDev">${opt([['','Padrão do aparelho'],...d.filter(x=>x.label).map(x=>[x.deviceId,x.label])],mic.dev)}</select></label><label class="ck"><input type="checkbox" name="count" id="mCount" ${mic.count?'checked':''}>Contar 4 batidas antes de gravar</label><label class="ck"><input type="checkbox" name="echo" id="mEcho" ${mic.echo?'checked':''}>Estou sem fones (reduzir eco)</label><label>Ajuste de atraso (ms)<input type="number" name="lat" id="mLat" min="-300" max="500" value="${+mic.lat}"><small>Se a voz gravada soa atrasada em relação à base, aumente. Se soa adiantada, diminua. Fones Bluetooth costumam pedir 100 a 250.</small></label>`);
 if(r){Object.assign(mic,{dev:r.dev,count:!!r.count,echo:!!r.echo,lat:clamp(+r.lat||0,-300,500)});pref('mic',mic)}
};

/* ---------- adicionar ---------- */
document.querySelector('.add').onclick=e=>{
 const k=e.target.dataset.add;if(!k||R)return;
 if(k==='rec')return startRec(true);
 if(k==='file')return $('file').click();
 if(full())return;mark();const t=mkTrack(S,k);sel=t.id;addClip(t);changed();
};
function addClip(t){
 const s=Math.floor(phPos/spb()/4+.01)*4,max=Math.floor(MAX/spb()),len=Math.min(16,max-s);if(len<1)return;
 const free=!t.clips.some(c=>c.s<s+len&&c.s+c.len>s),at=free?s:Math.max(...t.clips.map(c=>c.s+c.len));if(at>=max)return toast('Não cabe mais nada nesta faixa.');
 const c={id:uid(),s:at,len:Math.min(16,max-at),pl:t.kind==='drum'?4:16,ph:0};if(t.kind==='drum')c.pat={...STYLES.pop.p};else c.notes=[];t.clips.push(c);selC=c.id;
}
async function importFiles(fs){
 const song=S;ac();
 for(const f of fs)try{
  if(full())return;
  toast('Abrindo '+f.name+'…',60000);const bytes=await f.arrayBuffer(),copy=bytes.slice(0);let b=await ctx.decodeAudioData(bytes);if(S!==song||full())return;
  if(b.duration>MAX){const n=MAX*b.sampleRate,x=ctx.createBuffer(b.numberOfChannels,n,b.sampleRate);for(let c=0;c<b.numberOfChannels;c++)x.copyToChannel(b.getChannelData(c).subarray(0,n),c);b=x;toast(`O áudio foi cortado em ${S.max} minutos, o tempo máximo da música.`)}else toast('Áudio adicionado.');
  mark();addAudio(mkTrack(S,'audio',f.name.replace(/\.[^.]+$/,'').slice(0,40)),b,0,{raw:new Blob([copy],{type:f.type||'audio/mpeg'})});
 }catch{toast('Não consegui abrir “'+f.name+'”. Use MP3, WAV, OGG ou M4A.',7000)}
}
$('file').onchange=e=>{importFiles([...e.target.files]);e.target.value=''};
$('tl').ondragover=e=>e.preventDefault();$('tl').ondrop=e=>{e.preventDefault();if(!R)importFiles([...e.dataTransfer.files])};

/* ---------- painel de edição ---------- */
function drawPanel(){
 const el=$('panel'),[t,c]=S?cOf():[];if(!t){el.innerHTML='';return}
 const old=el.querySelector('.roll'),sc=old&&old.dataset.c===selC?[old.scrollLeft,old.scrollTop]:null;frame.i=-1;
 const rng=(k,n,v,a,b,s)=>`<label class="w"><span>${n} <output>${unit(k,v)}</output></span><input type="range" id="p-${k}" data-p="${k}" min="${a}" max="${b}" step="${s}" value="${+v}"></label>`;
 let h=`<div class="row trk"><label>Faixa<input id="p-name" data-p="name" value="${esc(t.name)}" maxlength="40"></label>`+
 (t.kind==='drum'?`<label>Bateria<select id="p-kit" data-p="kit">${opt(Object.entries(KITS),t.kit)}</select></label>`:'')+
 (t.kind==='synth'?`<label>Som<select id="p-inst" data-p="inst">${opt(Object.entries(INSTS).map(([k,i])=>[k,i.n]),t.inst)}</select></label>`:'')+
 `<label>Efeito<select id="p-fx" data-p="fx">${opt(Object.entries(FX),t.fx)}</select></label>${rng('vol','Volume',t.vol,0,1.2,.01)}${rng('rev','Ambiente',t.rev,0,1,.01)}${rng('pan','Lado (E/D)',t.pan,-1,1,.05)}<button data-eq aria-pressed="${eqOpen}">Equalizador</button><button data-b="stem">Baixar faixa</button><button data-b="deltr">Excluir faixa</button></div>`+(eqOpen?`<div class="row trk eq"><label>Ajuste pronto<select id="p-eqp" data-eqp><option value="">Escolher…</option>${opt(Object.entries(EQS).map(([k,e])=>[k,e[0]]))}</select></label>${rng('low','Graves',t.low||0,-12,12,.5)}${rng('mid','Médios',t.mid||0,-12,12,.5)}${rng('high','Agudos',t.high||0,-12,12,.5)}${rng('comp','Compressor',t.comp||0,0,1,.05)}</div>`:'');
 if(c){
  h+=`<div class="row">`;
  if(isA(t))h+=`<label class="w">Volume da barra<input type="range" id="c-gain" data-g min="0" max="6" step=".05" value="${+(c.gain??1)}"></label>`;
  if(t.kind==='drum')h+=`<label>Ritmo pronto<select id="c-sty" data-sty><option value="">Escolher…</option>${opt(Object.entries(STYLES).map(([k,s])=>[k,s.n]))}</select></label><label>Padrão<select id="c-pl" data-pl>${opt([['4','1 compasso'],['8','2 compassos'],['16','4 compassos']],String(c.pl))}</select></label><button data-b="clear">Limpar</button>`;
  if(t.kind==='synth')h+=`<label>Acordes prontos<select id="c-prog" data-prog><option value="">Escolher…</option>${opt(Object.keys(PROGS).map(k=>[k,k]))}</select></label><label>Tom<select id="c-key" data-key>${opt(NOTES.map((n,i)=>[String(i),n+' maior']),String(c.key||0))}</select></label><label>Duração da nota<select id="c-dur" data-dur>${opt([['.25','Curta (1/4 de batida)'],['.5','Meia batida'],['1','1 batida'],['2','2 batidas'],['4','1 compasso']],String(dur16).replace(/^0/,''))}</select></label><button data-b="clear">Limpar</button>`;
  h+=`<button data-b="split">Cortar no cursor</button><button data-b="dup">Duplicar barra</button>${isA(t)?'':'<button data-b="fill">Repetir até o fim</button>'}<button data-b="delc">Excluir barra</button></div>`;
  if(t.kind==='drum'){const n=c.pl*4;h+=`<div class="seq" style="--n:${n};--c:${COL[t.color%6]}">${SOUNDS.map(([k,l])=>`<div data-k="${k}"><button class="dn" title="Ouvir ${l}">${l}</button>${Array.from({length:n},(_,i)=>`<button data-i="${i}" class="${i%4?'':'q'}" aria-pressed="${c.pat[k]?.[i]==='x'}" aria-label="${l}, passo ${i+1}"></button>`).join('')}</div>`).join('')}</div>`}
  if(t.kind==='synth')h+=`<div class="roll" data-c="${esc(c.id)}" style="--c:${COL[t.color%6]}"><div style="width:${56+c.pl*SW*4}px;height:${61*20}px"><div class="k">${Array.from({length:61},(_,i)=>{const n=96-i;return`<span class="${[1,3,6,8,10].includes(n%12)?'b':''}">${NOTES[n%12]}${Math.floor(n/12)-1}</span>`}).join('')}</div><div class="g" style="width:${c.pl*SW*4}px;height:${61*20}px;background:repeating-linear-gradient(90deg,var(--mut) 0 1px,transparent 1px ${SW*16}px),repeating-linear-gradient(90deg,var(--line) 0 1px,transparent 1px ${SW*4}px),repeating-linear-gradient(var(--line) 0 1px,transparent 1px 20px)">${c.notes.map((n,i)=>`<u data-n="${i}" style="${nst(n)}"></u>`).join('')}</div></div></div>`;
 }else h+=`<div class="row">${isA(t)?'<span>Toque em uma barra para cortar, duplicar ou mudar o volume dela.</span>':'<button data-b="addc">Nova barra no cursor</button>'}</div>`;
 if(t.kind==='synth')h+=keysHtml(t);
 el.innerHTML=h;const ro=el.querySelector('.roll');
 if(ro){if(sc)[ro.scrollLeft,ro.scrollTop]=sc;else{const m=c.notes.length?c.notes.reduce((a,n)=>a+n.n,0)/c.notes.length:64;ro.scrollTop=(96-m)*20-110}}
}
let eqOpen=false;const unit=(k,v)=>['low','mid','high'].includes(k)?(v>0?'+':'')+String(+v).replace('.',',')+' dB':k==='comp'?Math.round(v*100)+'%':'';
const SW=22,nst=n=>`left:${n.t*4*SW}px;top:${(96-n.n)*20}px;width:${Math.max(8,n.d*4*SW-1)}px`;
$('panel').addEventListener('input',e=>{
 const[t,c]=cOf(),p=e.target.dataset;
 if(p.p&&e.target.type==='range'){const was=t.comp>0;t[p.p]=+e.target.value;e.target.closest('label').querySelector('output').textContent=unit(p.p,t[p.p]);ac();G.mix(S.tracks);if(P&&!R&&was!==(t.comp>0))play(pos());const v=document.querySelector(`[data-t="${t.id}"] .vol`);if(p.p==='vol'&&v)v.value=t.vol;save()}
 else if(p.p==='name'){t.name=e.target.value||'Faixa';document.querySelector(`[data-t="${t.id}"] .nm`).textContent=t.name;save()}
 else if('g'in p){c.gain=+e.target.value;paint(t,c);save()}
});
$('panel').addEventListener('change',e=>{
 const[t,c]=cOf(),p=e.target.dataset,v=e.target.value;
 if(e.target.tagName==='SELECT'){
  if('dur'in p){dur16=+v;return}
  if(v==='')return;mark();
  if(p.p)t[p.p]=v;
  if('eqp'in p)[,t.low,t.mid,t.high,t.comp]=EQS[v];
  if('sty'in p){const s=STYLES[v];c.pat={};for(const k in s.p)c.pat[k]=s.p[k].repeat(c.pl/4);t.kit=s.kit}
  if('pl'in p){const n=+v*4;for(const k in c.pat)c.pat[k]=c.pat[k].repeat(16).slice(0,n);c.pl=+v;c.ph=0;c.len=Math.max(c.len,Math.min(+v,Math.floor(MAX/spb())-c.s))}
  if('key'in p){const d=+v-(c.key||0);c.key=+v;c.notes.forEach(n=>n.n=clamp(n.n+d,36,96))}
  if('prog'in p){c.notes=progression(v,c.key||0,t.inst==='baixo');c.pl=16;c.ph=0;c.len=Math.max(c.len,Math.min(16,Math.floor(MAX/spb())-c.s))}
  changed();
 }else if('g'in p&&P)play(pos());
});
$('panel').addEventListener('click',async e=>{
 const[t,c]=cOf(),b=e.target.closest('button');if(!b||R)return;if('eq'in b.dataset){eqOpen=!eqOpen;return drawPanel()}const a=b.dataset.b,row=b.closest('[data-k]');
 if(row){
  if(b.dataset.i===undefined){ac();G.mix(S.tracks);playDrum(ctx,G.track(t).input,t.kit,row.dataset.k,ctx.currentTime);return}
  if(b.dragged){b.dragged=0;return}setStep(b,b.ariaPressed!=='true',true);return;
 }
 if(!a)return;
 if(a==='stem')return exportMix(t.id);
 if(a==='deltr'){mark();S.tracks=S.tracks.filter(x=>x!==t);sel=S.tracks[0]?.id;selC=null;toast('Faixa excluída. Use ↶ para desfazer.')}
 if(a==='addc'){mark();addClip(t)}
 if(a==='clear'){mark();if(c.pat)c.pat={};else c.notes=[]}
 if(a==='delc'){mark();t.clips=t.clips.filter(x=>x!==c);selC=null}
 if(a==='dup'){const k=isA(t)?1:spb(),d=isA(t)?c.dur:c.len;if((c.s+2*d)*k>MAX+.01)return toast('A cópia passaria do tempo máximo da música.');mark();const n={...clone(c),id:uid(),s:c.s+d};t.clips.push(n);selC=n.id}
 if(a==='fill'){const e=Math.max(...S.tracks.flatMap(x=>x.clips.filter(y=>y!==c).map(y=>cs(x,y)+cd(x,y))),0)/spb(),nx=Math.min(...t.clips.filter(x=>x.s>c.s).map(x=>x.s),Infinity),z=Math.min(Math.ceil(e/4-.01)*4,nx,MAX/spb());if(z<=c.s+c.len)return toast('Esta barra já vai até o fim da música.');mark();c.len=z-c.s}
 if(a==='split'){const p=pos(),s=cs(t,c),d=cd(t,c);if(p<=s+.05||p>=s+d-.05)return toast('Coloque o cursor no meio da barra para cortar.');mark();const k=(p-s)/(isA(t)?1:spb()),n={...clone(c),id:uid(),s:c.s+k};if(isA(t)){n.off=c.off+k;n.dur=c.dur-k;c.dur=k}else{n.len=c.len-k;n.ph=(c.ph+k)%c.pl;c.len=k}t.clips.push(n);selC=n.id}
 changed();
});
function setStep(b,on,first){
 const[t,c]=cOf(),k=b.closest('[data-k]').dataset.k,i=+b.dataset.i;if((b.ariaPressed==='true')===on)return;if(first)mark();
 const p=[...(c.pat[k]||'').padEnd(c.pl*4,'.')];p[i]=on?'x':'.';c.pat[k]=p.join('');b.ariaPressed=on;
 if(on&&!P){ac();G.mix(S.tracks);playDrum(ctx,G.track(t).input,t.kit,k,ctx.currentTime)}paint(t,c);save();
}
// arrastar com o mouse pinta vários passos; no piano, cria e move notas
$('panel').addEventListener('pointerdown',e=>{
 if(R&&!e.target.closest('.keys'))return;
 const st=e.target.closest('.seq [data-i]'),g=e.target.closest('.roll .g'),ks=e.target.closest('.keys');
 if(st&&e.pointerType==='mouse'){
  const on=st.ariaPressed!=='true';let f=true;
  const ov=u=>{const b=document.elementFromPoint(u.clientX,u.clientY)?.closest?.('.seq [data-i]');if(b&&(b!==st||!f)){if(f){setStep(st,on,true);st.dragged=1;f=false}setStep(b,on)}};
  const up=()=>{removeEventListener('pointermove',ov);removeEventListener('pointerup',up);setTimeout(()=>st.dragged=0)};addEventListener('pointermove',ov);addEventListener('pointerup',up);
 }
 if(g&&!e.button){
  const[t,c]=cOf(),r=g.getBoundingClientRect(),u0=e.target.closest('u'),x0=e.clientX,y0=e.clientY,q=snap?.25:.0625;
  if(!u0){const up=u=>{removeEventListener('pointerup',up);removeEventListener('pointercancel',up);if(u.type!=='pointerup'||Math.hypot(u.clientX-x0,u.clientY-y0)>6)return;const tt=Math.floor((x0-r.left)/SW/4/.25)*.25,n=96-Math.floor((y0-r.top)/20);if(n<36||tt>=c.pl)return;mark();c.notes.push({t:tt,d:Math.min(dur16,c.pl-tt),n,v:.8});if(!P)tap(t,n);save();paint(t,c);drawPanel()};addEventListener('pointerup',up);addEventListener('pointercancel',up);return}
  const n=c.notes[+u0.dataset.n],w=clone(n),ws=snapState(),rs=u0.getBoundingClientRect().right-x0<9;let m=false;
  const mv=u=>{const dx=(u.clientX-x0)/SW/4,dy=Math.round((u.clientY-y0)/20);if(!m&&Math.hypot(u.clientX-x0,u.clientY-y0)<5)return;m=true;if(rs)n.d=clamp(Math.round((w.d+dx)/q)*q,q,c.pl-n.t);else{n.t=clamp(Math.round((w.t+dx)/q)*q,0,c.pl-q);const k=clamp(w.n-dy,36,96);if(k!==n.n){n.n=k;if(!P)tap(t,k)}}u0.style.cssText=nst(n)};
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);undoS.push(ws);redoS=[];btns();if(!m)c.notes.splice(c.notes.indexOf(n),1);save();paint(t,c);drawPanel()};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
 }
 if(ks){
  const o=e.target.closest('[data-o]');if(o)return;e.preventDefault();const at=u=>document.elementFromPoint(u.clientX,u.clientY)?.closest?.('.keys [data-m]')?.dataset.m;let cur=at(e);if(!cur)return;liveOn(+cur);
  const id=e.pointerId,mv=u=>{if(u.pointerId!==id)return;const k=at(u);if(k!==cur){if(cur)liveOff(+cur);cur=k;if(k)liveOn(+k)}},up=u=>{if(u.pointerId!==id)return;if(cur)liveOff(+cur);removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up)};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
 }
});
const tap=(t,n)=>{ac();G.mix(S.tracks);playNote(ctx,G.track(t).input,t.inst,n,ctx.currentTime,.3,.8)};

/* ---------- teclado ---------- */
const held=new Map(),KEYS='awsedftgyhujkolp';
function keysHtml(t){
 const white=[],n=innerWidth<700?12:24;for(let i=0;i<=n;i++)if(![1,3,6,8,10].includes(i%12))white.push(i);const w=100/white.length;
 return`<div class="row" style="margin:10px 0 0"><button data-oct="-12">Mais grave</button><button data-oct="12">Mais agudo</button><span>Toque as teclas ou use as letras A a P do computador. “Gravar teclado” registra o que você tocar.</span></div><div class="keys" style="--c:${COL[t.color%6]}">${white.map(i=>`<b data-m="${oct+i}">${i%12===0?'Dó'+Math.floor((oct+i)/12-1):''}</b>`).join('')}${white.slice(0,-1).map((i,j)=>white[j+1]-i===2?`<s data-m="${oct+i+1}" style="left:${(j+1)*w-w*.3}%;width:${w*.6}%"></s>`:'').join('')}</div>`;
}
$('panel').addEventListener('click',e=>{const o=e.target.dataset?.oct;if(o){oct=clamp(oct+ +o,24,84);const k=$('panel').querySelector('.keys'),d=document.createElement('div');d.innerHTML=keysHtml(tOf(sel));k.replaceWith(d.lastChild);}});
function liveOn(n){
 const t=tOf(sel);if(held.has(n)||t?.kind!=='synth')return;ac();G.mix(S.tracks);const v=playNote(ctx,G.track(t).input,t.inst,n,ctx.currentTime,null,.85);held.set(n,v);
 document.querySelector(`.keys [data-m="${n}"]`)?.classList.add('dn');
 if(R?.kind==='synth'&&P&&ctx.currentTime-outLat()>P.at-.12)R.on.set(n,pos());
}
function liveOff(n){
 held.get(n)?.end(ctx.currentTime);held.delete(n);document.querySelector(`.keys [data-m="${n}"]`)?.classList.remove('dn');
 if(R?.kind==='synth'&&R.on.has(n)){R.notes.push({n,a:R.on.get(n),z:Math.max(pos(),R.on.get(n)+.05)});R.on.delete(n)}
}
const inField=e=>e.target.matches?.('input:not([type=range]),select,textarea')||$('dlg').open;
addEventListener('keydown',e=>{
 if(!S||inField(e))return;const k=e.key.toLowerCase();
 if((e.ctrlKey||e.metaKey)&&k==='z'){e.preventDefault();return(e.shiftKey?$('redo'):$('undo')).click()}
 if((e.ctrlKey||e.metaKey)&&k==='y'){e.preventDefault();return $('redo').click()}
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle();return}
 if(k==='r'&&!e.repeat)return $('rec').click();
 if((k==='delete'||k==='backspace')&&selC){e.preventDefault();return $('panel').querySelector('[data-b=delc]')?.click()}
 const i=KEYS.indexOf(k);if(k.length===1&&i>=0&&!e.repeat&&tOf(sel)?.kind==='synth')liveOn(oct+i);
});
addEventListener('keyup',e=>{if(e.code==='Space'&&S&&!inField(e))e.preventDefault();const i=e.key.length===1?KEYS.indexOf(e.key.toLowerCase()):-1;if(i>=0)for(const n of held.keys())if((n-i)%12===0&&Math.abs(n-oct-i)<1)liveOff(n)});
addEventListener('blur',()=>{for(const n of[...held.keys()])liveOff(n)});

/* ---------- exportar ---------- */
async function render(only,prog){
 const len=Math.min(MAX+2,songLen(S)+1.5),sr=44100,cx=new OfflineAudioContext(2,Math.ceil(len*sr),sr),gr=makeGraph(cx);gr.mix(S.tracks,only);
 const ts=S.tracks.filter(t=>!only||t.id===only),W=2;
 for(const t of ts)if(isA(t))for(const c of t.clips)clipSrc(cx,gr.track(t).input,c,0,MAX,0);
 const notes=(a,b)=>{for(const t of ts)if(!isA(t))for(const c of t.clips)patEvents(cx,gr,t,c,a,b,{p:0,at:0},false)};
 // agenda as notas aos poucos: milhares de osciladores de uma vez deixam a exportação muito lenta
 if(cx.suspend){notes(0,W);for(let a=W;a<len;a+=W)cx.suspend(a-.05).then(()=>{notes(a,a+W);prog?.(a/len);cx.resume()})}else notes(0,MAX);
 return cx.startRendering();
}
const busyDlg=(t,m)=>{const d=$('dlg');d.onclose=null;d.oncancel=e=>e.preventDefault();d.innerHTML=`<h2>${esc(t)}</h2><p>${esc(m)}</p><progress max="1"></progress>`;if(!d.open)d.showModal();return{msg:m=>d.querySelector('p').textContent=m,bar:x=>d.querySelector('progress').value=x,close(){d.oncancel=null;d.close()}}};
const fileName=n=>n.replace(/[\\/:*?"<>|]/g,' ');
// Mostra o arquivo pronto; o clique em Baixar é o que inicia o download
function offerFile(title,name,blob,note=''){
 const d=$('dlg');d.onclose=d.oncancel=null;
 d.innerHTML=`<h2>${esc(title)}</h2><p>${esc(name)} (${(blob.size/1048576).toFixed(1).replace('.',',')} MB)</p>${note?`<p>${esc(note)}</p>`:''}<div class="e"><button class="no">Fechar</button><button class="pri ok">Baixar</button></div>`;if(!d.open)d.showModal();
 d.querySelector('.no').onclick=()=>d.close();
 d.querySelector('.ok').onclick=async()=>{
  if(!window.claude?.use){const a=document.createElement('a'),u=a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);return d.close()}
  const dl=await claude.use('downloads');d.close();if(!dl)return toast('Este aplicativo não permite baixar. Abra o estúdio no navegador.',7000);
  try{await dl.save({filename:name,data:blob});toast('Arquivo salvo.')}catch(e){toast(e?.code==='declined'?'Download cancelado.':'O download falhou. Abra o estúdio no navegador e tente de novo.',7000)}
 };
}
async function exportMix(only){
 if(R)return;const t=only&&tOf(only);if(!(t?t.clips.length:songLen(S)))return toast('Ainda não há som para baixar.');
 if(S.tracks.some(t=>(!only||t.id===only)&&t.clips.some(c=>c.aud&&!bufs.has(c.aud))))return toast('Alguns áudios ainda não carregaram. Tente de novo em instantes.');
 stop();const r=await ask(t?'Baixar faixa':'Baixar música',`<label>Formato<select name="f" id="eFmt">${opt([['mp3','MP3: leve, para enviar e ouvir'],['wav','WAV: qualidade máxima']],pref('fmt')||'mp3')}</select><small>O WAV não perde qualidade, mas ocupa cerca de 15 MB por minuto. É o formato pedido por distribuidoras e estúdios.</small></label>`,'Continuar');
 if(!r)return;pref('fmt',r.f);const wav=r.f==='wav',d=busyDlg('Preparando o arquivo','Juntando as faixas… Conte cerca de 15 segundos por minuto de música.');
 try{
  const b=await render(only,d.bar);d.msg('Criando o arquivo…');let blob=wav?await encodeWav(b,d.bar):await encodeMp3(b,192,d.bar);
  let name=fileName(S.name+(t?' - '+t.name:''))+'.'+r.f,note='';
  if(wav&&window.claude?.use){blob=await makeZip([{name,blob}]);name=name.replace(/wav$/,'zip');note='O WAV está dentro deste arquivo ZIP. Abra o ZIP para usá-lo.'}
  offerFile(wav?'WAV pronto':'MP3 pronto',name,blob,note);
 }catch{d.close();toast('Não foi possível criar o arquivo. Tente de novo.')}
}
$('exp').onclick=()=>exportMix();

/* ---------- backup ---------- */
$('bkp').onclick=async()=>{
 const ss=Store.all('s').sort((a,b)=>a.name.localeCompare(b.name)),fs=Store.all('f');if(!ss.length)return toast('Ainda não há músicas para guardar.');
 const r=await ask('Fazer backup',`<label>O que guardar<select name="w" id="bWhat"><option value="*">Todas as músicas</option>${opt(fs.map(f=>['f:'+f.id,'Pasta: '+f.name]),'f:'+folder)}${opt(ss.map(s=>['s:'+s.id,'Música: '+s.name]))}</select><small>O arquivo leva faixas, ajustes e gravações. Abra-o em “Abrir backup”, aqui ou em outro aparelho.</small></label>`,'Criar backup');
 if(!r)return;const id=r.w.slice(2),list=ss.filter(s=>r.w==='*'||(r.w[0]==='f'?s.folder===id:s.id===id));if(!list.length)return toast('Esta pasta está vazia.');
 const d=busyDlg('Criando backup','Reunindo as gravações…');
 try{
  const audio={},files=[],lost=new Set(),need=new Map(list.flatMap(s=>s.tracks.flatMap(t=>t.clips.filter(c=>c.aud).map(c=>[c.aud,s]))));let i=0;
  for(const[a,s]of need){try{const x=await Store.getAudio(a,s.audio?.[a]||{}),ext={'audio/wav':'wav','audio/mpeg':'mp3','audio/ogg':'ogg','audio/mp4':'m4a','audio/x-m4a':'m4a'}[x.blob.type]||'audio',file=`audio/${a}.${ext}`;files.push({name:file,blob:x.blob});audio[a]={file,lame:x.lame,type:x.blob.type}}catch{lost.add(s.name)}d.bar(++i/need.size/2)}
  const js={format:'estudio-backup',v:1,folders:fs.filter(f=>list.some(s=>s.folder===f.id)).map(f=>({id:f.id,name:f.name})),songs:list,audio};
  files.unshift({name:'projeto.json',blob:new Blob([JSON.stringify(js)])});d.msg('Montando o arquivo…');
  const z=await makeZip(files,x=>d.bar(.5+x/2)),n=new Date(),day=[n.getFullYear(),n.getMonth()+1,n.getDate()].map(x=>String(x).padStart(2,'0')).join('-');
  offerFile('Backup pronto',fileName(`Backup ${list.length===1?list[0].name:'Estúdio'} ${day}.zip`),z,lost.size?`Atenção: faltam gravações que não foram encontradas em: ${[...lost].join(', ')}.`:'');
 }catch(e){d.close();toast(e?.message==='grande'?'O backup passou de 4 GB. Faça um por pasta.':'Não foi possível criar o backup. Tente uma pasta ou música por vez.',8000)}
};
// Um backup é um arquivo externo: só entram campos conhecidos, com tipos e limites conferidos
function cleanSong(o,aud){
 const N=(v,a,b,d)=>Number.isFinite(+v)&&v!==null&&v!==''?clamp(+v,a,b):d,T=(v,n,d)=>typeof v==='string'&&v.trim()?v.slice(0,n):d,K=(v,obj,d)=>typeof v==='string'&&Object.hasOwn(obj,v)?v:d,A=v=>Array.isArray(v)?v:[];
 const s={id:uid(),t:'s',name:T(o.name,80,'Sem nome'),folder:'',bpm:N(o.bpm,40,220,100),max:LIMITS[o.max]?+o.max:5,color:N(o.color,0,5,0)|0,created:Date.now(),tracks:[],audio:{}},M=s.max*60;
 for(const t of A(o.tracks).slice(0,40)){
  const kind=['audio','drum','synth'].includes(t?.kind)?t.kind:null;if(!kind)continue;
  const n={id:uid(),kind,name:T(t.name,40,'Faixa'),color:N(t.color,0,5,0)|0,vol:N(t.vol,0,1.2,.8),pan:N(t.pan,-1,1,0),rev:N(t.rev,0,1,0),low:N(t.low,-12,12,0),mid:N(t.mid,-12,12,0),high:N(t.high,-12,12,0),comp:N(t.comp,0,1,0),mute:!!t.mute,solo:!!t.solo,fx:K(t.fx,FX,'limpo'),clips:[]};
  if(kind==='drum')n.kit=K(t.kit,KITS,'acustica');if(kind==='synth')n.inst=K(t.inst,INSTS,'piano');
  for(const c of A(t.clips)){
   if(!c)continue;const k=kind==='audio'?1:60/s.bpm,st=N(c.s,0,M/k,0),x={id:uid(),s:st};
   if(kind==='audio'){if(!aud.has(c.aud))continue;Object.assign(x,{aud:aud.get(c.aud),off:N(c.off,0,3600,0),dur:N(c.dur,.01,M-st,1),gain:N(c.gain,0,6,1)})}
   else{
    x.len=N(c.len,.1,M/k-st,4);x.pl=kind==='drum'?([4,8,16].includes(+c.pl)?+c.pl:4):N(c.pl,1,2000,16);x.ph=N(c.ph,0,x.pl,0)%x.pl;
    if(kind==='drum'){x.pat={};for(const[d]of SOUNDS)if(typeof c.pat?.[d]==='string')x.pat[d]=c.pat[d].slice(0,x.pl*4).replace(/[^x]/g,'.')}
    else{x.key=N(c.key,0,11,0)|0;x.notes=A(c.notes).slice(0,20000).filter(Boolean).map(v=>({t:N(v.t,0,x.pl,0),d:N(v.d,.01,x.pl,1),n:Math.round(N(v.n,24,108,60)),v:N(v.v,0,1,.8)}))}
   }
   if(!(x.dur<=0||x.len<=0))n.clips.push(x);
  }
  s.tracks.push(n);
 }
 return s;
}
$('rst').onclick=()=>$('zip').click();
$('zip').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;const d=busyDlg('Abrindo backup','Lendo o arquivo…');let add=0,skip=0,bad=0;
 try{
  const z=await readZip(f),pj=z.get('projeto.json');if(!pj)throw new Error('formato');const js=JSON.parse(await(await pj()).text());if(js.format!=='estudio-backup'||!Array.isArray(js.songs))throw new Error('formato');
  const cx=ac();
  for(const[i,o]of js.songs.entries()){
   const key=o.id+'@'+o.updated;
   // a mesma versão já está aqui: não duplica
   if(Store.all('s').some(s=>s.id===o.id&&s.updated===o.updated||s.src===key&&s.fresh)){skip++;continue}
   d.msg(`Abrindo “${String(o.name).slice(0,60)}”…`);const map=new Map(),meta={};
   for(const a of new Set((o.tracks||[]).flatMap(t=>(t.clips||[]).map(c=>c.aud).filter(Boolean)))){
    try{
     const m=js.audio[a],bl=(await z.get(m.file)()).slice(0,undefined,/^audio\/[\w.+-]+$/.test(m.type)?m.type:'audio/wav'),bytes=await bl.arrayBuffer(),own=new Blob([bytes],{type:bl.type}),id=uid();
     if(m.lame){await Store.putAudio(id,own);meta[id]={n:Store.chunks(own.size),type:own.type,lame:true}}
     else meta[id]=await keepAudio(id,await cx.decodeAudioData(bytes),own,d.bar);
     map.set(a,id);
    }catch{bad++}
   }
   const s=cleanSong(o,map);s.audio=meta;s.src=key;s.fresh=true;if(Store.all('s').some(x=>x.name===s.name))s.name=(s.name+' (backup)').slice(0,80);
   const of=Array.isArray(js.folders)&&js.folders.find(x=>x.id===o.folder),fn=of&&String(of.name).slice(0,60);
   if(fn){let g=Store.all('f').find(x=>x.name===fn);if(!g){g={id:uid(),t:'f',name:fn};Store.save(g)}s.folder=g.id}
   Store.save(s);add++;d.bar((i+1)/js.songs.length);
  }
  d.close();folder='*';drawLib();
  toast([add&&`${add} ${add===1?'música aberta':'músicas abertas'}.`,skip&&`${skip} já ${skip===1?'estava':'estavam'} aqui.`,bad&&`${bad} ${bad===1?'gravação não pôde ser lida':'gravações não puderam ser lidas'}.`].filter(Boolean).join(' ')||'O backup está vazio.',8000);
 }catch{d.close();drawLib();toast(add?`O backup parou no meio: ${add} ${add===1?'música foi aberta':'músicas foram abertas'}. Pode faltar espaço neste aparelho.`:'Este arquivo não é um backup do Estúdio, ou está danificado.',8000)}
};

/* ---------- início ---------- */
const ST={conectando:'Conectando à nuvem…',salvando:'Salvando…',enviando:'Enviando…',nuvem:'Salvo na nuvem',local:'Salvo só neste navegador',memoria:'Não está sendo salvo: baixe a música antes de sair',falhou:'Salvo aqui; a nuvem falhou, vou tentar de novo',cheio:'Nuvem cheia: exclua músicas antigas'};
Store.on(s=>{$('st1').textContent=$('st2').textContent=ST[s];if(s==='cheio')toast(ST.cheio,8000)},ids=>{
 if(!S)return drawLib();
 if(ids.includes(S.id)&&!R&&!undoS.length&&!saveT){const id=S.id;stop();Store.items.get(id).deleted?(S=null,$('studio').hidden=true,$('lib').hidden=false,drawLib()):openSong(id)}
});
addEventListener('resize',()=>{if(S)drawRuler()});
Store.open().then(()=>{drawLib();const o=pref('open');if(o)openSong(o);Store.connect()});
window.__est={get S(){return S},bufs,render,pos,get P(){return P},get R(){return R}};
}
