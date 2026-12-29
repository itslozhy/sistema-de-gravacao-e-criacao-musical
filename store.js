// Guarda tudo primeiro neste navegador (IndexedDB) e depois na nuvem do artefato, em área privada de cada pessoa.
const Store=(()=>{
 const items=new Map(),dirty=new Set(),mem={items:new Map(),audio:new Map()};
 let idb=null,cloud=null,busy=null,again=false,onStatus=()=>{},onChange=()=>{};
 const CH=180000;
 const idbReady=new Promise(ok=>{try{const r=indexedDB.open('estudio',1);r.onupgradeneeded=()=>{r.result.createObjectStore('items');r.result.createObjectStore('audio')};r.onsuccess=()=>{idb=r.result;ok()};r.onerror=()=>ok()}catch{ok()}});
 const tx=(st,mode,f)=>new Promise((ok,no)=>{const t=idb.transaction(st,mode),q=f(t.objectStore(st));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)});
 const put=async(st,k,v)=>{mem[st].set(k,v);if(idb){await tx(st,'readwrite',s=>s.put(v,k));if(st==='audio')mem.audio.delete(k)}};
 const get=async(st,k)=>mem[st].get(k)??(idb?await tx(st,'readonly',s=>s.get(k)).catch(()=>null):null);
 const del=async(st,k)=>{mem[st].delete(k);if(idb)await tx(st,'readwrite',s=>s.delete(k)).catch(()=>{})};
 const b64=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)};
 const un64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
 const retry=async f=>{for(let i=0;;i++)try{return await f()}catch(e){if(i>2||!['unavailable','resource_exhausted'].includes(e?.code))throw e;await new Promise(r=>setTimeout(r,900*2**i+Math.random()*500))}};
 const persist=id=>put('items',id,{item:items.get(id),dirty:dirty.has(id)});
 async function push(){
  if(!cloud){onStatus(idb?'local':'memoria');return}
  if(busy){again=true;return busy}
  busy=(async()=>{
   await null;// garante que "busy" já foi atribuído antes de ser limpo no fim
   try{
    onStatus('enviando');
    do{again=false;
     for(const id of[...dirty]){
      const it=JSON.parse(JSON.stringify(items.get(id)));
      for(const a of Object.keys(it.audio||{})){
       const r=await get('audio',a);if(!r||r.up)continue;
       const u=new Uint8Array(await(r.blob||r.raw).arrayBuffer());
       for(let i=0;i*CH<u.length;i++)await retry(()=>cloud.audio.doc(a+'_'+i).set({d:b64(u.subarray(i*CH,(i+1)*CH))}));
       await put('audio',a,{...r,up:true});
      }
      await retry(()=>cloud.items.doc(id).set(it));
      if(items.get(id).updated===it.updated){dirty.delete(id);await persist(id)}else again=true;
     }
    }while(again);
    onStatus('nuvem');
   }catch(e){onStatus(e?.code==='quota_exceeded'?'cheio':'falhou')}
   busy=null;
  })();
  return busy;
 }
 setInterval(()=>{if(dirty.size&&cloud&&!busy)push()},30000);
 return{
  items,
  on(s,c){onStatus=s;onChange=c},
  all:t=>[...items.values()].filter(i=>i.t===t&&!i.deleted),
  async open(){
   await idbReady;
   if(idb){const rows=await tx('items','readonly',s=>s.getAll()).catch(()=>[]);for(const r of rows){items.set(r.item.id,r.item);if(r.dirty)dirty.add(r.item.id)}}
  },
  async connect(){
   if(!window.claude?.use){onStatus(idb?'local':'memoria');return}
   onStatus('conectando');
   try{
    const[db,user]=await Promise.all([claude.use('db'),claude.use('user')]),uid=db&&user&&await user.id();
    if(!uid){onStatus(idb?'local':'memoria');return}
    const root='data/users/'+uid+'/root/';
    const c={items:db.collection(root+'items'),audio:db.collection(root+'audio')},snap=await retry(()=>c.items.get()),seen=new Set(),changed=[];
    for(const d of snap.docs){
     const v=JSON.parse(JSON.stringify(d.data())),l=items.get(d.id);seen.add(d.id);
     if(!l||v.updated>l.updated){items.set(d.id,v);dirty.delete(d.id);changed.push(d.id);await persist(d.id)}
     else if(l.updated>v.updated)dirty.add(d.id);
    }
    if(!snap.metadata?.fromCache)for(const id of items.keys())if(!seen.has(id))dirty.add(id);
    cloud=c;onChange(changed);push();
   }catch{onStatus(idb?'local':'memoria')}
  },
  async save(it){it.updated=Math.max(Date.now(),(it.updated||0)+1);items.set(it.id,JSON.parse(JSON.stringify(it)));dirty.add(it.id);onStatus('salvando');try{await persist(it.id)}catch{}return push()},
  async remove(id){
   const it=items.get(id);if(!it)return;const auds=Object.entries(it.audio||{});
   await this.save({id,t:it.t,deleted:true,updated:it.updated});
   for(const[a,m]of auds)await this.dropAudio(a,m);
  },
  // raw: áudio original (fica neste aparelho); blob: MP3 menor, que vai para a nuvem
  async putAudio(id,blob,raw){
   try{await put('audio',id,{blob,raw,up:false})}catch(e){if(!blob||!raw)throw e;await put('audio',id,{blob,up:false})}
  },
  chunks:size=>Math.ceil(size/CH),
  // devolve {blob,lame}; lame indica o nosso MP3, que precisa de correção de atraso
  async getAudio(id,m){
   const r=await get('audio',id);if(r)return r.raw?{blob:r.raw,lame:false}:{blob:r.blob,lame:!!m.lame};
   if(!cloud)throw new Error('offline');
   const parts=[];for(let i=0;i<m.n;i++){const s=await retry(()=>cloud.audio.doc(id+'_'+i).get());if(!s.exists)throw new Error('faltando');parts.push(un64(s.data().d))}
   const blob=new Blob(parts,{type:m.type});put('audio',id,{blob,up:true}).catch(()=>{});return{blob,lame:!!m.lame};
  },
  // Só apaga um áudio quando nenhuma música o usa mais
  async dropAudio(id,m){
   for(const s of this.all('s'))if(s.tracks.some(t=>t.clips.some(c=>c.aud===id)))return false;
   await del('audio',id);if(cloud)for(let i=0;i<m.n;i++)cloud.audio.doc(id+'_'+i).delete().catch(()=>{});
   return true;
  }
 };
})();
