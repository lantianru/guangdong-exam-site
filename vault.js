'use strict';
(() => {
const release=document.currentScript?.dataset.release||'';
const te=new TextEncoder(),td=new TextDecoder();
const base64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let vaultKey=null,manifest=null,observer=null,assetVersion='';
const root=document.querySelector('#app');
const status=()=>document.querySelector('#vault-status');
const userSlot='gd-exam-v3:user',sessionSlot='gd-exam-v3:vault-session';
const ttl=12*60*60*1000;
async function sessionDB(){
 return new Promise((resolve,reject)=>{const r=indexedDB.open('gd-exam-v3-vault-session',1);r.onupgradeneeded=()=>r.result.createObjectStore('keys');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('session storage blocked'));});
}
async function sessionIO(mode,op){
 const db=await sessionDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('keys',mode);let r=op(tx.objectStore('keys'));tx.oncomplete=()=>resolve(r?.result);tx.onabort=tx.onerror=()=>reject(tx.error);});}finally{db.close();}
}
async function dropSession(){
 let id;try{id=sessionStorage.getItem(sessionSlot);sessionStorage.removeItem(sessionSlot);}catch{}
 if(id)await sessionIO('readwrite',s=>s.delete(id)).catch(()=>{});
}
async function pruneSessions(){
 try{await sessionIO('readwrite',s=>{let r=s.openCursor();r.onsuccess=()=>{let c=r.result;if(c){if(!c.value.expires||c.value.expires<=Date.now())c.delete();c.continue();}};return r;});}catch{}
}
async function rememberSession(meta,user){
 await dropSession();let id;try{id=crypto.randomUUID();await sessionIO('readwrite',s=>s.put({key:vaultKey,user,salt:meta.salt,expires:Date.now()+ttl},id));sessionStorage.setItem(sessionSlot,id);}catch{if(id)sessionIO('readwrite',s=>s.delete(id)).catch(()=>{});}
}
async function readMeta(){
 if(!window.isSecureContext||!crypto.subtle)throw Error('请通过 HTTPS 网页访问');
 const res=await fetch('vault/meta.json',{cache:'no-store'});if(!res.ok)throw Error('加密题库尚未发布');
 const meta=await res.json();if(meta.version!==1||meta.iterations!==600000||meta.kdf!=='PBKDF2-SHA256'||meta.cipher!=='AES-256-GCM')throw Error('不支持的题库格式');return meta;
}
async function readManifest(meta){
 manifest=JSON.parse(td.decode(await decrypt(meta.payload,'bank-v1')));
 assetVersion=String(meta.salt);
 if(!Array.isArray(manifest.bank)||!manifest.scans||!manifest.assets)throw Error('题库格式异常');
}
async function restoreSession(){
 let id,user;try{id=sessionStorage.getItem(sessionSlot);user=sessionStorage.getItem(userSlot);}catch{return false;}
 if(!id||!user){await dropSession();return false;}
 try{const meta=await readMeta(),saved=await sessionIO('readonly',s=>s.get(id));
 if(!saved||saved.user!==user||saved.salt!==meta.salt||saved.expires<=Date.now()||saved.key?.extractable!==false)throw Error('session expired');
 vaultKey=saved.key;await readManifest(meta);openExam(user);return true;
 }catch{vaultKey=null;manifest=null;await dropSession();return false;}
}
function gate(){
root.innerHTML='<div class="login"><h1>广东省2027年度选调优秀大学毕业生笔试</h1><div class="wave"><div class="seat">机位号：<span>111</span></div><form class="loginbox" id="vault-form"><h2>考生登录 <small>Login</small></h2><div class="field"><label>账号：</label><input id="vault-user" autocomplete="username" placeholder="留空使用「考生」" maxlength="60"></div><div class="field"><label>密码：</label><input id="vault-password" type="password" autocomplete="current-password" placeholder="输入题库解密密码" required></div><p id="vault-status" class="notice" role="status"></p><div class="loginbuttons"><button class="orange" type="submit">登录</button></div><p class="loginhint">成绩和错题只保存在当前浏览器，请沿用原账号。密码仅在本机解密。</p></form><div class="bottomwave"></div></div></div>';
document.querySelector('#vault-form').addEventListener('submit',unlock);
}
async function bytes(path,version='',low=false,reload=false){
 const url=new URL(path,document.baseURI);
 if(version)url.searchParams.set('v',version);
 // Only ciphertext may enter the normal HTTP cache. New vault salt = new cache key.
 const res=await fetch(url,{cache:version?(reload?'reload':'force-cache'):'no-store',priority:low?'low':'high'});
 if(!res.ok){const err=Error('题库文件暂不可用（'+res.status+'）');err.httpStatus=res.status;throw err;}
 return new Uint8Array(await res.arrayBuffer());
}
async function decrypt(path,aad,version='',low=false){
 const decode=async reload=>{const blob=await bytes(path,version,low,reload);if(blob.length<29)throw Error('文件损坏');return await crypto.subtle.decrypt({name:'AES-GCM',iv:blob.subarray(0,12),additionalData:te.encode(aad)},vaultKey,blob.subarray(12));};
 try{return await decode(false)}catch(e){if(version&&(e.name==='OperationError'||e.httpStatus===404||e.httpStatus>=500||e.name==='TypeError'))return await decode(true);throw e;}
}
function checkProfile(name){
 const user=name||'考生', prefix='gd-exam-v3:u:';
 let current=false, other=false;
 try{
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);
   if(!key?.startsWith(prefix)||! /:(history|wrongs)$/.test(key))continue;
   const raw=localStorage.getItem(key);
   if(!raw||raw==='[]'||raw==='{}'||raw==='null')continue;
   if(key===prefix+user+':history'||key===prefix+user+':wrongs')current=true;
   else other=true;
  }
 }catch{
  return confirm('无法读取浏览器本地记录，成绩和错题可能无法保存。仍要继续吗？');
 }
 if(!current&&other)return confirm('账号「'+user+'」没有成绩或错题，但本浏览器有其他账号的记录。请核对原账号（包括大小写，之前留空则用「考生」）。点取消可重新填写，确定将继续使用当前账号。');
 if(!name)return confirm('账号留空将使用「考生」，同一浏览器留空登录的人会共用记录。确定继续吗？');
 return true;
}
async function unlock(e){
e.preventDefault();
const button=e.currentTarget.querySelector('button'),input=document.querySelector('#vault-password');button.disabled=true;status().textContent='正在解锁…';
try{
const meta=await readMeta();
const secret=await crypto.subtle.importKey('raw',te.encode(input.value),'PBKDF2',false,['deriveKey']);input.value='';
vaultKey=await crypto.subtle.deriveKey({name:'PBKDF2',salt:base64(meta.salt),iterations:meta.iterations,hash:'SHA-256'},secret,{name:'AES-GCM',length:256},false,['decrypt']);
await readManifest(meta);
const field=document.querySelector('#vault-user'),name=field.value.trim(),user=name||'考生';
if(!checkProfile(name)){
 vaultKey=null;manifest=null;button.disabled=false;status().textContent='请核对账号并重新输入密码。';field.focus();return;
}
if(sessionStorage.getItem(userSlot)!==user)sessionStorage.removeItem('gd-exam-v3:active');
await rememberSession(meta,user);status().textContent='已解锁，正在打开考试系统…';openExam(user);
}catch(err){vaultKey=null;manifest=null;dropSession();status().textContent=err.name==='OperationError'?'密码不正确，或加密文件完整性校验失败。':err.message;button.disabled=false;}
}
function openExam(user){
window.BUILTIN_BANK=manifest.bank;window.SCAN_LIBRARY=manifest.scans;sessionStorage.setItem(userSlot,user);
// Session-only bounded cache: no plaintext is written to disk or persistent browser storage.
const assetCache=new Map(),assetPending=new Map();let assetBytes=0;const maxBytes=64*1024*1024,maxEntries=96;
async function cachedAsset(k,low=false){
 if(assetCache.has(k)){let blob=assetCache.get(k);assetCache.delete(k);assetCache.set(k,blob);return blob;}
 if(assetPending.has(k))return assetPending.get(k);
 const f=manifest.assets[k];if(!f)throw Error('题图尚未内置');
 const task=(async()=>{let blob=new Blob([await decrypt(f.path,k,assetVersion,low)],{type:f.mime});if(!preloadStopped&&blob.size<=maxBytes){assetCache.set(k,blob);assetBytes+=blob.size;while(assetBytes>maxBytes||assetCache.size>maxEntries){let first=assetCache.keys().next().value;assetBytes-=assetCache.get(first).size;assetCache.delete(first)}}return blob;})();
 assetPending.set(k,task);try{return await task}finally{assetPending.delete(k)}
}
let preloadQueue=[],preloadActive=0,preloadTimer=null,preloadStopped=false;
function pumpPreload(){
 if(preloadStopped)return;
 while(preloadActive<2&&preloadQueue.length){
  const k=preloadQueue.shift();if(assetCache.has(k)||assetPending.has(k))continue;
  preloadActive++;
  cachedAsset(k,true).catch(()=>{}).finally(()=>{preloadActive--;pumpPreload()});
 }
}
function prefetch(keys){
 if(preloadStopped)return;
 // A navigation replaces stale queued requests; visible images use the existing
 // deduplicated foreground path and do not wait for these two background slots.
 preloadQueue=[...new Set(keys)].filter(k=>Object.hasOwn(manifest.assets,k)&&!assetCache.has(k)&&!assetPending.has(k)).slice(0,10);
 clearTimeout(preloadTimer);
 if(preloadQueue.length)preloadTimer=setTimeout(pumpPreload,100);
}
async function lock(){
 preloadStopped=true;preloadQueue=[];clearTimeout(preloadTimer);
 assetCache.clear();assetBytes=0;await dropSession();
}
window.EXAM_VAULT={has:k=>Object.hasOwn(manifest.assets,k),available:manifest.available,audit:manifest.audit,asset:cachedAsset,prefetch,lock};
let metaCheck=null;
async function assetFailureReason(err){
 if(!metaCheck)metaCheck=readMeta().then(meta=>String(meta.salt)!==assetVersion).catch(()=>false).finally(()=>{metaCheck=null});
 if(await metaCheck)return {updated:true,text:'题库已更新，当前页面的解密会话属于旧版本。刷新并重新解锁后可继续，答题记录不会清除。'};
 return {updated:false,text:err?.name==='OperationError'?'图片解密校验失败，请重试。':err?.httpStatus===404?'本版本的图片文件未找到，请重试或标记有误。':'图片暂时无法加载，请重试。'};
}
const hydrate=el=>{
if(!el.matches?.('img[data-vault]')||el.dataset.vaultLoading)return;
el.parentElement?.querySelector('.vault-image-error')?.remove();
el.dataset.vaultLoading='1';const k=el.dataset.vault;
const fail=async err=>{
 if(!el.isConnected)return;delete el.dataset.vaultLoading;
 const reason=await assetFailureReason(err);if(!el.isConnected)return;
 el.alt='图片加载失败';el.style.minHeight='30px';
 const old=el.parentElement?.querySelector('.vault-image-error');if(old)old.remove();
 const box=document.createElement('div');box.className='vault-image-error';box.setAttribute('role','status');
 const message=document.createElement('span');message.textContent=reason.text;box.append(message);
 const button=document.createElement('button');button.type='button';button.className='mini';
 button.textContent=reason.updated?'刷新并重新解锁':'重新加载图片';
 button.onclick=()=>{if(reason.updated){location.reload();return}box.remove();hydrate(el);};
 box.append(button);el.after(box);
};
window.EXAM_VAULT.asset(k).then(blob=>{if(!el.isConnected)return;const url=URL.createObjectURL(blob);el.addEventListener('load',()=>URL.revokeObjectURL(url),{once:true});el.addEventListener('error',()=>{URL.revokeObjectURL(url);const cached=assetCache.get(k);if(cached){assetCache.delete(k);assetBytes-=cached.size}fail(Error('图像解码失败'));},{once:true});el.src=url;}).catch(fail);
};
observer=new MutationObserver(records=>{for(const r of records)for(const el of r.addedNodes){if(el.nodeType!==1)continue;hydrate(el);el.querySelectorAll?.('img[data-vault]').forEach(hydrate);}});
observer.observe(document.body,{childList:true,subtree:true});
const script=document.createElement('script');script.src='app.js?v='+encodeURIComponent(release);script.onload=()=>{};script.onerror=()=>{root.textContent='网页程序加载失败，请刷新重试。';};document.body.appendChild(script);
}
root.textContent='正在恢复考试会话…';
restoreSession().then(ok=>{if(!ok)gate();pruneSessions();});
})();
