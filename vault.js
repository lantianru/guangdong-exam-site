'use strict';
(() => {
const release=document.currentScript?.dataset.release||'';
const te=new TextEncoder(),td=new TextDecoder();
const base64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let vaultKey=null,manifest=null,observer=null;
const root=document.querySelector('#app');
const status=()=>document.querySelector('#vault-status');
function gate(){
root.innerHTML='<div class="login"><h1>广东省2027年度选调优秀大学毕业生笔试</h1><div class="wave"><div class="seat">机位号：<span>111</span></div><form class="loginbox" id="vault-form"><h2>考生登录 <small>Login</small></h2><div class="field"><label>账号：</label><input id="vault-user" autocomplete="username" placeholder="请输入账号" maxlength="60"></div><div class="field"><label>密码：</label><input id="vault-password" type="password" autocomplete="current-password" placeholder="输入题库解密密码" required></div><p id="vault-status" class="notice" role="status"></p><div class="loginbuttons"><button class="orange" type="submit">登录</button></div><p class="loginhint">密码仅在浏览器内用于解密，不上传。关闭或刷新后须重新解锁。</p></form><div class="bottomwave"></div></div></div>';
document.querySelector('#vault-form').addEventListener('submit',unlock);
}
async function bytes(path){const res=await fetch(new URL(path,document.baseURI),{cache:'no-store'});if(!res.ok)throw Error('题库文件暂不可用（'+res.status+'）');return new Uint8Array(await res.arrayBuffer());}
async function decrypt(path,aad){const blob=await bytes(path);if(blob.length<29)throw Error('文件损坏');return await crypto.subtle.decrypt({name:'AES-GCM',iv:blob.subarray(0,12),additionalData:te.encode(aad)},vaultKey,blob.subarray(12));}
async function unlock(e){
e.preventDefault();
const button=e.currentTarget.querySelector('button'),input=document.querySelector('#vault-password');button.disabled=true;status().textContent='正在解锁…';
try{
if(!window.isSecureContext||!crypto.subtle)throw Error('请通过 HTTPS 网页访问');
const res=await fetch('vault/meta.json',{cache:'no-store'});if(!res.ok)throw Error('加密题库尚未发布');
const meta=await res.json();if(meta.version!==1||meta.iterations!==600000||meta.kdf!=='PBKDF2-SHA256'||meta.cipher!=='AES-256-GCM')throw Error('不支持的题库格式');
const secret=await crypto.subtle.importKey('raw',te.encode(input.value),'PBKDF2',false,['deriveKey']);input.value='';
vaultKey=await crypto.subtle.deriveKey({name:'PBKDF2',salt:base64(meta.salt),iterations:meta.iterations,hash:'SHA-256'},secret,{name:'AES-GCM',length:256},false,['decrypt']);
manifest=JSON.parse(td.decode(await decrypt(meta.payload,'bank-v1')));
if(!Array.isArray(manifest.bank)||!manifest.scans||!manifest.assets)throw Error('题库格式异常');
window.BUILTIN_BANK=manifest.bank;window.SCAN_LIBRARY=manifest.scans;sessionStorage.setItem('gd-exam-v3:user',document.querySelector('#vault-user').value.trim()||'考生');
// Session-only bounded cache: no plaintext is written to disk or persistent browser storage.
const assetCache=new Map(),assetPending=new Map();let assetBytes=0;const maxBytes=64*1024*1024,maxEntries=96;
async function cachedAsset(k){
 if(assetCache.has(k)){let blob=assetCache.get(k);assetCache.delete(k);assetCache.set(k,blob);return blob;}
 if(assetPending.has(k))return assetPending.get(k);
 const f=manifest.assets[k];if(!f)throw Error('题图尚未内置');
 const task=(async()=>{let blob=new Blob([await decrypt(f.path,k)],{type:f.mime});if(blob.size<=maxBytes){assetCache.set(k,blob);assetBytes+=blob.size;while(assetBytes>maxBytes||assetCache.size>maxEntries){let first=assetCache.keys().next().value;assetBytes-=assetCache.get(first).size;assetCache.delete(first)}}return blob;})();
 assetPending.set(k,task);try{return await task}finally{assetPending.delete(k)}
}
window.EXAM_VAULT={has:k=>Object.hasOwn(manifest.assets,k),available:manifest.available,audit:manifest.audit,asset:cachedAsset};
const hydrate=el=>{
if(!el.matches?.('img[data-vault]')||el.dataset.vaultLoading)return;
el.dataset.vaultLoading='1';const k=el.dataset.vault;
window.EXAM_VAULT.asset(k).then(blob=>{if(!el.isConnected)return;const url=URL.createObjectURL(blob);el.addEventListener('load',()=>URL.revokeObjectURL(url),{once:true});el.addEventListener('error',()=>URL.revokeObjectURL(url),{once:true});el.src=url;}).catch(()=>{el.alt='原题图片无法加载或尚未内置';el.style.minHeight='30px';});
};
observer=new MutationObserver(records=>{for(const r of records)for(const el of r.addedNodes){if(el.nodeType!==1)continue;hydrate(el);el.querySelectorAll?.('img[data-vault]').forEach(hydrate);}});
observer.observe(document.body,{childList:true,subtree:true});
const script=document.createElement('script');script.src='app.js?v='+encodeURIComponent(release);script.onload=()=>{};script.onerror=()=>{root.textContent='网页程序加载失败，请刷新重试。';};document.body.appendChild(script);
status().textContent='已解锁，正在打开考试系统…';
}catch(err){vaultKey=null;manifest=null;status().textContent=err.name==='OperationError'?'密码不正确，或加密文件完整性校验失败。':err.message;button.disabled=false;}
}
gate();
})();
