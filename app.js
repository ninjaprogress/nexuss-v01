import { joinRoom } from 'https://esm.sh/trystero@0.25.3';
import QRCode from 'https://esm.sh/qrcode@1.5.4';
import { putFile, getFile, deleteAllFiles } from './db.js';

const $ = (q, root=document) => root.querySelector(q);
const $$ = (q, root=document) => [...root.querySelectorAll(q)];
const APP_ID = 'nexus-personal-internet-v1-2026';
const HISTORY_KEY = 'nexus-history-v1';
const DEVICE_KEY = 'nexus-device-name-v1';
const ROOM_KEY = 'nexus-room-v1';

let room = null;
let actions = {};
let currentRoom = '';
let peers = new Map();
let transferState = new Map();
let history = loadHistory();
let deferredInstall = null;
let toastTimer = null;

const deviceName = () => localStorage.getItem(DEVICE_KEY) || defaultDeviceName();
function defaultDeviceName(){ const ua=navigator.userAgent; if(/Android|iPhone|iPad/i.test(ua)) return 'My Phone'; if(/Mac/i.test(ua)) return 'My Mac'; if(/Windows/i.test(ua)) return 'My Windows PC'; return 'My Browser'; }
function saveHistory(){ localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0,250))); }
function loadHistory(){ try{return JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]')}catch{return[]} }
function uid(){ return `${Date.now().toString(36)}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`; }
function makeRoomCode(){ const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const bytes=crypto.getRandomValues(new Uint8Array(8)); return [...bytes].map(b=>alphabet[b%alphabet.length]).join(''); }
function formatCode(code){ return code ? code.match(/.{1,4}/g).join(' ') : '— — — —'; }
function bytes(n=0){ if(n<1024)return `${n} B`; if(n<1024**2)return `${(n/1024).toFixed(1)} KB`; if(n<1024**3)return `${(n/1024**2).toFixed(1)} MB`; return `${(n/1024**3).toFixed(2)} GB`; }
function when(ts){ const d=new Date(ts); const diff=Date.now()-d.getTime(); if(diff<60000)return 'now'; if(diff<3600000)return `${Math.floor(diff/60000)}m`; if(diff<86400000)return `${Math.floor(diff/3600000)}h`; return d.toLocaleDateString([], {month:'short',day:'numeric'}); }
function esc(s=''){ return String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#039;','"':'&quot;'}[c])); }
function shortPeer(id){ return id ? id.slice(0,6).toUpperCase() : 'PEER'; }
function toast(msg){ const el=$('#toast'); el.textContent=msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2500); }
function isUrl(text){ try{ const u=new URL(text.trim()); return ['http:','https:'].includes(u.protocol); }catch{return false} }
function inviteUrl(code=currentRoom){ const u=new URL(location.href); u.searchParams.set('room',code); u.hash=''; return u.toString(); }

function addHistory(entry){ history.unshift({id:uid(),ts:Date.now(),...entry}); saveHistory(); renderAll(); }
function renderAll(){ renderPeers(); renderHistory(); renderVault(); renderStats(); renderQueue(); }
function renderStats(){ const sent=history.filter(x=>x.direction==='sent').length; const received=history.filter(x=>x.direction==='received').length; $('#peerCountStat').textContent=peers.size; $('#sentStat').textContent=sent; $('#receivedStat').textContent=received; $('#peerSummary').textContent=peers.size?`${peers.size} device${peers.size===1?'':'s'} online`:'No peers yet'; $('#transferPeerLabel').textContent=`${peers.size} connected device${peers.size===1?'':'s'}`; }
function renderPeers(){ const grid=$('#peerGrid'); if(!peers.size){grid.innerHTML='<div class="empty-state">Open NEXUS on another browser and join the same room. Your peer will appear here.</div>';return} grid.innerHTML=[...peers].map(([id,p])=>`<div class="peer-card"><div class="peer-icon">${esc((p.name||'P').slice(0,2).toUpperCase())}</div><div><strong>${esc(p.name||`Peer ${shortPeer(id)}`)}</strong><small>${esc(p.platform||'Browser')} · ${shortPeer(id)}</small></div><i class="peer-state"></i></div>`).join(''); }
function activityHtml(item){ const icon=item.kind==='file'?'▤':item.kind==='link'?'↗':'≡'; const label=item.kind==='file'?item.name:(item.preview||item.text||'Message'); const meta=`${item.direction==='sent'?'Sent':'Received'}${item.peerName?` · ${item.peerName}`:''}${item.size?` · ${bytes(item.size)}`:''}`; return `<div class="activity-item"><div class="activity-icon">${icon}</div><div><strong>${esc(label)}</strong><small>${esc(meta)}</small></div><time>${when(item.ts)}</time></div>`; }
function renderHistory(){ const recent=history.slice(0,5); $('#recentList').innerHTML=recent.map(activityHtml).join('')||'<div class="activity-empty">Your transfers will appear here.</div>'; $('#activityList').innerHTML=history.map(activityHtml).join('')||'<div class="activity-empty">No activity yet.</div>'; }
function renderVault(){ const q=($('#vaultSearch')?.value||'').toLowerCase(); const items=history.filter(x=>x.direction==='received' && (x.kind==='file'||x.kind==='text'||x.kind==='link')).filter(x=>JSON.stringify(x).toLowerCase().includes(q)); $('#vaultList').innerHTML=items.map(item=>{ const icon=item.kind==='file'?'▤':item.kind==='link'?'↗':'≡'; let actions=''; if(item.kind==='file') actions=`<button class="ghost-btn" data-download="${item.id}">Download</button>`; if(item.kind==='link') actions=`<button class="ghost-btn" data-open="${esc(item.text)}">Open</button>`; if(item.kind==='text') actions=`<button class="ghost-btn" data-copy-text="${esc(item.text)}">Copy</button>`; return `<div class="vault-item"><div class="vault-kind">${icon}</div><div><strong>${esc(item.name||item.preview||'Snippet')}</strong><small>${new Date(item.ts).toLocaleString()}${item.size?` · ${bytes(item.size)}`:''}</small></div><div class="vault-actions">${actions}</div></div>`; }).join('')||'<div class="activity-empty">Received files and snippets will stay available here on this browser.</div>'; }
function renderQueue(){ const items=[...transferState.values()].sort((a,b)=>b.started-a.started); $('#transferQueue').innerHTML=items.map(t=>`<div class="queue-item"><div class="queue-top"><div class="queue-name">${esc(t.name)}</div><div class="queue-status">${esc(t.status)}</div></div><div class="progress-track"><div class="progress-bar" style="width:${Math.round((t.progress||0)*100)}%"></div></div><div class="queue-meta"><span>${t.direction==='sent'?'outgoing':'incoming'}${t.size?` · ${bytes(t.size)}`:''}</span><span>${Math.round((t.progress||0)*100)}%</span></div></div>`).join('')||'<div class="activity-empty">No live transfers.</div>'; }
function updateTransfer(id, patch){ transferState.set(id,{...(transferState.get(id)||{id,started:Date.now()}),...patch}); renderQueue(); }

function updateRoomUi(){ $('#roomCode').textContent=formatCode(currentRoom); $('#qrRoomCode').textContent=formatCode(currentRoom); const live=!!room; $('#networkPill').classList.toggle('live',live); $('#networkPill span').textContent=live?`${peers.size} peer${peers.size===1?'':'s'} · room live`:'Offline room'; $('#roomHint').textContent=peers.size?`${peers.size} peer${peers.size===1?'':'s'} connected`:'Waiting for a peer…'; $('#networkDetails').textContent=live?`Room ${currentRoom} · ${peers.size} connected peer${peers.size===1?'':'s'} · Nostr-assisted discovery + WebRTC data channel`:'Room not joined'; renderStats(); }

function leaveRoom(){ if(room){ try{room.leave()}catch{} } room=null; actions={}; peers.clear(); updateRoomUi(); renderPeers(); }
async function connectToRoom(code){ code=String(code||'').replace(/\s/g,'').toUpperCase(); if(code.length<4){toast('Enter a valid room code');return} if(currentRoom===code && room)return; leaveRoom(); currentRoom=code; localStorage.setItem(ROOM_KEY,code); window.history.replaceState({},'',inviteUrl(code));
  try{
    room=joinRoom({appId:APP_ID,password:code},code);
    actions.profile=room.makeAction('profile'); actions.message=room.makeAction('message'); actions.file=room.makeAction('file');
    room.onPeerJoin=(peerId)=>{ peers.set(peerId,{name:`Peer ${shortPeer(peerId)}`,platform:'Browser'}); actions.profile.send({name:deviceName(),platform:platformLabel()}, {target:peerId}); updateRoomUi(); renderPeers(); toast('Device connected'); };
    room.onPeerLeave=(peerId)=>{ const name=peers.get(peerId)?.name||'Device'; peers.delete(peerId); updateRoomUi(); renderPeers(); toast(`${name} disconnected`); };
    room.onJoinError=(error)=>{ console.warn('NEXUS join error',error); toast('Peer connection failed on this network'); };
    actions.profile.onMessage=(data,{peerId})=>{ peers.set(peerId,{name:data?.name||`Peer ${shortPeer(peerId)}`,platform:data?.platform||'Browser'}); updateRoomUi(); renderPeers(); };
    actions.message.onMessage=(data,{peerId})=>{ const text=String(data?.text??data??''); const kind=isUrl(text)?'link':'text'; addHistory({kind,direction:'received',text,preview:text.slice(0,90),peerId,peerName:peers.get(peerId)?.name||`Peer ${shortPeer(peerId)}`}); toast(kind==='link'?'Link received':'Text received'); };
    actions.file.onReceiveProgress=(percent,{peerId,metadata})=>{ const id=metadata?.id||`${peerId}-incoming`; updateTransfer(id,{name:metadata?.name||'Incoming file',size:metadata?.size||0,progress:percent,status:percent<1?'Receiving…':'Saving…',direction:'received',peerId}); };
    actions.file.onMessage=async(data,{peerId,metadata})=>{ const id=metadata?.id||uid(); const blob=data instanceof Blob?data:new Blob([data],{type:metadata?.type||'application/octet-stream'}); try{await putFile({id,blob,name:metadata?.name||'file',type:metadata?.type||blob.type,size:metadata?.size||blob.size,ts:Date.now()});}catch(e){console.warn(e)} updateTransfer(id,{name:metadata?.name||'File',size:blob.size,progress:1,status:'Received',direction:'received'}); addHistory({id,kind:'file',direction:'received',name:metadata?.name||'file',type:metadata?.type||blob.type,size:blob.size,peerId,peerName:peers.get(peerId)?.name||`Peer ${shortPeer(peerId)}`}); toast(`Received ${metadata?.name||'file'}`); };
    updateRoomUi(); renderPeers();
  }catch(e){ console.error(e); room=null; toast('Could not join this room'); updateRoomUi(); }
}

async function sendMessage(text){ text=String(text||'').trim(); if(!text)return toast('Write something first'); if(!room||!peers.size)return toast('Connect another device first'); const kind=isUrl(text)?'link':'text'; try{ await actions.message.send({text,ts:Date.now()}); addHistory({kind,direction:'sent',text,preview:text.slice(0,90),peerName:`${peers.size} peer${peers.size===1?'':'s'}`}); toast(kind==='link'?'Link sent':'Text sent'); }catch(e){console.error(e);toast('Message send failed');} }
async function sendFiles(fileList){ const files=[...fileList]; if(!files.length)return; if(!room||!peers.size)return toast('Connect another device first'); for(const file of files){ const id=uid(); updateTransfer(id,{name:file.name,size:file.size,progress:0,status:'Preparing…',direction:'sent'}); try{ await putFile({id,blob:file,name:file.name,type:file.type,size:file.size,ts:Date.now()}); await actions.file.send(file,{metadata:{id,name:file.name,type:file.type,size:file.size},onProgress:(percent)=>updateTransfer(id,{progress:percent,status:percent<1?'Sending…':'Sent'})}); updateTransfer(id,{progress:1,status:'Sent'}); addHistory({id,kind:'file',direction:'sent',name:file.name,type:file.type,size:file.size,peerName:`${peers.size} peer${peers.size===1?'':'s'}`}); }catch(e){console.error(e);updateTransfer(id,{status:'Failed'});toast(`Failed: ${file.name}`);} } }

function platformLabel(){ const ua=navigator.userAgent; if(/Android/i.test(ua))return 'Android'; if(/iPhone|iPad/i.test(ua))return 'iOS'; if(/Windows/i.test(ua))return 'Windows'; if(/Mac/i.test(ua))return 'macOS'; if(/Linux/i.test(ua))return 'Linux'; return 'Browser'; }
function setPage(name){ $$('.page').forEach(p=>p.classList.toggle('active',p.id===`page-${name}`)); $$('.nav-item').forEach(n=>n.classList.toggle('active',n.dataset.page===name)); const titles={home:'Your devices. One space.',transfer:'Send without the cloud.',vault:'Your local vault.',activity:'Everything that moved.',settings:'Control this NEXUS node.'}; $('#pageTitle').textContent=titles[name]||'NEXUS'; if(innerWidth<680) scrollTo({top:0,behavior:'smooth'}); }

$$('.nav-item').forEach(b=>b.addEventListener('click',()=>setPage(b.dataset.page))); $$('[data-goto]').forEach(b=>b.addEventListener('click',()=>setPage(b.dataset.goto)));
$$('.send-tab[data-mode]').forEach(b=>b.addEventListener('click',()=>{ $$('.send-tab[data-mode]').forEach(x=>x.classList.remove('active')); b.classList.add('active'); $('#textComposer').classList.toggle('active',b.dataset.mode==='text'); $('#fileComposer').classList.toggle('active',b.dataset.mode==='file'); }));
$$('.transfer-tab').forEach(b=>b.addEventListener('click',()=>{ $$('.transfer-tab').forEach(x=>x.classList.remove('active')); b.classList.add('active'); $('#transferFilePane').classList.toggle('active',b.dataset.tmode==='file'); $('#transferTextPane').classList.toggle('active',b.dataset.tmode==='text'); }));

$('#newRoomBtn').addEventListener('click',()=>connectToRoom(makeRoomCode())); $('#joinBtn').addEventListener('click',()=>connectToRoom($('#joinInput').value)); $('#joinInput').addEventListener('keydown',e=>{if(e.key==='Enter')connectToRoom(e.currentTarget.value)}); $('#copyCodeBtn').addEventListener('click',async()=>{await navigator.clipboard.writeText(currentRoom);toast('Room code copied')});
$('#shareBtn').addEventListener('click',async()=>{ const url=inviteUrl(); if(navigator.share){try{await navigator.share({title:'Join my NEXUS space',text:`NEXUS room: ${currentRoom}`,url});}catch{}}else{await navigator.clipboard.writeText(url);toast('Invite link copied')}});
$('#showQrBtn').addEventListener('click',async()=>{ try{$('#qrImage').src=await QRCode.toDataURL(inviteUrl(),{width:600,margin:1,color:{dark:'#07110f',light:'#ffffff'}});$('#qrModal').classList.remove('hidden');}catch(e){console.error(e);toast('Could not create QR')}}); $('[data-close-modal]').addEventListener('click',()=>$('#qrModal').classList.add('hidden')); $('#qrModal').addEventListener('click',e=>{if(e.target.id==='qrModal')e.currentTarget.classList.add('hidden')});
$('#sendMessageBtn').addEventListener('click',async()=>{await sendMessage($('#messageInput').value);$('#messageInput').value='';}); $('#messageInput').addEventListener('input',e=>$('#messageType').textContent=isUrl(e.target.value)?'Link':'Text'); $('#transferMessageBtn').addEventListener('click',async()=>{await sendMessage($('#transferMessageInput').value);$('#transferMessageInput').value='';});

function wireFilePicker(input,zone){ input.addEventListener('change',e=>sendFiles(e.target.files)); ['dragenter','dragover'].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.add('drag')})); ['dragleave','drop'].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.remove('drag')})); zone.addEventListener('drop',e=>sendFiles(e.dataTransfer.files)); }
wireFilePicker($('#fileInput'),$('#dropZone')); wireFilePicker($('#bigFileInput'),$('#bigDropZone'));
$('#clearQueueBtn').addEventListener('click',()=>{ [...transferState].forEach(([id,t])=>{if(['Sent','Received','Failed'].includes(t.status))transferState.delete(id)});renderQueue();});
$('#vaultSearch').addEventListener('input',renderVault); $('#vaultList').addEventListener('click',async e=>{ const dl=e.target.closest('[data-download]'); if(dl){ const rec=await getFile(dl.dataset.download); if(!rec)return toast('File is no longer stored'); const url=URL.createObjectURL(rec.blob); const a=document.createElement('a');a.href=url;a.download=rec.name||'nexus-file';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); } const open=e.target.closest('[data-open]'); if(open)window.open(open.dataset.open,'_blank','noopener'); const cp=e.target.closest('[data-copy-text]'); if(cp){await navigator.clipboard.writeText(cp.dataset.copyText);toast('Copied')}});
$('#exportHistoryBtn').addEventListener('click',()=>{ const blob=new Blob([JSON.stringify(history,null,2)],{type:'application/json'}); const url=URL.createObjectURL(blob); const a=document.createElement('a');a.href=url;a.download=`nexus-history-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),500); });
$('#clearHistoryBtn').addEventListener('click',()=>{ if(confirm('Clear NEXUS activity history on this browser?')){history=[];saveHistory();renderAll();toast('History cleared')}});
$('#saveDeviceNameBtn').addEventListener('click',()=>{ const name=$('#deviceNameInput').value.trim(); if(!name)return; localStorage.setItem(DEVICE_KEY,name); updateIdentityUi(); if(actions.profile&&peers.size)actions.profile.send({name,platform:platformLabel()}); toast('Device name saved'); });
$('#wipeLocalBtn').addEventListener('click',async()=>{ if(!confirm('Wipe local NEXUS history and stored files from this browser?'))return; history=[];saveHistory();await deleteAllFiles();transferState.clear();renderAll();toast('Local NEXUS data wiped'); });
$('#deviceButton').addEventListener('click',()=>setPage('settings'));

function updateIdentityUi(){ const name=deviceName(); $('#deviceNameHero').textContent=name; $('#deviceNameInput').value=name; $('#deviceMeta').textContent=`${platformLabel()} browser node · ready`; $('#deviceButton').textContent=name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase()||'NX'; }
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('#installBtn').classList.remove('hidden')}); $('#installBtn').addEventListener('click',async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('#installBtn').classList.add('hidden')});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(console.warn));

updateIdentityUi(); renderAll();
const urlRoom=new URL(location.href).searchParams.get('room'); const saved=localStorage.getItem(ROOM_KEY); connectToRoom((urlRoom||saved||makeRoomCode()).toUpperCase());
