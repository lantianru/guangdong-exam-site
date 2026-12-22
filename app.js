'use strict';
const TITLE='广东省2027年度选调优秀大学毕业生笔试',KEY='gd-exam-v3',bank=window.BUILTIN_BANK||[],scans=window.SCAN_LIBRARY||{},MATERIAL_BACKGROUNDS=['#ffffff','#c6e5c9','#cbdde2','#e8e5d8','#dbdcef','#f4e6bd'],HIGHLIGHT_YELLOW='#ffff00';
const $=s=>document.querySelector(s),app=$('#app'),modal=$('#modal'),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=(k,d)=>{if(k.startsWith('cloud:')&&window.EXAM_CLOUD?.active)return window.EXAM_CLOUD.read(k.slice(6),d);try{return JSON.parse(localStorage.getItem(KEY+':'+k))??d}catch{return d}},put=(k,v)=>{if(k.startsWith('cloud:')&&window.EXAM_CLOUD?.active)return window.EXAM_CLOUD.update(k.slice(6),v);try{localStorage.setItem(KEY+':'+k,JSON.stringify(v))}catch(e){alert('本地存储空间不足，请先导出备份。');throw e}};
let user=sessionStorage.getItem(KEY+':user')||'',mode='',tab='select',paper=null,kind='objective',run=null,pos=0,mat=0,scanpage=1,timer=null,record=null,pending=null,viewScan=null,materialFont=Math.max(13,Math.min(34,Number(load('font',17))||17)),questionZoom=load('questionZoom',0),autoAdvance=load('autoAdvance',false)===true,reviewFilter='all';
let materialBackground=load('materialBackground',MATERIAL_BACKGROUNDS[0]);
if(!MATERIAL_BACKGROUNDS.includes(materialBackground))materialBackground=MATERIAL_BACKGROUNDS[0];
const removeRecord=k=>k.startsWith('cloud:')?window.EXAM_CLOUD.update(k.slice(6),undefined):localStorage.removeItem(KEY+':'+k);
const u=k=>window.EXAM_CLOUD?.active?'cloud:'+k:'u:'+user+':'+k, history=()=>load(u('history'),[]), overrides=()=>load(u('keys'),{}), wrongs=()=>load(u('wrongs'),{}), allQ=()=>paper[kind].questions, cur=()=>allQ()[pos], getKey=q=>overrides()[q.uid]?.answer||q.answer||'', category=q=>overrides()[q.uid]?.section||q.section||'综合题', uid=q=>q.uid||paper.id+'-'+kind+'-'+q.id, abc='ABCDE';
const clock=s=>{s=Math.max(0,Math.floor(s));return [Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')},pct=(n,d)=>d?(100*n/d).toFixed(1):'—',words=t=>Array.from((t||'').replace(/\s/g,'')).length;
const index=new Map();for(const p of bank)for(const k of ['objective','essay'])for(const q of p[k]?.questions||[])index.set(q.uid,{q,p,k});
const acc=()=>u('run:'+paper.id+':'+kind);applyTextSettings();
function header(right='',exam=false){return `<header class="top"><div class="identity">${exam?'<div class="candidate"><div class="avatar"></div><span>'+esc(user)+'</span></div>':''}<div class="heading">${TITLE}<br><strong>行政职业能力测验/申论</strong></div></div><div class="right">${right}</div></header>`}
function dialog(title,body,actions='',wide=false){closeSettingsMenu();modal.innerHTML=`<div class="dialogshade"><div class="dialog ${wide?'wide':''}"><h2>${esc(title)}</h2>${body}<div class="dialogfooter">${actions||'<button class="blue" onclick="closeDialog()">关闭</button>'}</div></div></div>`}function closeDialog(){closeSettingsMenu();modal.innerHTML='';viewScan=null}function stop(){clearInterval(timer);timer=null}


const linkedPDF=new Set(window.EXAM_VAULT.available||[]);
const pdfCount=()=>linkedPDF.size;
async function refreshSources(){}
function pdfManage(){const qs=bank.flatMap(p=>p.objective?.questions||[]),ready=qs.filter(q=>q.webText||linkedPDF.has(q.scanId)).length,a=window.EXAM_VAULT.audit||{},flags=a.flags||{},counts=a.counts||{};dialog('题库状态与质检',`<p>客观题可用：${ready} / ${qs.length}；完整原卷：${pdfCount()} / ${Object.keys(scans).length}。</p><p>已执行结构检查：客观题 ${counts.objective??'—'} 道、申论 ${counts.essay??'—'} 道。</p><p>源资料修正：${a.correctedMultipleChoice||0} 道多选题、${a.correctedMaterialGroups||0} 组资料分析材料。</p><p>独立练习质量检查：${a.drillQuality?.counts?.checked??'—'} 道；通过 ${a.drillQuality?.counts?.ready??'—'} 道；待拆分或核对 ${a.drillQuality?.counts?.pending??'—'} 道。</p><p>待复核项（同一题可能有多项）：</p>${Object.entries(flags).map(([k,v])=>`<p>${esc(k)}：${v} 道</p>`).join('')||'<p>未发现结构异常。</p>'}<p class="muted">结构检查不等于逐题人工校对。扫描题、公式和答案仍需结合原资料复核。</p>`)}
function fitQuestionImage(el){
 if(!el.closest('.scale-question-media')||!el.naturalWidth||!el.naturalHeight)return;
 const w=el.naturalWidth,h=el.naturalHeight;
 let limits;
 if(el.classList.contains('figure-preview')){
   limits=el.closest('.figure-logic')?[705,338]:el.closest('.figure-science')?[540,330]:[390,270];
 }else if(el.classList.contains('question-preview'))limits=[660,Infinity];
 else if(el.classList.contains('qimage'))limits=[540,360];
 else return;
 const prior=Math.min(w,limits[0],limits[1]*w/h);
 el.style.setProperty('width','min(100%, '+Math.round(prior*1.5)+'px)','important');
 el.style.setProperty('max-width','100%','important');
 el.style.setProperty('height','auto','important');
 el.style.setProperty('max-height','none','important');
}
function rawVaultImg(key,cl='qimage',alt='原题截图'){return window.EXAM_VAULT.has(key)?`<img class="${cl}" data-vault="${esc(key)}" alt="${esc(alt)}" draggable="false"${['figure-preview','question-preview','qimage'].includes(cl)?' onload="fitQuestionImage(this)"':''}>`:'<p class="muted">此原题资源尚未内置。</p>'}
function pdfFrame(id,p){return vaultImg('page/'+id+'/'+Math.max(1,p||1),'pdfpreview','原卷第 '+p+' 页')}

function vaultImg(key,cl='qimage',alt='原题截图'){
 if(!window.EXAM_VAULT.has(key))return '<p class="muted">此原题资源尚未内置。</p>';
 return '<div class="exam-image-frame '+(cl==='figure-preview'?'isolated-figure':'')+'">'+rawVaultImg(key,cl,alt)+'<div class="image-tools"><button type="button" class="mini" onclick="zoomExamImage(this)">放大查看</button></div></div>';
}
async function zoomExamImage(btn){
 const image=btn.closest('.exam-image-frame')?.querySelector('img');
 if(!image)return;
 if(document.querySelector('#exam-image-zoom'))return;
 const overlay=document.createElement('div');overlay.id='exam-image-zoom';overlay.className='image-zoom-overlay';
 overlay.innerHTML='<div class="zoom-toolbar"><strong>题图放大查看</strong><button data-zoom="fit">适应窗口</button><button data-zoom="1">原始尺寸</button><button data-zoom="1.5">150%</button><button data-zoom="2">200%</button><button data-zoom="3">300%</button><button class="zoom-close">关闭 ×</button></div><div class="zoom-content"><p>图片加载中…</p></div>';
 document.body.appendChild(overlay);
 let url=null,closed=false,preview=null;
 const close=()=>{closed=true;overlay.remove();document.removeEventListener('keydown',onKey,true);if(url)URL.revokeObjectURL(url)};
 const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close()}};
 document.addEventListener('keydown',onKey,true);
 overlay.querySelector('.zoom-close').onclick=close;
 overlay.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>{if(!preview||!preview.naturalWidth)return;let v=b.dataset.zoom;preview.style.width=v==='fit'?'auto':Math.round(preview.naturalWidth*Number(v))+'px';preview.style.maxWidth=v==='fit'?'100%':'none';overlay.querySelectorAll('[data-zoom]').forEach(x=>x.classList.toggle('active',x===b));});
 try{
  if(image.dataset.vault){let blob=await window.EXAM_VAULT.asset(image.dataset.vault);if(closed)return;url=URL.createObjectURL(blob)}
  if(closed)return;
  preview=document.createElement('img');preview.alt=image.alt||'原题图片';preview.src=url||image.src;
  preview.style.maxWidth='100%';overlay.querySelector('.zoom-content').replaceChildren(preview);
  overlay.querySelector('[data-zoom="fit"]').classList.add('active');
 }catch(e){if(!closed)overlay.querySelector('.zoom-content').textContent='图片加载失败，请关闭后重试。'}
}
function materialFigures(m){return (m.figureKeys||[]).map(k=>vaultImg(k,'figure-preview','资料分析图表')).join('')}
function reviewMaterial(q){let p=index.get(q.uid)?.p,ms=p?.objective?.materials||[];if(category(q)!=='资料分析'||!ms.length)return '';let selected=q.materialIds?.length?ms.filter(m=>q.materialIds.includes(m.id)):ms;return selected.length?'<details class="review-material"><summary>查看对应资料</summary>'+selected.map(m=>'<div class="materialtext">'+materialMarkup(m)+'</div>'+materialFigures(m)+(m.images||[]).map(x=>img(x)).join('')).join('')+'</details>':''}
document.addEventListener('click',e=>{const image=e.target.closest?.('.exam-image-frame img');if(image){const btn=image.closest('.exam-image-frame').querySelector('.image-tools button');if(btn)zoomExamImage(btn)}});

function showOriginalForCurrent(){let q=cur();if(q?.scanId)openScan(q.uid,'scanId')}

function login(){stop();app.innerHTML=`<div class="login"><h1>${TITLE}</h1><div class="wave"><div class="seat">机位号： <span>111</span></div><form class="loginbox" onsubmit="event.preventDefault();auth(false)"><h2>考生登录 <small>Login</small></h2><div class="field"><label>账号：</label><input id="username" required placeholder="请输入账号" autocomplete="username"></div><div class="field"><label>密码：</label><input id="password" type="password" required placeholder="请输入密码"></div><div class="notice" id="msg"></div><div class="loginbuttons"><button class="orange" type="submit">登录</button><button class="red" type="button" onclick="auth(true)">注册</button></div><p class="loginhint">本地账户，仅用于区分作答记录，不是网络安全认证。</p></form><div class="bottomwave"></div></div></div>`}
async function auth(reg){let n=$('#username').value.trim(),p=$('#password').value;if(!n||!p)return;try{let digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(n+'|'+p)))).map(x=>x.toString(16).padStart(2,'0')).join(''),users=load('users',{});if(reg){if(Object.hasOwn(users,n))throw Error('账号已存在');Object.defineProperty(users,n,{value:digest,enumerable:true});put('users',users)}else if(!Object.hasOwn(users,n)||users[n]!==digest)throw Error('账号或密码错误');user=n;sessionStorage.setItem(KEY+':user',n);home()}catch(e){$('#msg').textContent=e.message||'请使用 Chrome 或 Edge 打开'}}
async function logout(){save();if(window.EXAM_CLOUD&&!await window.EXAM_CLOUD.leave())return;stop();await window.EXAM_VAULT?.lock?.();sessionStorage.removeItem(KEY+':user');sessionStorage.removeItem(KEY+':active');user='';location.reload()}

const practiceCats=['政治理论','常识判断','科学推理','数字推理','数量分析','言语理解','资料分析','图形推理','定义判断','逻辑判断','类比推理','申论','求是专栏'];
let practiceCat=load('practiceCat','政治理论');
const readyQ=q=>!!(q.webText||q.scanId&&linkedPDF.has(q.scanId));
const duration=(p,k)=>p.type==='suite'?(k==='essay'?180:90):p.type==='select'?(k==='essay'?120:90):0;
function practiceQs(p,c){return (p.objective?.questions||[]).filter(q=>category(q)===c)}
function practicePapers(c){return bank.filter(p=>(p.type==='practice'||p.type==='suite'&&c!=='申论')&&(c==='申论'?p.essay?.questions?.length:practiceQs(p,c).length))}
function selectPractice(c){if(!practiceCats.includes(c))return;practiceCat=c;put('practiceCat',c);home('practice')}
function practiceCard(p,c){let i=bank.indexOf(p);if(c==='申论')return '<article class="paper" data-name="'+esc(p.title)+'"><div><h3>'+esc(p.title)+'</h3><div class="status">'+p.essay.questions.length+' 题 · 正计时 · 参考答案</div></div><div class="actions"><button class="blue" onclick="enter('+i+',\'essay\')">开始练习</button></div></article>';let qs=practiceQs(p,c),ready=qs.filter(readyQ),known=ready.filter(q=>getKey(q)).length;return '<article class="paper" data-name="'+esc(p.title)+'"><div><h3>'+esc(p.title)+'</h3><div class="status">可练 '+ready.length+' / '+qs.length+' 题 · '+known+' 题有答案'+(ready.length<qs.length?' · 部分原题未内置':'')+'</div></div><div class="actions"><button class="blue" '+(!ready.length?'disabled':'')+' onclick="startPractice('+i+',1,'+ready.length+')">整组刷题</button>'+(ready.length>1?'<button onclick="practiceRange('+i+','+ready.length+')">分批刷题</button>':'')+'</div></article>'}
function practiceRange(i,n){dialog('分批刷题','<p>选择当前板块内可练题的起止序号（1–'+n+'）</p><div class="rowselect"><input id="from" type="number" min="1" max="'+n+'" value="1"> 至 <input id="to" type="number" min="1" max="'+n+'" value="'+Math.min(20,n)+'"></div>','<button onclick="closeDialog()">取消</button><button class="blue" onclick="startPractice('+i+',+document.querySelector(\'#from\').value,+document.querySelector(\'#to\').value)">开始</button>')}
function startPractice(i,a,b){const p=bank[i],qs=practiceQs(p,practiceCat).filter(readyQ);if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<a||b>qs.length)return alert('请输入有效序号');let subset=qs.slice(a-1,b);prepare({...p,id:p.id+'-section-'+practiceCat+'-'+a+'-'+b,title:p.title+' · '+practiceCat+(a===1&&b===qs.length?'':'（'+a+'–'+b+'）'),type:'practice',objective:{...p.objective,questions:subset},essay:undefined},'objective')}
const randomCount=()=>Math.max(1,Math.min(500,Number(load(u('randomCount'),20))||20));
const reports=()=>load(u('reports'),{});
function questionSignature(q){return q.webText&&q.stem&&q.options?.length?JSON.stringify([q.stem.replace(/\s/g,''),q.options.map(x=>String(x).replace(/\s/g,''))]):q.uid}
function answeredBefore(){
 const seen=new Set()
 for(const r of history()){
  for(const [id,value] of Object.entries(r.answers||{})){
   if(!String(value??'').trim())continue
   seen.add(id)
   const q=index.get(id)?.q
   if(q)seen.add(questionSignature(q))
  }
 }
 return q=>seen.has(q.uid)||seen.has(questionSignature(q))
}
function freshFirst(shuffled){
 const answered=answeredBefore(),fresh=[],repeat=[]
 for(const q of shuffled)(answered(q)?repeat:fresh).push(q)
 return fresh.concat(repeat)
}
function pickFreshPaper(papers){
 const answered=answeredBefore()
 const counts=papers.map(p=>p.objective.questions.filter(q=>!answered(q)).length)
 const best=Math.max(...counts),choices=papers.filter((_,i)=>counts[i]===best)
 return choices[Math.floor(Math.random()*choices.length)]
}
function pool(c){let m=new Map(),seen=new Set();for(let p of bank){if(p.type!=='practice'&&p.type!=='suite')continue;let k=c==='申论'?'essay':'objective';for(let q of p[k]?.questions||[]){if(k==='objective'&&(category(q)!==c||!readyQ(q)||q.drillReady===false))continue;let sig=questionSignature(q);if(seen.has(sig)||m.has(q.uid))continue;seen.add(sig);m.set(q.uid,q)}}return [...m.values()]}
function randomSettings(){dialog('随机刷题设置',`<p>每次抽题数量（求是专栏固定整套20题，其余板块设置一次即可）</p><p><input id="randomN" type="number" min="1" max="500" value="${randomCount()}"> 道</p><p class="muted">题库不足时抽取全部可用题；同一次不重复。申论保留原题对应材料。</p>`,`<button onclick="closeDialog()">取消</button><button class="blue" onclick="saveRandomSettings()">保存设置</button>`)}
function saveRandomSettings(){let n=Number($('#randomN').value);if(!Number.isInteger(n)||n<1||n>500)return alert('请输入1至500之间的整数');put(u('randomCount'),n);home('practice')}
function dynamicPaper(id,title,type,ids,k){let xs=ids.map(id=>index.get(id)).filter(x=>x&&x.k===k);return {id,title,type,[k]:{questions:xs.map(x=>x.q),materials:[]}}}
function activeRandom(c,k){let old=load(u('run:random-'+c+':'+k),null);return old&&!old.finished&&old.ids?.length?old:null}
function resumeOldRandom(c){let k=c==='申论'?'essay':'objective',old=activeRandom(c,k);if(old)prepare(dynamicPaper('random-'+c,c+' · 随机刷题','practice',old.ids,k),k)}
function restartRandom(c){let k=c==='申论'?'essay':'objective';removeRecord(u('run:random-'+c+':'+k));sessionStorage.removeItem(KEY+':active');closeDialog();startRandom(c)}
function pendingDrillCount(c){return bank.filter(p=>p.type==='practice'||p.type==='suite').reduce((n,p)=>n+(p.objective?.questions||[]).filter(q=>category(q)===c&&q.drillReady===false&&!q.sourceRetired).length,0)}
function startRandom(c){if(c==='求是专栏')return startQiushi();let k=c==='申论'?'essay':'objective',id='random-'+c,old=activeRandom(c,k);if(old){let p=dynamicPaper(id,c+' · 随机刷题','practice',old.ids,k);if(p[k].questions.length===old.ids.length){if(k==='objective'&&p[k].questions.some(q=>q.drillReady===false)){dialog('上次练习含待拆分题目','<p>题库已更新，上次练习仍包含未独立拆分或待核对的题目。可以保留旧进度继续，或清除本次未交卷进度并重新抽取。</p>','<button onclick="closeDialog()">取消</button><button onclick="resumeOldRandom(\''+c+'\')">继续旧练习</button><button class="blue" onclick="restartRandom(\''+c+'\')">重新抽题</button>');return}prepare(p,k);return}return alert('未完成的练习题库有变化，请导出备份后处理。')}let qs=pool(c);if(!qs.length)return alert('该板块暂没有可用题目');for(let i=qs.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[qs[i],qs[j]]=[qs[j],qs[i]]}prepare(dynamicPaper(id,c+' · 随机刷题','practice',freshFirst(qs).slice(0,randomCount()).map(q=>q.uid),k),k)}
function qiushiPapers(){return bank.filter(p=>p.type==='qiushi'&&p.objective?.questions?.length===20&&p.objective.questions.every((q,i)=>Number(q.id)===i+1&&readyQ(q)&&q.drillReady!==false&&q.answer))}
function qiushiAttempt(ids){const p=index.get(ids[0])?.p;if(!p||p.type!=='qiushi'||ids.length!==20||p.objective.questions.some((q,i)=>q.uid!==ids[i]))return null;return dynamicPaper('random-求是专栏',p.title,'practice',ids,'objective')}
function startQiushi(){const old=activeRandom('求是专栏','objective');if(old){const p=qiushiAttempt(old.ids);return p?prepare(p,'objective'):alert('未完成的求是套卷有变化，请保留备份后处理。')}const papers=qiushiPapers();if(!papers.length)return alert('暂无完整的求是套卷');const p=pickFreshPaper(papers);prepare(qiushiAttempt(p.objective.questions.map(q=>q.uid)),'objective')}
function startQiushiExtra(){const p=bank.find(p=>p.type==='qiushi-extra');if(p)prepare(dynamicPaper('qiushi-extra-practice',p.title,'practice',p.objective.questions.map(q=>q.uid),'objective'),'objective')}
function qiushiCard(star){const n=qiushiPapers().length,old=activeRandom('求是专栏','objective');return `<article class="random-card"><div class="random-card-heading"><h3>求是专栏</h3><button type="button" class="practice-star ${star?'starred':''}" data-category="求是专栏" title="${star?'取消星标':'添加星标'}" aria-label="${star?'取消星标：求是专栏':'添加星标：求是专栏'}" aria-pressed="${star}" onclick="togglePracticeStar('求是专栏')">${star?'★':'☆'}</button></div><p class="status">${n} 套 · ${n*20} 题 · 每次 20 题${bank.some(p=>p.type==='qiushi-extra')?' · <button type="button" class="qiushi-extra-link" onclick="startQiushiExtra()" title="卷八无编号补充题">补充题（1）</button>':''}</p><button class="blue" ${!n&&!old?'disabled':''} onclick="startQiushi()">${old?'继续上次套卷':'随机抽一套'}</button></article>`}
function practiceStars(){let v=load(u('practiceStars'),[]);return Array.isArray(v)?[...new Set(v.filter(c=>practiceCats.includes(c)))]:[]}
function orderedPracticeCats(){let s=new Set(practiceStars());return [...practiceCats].sort((a,b)=>Number(s.has(b))-Number(s.has(a)))}
function togglePracticeStar(c){if(!practiceCats.includes(c))return;let s=new Set(practiceStars());s.has(c)?s.delete(c):s.add(c);put(u('practiceStars'),[...s]);let area=$('#listarea');if(mode==='home'&&tab==='practice'&&area){area.innerHTML=practiceHome();[...area.querySelectorAll('.practice-star')].find(b=>b.dataset.category===c)?.focus({preventScroll:true})}}
function practiceHome(){let stars=new Set(practiceStars());return `<div class="homebar"><strong>板块随机刷题</strong><div class="tools"><span>每次 ${randomCount()} 题（求是专栏除外）</span><button onclick="randomSettings()">⚙ 题量设置</button></div></div><div class="noticebox">不限时正计时；普通板块随机抽题，求是专栏随机整套；交卷后统一显示正确答案和解析。选调完整真题单独保留，不混入专项。点击星标可将常练板块置顶。随机抽题纳入通过基础结构检查的记录；这不代表逐题视觉及原解析均已核对。未拆分原页题仍保留在原卷。</div><div class="random-grid">${orderedPracticeCats().map(c=>{if(c==='求是专栏')return qiushiCard(stars.has(c));let n=pool(c).length,k=c==='申论'?'essay':'objective',old=activeRandom(c,k),star=stars.has(c);return `<article class="random-card"><div class="random-card-heading"><h3>${c}</h3><button type="button" class="practice-star ${star?'starred':''}" data-category="${esc(c)}" title="${star?'取消星标':'添加星标'}" aria-label="${star?'取消星标：':'添加星标：'}${esc(c)}" aria-pressed="${star}" onclick="togglePracticeStar('${c}')">${star?'★':'☆'}</button></div><p class="status">基础结构可练习 ${n} 道 · 每次 ${Math.min(randomCount(),n)} 道${c!=='申论'&&pendingDrillCount(c)?' · '+pendingDrillCount(c)+' 道待拆分/核对':''}</p><button class="blue" ${!n&&!old?'disabled':''} onclick="startRandom('${c}')">${old?'继续上次刷题':'随机刷题'}</button></article>`}).join('')}</div>`}
function reportQuestion(id){let x=index.get(id);if(!x)return;let e=reports()[id];dialog('标记有误',`<p>选择需要复核的内容（不会立即修改答案或分数）。</p><p><select id="reportType"><option>题干/选项有误</option><option>标准答案有误</option><option>解析有误</option><option>图片/材料缺失</option><option>题型分类或其他问题</option></select></p><textarea id="reportNote" placeholder="可选：写下具体问题，方便后续核对">${esc(e?.note||'')}</textarea>`,`<button onclick="closeDialog()">取消</button><button class="blue" onclick="saveReport('${esc(id)}')">加入待纠错</button>`)}
function saveReport(id){let x=index.get(id);if(!x)return;let r=reports(),q=x.q;r[id]={id,section:category(q),title:x.p.title,question:q.id,source:q.source||x.p.title,scanPage:q.scanPage||null,answerPage:q.answerPage||null,reason:$('#reportType').value,note:$('#reportNote').value.trim(),reportedAt:Date.now(),myAnswer:(mode==='exam'?run?.answers[id]:record?.answers[id])||'',originalAnswer:getKey(q)};put(u('reports'),r);closeDialog();if(mode==='exam')renderExam();else if(mode==='review')review(reviewFilter);else if(mode==='corrections')showCorrections()}
function reportButton(q){return `<button class="mini report-btn" onclick="reportQuestion('${esc(q.uid)}')">${reports()[q.uid]?'已标记有误':'标记有误'}</button>`}
function showCorrections(){stop();mode='corrections';let entries=Object.values(reports()).sort((a,b)=>b.reportedAt-a.reportedAt);app.innerHTML=`<div class="screen">${header(`<button class="orange" onclick="home('wrong')">返回错题本</button>`)}<div class="review"><div class="homebar"><strong>待纠错 · ${entries.length} 题</strong><div class="tools"><button onclick="exportReports()">导出完整 JSON</button><button class="blue" onclick="exportReportsCSV()">导出纠错清单 CSV</button></div></div><div class="noticebox">与普通错题独立；标记不修改原有计分，核对后主动移除。</div>${entries.map(e=>{let x=index.get(e.id),q=x?.q;return `<div class="reviewcard"><h3>${esc(e.section)} · ${esc(e.reason)}</h3><p class="source">${esc(e.title)} · 第 ${esc(e.question)} 题<br>${esc(e.source)}${e.scanPage?' · 原题PDF第 '+e.scanPage+' 页':''}${e.answerPage?' · 解析PDF第 '+e.answerPage+' 页':''}</p><p>${esc(e.note||'未填写备注')}</p>${q?reviewCard(q,{title:e.title,kind:x.k,answers:{[q.uid]:e.myAnswer}}):'原题目前不可用'}<div class="tools"><button onclick="resolveReport('${esc(e.id)}')">已核实 / 移出待纠错</button></div></div>`}).join('')||'<p>暂无待纠错题目。</p>'}</div></div>`}
function resolveReport(id){if(!confirm('确定已核实此题并移出待纠错？'))return;let r=reports();delete r[id];put(u('reports'),r);showCorrections()}
function correctionExportRows(){
 return Object.values(reports()).sort((a,b)=>b.reportedAt-a.reportedAt).map(e=>{
  const x=index.get(e.id),q=x?.q||null;
  return {...e,paperId:x?.p?.id||'',kind:x?.k||'',sourceNumber:q?.sourceNumber??q?.id??e.question,scanId:q?.scanId||'',scanEndPage:q?.scanEndPage||null,answerScanId:q?.answerScanId||q?.referenceScanId||'',referencePage:q?.referencePage||null,bankAnswer:q?.answer||'',currentScanPage:q?.scanPage||null,currentAnswerPage:q?.answerPage||q?.referencePage||null,displayAuditStatus:q?.displayAuditStatus||'',drillIssues:q?.drillIssues||[],auditFlags:q?.auditFlags||[],questionData:q};
 });
}
function downloadCorrectionFile(content,type,extension){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));
 a.href=url;a.download='待纠错题目-'+new Date().toISOString().slice(0,10)+'.'+extension;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportReports(){downloadCorrectionFile(JSON.stringify(correctionExportRows(),null,2),'application/json;charset=utf-8','json')}
function correctionCSVCell(value){
 let s=String(value??'');
 if(/^[\s\uFEFF]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}
function exportReportsCSV(){
 const columns=['题目UID','试卷ID','试卷','题型','原题号','来源','原题资源ID','标记时原题页','当前原题页','原题末页','答案资源ID','标记时解析页','当前解析页','问题类型','备注','我的答案','标记时答案','当前题库答案','标记时间','结构问题','显示核对状态','题干','选项'];
 const rows=correctionExportRows().map(e=>[e.id,e.paperId,e.title,e.section,e.sourceNumber,e.source,e.scanId,e.scanPage,e.currentScanPage,e.scanEndPage,e.answerScanId,e.answerPage,e.currentAnswerPage,e.reason,e.note,e.myAnswer,e.originalAnswer,e.bankAnswer,e.reportedAt?new Date(e.reportedAt).toISOString():'',[...e.drillIssues,...e.auditFlags].join('；'),e.displayAuditStatus,e.questionData?.stem||'',(e.questionData?.options||[]).map(o=>typeof o==='string'?o:JSON.stringify(o)).join('\n')]);
 const csv=[columns,...rows].map(r=>r.map(correctionCSVCell).join(',')).join('\r\n');
 downloadCorrectionFile('\uFEFF'+csv,'text/csv;charset=utf-8','csv');
}
function explanationParagraphs(value){
 const lines=String(value??'').replace(/\r\n?/g,'\n').split('\n'),out=[];
 let paragraph='',previous='',force=false,kind='';
 const label=t=>/^(?:[【［\[]?\s*(?:正确答案|参考答案|答案|解析|答案解析|解题思路|考点|故正确答案为)\s*(?:[】］\]]|[:：])|[A-DＡ-Ｄ]\s*(?:项|[.．、:：])|[①②③④⑤⑥⑦⑧⑨⑩]|[一二三四五六七八九十]+[、.]|[（(][一二三四五六七八九十\d]+[）)]|\d+[.．、]\s*)/.test(t);
 const formula=t=>/[=＝<>≤≥≈≠√∑∫±×÷^]/.test(t)&&((t.match(/[\u3400-\u9fff]/g)||[]).length<8);
 const flush=()=>{if(paragraph)out.push('<p'+(kind==='formula'?' class="explanation-formula"':'')+'>'+esc(paragraph)+'</p>');paragraph='';kind='';previous='';force=false};
 for(const raw of lines){
  const t=raw.trim();
  if(!t){flush();continue}
  const math=formula(t),heading=label(t),indented=/^(?: {2,}|\t|\u3000)/.test(raw);
  const prose=(t.match(/[\u3400-\u9fff]/g)||[]).length>=2;
  const oldProse=(previous.match(/[\u3400-\u9fff]/g)||[]).length>=2;
  const end=/[。！？!?；;][”’」』）)]?$/.test(previous);
  if(paragraph&&(force||math||kind==='formula'||heading||indented||end||!prose||!oldProse))flush();
  if(!paragraph){paragraph=t;kind=math?'formula':'';}
  else{const sep=/[A-Za-z0-9]$/.test(paragraph)&&/^[A-Za-z0-9]/.test(t)?' ':'';paragraph+=sep+t;}
  previous=t;force=/^(?:[【［\[]?\s*(?:正确答案|答案)\s*[】］\]]?\s*[:：]?\s*[A-DＡ-Ｄ]{1,4}[.。]?)$/.test(t)||math;
 }
 flush();
 return out.join('');
}
function explanationHTML(q){let imgKey='explanation/'+q.uid,has=window.EXAM_VAULT?.has;let picture=has&&has(imgKey)?vaultImg(imgKey,'question-preview','原解析截图'):q.answerScanId&&linkedPDF.has(q.answerScanId)&&q.answerPage?Array.from({length:Math.min(5,Math.max(1,(q.answerEndPage||q.answerPage)-q.answerPage+1))},(_,i)=>pdfFrame(q.answerScanId,q.answerPage+i)).join(''):'';return `<div class="explanation"><b>本题答案解析：</b>${q.sourceExplanationNote?`<p class="muted">${esc(q.sourceExplanationNote)}</p>`:""}${q.explanation?`<div class="explanation-text">${explanationParagraphs(q.explanation)}</div>`:''}${picture&&q.inlineExplanationFigure?picture:picture?`<details ${!q.explanation?'open':''}><summary>原资料解析截图</summary>${picture}</details>`:''}${!q.explanation&&!picture?'<p class="muted">原解析暂缺，待复核。</p>':''}</div>`}
function home(t=tab){stop();closeDialog();window.EXAM_VAULT?.prefetch?.([]);mode='home';tab=['science','number'].includes(t)?'practice':t;if(t==='science')practiceCat='科学推理';if(t==='number')practiceCat='数字推理';run=null;paper=null;let tabs=[['select','选调模拟'],['practice','板块刷题'],['suite','套卷模拟'],['wrong','错题本']];let ps=bank.filter(p=>p.type===tab);app.innerHTML='<div class="screen">'+header((window.EXAM_CLOUD?.button()||'')+'<span>'+esc(user)+'</span><button onclick="pdfManage()">题库状态</button><button onclick="showHistory()">成绩记录</button><button class="orange" onclick="logout()">退出</button>')+'<div class="home"><div class="home-tabs">'+tabs.map(([k,l])=>'<button class="'+(k===tab?'on':'')+'" onclick="home(\''+k+'\')">'+l+(k==='wrong'?' · '+Object.keys(wrongs()).length:'')+'</button>').join('')+'</div><div id="listarea">'+(tab==='wrong'?wrongList():tab==='practice'?practiceHome():'<div class="noticebox">'+(tab==='suite'?'独立套卷：行测90分钟，申论180分钟，分别交卷，不自动跳转。':'选调模拟保持原规则：行测90分钟，申论120分钟；有申论的选调卷交行测后直接进入申论。')+'</div><div class="homebar"><strong>共 '+ps.length+' 组</strong><input id="search" placeholder="搜索试卷/年份" oninput="filterPapers(this.value)"></div><div id="papers">'+(ps.map(p=>paperCard(p)).join('')||'<div class="noticebox">暂无完整导入的套卷。</div>')+'</div>')+'</div><div class="footnote">历史记录和错题保存在当前浏览器，请定期导出备份。</div></div></div>'}
function paperCard(p){let i=bank.indexOf(p),qs=p.objective?.questions||[],known=qs.filter(q=>getKey(q)).length,ready=qs.filter(readyQ).length,essay=p.essay?.questions?.length||0;return '<article class="paper" data-name="'+esc(p.title)+'"><div><h3>'+esc(p.title)+'</h3><div class="status">'+(qs.length?'行测 '+ready+'/'+qs.length+' 题可用 · '+known+' 题有答案'+(known<qs.length?' · 未核对题不计分':''):'')+(essay?' · 申论 '+essay+' 题':'')+'</div></div><div class="actions">'+(qs.length?'<button class="blue" '+(ready!==qs.length?'disabled title="原题资源不完整"':'')+' onclick="enter('+i+',\'objective\')">行测 · '+duration(p,'objective')+'分钟</button>':'')+(p.type==='select'&&ready&&ready<qs.length?'<button onclick="enterText('+i+')">已内置题练习（'+ready+'）</button>':'')+(essay?'<button class="blue" onclick="enter('+i+',\'essay\')">申论 · '+duration(p,'essay')+'分钟</button>':'')+'</div></article>'}

function filterPapers(v){document.querySelectorAll('[data-name]').forEach(e=>e.hidden=!e.dataset.name.toLowerCase().includes(v.trim().toLowerCase()))}
function rangeDialog(i){let n=bank[i].objective.questions.length;dialog('分批刷题',`<p>请输入起止序号（1–${n}）</p><div class="rowselect"><input type="number" id="from" min="1" max="${n}" value="1"> 至 <input type="number" id="to" min="1" max="${n}" value="${Math.min(n,20)}"></div>`,`<button onclick="closeDialog()">取消</button><button class="blue" onclick="startRange(${i})">开始</button>`)}
function startRange(i){let base=bank[i],a=+$('#from').value,b=+$('#to').value;if(a<1||b<a||b>base.objective.questions.length)return alert('请输入有效范围');let p={...base,id:base.id+'-range-'+a+'-'+b,title:base.title+'（序号 '+a+'–'+b+'）',objective:{...base.objective,questions:base.objective.questions.slice(a-1,b)}};prepare(p,'objective')}
function enter(i,k){prepare(bank[i],k)}
function enterText(i){const base=bank[i],qs=base.objective.questions.filter(readyQ);if(!qs.length)return;prepare({...base,id:base.id+'-embedded-text',type:'practice',title:base.title+' · 已内置题练习（非完整套卷）',objective:{...base.objective,questions:qs},essay:undefined},'objective')}
function prepare(p,k){if(!p[k]?.questions?.length)return alert('该科目暂未导入');if(k==='objective'){let missing=[...new Set((p.objective?.questions||[]).filter(q=>!q.webText).map(q=>q.scanId).filter(id=>id&&scans[id]&&!linkedPDF.has(id)))];if(missing.length){dialog('该套卷原题尚不完整',`<p>部分原题尚未内置，请返回首页使用已内置题练习。</p>${missing.map(id=>`<p class="muted">${esc(scans[id].title)}</p>`).join('')}`);return}}paper=p;kind=k;let old=load(acc(),null);if(old&&!old.finished){run=old;pos=Math.min(old.pos||0,allQ().length-1);mat=old.mat||0;scanpage=old.page||cur().scanPage||1;begin();return}scheduleExamImages(0);if(usesPreExam(p)){showInputTest();return}dialog('考试须知',`<p>${esc(p.title)} · ${k==='essay'?'申论':'客观题'}</p><p>共 ${allQ().length} 题，${duration(p,k)?'限时 '+duration(p,k)+' 分钟，到点自动交卷':'正计时，不限时'}。</p><p>作答实时保存，交卷后显示成绩和解析。未匹配标准答案的题目不计入已核对得分。</p>`,`<button onclick="home()">取消</button><button class="blue" onclick="start()">开始作答</button>`)}

function usesPreExam(p){return p.type==='select'||p.type==='suite'}
function preExamPerson(compact=false){
 const fields=[['姓名',user||'考生'],...(compact?[['性别','—']]:[]),['准考证号','模拟练习'],['证件号码','未采集'],['机位号','111']];
 return '<div class="preexam-person '+(compact?'person-compact':'person-card')+'"><div class="preexam-photo" aria-label="考生照片占位"></div><dl>'+fields.map(([label,value])=>'<div><dt>'+esc(label)+(compact?'：':'')+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl></div>';
}
function showInputTest(){
 if(!paper||!usesPreExam(paper))return;
 stop();closeDialog();mode='pretest';mat=0;scanpage=allQ()[0]?.scanPage||1;
 app.innerHTML='<div class="preexam-screen"><header class="preexam-banner"><h1>'+esc(TITLE)+'</h1></header><div class="preexam-input-grid"><section class="preexam-input-main"><h2 class="preexam-label">输入测试 <span>请测试输入结果</span></h2><p class="preexam-ime">输入法：请使用电脑当前输入法进行测试</p><textarea id="preexam-input" aria-label="输入法测试" spellcheck="false" placeholder="请输入测试内容"></textarea><div class="preexam-actions"><button class="orange" onclick="passInputTest()">测试通过</button><button class="red" onclick="failInputTest()">测试不通过</button><button class="preexam-back" onclick="home()">返回选卷</button></div></section><aside class="preexam-candidate"><h2 class="preexam-label">应试人员信息</h2>'+preExamPerson()+'</aside></div></div>';
 $('#preexam-input')?.focus({preventScroll:true});
 scheduleExamImages(0);
}
function failInputTest(){
 if(mode!=='pretest')return;
 dialog('输入测试不通过','<p>请检查键盘，切换至可正常输入中文的输入法后重新测试。</p><p>测试期间不会开始考试计时。</p>','<button class="blue" onclick="closeDialog();document.getElementById(\'preexam-input\')?.focus()">重新测试</button>');
}
function passInputTest(){if(mode==='pretest'&&paper&&usesPreExam(paper))showPreExamInstructions()}
function firstExamAssets(){
 const vault=window.EXAM_VAULT,q=allQ()[0],keys=[];
 if(!vault?.has||!q)return keys;
 const add=k=>{if(k&&vault.has(k)&&!keys.includes(k))keys.push(k)};
 if(q.webText)add(q.figureKey);
 else if(q.scanId){
  const k='question/'+q.uid,bad=q.drillIssues?.some(v=>['多题共用同一截图','疑似整页截图','超长截图边界待核对','原题边界疑似串题','原题选项边界疑似缺失'].includes(v));
  if(vault.has(k)&&!bad)add(k);else add('page/'+q.scanId+'/'+(q.scanPage||1));
 }
 if(kind==='essay'||category(q)==='资料分析')for(const k of materials(q)[0]?.figureKeys||[])add(k);
 return keys;
}
function showPreExamInstructions(){
 if(!paper||mode!=='pretest')return;
 closeDialog();mode='preinstructions';
 const minutes=duration(paper,kind),subject=kind==='essay'?'申论':'行政职业能力测验';
 const sequence=paper.type==='select'&&kind==='objective'&&paper.essay?'本套选调模拟为行测、申论连续考试，行测交卷后自动进入申论。':'本次为独立科目模拟，按当前科目时限作答。';
 const rules=[
 '在正式考试开始前，请按考场要求核对准考证及有效居民身份证，确认本人信息并对号入座。本页面为模拟练习，不收集证件号码。',
 '正式考试时，请严格按照规定携带文具，遵守考场纪律，不携带未经允许的手机、计算器、智能手表等电子设备。',
 '正式考试开始后，请遵守考场入场及退场规定；本模拟系统可通过“暂离”保存进度，限时计时不会暂停。',
 '考试时间以考试系统计时器为准。'+sequence+' 当前科目时限为'+minutes+'分钟，点击“我已阅读”后开始计时，到点自动交卷。',
 '考试期间请按照系统要求或提示操作。建议不要随意关闭网页；作答进度会自动保存，可按现有规则恢复。',
 '请保持专注，独立作答。遇到题目、图片或答案异常，可使用现有“标记有误”功能进行记录。'
 ];
 app.innerHTML='<div class="preexam-screen"><header class="preexam-banner preexam-info-banner">'+preExamPerson(true)+'<div class="preexam-meta"><div>考试类型：<strong>正常模拟</strong></div><div>考试科目：<strong>'+esc(subject)+'</strong></div><div>考试时间：<strong>'+minutes+'分钟</strong></div><div>试卷加载：<strong id="preexam-load-state">题库已加载</strong></div></div><div class="preexam-load"><div class="preexam-countdown">考试尚未开始</div><div class="preexam-progress" role="progressbar" aria-label="首屏题图准备进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div id="preexam-progress-fill"></div><span id="preexam-progress-value">0%</span></div><div id="preexam-load-note" class="preexam-load-note">正在检查首屏资源…</div></div></header><main class="preexam-rules"><h1>考试须知</h1><p class="preexam-paper-title">'+esc(paper.title)+' · '+allQ().length+'题</p><ol>'+rules.map((t,i)=>'<li><span>'+('一二三四五六'[i])+'、</span><div>'+esc(t)+'</div></li>').join('')+'</ol><div class="preexam-confirm"><button class="orange" onclick="startFromPreExam()">我已阅读</button><button class="preexam-back" onclick="showInputTest()">返回输入测试</button></div></main></div>';
 const note=$('#preexam-load-note'),fill=$('#preexam-progress-fill'),value=$('#preexam-progress-value'),state=$('#preexam-load-state');
 const keys=firstExamAssets(),vault=window.EXAM_VAULT;let settled=0,failed=0;
 const update=()=>{
  if(!note?.isConnected||mode!=='preinstructions')return;
  const progress=keys.length?Math.round(settled/keys.length*100):100;
  fill.style.width=progress+'%';value.textContent=progress+'%';fill.parentElement.setAttribute('aria-valuenow',String(progress));
  if(settled<keys.length){note.textContent='首屏题图准备：'+settled+'/'+keys.length;state.textContent='首屏资源准备中'}
  else if(failed){note.textContent='部分图片将在进入试卷后重试';state.textContent='题库已加载，图片待重试'}
  else{note.textContent=keys.length?'首屏题图已准备，后续题图后台预取':'首屏文字内容已准备';state.textContent='已加载'}
 };
 update();
 // Reuse the vault cache and the requests already started by prefetch.
 // Loading status is based on actual asset promises; never start the exam timer here.
 for(const k of keys)Promise.resolve().then(()=>vault.asset(k)).catch(()=>failed++).finally(()=>{settled++;update()});
 scheduleExamImages(0);
}
function startFromPreExam(){
 if(mode!=='preinstructions'||!paper||!usesPreExam(paper))return;
 mode='starting';start();
}

function start(){let now=Date.now();run={id:String(now)+'-'+Math.random().toString(36).slice(2),start:now,end:duration(paper,kind)?now+duration(paper,kind)*60000:null,answers:{},flags:{},highlights:{},pages:{},finished:false,pos:0,mat:0};pos=0;mat=0;scanpage=cur().scanPage||1;save();begin()}
function save(){if(!paper||!run||run.finished)return;accrueQuestion();run.pos=pos;run.mat=mat;run.page=scanpage;run.ids=allQ().map(q=>q.uid);put(acc(),run);sessionStorage.setItem(KEY+':active',JSON.stringify({paper:paper.id,kind,ids:allQ().map(q=>q.uid),title:paper.title,type:paper.type}))}
function alive(){if(!run||run.finished)return false;if(run.end&&Date.now()>=run.end){finish(true);return false}return true}
function accrueQuestion(now=Date.now()){
 if(!run||run.finished||run.questionSince==null)return
 const until=Math.min(now,run.end??Infinity,run.pausedAt??Infinity)
 const id=cur().uid
 run.questionMs??={}
 run.questionMs[id]=(run.questionMs[id]||0)+Math.max(0,until-run.questionSince)
 run.questionSince=until
}
function questionTime(r,id){
 const ms=r.questionMs?.[id]
 return ms==null?'—':ms>0&&ms<1000?'不足1秒':clock(ms/1000)
}
function timeReport(r){
 if(!r.questionMs)return ''
 return '<details><summary>逐题用时（含回看，保存退出期间暂停）</summary><table class="resulttable"><thead><tr><th>卷内题序</th><th>用时</th><th>状态</th></tr></thead><tbody>'+
 r.ids.map((id,i)=>'<tr><td>第'+(i+1)+'题</td><td>'+questionTime(r,id)+'</td><td>'+(String(r.answers[id]??'').trim()?'已答':'未答')+'</td></tr>').join('')+'</tbody></table></details>'
}
function begin(){if(run.pausedAt!=null){const pausedFor=Math.max(0,Date.now()-run.pausedAt);run.start+=pausedFor;if(run.end)run.end+=pausedFor;delete run.pausedAt;run.questionSince=Date.now()}run.questionSince??=Date.now();closeDialog();mode='exam';save();renderExam();stop();timer=setInterval(tick,200);tick()}
function tick(){if(mode!=='exam'||!run||run.finished)return;if(run.end&&Date.now()>=run.end){finish(true);return}let e=$('#timer');if(e)e.textContent=clock((run.end?run.end-Date.now():Date.now()-run.start)/1000)}
function materialGroupKey(q){
 if(kind==='essay')return JSON.stringify(['essay',(index.get(q.uid)?.p||paper).id]);
 if(kind!=='objective'||category(q)!=='资料分析')return '';
 let ms=materials(q);if(!ms.length)return '';
 let origin=index.get(q.uid)?.p||paper;
 return JSON.stringify([origin.id,ms.map(m=>[m.text||'',m.figureKeys||[],m.images||[]])]);
}

function move(i){if(!alive()||i<0||i>=allQ().length||i===pos)return;let old=cur(),oldGroup=materialGroupKey(old);accrueQuestion();run.pages[uid(old)]=scanpage;pos=i;let nextGroup=materialGroupKey(cur());const changedGroup=!oldGroup||oldGroup!==nextGroup;if(changedGroup)mat=0;scanpage=run.pages[uid(cur())]||(cur().pageMode&&old.scanId===cur().scanId?Math.min(cur().scanEndPage||Infinity,Math.max(cur().scanPage||1,scanpage)):cur().scanPage||1);save();renderExam();if(kind==='essay'&&changedGroup){const sc=$('.materialscroll');if(sc)sc.scrollTop=0}}

function answer(a){if(!alive())return;let q=cur(),id=uid(q),old=run.answers[id]||'';run.answers[id]=q.multi?[...new Set(old.includes(a)?old.replace(a,''):old+a)].sort().join(''):old===a?'':a;save();document.querySelectorAll('.choicebar button').forEach(b=>b.classList.toggle('selected',(run.answers[id]||'').includes(b.dataset.choice||b.textContent)));$('.num.current')?.classList.toggle('done',!!run.answers[id]);if(autoAdvance&&!q.multi&&run.answers[id]&&pos+1<allQ().length)move(pos+1)}
function flag(){if(!alive())return;run.flags[uid(cur())]=!run.flags[uid(cur())];save();renderExam()}
function img(p,cl='qimage'){return p?`<div class="exam-image-frame"><img class="${cl}" src="${esc(p)}" alt="原题截图" draggable="false"><div class="image-tools"><button class="mini" onclick="zoomExamImage(this)">放大查看</button></div></div>`:''}
function nav(){let groups=[];allQ().forEach((q,i)=>{let name=displaySection(q);if(groups.at(-1)?.name!==name)groups.push({name,items:[]});groups.at(-1).items.push([q,i])});return `<aside class="nav">${groups.map(g=>`<section><h4>${'一二三四五六七八九十'[groups.indexOf(g)]||groups.indexOf(g)+1}、${esc(g.name)}</h4><div class="nums">${g.items.map(([q,i])=>`<button class="num ${run.answers[uid(q)]?'done':''} ${pos===i?'current':''} ${run.flags[uid(q)]?'flag':''}" onclick="move(${i})" title="题号 ${esc(q.id)}">${paper.id.startsWith('random-')?i+1:esc(q.id)}</button>`).join('')}</div></section>`).join('')}</aside>`}
function scanBar(id,p,min,max,handler){return `<div class="scanbar"><button class="mini" onclick="${handler}(${p-1})" ${p<=min?'disabled':''}>上一页</button><span>原页</span><input type="number" min="${min}" max="${max}" value="${p}" onchange="${handler}(+this.value)"><span> / ${max}（范围 ${min}–${max}）</span><button class="mini" onclick="${handler}(${p+1})" ${p>=max?'disabled':''}>下一页</button></div>${pdfFrame(id,p)}`}
function examScan(p){if(!alive())return;let q=cur();scanpage=Math.max(q.scanPage||1,Math.min(q.scanEndPage||scans[q.scanId].pages,p||1));save();let box=$('#scanbox');if(box)box.innerHTML=scanBar(q.scanId,scanpage,q.scanPage||1,q.scanEndPage||scans[q.scanId].pages,'examScan')+'<button class="mini" onclick="renderExam()">返回题目</button>'}
function originalPanel(q,exam=true){
 let min=q.scanPage||1,max=q.scanEndPage||min,key='question/'+q.uid;
 if(!q.scanId||!linkedPDF.has(q.scanId))return '<p class="muted">原题尚未内置。</p>';
 if(q.pageMode&&!window.EXAM_VAULT.has(key)||q.drillIssues?.some(x=>['多题共用同一截图','疑似整页截图','超长截图边界待核对','原题边界疑似串题','原题选项边界疑似缺失','原题题干边界疑似缺失'].includes(x)))return exam?`<div class="noticebox">第 ${esc(q.id)} 题尚未独立拆分，请对照原卷作答（此题不参加新随机练习）。</div><div id="scanbox">${scanBar(q.scanId,scanpage,min,max,'examScan')}</div>`:Array.from({length:Math.min(5,max-min+1)},(_,i)=>pdfFrame(q.scanId,min+i)).join('');
 const hasMaterial=!!index.get(q.uid)?.p.objective?.materials?.length&&category(q)==='资料分析';
 const extra=q.materialPages?.length&&!hasMaterial?`<details ${exam?'open':''} class="noticebox"><summary>资料分析材料</summary>${q.materialPages.map(n=>pdfFrame(q.scanId,n)).join('')}</details>`:'';
 return `${extra}<div id="scanbox">${window.EXAM_VAULT.has(key)?vaultImg(key,'question-preview','第 '+q.id+' 题'):`<div class="noticebox">此题尚未独立拆分，原页仅供核对。</div>${pdfFrame(q.scanId,min)}`}${exam?`<div class="crop-actions"><button class="mini" onclick="showOriginalForCurrent()">查看原页</button></div>`:''}</div>`;
}
function questionText(v,mathNotation=false){
 const text=String(v??''),re=mathNotation?/([（(])[ \t\u3000\n]*([）)])|(-?\d+)\/(\d+)|√(\d+)/g:/([（(])[ \t\u3000\n]*([）)])/g;let out='',last=0;
 for(const m of text.matchAll(re)){
   out+=esc(text.slice(last,m.index));
   const math=(inner)=>'<math xmlns="http://www.w3.org/1998/Math/MathML" style="font-size:1.05em;vertical-align:middle">'+inner+'</math>';
   out+=m[3]!==undefined?math('<mfrac><mn>'+esc(m[3])+'</mn><mn>'+esc(m[4])+'</mn></mfrac>'):m[5]!==undefined?math('<msqrt><mn>'+esc(m[5])+'</mn></msqrt>'):'<span class="answer-blank">'+esc(m[1]+'  '+m[2])+'</span>';
   last=m.index+m[0].length;
 }
 return out+esc(text.slice(last));
}
function orderStemParagraphs(text){
 const question=text.match(/((?:请)?(?:将|把)(?:以上|上述|下列)(?:[ \t　]*[0-9０-９一二三四五六七八九十]+[ \t　]*个?)?[ \t　]*(?:句子|语句|文字|文段|段落)(?:重新|按[^，。！？\n]+)?(?:排列|排序)[^\n]*)$/);
 if(!question)return text;
 const body=text.slice(0,question.index).trimEnd();
 const numbers='①②③④⑤⑥⑦⑧⑨⑩';
 const marks=[...body.matchAll(/[①②③④⑤⑥⑦⑧⑨⑩]/g)];
 if(marks.length<3||marks.some((m,i)=>m[0]!==numbers[i]||!body.slice(m.index+1,marks[i+1]?.index??body.length).trim()))return text;
 const paragraphs=marks.map((m,i)=>body.slice(m.index,marks[i+1]?.index??body.length).trim());
 const intro=body.slice(0,marks[0].index).trimEnd();
 return [...(intro?[intro]:[]),...paragraphs,question[0]].join('\n');
}
function questionParagraphs(v,mathNotation=false){
 return orderStemParagraphs(String(v??'')).replace(/([（(])[ \t\u3000\n]*([）)])/g,'$1  $2').split(/\n/).map(line=>'<p>'+questionText(line,mathNotation)+'</p>').join('');
}
function prompt(q,exam=true){
 const body=promptContent(q,exam);
 return category(q)==='资料分析'?body:'<div class="scale-question-media">'+body+'</div>';
}
function promptContent(q,exam=true){
 if(!q.webText){let recovered=q.ocrStem?'<details class="noticebox"><summary>识别文字（公式、图形以原图为准）</summary><div class="stem">'+questionParagraphs(q.ocrStem)+'</div><div class="options">'+(q.ocrOptions||[]).map((v,i)=>'<div class="option"><span>'+abc[i]+'.</span><span>'+questionText(v)+'</span></div>').join('')+'</div></details>':'';return originalPanel(q,exam)+recovered;}
 let stem=(q.stem||'').replace(/([（(])[ \t\u3000\n]+([）)])/g,'$1  $2');
 let figureSize=category(q)==='图形推理'?'figure-logic':category(q)==='科学推理'?'figure-science':category(q)==='资料分析'?'figure-data':'figure-small';
 let figures=q.figureKey?`<div class="question-figure ${figureSize}">${vaultImg(q.figureKey,'figure-preview','本题图形或公式')}</div>`:'';
 let options=q.options?.some(x=>!String(x).startsWith('见原'))?`<div class="options">${q.options.map((o,i)=>`<div class="option"><span>${abc[i]}.</span><span>${questionText(typeof o==='string'?o:o.text,q.mathNotation===true)}</span></div>`).join('')}</div>`:'';
 return `${q.ocrCandidate?'<p class="muted">扫描识别文字 · 如有疑问可查看原页或标记有误。</p>':''}${stem?`<div class="stem">${questionParagraphs(stem,q.mathNotation===true)}</div>`:''}${figures}${options}${exam&&q.scanId&&linkedPDF.has(q.scanId)?`<div id="scanbox" class="crop-actions"><button class="mini" onclick="showOriginalForCurrent()">查看原页</button></div>`:''}`;
}


function qbody(q){let letters=abc.slice(0,q.options?.length===2?2:q.options?.length===5?5:4),judgment=q.options?.length===2;return `<div class="questionpane ${category(q)==='资料分析'?'data-question':'compact-question'}"><div class="qscroll"><div class="sectionname">${esc(displaySection(q))}</div><div class="stemrow"><span class="qbadge">${paper.id.startsWith('random-')?pos+1:esc(q.id)}</span><div class="question-copy">${prompt(q)}</div></div></div><div class="qfoot"><div class="choicebar"><span>${q.multi?"多选题 · 可选多个选项":"请作答"}</span>${[...letters].map(a=>`<button class="${(run.answers[uid(q)]||'').includes(a)?'selected':''}" data-choice="${a}" onclick="answer('${a}')">${judgment?esc(q.options[abc.indexOf(a)]):a}</button>`).join('')}</div><div class="movebar"><div class="tools">${pos>0?`<button onclick="move(${pos-1})">上一题</button>`:''}<button class="blue" onclick="move(${pos+1})" ${pos===allQ().length-1?'disabled':''}>下一题</button></div><div class="tools">${reportButton(q)}<button onclick="flag()">${run.flags[uid(q)]?'取消标记':'标记'}</button><button type="button" class="exam-settings-trigger" aria-label="作答设置" title="作答设置" aria-expanded="false" aria-controls="exam-settings-menu" onclick="settings(this)">⚙</button></div></div></div></div>`}
function materials(q){let origin=index.get(q.uid)?.p||paper;let m=origin[kind]?.materials||[];return kind==='essay'?m:q.materialIds?.length?m.filter(x=>q.materialIds.includes(x.id)):m}
function materialMarkup(m,rs=[]){
 const raw=String(m.text||'').replace(/\r\n/g,'\n')
  // Repair the known PDF page-break in 2026 material 3 without shifting
  // the saved character offsets of existing highlight ranges.
  .replace('镌刻在C 城人\n\n骨子里的文化精髓','镌刻在C 城人\u200b\u200b骨子里的文化精髓');
 if(!raw)return '';
 const lines=raw.split('\n'),lengths=lines.map(t=>t.trim().length).filter(n=>n>=25).sort((a,b)=>a-b);
 const typical=lengths.length?lengths[Math.floor(lengths.length*.7)]:0;
 let blocks=[],start=0,offset=0,renderText=raw.split('');
 const heading=t=>/^(?:[（(][一二三四五六七八九十\d]+[）)]|材料\s*[一二三四五六七八九十\d]+[:：]?|[一二三四五六七八九十]+、)$/.test(t.trim());
 for(let i=0;i<lines.length-1;i++){
  const a=lines[i],b=lines[i+1],end=offset+a.length;
  const sentenceEnd=/[。！？；：!?;][”’」』）)]?$/.test(a.trim());
  const hardWrap=!!a.trim()&&!!b.trim()&&!heading(a)&&!heading(b)&&!/^[ \t\u3000]{2,}/.test(b)&&!(/^(?:[（(][一二三四五六七八九十\d]+[）)]|[一二三四五六七八九十]+、|材料\s*[\d一二三四五六七八九十]+[:：])/.test(b.trim()))&&(!sentenceEnd||(typical>=32&&a.trim().length>=typical*.88));
  // An explicit natural paragraph (long prose line) is never a PDF hard wrap.
  if(hardWrap&&!(a.length>95&&sentenceEnd)){renderText[end]=/[A-Za-z0-9]$/.test(a)&&/^[A-Za-z0-9]/.test(b)?' ':'\u200b';}
  else{blocks.push([start,end]);start=end+1;}
  offset=end+1;
 }
 blocks.push([start,raw.length]);
 const str=renderText.join('');
 const marks=rs.filter(r=>Number.isFinite(r.a)&&Number.isFinite(r.b)&&r.a>=0&&r.b<=raw.length&&r.a<r.b);
 function span(a,b){
  let cuts=[...new Set([a,b,...marks.flatMap(r=>[Math.max(a,Math.min(b,r.a)),Math.max(a,Math.min(b,r.b))])])].sort((x,y)=>x-y);
  let out='';for(let i=0;i<cuts.length-1;i++){let x=cuts[i],y=cuts[i+1],r=[...marks].reverse().find(z=>z.a<=x&&z.b>=y),v=esc(str.slice(x,y));out+=r?.c?`<mark>${v}</mark>`:v;}return out;
 }
 return blocks.map(([a,b])=>`<p${heading(raw.slice(a,b))?' class="material-heading"':''}>${span(a,b)}</p>`).join('\n');
}
function materialHighlightKey(m){
 const q=cur(),origin=index.get(q.uid)?.p.id||paper.id;
 return kind==='essay'?origin+':'+m.id:JSON.stringify([origin,uid(q),m.id]);
}
function marked(m){return materialMarkup(m,run.highlights?.[materialHighlightKey(m)]||[])}
function setMaterialBackground(color){
 if(kind!=='essay'||!MATERIAL_BACKGROUNDS.includes(color))return;
 put('materialBackground',color);
 materialBackground=color;
 syncMaterialBackground();
}
function materialPane(q){let ms=materials(q);mat=Math.max(0,Math.min(mat,ms.length-1));let m=ms[mat];return `<div class="materialpane"><div class="materialtabs">材料：${ms.map((m,i)=>`<button class="${mat===i?'active':''}" onclick="switchMat(${i})">${i+1}</button>`).join('')}<span style="flex:1"></span><button onclick="changeMaterialFont(1)">+</button><button onclick="changeMaterialFont(-1)">−</button>${m?`<button class="mini yellow-brush" onmousedown="event.preventDefault()" onclick="applySelectionMark('${HIGHLIGHT_YELLOW}')" title="选中文字后点击高亮">荧光笔</button><button class="mini" onmousedown="event.preventDefault()" onclick="applySelectionMark('')" title="选中文字后点击擦除高亮">橡皮</button>`:''}</div><div class="materialscroll">${kind==='essay'?`<div class="essay-instructions"><strong>注意事项</strong><div>一、本套申论试题分材料和问题两部分。</div><div>二、本套试题共有${allQ().length}个问题，${duration(paper,kind)?'总时限为'+duration(paper,kind)+'分钟。':'正计时，不限时。'}</div><div>三、请务必按题号顺序在指定区域内作答。</div></div>`:''}${m?`<div class="material-content"><strong>${esc(m.title)}</strong>${m.note?`<p class="muted">${esc(m.note)}</p>`:""}<div id="materialtext" class="materialtext">${marked(m)}</div>${(m.figureKeys||[]).map(k=>vaultImg(k,'figure-preview','资料分析图表')).join('')}${(m.images||[]).map(x=>img(x)).join('')}</div>`:'<p class="muted">原资料未单独提取材料；请看原卷页。</p>'}</div>${m&&kind==='essay'?`<div class="highlightbar" role="group" aria-label="材料背景颜色"><span>背景颜色</span>${MATERIAL_BACKGROUNDS.map((c,i)=>`<button class="swatch" data-material-background="${c}" aria-pressed="false" style="background:${c}" onclick="setMaterialBackground('${c}')" aria-label="${['白色','浅绿','浅蓝','浅灰','淡紫','浅黄'][i]}背景"></button>`).join('')}</div>`:''}</div>`}
function switchMat(i){if(!alive()||!Number.isInteger(i)||i<0||i>=materials(cur()).length||mat===i)return;mat=i;save();renderExam();if(kind!=='objective'){let active=$('.materialscroll');if(active)active.scrollTop=0}}
function syncMaterialBackground(){
 document.querySelectorAll('.material-content').forEach(e=>e.style.setProperty('--material-background',kind==='essay'?materialBackground:'transparent'));
 document.querySelectorAll('[data-material-background]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.materialBackground===materialBackground)));
}

function applySelectionMark(color){
 if(mode!=='exam'||!alive())return;
 const text=$('#materialtext'),selection=getSelection();
 if(!text||!selection?.rangeCount||selection.isCollapsed)return;
 const range=selection.getRangeAt(0);
 if(!text.contains(range.startContainer)||!text.contains(range.endContainer)||!range.toString().trim())return;
 const material=materials(cur())[mat];
 if(!material)return;
 const before=range.cloneRange();
 before.selectNodeContents(text);
 before.setEnd(range.startContainer,range.startOffset);
 const start=before.toString().length;
 const key=materialHighlightKey(material);
 run.highlights??={};
 (run.highlights[key]??=[]).push({a:start,b:start+range.toString().length,c:color});
 const scroll=text.closest('.materialscroll'),top=scroll?.scrollTop||0;
 save();
 selection.removeAllRanges();
 text.innerHTML=marked(material);
 if(scroll)scroll.scrollTop=top;
}

function essayBody(q){return `<div class="split">${materialPane(q)}<div class="essayright"><div class="essayprompt"><strong>问题${esc(q.id)}：</strong>${esc(q.stem)}</div><div class="essaywrite"><div class="savebar"><button onclick="save()">保存</button>${reportButton(q)}<span>自动保存</span></div><textarea placeholder="请输入答案内容" oninput="writeEssay(this.value)">${esc(run.answers[uid(q)]||'')}</textarea><div class="count" id="wc">${words(run.answers[uid(q)])} / ${q.limit||1000}</div></div><div class="essaytabs">${allQ().map((x,i)=>`<button class="${pos===i?'active':''}" onclick="move(${i})">问题${esc(x.id)}</button>`).join('')}</div></div></div>`}
function writeEssay(v){if(!alive())return;run.answers[uid(cur())]=v;save();$('#wc').textContent=words(v)+' / '+(cur().limit||1000);$('#wc').classList.toggle('over',words(v)>(cur().limit||1000))}
function refreshExamNav(){
 const navEl=$('.nav');if(!navEl)return;
 navEl.querySelectorAll('.num').forEach((b,i)=>{let q=allQ()[i];if(!q)return;b.classList.toggle('current',pos===i);b.classList.toggle('done',!!run.answers[uid(q)]);b.classList.toggle('flag',!!run.flags[uid(q)]);});
 let c=navEl.querySelector('.num.current');if(c&&!navEl.closest('.nav-collapsed')){let r=c.getBoundingClientRect(),n=navEl.getBoundingClientRect();if(r.top<n.top||r.bottom>n.bottom)c.scrollIntoView({block:'nearest'})}
}
function sidebarSize(){return Math.max(120,Math.min(420,Number(load('sidebarWidth',205))||205))}
function applySidebar(){
 let shell=$('.exam.objective-shell');if(!shell)return;
 let collapsed=!!load('sidebarCollapsed',false),w=sidebarSize();
 shell.classList.toggle('nav-collapsed',collapsed);shell.style.setProperty('--nav-size',w+'px');
 let b=shell.querySelector('.nav-toggle');if(b){b.textContent=collapsed?'»':'«';b.title=collapsed?'展开题号栏':'收起题号栏';b.setAttribute('aria-expanded',String(!collapsed))}
}
function toggleSidebar(){put('sidebarCollapsed',!load('sidebarCollapsed',false));applySidebar()}
function resizeExamPane(e,type){
 if(e.button!==0)return;e.preventDefault();const shell=$('.exam.objective-shell');if(!shell)return;
 const split=shell.querySelector('.split'),start=e.clientX,initial=type==='nav'?sidebarSize():(split?.querySelector('.material-cache-entry:not([hidden]) .materialpane')||split?.querySelector('.materialpane'))?.getBoundingClientRect().width;
 if(type==='material'&&!initial)return;
 const target=e.currentTarget;target.setPointerCapture(e.pointerId);document.body.classList.add('resizing-exam');
 const drag=v=>{if(type==='nav'){let w=Math.max(120,Math.min(420,initial+v.clientX-start));shell.style.setProperty('--nav-size',w+'px');target.dataset.width=w}else{let ratio=Math.max(24,Math.min(76,100*(initial+v.clientX-start)/split.clientWidth));split.style.setProperty('--material-ratio',ratio+'%');target.dataset.width=ratio}};
 const done=()=>{target.removeEventListener('pointermove',drag);target.removeEventListener('pointerup',done);target.removeEventListener('pointercancel',done);target.removeEventListener('lostpointercapture',done);document.body.classList.remove('resizing-exam');if(target.dataset.width){put(type==='nav'?'sidebarWidth':'materialRatio',Number(target.dataset.width));delete target.dataset.width}};
 target.addEventListener('pointermove',drag);target.addEventListener('pointerup',done);target.addEventListener('pointercancel',done);target.addEventListener('lostpointercapture',done)
}
function scheduleExamImages(at){
 const vault=window.EXAM_VAULT;if(!vault?.prefetch||!paper?.[kind]?.questions)return;
 const qs=allQ(),keys=[],add=k=>{if(k&&vault.has(k)&&!keys.includes(k))keys.push(k)};
 for(const i of [at,at+1,at+2,at+3,at-1]){
  const q=qs[i];if(!q)continue;
  if(q.webText)add(q.figureKey);
  else if(q.scanId){
   const k='question/'+q.uid,invalid=q.drillIssues?.some(x=>['多题共用同一截图','疑似整页截图','超长截图边界待核对','原题边界疑似串题','原题选项边界疑似缺失'].includes(x));
   if(vault.has(k)&&!invalid)add(k);else add('page/'+q.scanId+'/'+(q.scanPage||1));
  }
  if(kind==='essay'||category(q)==='资料分析'){
   const ms=materials(q),m=ms[i===at?Math.min(mat,ms.length-1):0];
   for(const k of m?.figureKeys||[])add(k);
  }
 }
 vault.prefetch(keys);
}
function renderExam(){
 closeSettingsMenu();
 const q=cur(),group=materialGroupKey(q),split=!!group;
 if(split)mat=Math.max(0,Math.min(mat,materials(q).length-1));
 if(kind==='objective'){
   let shell=$('.exam.objective-shell'),key=JSON.stringify([run.id,paper.id]);
   if(!shell||shell.dataset.runKey!==key){
     app.innerHTML=`<div class="screen">${header(`<div>机位号：111<br>${run.end?'剩余时间':'已用时间'}：<span id="timer" class="timer">${clock((run.end?run.end-Date.now():Date.now()-run.start)/1000)}</span></div><button onclick="leaveExam()">暂离</button><button class="orange" onclick="confirmFinish()">交卷</button>`,true)}<div class="exam objective-shell" data-run-key="${esc(key)}"><div class="nav-shell"><div class="nav-head"><span>题号导航</span><button class="nav-toggle" onclick="toggleSidebar()" aria-label="收起或展开题号栏">«</button></div>${nav()}</div><div class="nav-resize" role="separator" aria-label="拖动调整题号栏宽度" onpointerdown="resizeExamPane(event,'nav')"></div><div class="objective-stage"><div class="split objective-split" hidden><div class="material-host"></div><div class="material-resize" role="separator" aria-label="拖动调整资料栏宽度" onpointerdown="resizeExamPane(event,'material')"></div><div class="right-host"></div></div><div class="single-host"></div></div></div></div>`;
     shell=$('.exam.objective-shell');applySidebar();
   }
   let splitEl=shell.querySelector('.objective-split'),single=shell.querySelector('.single-host'),host=splitEl.querySelector('.material-host'),right=splitEl.querySelector('.right-host');
   if(split){
     single.hidden=true;splitEl.hidden=false;splitEl.style.setProperty('--material-ratio',Math.max(24,Math.min(76,Number(load('materialRatio',46))||46))+'%');
     // Only replace material content when the selected group/tab changes. Keep recently visited panes mounted, even when hidden.
     let mkey=JSON.stringify([group,mat]),current=[...host.children].find(el=>el.dataset.materialKey===mkey);
     if(!current){let el=document.createElement('div');el.className='material-cache-entry';el.dataset.materialKey=mkey;el.innerHTML=materialPane(q);host.appendChild(el);current=el;while(host.children.length>8){let discard=[...host.children].find(x=>x!==current);if(!discard)break;discard.remove()}}
     for(const el of host.children){let active=el===current;el.hidden=!active;let mt=el.querySelector('.materialtext');if(mt){if(active)mt.id='materialtext';else mt.removeAttribute('id')}}
     const materialText=current.querySelector('.materialtext'),material=materials(q)[mat];
     const questionKey=uid(q);
     if(materialText&&current.dataset.materialQuestion!==questionKey){
       const scroll=current.querySelector('.materialscroll'),top=scroll.scrollTop;
       materialText.innerHTML=marked(material);
       current.dataset.materialQuestion=questionKey;
       scroll.scrollTop=top;
     }
     right.innerHTML=qbody(q);
   }else{
     splitEl.hidden=true;single.hidden=false;single.innerHTML=qbody(q);
     for(const el of host.children){el.hidden=true;el.querySelector('.materialtext')?.removeAttribute('id')}
   }
   refreshExamNav();syncMaterialBackground();scheduleExamImages(pos);return;
 }
 const oldMat=$('.materialscroll')?.scrollTop||0;
 app.innerHTML=`<div class="screen">${header(`<div>机位号：111<br>${run.end?'剩余时间':'已用时间'}：<span id="timer" class="timer">${clock((run.end?run.end-Date.now():Date.now()-run.start)/1000)}</span></div><button onclick="leaveExam()">暂离</button><button class="orange" onclick="confirmFinish()">交卷</button>`,true)}<div class="exam">${essayBody(q)}</div></div>`;
 if($('.materialscroll'))$('.materialscroll').scrollTop=oldMat;syncMaterialBackground();scheduleExamImages(pos);
}

function leaveExam(){save();dialog('返回首页','<p>请选择如何处理本次作答。</p><p>保存进度：下次进入可继续，保存后暂停计时，继续作答时从保存的时间恢复。</p><p>放弃作答：清除本次未交卷的答题、计时和标记，下次重新开始。</p>','<button onclick="closeDialog()">继续作答</button><button class="discard-attempt" onclick="confirmAbandon()">放弃作答</button><button class="blue" onclick="returnSaved()">保存并返回</button>')}
function returnSaved(){if(!paper||!alive())return;run.pausedAt=Date.now();try{save()}catch(e){delete run.pausedAt;alert('未能保存本次进度，请重试。');return}stop();let dest=['select','suite','practice','wrong'].includes(paper.type)?paper.type:tab;sessionStorage.removeItem(KEY+':active');home(dest)}
function confirmAbandon(){if(!paper||!run||run.finished)return;dialog('确认放弃作答','<p>本次未交卷的作答、计时和标记将被清除，且不会生成成绩或新增错题。</p><p>已交卷的历史成绩、原有错题和待纠错记录均不受影响。</p><p>下次进入时将重新开始；随机刷题会重新抽题。</p>','<button onclick="leaveExam()">取消</button><button class="discard-attempt" onclick="abandonAttempt()">确认放弃并返回</button>')}
function abandonAttempt(){if(!paper||!run||run.finished)return;let dest=['select','suite','practice','wrong'].includes(paper.type)?paper.type:tab;try{removeRecord(acc());sessionStorage.removeItem(KEY+':active')}catch(e){alert('未能清除本次进度，请重试。');return}stop();run=null;home(dest)}
function applyTextSettings(){
 const root=document.documentElement.style;
 root.setProperty('--question-size',17*(1+([0,50,100].includes(questionZoom)?questionZoom:0)/100)+'px');
 root.setProperty('--material-size',materialFont+'px');
}
function changeMaterialFont(delta){
 materialFont=Math.max(13,Math.min(34,materialFont+delta));
 put('font',materialFont);
 applyTextSettings();
}
function setQuestionZoom(zoom){
 questionZoom=zoom;
 put('questionZoom',zoom);
 applyTextSettings();
 refreshSettingsMenu();
}
function setAutoAdvance(enabled){
 autoAdvance=enabled;
 put('autoAdvance',enabled);
 refreshSettingsMenu();
}
let settingsAnchor=null;
function closeSettingsMenu(restoreFocus=false){
 document.getElementById('exam-settings-menu')?.remove();
 if(settingsAnchor){
   settingsAnchor.setAttribute('aria-expanded','false');
   if(restoreFocus&&settingsAnchor.isConnected)settingsAnchor.focus();
 }
 settingsAnchor=null;
}
function positionSettingsMenu(){
 const menu=document.getElementById('exam-settings-menu');
 if(!menu)return;
 if(!settingsAnchor?.isConnected||!settingsAnchor.getClientRects().length){closeSettingsMenu();return}
 const rect=settingsAnchor.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
 menu.style.left=Math.max(8,Math.min(rect.right-w,window.innerWidth-w-8))+'px';
 menu.style.top=Math.max(8,Math.min(rect.top-h-8,window.innerHeight-h-8))+'px';
}
function refreshSettingsMenu(){
 const menu=document.getElementById('exam-settings-menu');
 if(!menu)return;
 const active=document.activeElement?.dataset?.setting;
 const choice=(label,pressed,action,key)=>`<button type="button" data-setting="${key}" aria-pressed="${pressed}" onclick="${action}"><span class="settings-tick" aria-hidden="true">${pressed?'✓':''}</span><span>${label}</span></button>`;
 menu.innerHTML=choice('手动切换下一题',!autoAdvance,'setAutoAdvance(false)','manual')+
  choice('自动切换下一题',autoAdvance,'setAutoAdvance(true)','auto')+
  '<div class="settings-separator" aria-hidden="true"></div>'+
  [[0,'原始大小'],[50,'放大50%'],[100,'放大100%']].map(([zoom,label])=>choice(label,questionZoom===zoom,'setQuestionZoom('+zoom+')','zoom-'+zoom)).join('');
 positionSettingsMenu();
 if(active)menu.querySelector('[data-setting="'+active+'"]')?.focus({preventScroll:true});
}
function settings(anchor){
 if(document.getElementById('exam-settings-menu')){closeSettingsMenu();return}
 if(!anchor?.isConnected||mode!=='exam'||kind!=='objective')return;
 settingsAnchor=anchor;
 anchor.setAttribute('aria-expanded','true');
 const menu=document.createElement('div');
 menu.id='exam-settings-menu';
 menu.className='exam-settings-menu';
 menu.setAttribute('role','group');
 menu.setAttribute('aria-label','作答设置（多选题仍需手动切换）');
 document.body.appendChild(menu);
 refreshSettingsMenu();
}
document.addEventListener('pointerdown',e=>{
 const menu=document.getElementById('exam-settings-menu');
 if(menu&&!menu.contains(e.target)&&!settingsAnchor?.contains(e.target))closeSettingsMenu();
},true);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&document.getElementById('exam-settings-menu')){e.preventDefault();closeSettingsMenu(true)}
});
document.addEventListener('focusin',e=>{
 const menu=document.getElementById('exam-settings-menu');
 if(menu&&!menu.contains(e.target)&&!settingsAnchor?.contains(e.target))closeSettingsMenu();
});
window.addEventListener('resize',positionSettingsMenu);

function confirmFinish(){if(!alive())return;let n=allQ().filter(q=>run.answers[uid(q)]).length;dialog('确认交卷',`<p>已作答 ${n} / ${allQ().length} 题，未作答 ${allQ().length-n} 题。</p><p>交卷后显示解析，无法修改本次作答。</p>`,`<button onclick="closeDialog()">继续作答</button><button class="orange" onclick="finish(false)">确认交卷</button>`)}

function displaySection(q){let c=category(q);if(c==='数量分析')return '数学运算';return c}
function scoreWeight(q,type){return 1}
const scoreFmt=n=>Number(n.toFixed(2)).toString();
function stats(qs,ans,type='practice'){let init=()=>({known:0,right:0,wrong:0,blank:0,pending:0,earned:0,total:0,knownWeight:0,lost:0});let s={...init(),sections:{}};for(let q of qs){let k=getKey(q),a=ans[q.uid]||'',name=category(q),x=s.sections[name]??=init(),w=scoreWeight(q,type),field=!k?'pending':a===k?'right':a?'wrong':'blank';for(let o of [s,x]){o.total+=w;o[field]++;if(k){o.known++;o.knownWeight+=w;if(field==='right')o.earned+=w;else o.lost+=w}}}s.percent=s.total?100*s.earned/s.total:0;return s}

function applyWrong(rec){if(rec.kind!=='objective')return;let w=wrongs();for(let q of questions(rec)){let a=rec.answers[q.uid]||'',key=getKey(q);if(!key)continue;let e=w[q.uid];if(e?.lastAttempt===rec.id)continue;if(a!==key){w[q.uid]={streak:0,errors:(e?.errors||0)+1,last:rec.end,section:category(q),lastAttempt:rec.id}}else if(e&&e.lastAttempt!==rec.id){e.streak=(e.streak||0)+1;e.last=rec.end;e.lastAttempt=rec.id;if(e.streak>=3)delete w[q.uid]}}put(u('wrongs'),w)}
function questions(rec){return rec.ids.map(id=>index.get(id)?.q).filter(Boolean)}
function finish(auto){if(!run||run.finished)return;accrueQuestion();stop();closeDialog();run.finished=true;let end=run.end?Math.min(Date.now(),run.end):Date.now();let rec={id:run.id,paperId:paper.id,title:paper.title,type:paper.type,kind,ids:allQ().map(q=>q.uid),answers:run.answers,questionMs:run.questionMs,pages:run.pages||{},start:run.start,end,auto:!!auto};let h=history();if(!h.some(r=>r.id===rec.id)){h.unshift(rec);put(u('history'),h);applyWrong(rec)}put(acc(),run);sessionStorage.removeItem(KEY+':active');let p=paper;record=rec;if(kind==='objective'&&p.type==='select'&&p.essay){paper=p;kind='essay';let prior=load(acc(),null);if(prior&&!prior.finished){run=prior;pos=prior.pos||0;mat=prior.mat||0;scanpage=1;begin()}else start();return}showResult(rec)}
function showResult(rec){stop();mode='result';record=rec;let qs=questions(rec),s=stats(qs,rec.answers,rec.type),elapsed=clock((rec.end-rec.start)/1000);let linked=rec.type==='select'?history().filter(r=>r.paperId===rec.paperId&&r.id!==rec.id&&r.kind!==rec.kind&&Math.abs(r.end-rec.start)<3600000).slice(0,1):[];let summary=[rec,...linked].sort((a,b)=>a.kind==='objective'?-1:b.kind==='objective'?1:0);let rows=Object.entries(s.sections).sort((a,b)=>b[1].lost-a[1].lost);app.innerHTML=`<div class="screen">${header(`<button onclick="showHistory()">成绩记录</button><button class="orange" onclick="home()">返回首页</button>`)}<div class="finish"><h2>恭喜答题完毕！请查验成绩和解析</h2><div class="results-list"><table class="resulttable overview-table"><thead><tr><th>科目</th><th>得分</th><th>答对试题数</th><th>正确率</th><th></th></tr></thead><tbody>${summary.map(r=>{let a=stats(questions(r),r.answers,r.type),i=history().findIndex(h=>h.id===r.id);return `<tr><td>${esc(r.title)} · ${r.kind==='essay'?'申论':'行政职业能力测验'}</td><td>${r.kind==='essay'?'—':a.pending?'待核对':scoreFmt(a.earned)+' / '+scoreFmt(a.total)}</td><td>${r.kind==='essay'?'—':a.right+'/'+r.ids.length}</td><td>${r.kind==='essay'?'—':pct(a.right,a.known)+'%'}</td><td><button onclick="historyResult(${i})">查看解析与成绩</button></td></tr>`}).join('')}</tbody></table><h3>${esc(rec.title)} · ${rec.kind==='essay'?'申论':'客观题'}</h3><p class="muted">用时 ${elapsed} ${rec.auto?' · 到时自动交卷':''}</p>${rec.kind==='essay'?'<p>申论不自动判分，查看参考答案及个人作答。</p>':`<div class="reviewstats"><div><strong>${scoreFmt(s.earned)+' / '+scoreFmt(s.known===qs.length?s.total:s.knownWeight)}</strong><small>${s.known===qs.length?'得分 / 满分':'已核对题得分 / 满分'}</small></div><div><strong>${s.right}</strong><small>正确</small></div><div><strong>${s.wrong+s.blank}</strong><small>错误 / 未答（已核对）</small></div><div><strong>${s.pending}</strong><small>待核对，不计分</small></div></div><p class="muted">客观题统一每题1分，答对得1分，答错或未答得0分；本卷满分 ${scoreFmt(s.total)} 分。${s.known===qs.length?'':'答案不完整，待核对题暂不计分，仅显示已核对题得分。'}</p><table class="resulttable"><thead><tr><th>板块</th><th>已核对</th><th>正确</th><th>错误</th><th>未答</th><th>待核对</th><th>板块得分</th><th>正确率</th></tr></thead><tbody>${rows.map(([k,x])=>`<tr><td>${esc(k)}</td><td>${x.known}</td><td>${x.right}</td><td>${x.wrong}</td><td>${x.blank}</td><td>${x.pending}</td><td>${scoreFmt(x.earned)} / ${scoreFmt(x.knownWeight)}</td><td>${x.known?pct(x.right,x.known)+'%':'—'}</td></tr>`).join('')}</tbody></table><p>主要失分板块：${rows.filter(x=>x[1].wrong+x[1].blank).slice(0,3).map(([k,x])=>esc(k)+'（'+(x.wrong+x.blank)+'题，失'+scoreFmt(x.lost)+'分）').join('、')||'暂无已核对失分'}</p>`}${timeReport(rec)}<div class="center"><button class="blue" onclick="review('all')">查看解析</button> ${rec.kind==='objective'?'<button onclick="bulkDialog()">批量补录标准答案</button>':''} <button onclick="home()">返回首页</button></div></div></div></div>`}
function review(f='all'){mode='review';reviewFilter=f;let r=record,qs=questions(r);let list=qs.filter(q=>{let key=getKey(q),a=r.answers[q.uid]||'';return r.kind==='essay'||f==='all'||f==='wrong'&&key&&a!==key||f==='right'&&key&&a===key||f==='pending'&&!key});app.innerHTML=`<div class="screen">${header(`<button onclick="showResult(record)">返回成绩</button><button class="orange" onclick="home()">首页</button>`)}<div class="review"><div class="homebar"><strong>${esc(r.title)} · 解析</strong><div class="tools">${r.kind==='objective'?[['all','全部'],['wrong','错题/未答'],['right','正确'],['pending','待核对']].map(([k,l])=>`<button class="${f===k?'blue':''}" onclick="review('${k}')">${l}</button>`).join(''):''}</div></div>${list.map(q=>reviewCard(q,r)).join('')||'<p>该筛选下没有题目。</p>'}</div></div>`}
function sourceBtn(q,k,l){let id=q[k];return id&&scans[id]&&linkedPDF.has(id)?`<button class="mini" onclick="openScan('${esc(q.uid)}','${k}')">${l}</button>`:''}
function reviewCard(q,r){let key=getKey(q),a=r.answers[q.uid]||'',z=key?(a===key?'正确':a?'错误':'未答'):'待核对';let randomPos=String(r.paperId||'').startsWith('random-')?(r.ids||[]).indexOf(q.uid):-1;return `<div class="reviewcard" id="q-${esc(q.uid)}"><h3>第 ${esc(randomPos>=0?randomPos+1:q.id)} 题 · ${esc(category(q))} ${r.questionMs?' · 用时 '+questionTime(r,q.uid):''} ${r.kind==='objective'?`<span class="${z==='正确'?'goodtext':z==='待核对'?'muted':'badtext'}">${z}</span>`:''}</h3>${r.kind==='essay'?`<p style="white-space:pre-wrap">${esc(q.stem)}</p><p><b>我的答案：</b></p><p style="white-space:pre-wrap">${esc(a||'未作答')}</p><div class="explanation"><b>参考答案：</b>${q.referenceNote?`<p class="muted">${esc(q.referenceNote)}</p>`:''}<div class="explanation-text">${explanationParagraphs(q.reference||'原资料未提供参考答案。')}</div></div>`:`${typeof reviewMaterial==="function"?reviewMaterial(q):""}${prompt(q,false)}<div class="reviewstats"><div><strong class="${a===key&&key?'goodtext':'badtext'}">${esc(a||'—')}</strong><small>我的答案</small></div><div><strong>${esc(key||'待核对')}</strong><small>本题正确答案${reports()[q.uid]?'（待复核）':''}</small></div></div>${explanationHTML(q)}`} ${q.auditFlags?.length?`<p class="muted">题库质检：${esc(q.auditFlags.join("；"))}</p>`:""}<div class="source">来源：${esc(q.source||r.title)}${q.scanPage?' · 原题第 '+q.scanPage+' 页'+(q.pageMode?'（扫描范围）':''):''}${q.answerPage?' · 解析第 '+q.answerPage+' 页起':''}</div><div class="sourcebuttons">${reportButton(q)}${sourceBtn(q,'scanId','查看原题截图')}${sourceBtn(q,'answerScanId','查看原解析截图')}${sourceBtn(q,'referenceScanId','查看参考答案 PDF')}${r.kind==='objective'?`<button class="mini" onclick="correctDialog('${esc(q.uid)}')">核对/修正答案与板块</button>`:''}</div></div>`}
function openScan(id,k){let q=index.get(id)?.q;if(!q)return;let sid=q[k],s=scans[sid];if(!s)return;let start=k==='scanId'?q.scanPage:k==='answerScanId'?q.answerPage:q.referencePage;viewScan={sid,p:Math.max(1,Math.min(s.pages,Math.trunc(Number(start)||1)))};modal.innerHTML=`<div class="dialogshade"><div class="dialog wide original-page-dialog"><h3>${esc(s.title)}</h3><p class="muted">原文件预览（保留原始宽高比，可点击图片放大）。</p><div class="scanviewer" id="viewer">${scanBar(sid,viewScan.p,1,s.pages,'viewerPage')}</div><div class="dialogfooter"><button class="blue" onclick="closeDialog()">关闭</button></div></div></div>`;prefetchViewerPages()}
function prefetchViewerPages(){if(!viewScan)return;const {sid,p}=viewScan,s=scans[sid],vault=window.EXAM_VAULT;if(!s||!vault?.prefetch)return;vault.prefetch([p,p+1,p-1].filter(n=>n>=1&&n<=s.pages).map(n=>'page/'+sid+'/'+n))}
function viewerPage(n){if(!viewScan)return;let s=scans[viewScan.sid];viewScan.p=Math.max(1,Math.min(s.pages,Math.trunc(Number(n)||1)));$('#viewer').innerHTML=scanBar(viewScan.sid,viewScan.p,1,s.pages,'viewerPage');$('#viewer').scrollTop=0;prefetchViewerPages()}
const categories=['政治理论','常识判断','科学推理','数字推理','数量分析','言语理解','资料分析','图形推理','定义判断','逻辑判断','类比推理','申论','求是专栏','综合题'];
function correctDialog(id){let q=index.get(id)?.q;if(!q)return;dialog('核对原答案',`<p>第 ${esc(q.id)} 题 · ${esc(q.source)}</p><p>正确选项（按本题选项填写，可多选）：<input id="correct" maxlength="${q.options?.length||4}" value="${esc(getKey(q))}"></p><p>板块：<select id="correctCat">${categories.map(c=>`<option ${c===category(q)?'selected':''}>${c}</option>`).join('')}</select></p><p class="muted">补录后重新计算本次成绩，并按真实对错更新错题本。</p>`,`<button onclick="closeDialog()">取消</button><button class="blue" onclick="correctSave('${esc(id)}')">保存</button>`)}
function rebuildWrong(){put(u('wrongs'),{});for(let r of [...history()].reverse())applyWrong(r)}
function updateOne(id,answer,section){let o=overrides();o[id]={answer,section};put(u('keys'),o);rebuildWrong()}
function correctSave(id){let a=$('#correct').value.toUpperCase().replace(/\s/g,'');const q=index.get(id)?.q,letters=abc.slice(0,q?.options?.length||4);if(!a||[...a].some(x=>!letters.includes(x)))return alert('请填写本题实际选项 '+letters);updateOne(id,[...new Set(a)].sort().join(''),$('#correctCat').value);closeDialog();if(mode==='corrections')showCorrections();else review(reviewFilter)}
function bulkDialog(){dialog('批量补录标准答案',`<p>按当前试卷答题卡顺序输入，例如 ABCDABCD；未知用 ?，可用空格或换行分隔。共 ${record.ids.length} 题。</p><textarea id="bulk">${questions(record).map(q=>getKey(q).length===1?getKey(q):'?').join('')}</textarea><p class="muted">只保存明确填写的选项；多选题请逐题核对。</p>`,`<button onclick="closeDialog()">取消</button><button class="blue" onclick="bulkSave()">保存并重算</button>`)}
function bulkSave(){let a=$('#bulk').value.toUpperCase().replace(/[\s,，、]/g,'');if(a.length!==record.ids.length||!/^[ABCDE?]+$/.test(a))return alert('长度必须与题数一致，且只包含 ABCDE?');if(questions(record).some((q,i)=>a[i]!=='?'&&!abc.slice(0,q.options?.length||4).includes(a[i])))return alert('存在不属于本题的选项');questions(record).forEach((q,i)=>{if(a[i]!=='?'&&getKey(q)!==a[i])updateOne(q.uid,a[i],category(q))});closeDialog();showResult(record)}
function wrongList(){let w=wrongs(),groups={};for(let [id,e] of Object.entries(w)){let q=index.get(id)?.q;if(!q)continue;(groups[category(q)]??=[]).push([id,e,q])}return `<div class="homebar"><strong>普通错题本</strong><button class="blue" onclick="showCorrections()">待纠错 · ${Object.keys(reports()).length} 题</button></div><div class="noticebox">错题来自选调模拟、板块刷题及套卷模拟；每次重新作答正确记 1 次，连续答对 3 次移出。答错清零；未知答案不进入错题本。</div><div class="homebar"><strong>待巩固 ${Object.values(groups).reduce((a,g)=>a+g.length,0)} 题</strong><div class="actions"><button onclick="wrongDetail('all')">批量管理</button><button class="blue" onclick="retryWrong('all')" ${!Object.keys(groups).length?'disabled':''}>全部复习</button></div></div>${Object.entries(groups).map(([c,arr])=>`<article class="paper"><div><h3>${esc(c)}</h3><p class="status">${arr.length} 题 · ${arr.filter(x=>x[1].streak===2).length} 题即将掌握</p></div><div class="actions"><button onclick="wrongDetail('${esc(c)}')">查看清单</button><button class="blue" onclick="retryWrong('${esc(c)}')">刷本板块</button></div></article>`).join('')||'<div class="noticebox">暂无错题。交卷后会自动加入。</div>'}`}
function wrongDetail(c){
 let rows=Object.entries(wrongs()).filter(([id])=>index.has(id)&&(c==='all'||category(index.get(id).q)===c));
 let body=`<div class="homebar"><label><input type="checkbox" id="wrong-all" onchange="selectAllWrong(this.checked)"> 全选本清单</label><span id="wrong-selected">已选 0 / ${rows.length} 题</span></div><div id="wrong-selection-list">${rows.map(([id,e])=>{let x=index.get(id),q=x.q;return `<label class="wrong-select-row"><input type="checkbox" class="wrong-check" value="${esc(id)}" onchange="refreshWrongSelection()"><div><b>${esc(x.p.title)} · 第${esc(q.id)}题</b><p>${esc(q.webText?(q.stem||'').slice(0,130):'图片题 · '+category(q))}</p><p class="source">${esc(q.source||'')}</p><span class="wrongprogress">连续答对 ${e.streak||0}/3</span> · 累计错误 ${e.errors||0} 次</div></label>`}).join('')||'<p>暂无错题。</p>'}</div>`;
 dialog((c==='all'?'全部板块':c)+' · 错题清单',body,`<button onclick="closeDialog()">关闭</button><button class="discard-attempt" id="wrong-remove" disabled onclick="removeSelectedWrong('${esc(c)}')">移除所选</button><button class="blue" onclick="retryWrong('${esc(c)}')">开始复习</button>`,true);
}
function refreshWrongSelection(){let boxes=[...modal.querySelectorAll('.wrong-check')],n=boxes.filter(b=>b.checked).length,all=modal.querySelector('#wrong-all'),label=modal.querySelector('#wrong-selected'),btn=modal.querySelector('#wrong-remove');if(all){all.checked=!!boxes.length&&n===boxes.length;all.indeterminate=n>0&&n<boxes.length}if(label)label.textContent=`已选 ${n} / ${boxes.length} 题`;if(btn){btn.disabled=n===0;btn.textContent=n?`移除所选（${n}）`:'移除所选'}}
function selectAllWrong(checked){modal.querySelectorAll('.wrong-check').forEach(b=>b.checked=checked);refreshWrongSelection()}
function removeSelectedWrong(c){let ids=[...modal.querySelectorAll('.wrong-check:checked')].map(b=>b.value);if(!ids.length)return;if(!confirm(`确定从错题本移除所选 ${ids.length} 道题？不会删除原题、历史成绩或待纠错记录。`))return;let w=wrongs();for(let id of ids){if(Object.hasOwn(w,id)&&(c==='all'||category(index.get(id)?.q||{})===c))delete w[id]}put(u('wrongs'),w);home('wrong');wrongDetail(c)}
function retryWrong(c){let ids=Object.keys(wrongs()).filter(id=>index.has(id)&&(c==='all'||category(index.get(id).q)===c));if(!ids.length)return;let qs=ids.map(id=>index.get(id).q).filter(readyQ),ms=[];if(!qs.length)return alert('这些错题原题尚未内置。');for(let id of ids){let x=index.get(id);for(let m of x.p.objective?.materials||[])if(x.q.materialIds?.includes(m.id))ms.push(m)}let p={id:'wrong-'+c+'-'+Date.now(),title:'错题复习 · '+(c==='all'?'全部板块':c),type:'wrong',objective:{questions:qs,materials:ms}};prepare(p,'objective')}
function showHistory(){stop();mode='history';let h=history();app.innerHTML=`<div class="screen">${header('<button class="orange" onclick="home()">返回首页</button>')}<div class="home"><div class="homebar"><strong>成绩记录 · ${h.length} 次</strong><div class="tools"><button onclick="exportData()">导出备份</button><label class="importlabel">恢复备份<input type="file" accept=".json" onchange="restoreData(this.files[0])"></label></div></div>${h.map((r,i)=>{let s=stats(questions(r),r.answers,r.type);return `<article class="paper"><div><h3>${esc(r.title)} · ${r.kind==='essay'?'申论':'客观题'}</h3><p class="status">${new Date(r.end).toLocaleString()} · 用时 ${clock((r.end-r.start)/1000)} ${r.kind==='objective'?' · '+(s.pending?'已核对 '+scoreFmt(s.earned)+'/'+scoreFmt(s.knownWeight):'得分 '+scoreFmt(s.earned)+' / '+scoreFmt(s.total))+' · 答对 '+s.right+'/'+s.known+' · 待核对 '+s.pending:''}</p></div><button class="blue" onclick="historyResult(${i})">查看成绩</button></article>`}).join('')||'<p>暂无记录。</p>'}</div></div>`}
function historyResult(i){showResult(history()[i])}function exportData(){let d={history:history(),wrongs:wrongs(),keys:overrides(),reports:reports(),randomCount:randomCount(),practiceStars:practiceStars()},a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d)],{type:'application/json'}));a.download='广东选调-个人记录备份.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)}async function restoreData(f){if(!f)return;try{let d=JSON.parse(await f.text());if(!Array.isArray(d.history)||!d.wrongs||!d.keys)throw Error('备份格式错误');if(confirm('恢复将覆盖本账号当前成绩、错题和修正答案，继续吗？')){put(u('history'),d.history);put(u('wrongs'),d.wrongs);put(u('keys'),d.keys);if(d.reports)put(u('reports'),d.reports);if(d.randomCount)put(u('randomCount'),d.randomCount);if(Array.isArray(d.practiceStars))put(u('practiceStars'),d.practiceStars.filter(c=>practiceCats.includes(c)));showHistory()}}catch(e){alert(e.message)}}
function restore(){if(!user){login();return}try{let a=JSON.parse(sessionStorage.getItem(KEY+':active')||'null');if(a){let p=bank.find(p=>p.id===a.paper);if(!p&&a.ids?.length)p=dynamicPaper(a.paper,a.title,a.type,a.ids,a.kind);if(p&&p[a.kind]?.questions?.length&&load(u('run:'+p.id+':'+a.kind),null)?.finished===false){prepare(p,a.kind);return}}}catch(e){console.error(e)}home()}
refreshSources().catch(e=>console.error(e)).finally(()=>window.EXAM_CLOUD?window.EXAM_CLOUD.start():restore());


// Appended to the private source at build time. Only a publishable key belongs here.
const cloud = window.EXAM_CLOUD = (()=>{
 const url='https://jkramveioubarrsaxexc.supabase.co', api='sb_publishable_Hdz25gEtqRCnP7sN-LhErw_ARBdh-TR', enabled=url.startsWith('https://');
 const marker=KEY+':cloud-active';
 let auth, accountLabel, state, slot, timer, busy, conflict=false, label='登录云端', release;
 function status(s){
  label=s;
  const b=document.getElementById('cloud-status');
  if(b)b.textContent=s;
 }
 function button(){
  return enabled?'<button id="cloud-status" onclick="cloud.panel()">'+esc(label)+'</button>':'';
 }
 async function request(path,body,token){
  const headers={apikey:api,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const res=await fetch(url+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error(String(res.status));
  return res.status===204?null:res.json();
 }
 async function rpc(path,body){
  if(auth.expires_at*1000<Date.now()+60000)
   auth=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:auth.refresh_token});
  return request('/rest/v1/'+path,body,auth.access_token);
 }
 function persist(next){
  try{localStorage.setItem(slot,JSON.stringify(next))}
  catch(e){alert('本机空间不足，未保存。请先导出备份。');throw e}
  state=next;
 }
 function update(k,v){
  const data={...state.data};
  if(v===undefined)delete data[k];else data[k]=JSON.parse(JSON.stringify(v));
  persist({data,version:state.version,dirty:true});
  if(!conflict){status('待同步');clearTimeout(timer);timer=setTimeout(sync,1000)}
 }
 async function sync(){
  if(busy)return busy;
  if(!state?.dirty||conflict)return;
  busy=(async()=>{
   try{
    while(state.dirty){
     const sent=state;
     const version=await rpc('rpc/exam_save',{expected:sent.version,snapshot:sent.data});
     if(version===0){
      const [remote]=await rpc('exam_profiles?select=version,payload&owner=eq.'+auth.user.id);
      if(remote&&same(remote.payload,sent.data)){
       persist({...state,version:remote.version,dirty:sent!==state});continue;
      }
      conflict=true;status('版本冲突 · 已保留本机');return;
     }
     if(version!==sent.version+1)throw Error();
     persist({...state,version,dirty:sent!==state});
    }
    status('已同步 · '+accountLabel);
   }catch{status('未同步 · 点击重试')}
   finally{busy=null}
  })();
  return busy;
 }
 function legacy(){
  const data={},prefix=KEY+':u:'+user+':';
  if(user.includes(':'))return data;
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);
   if(!key?.startsWith(prefix))continue;
   const k=key.slice(prefix.length);
   if(/^(history|wrongs|reports|practiceStars|randomCount|keys|run:.+:(objective|essay))$/.test(k))
    data[k]=JSON.parse(localStorage.getItem(key));
  }
  return data;
 }
 async function loginCloud(email,password,displayName=email){
  auth=await request('/auth/v1/token?grant_type=password',{email,password});
  accountLabel=displayName;
  const id=auth.user.id;
  if(sessionStorage.getItem(marker)&&sessionStorage.getItem(marker)!==id)throw Error('different');
  slot=KEY+':cloud:'+url+':'+id;
  if(!navigator.locks)throw Error('lock');
  await new Promise((ok,fail)=>navigator.locks.request(slot,{ifAvailable:true},lock=>{
   if(!lock)return fail(Error('lock'));
   return new Promise(done=>{release=done;ok()});
  }).catch(fail));
  const [remote]=await rpc('exam_profiles?select=version,payload&owner=eq.'+encodeURIComponent(id));
  const cached=JSON.parse(localStorage.getItem(slot)||'null');
  const version=remote?.version||0;
  let next={version,data:remote?.payload||{},dirty:false};
  if(cached?.dirty){
   next=cached;
   conflict=version!==cached.version;
   if(conflict&&version===cached.version+1&&same(cached.data,remote?.payload)){
    next={version,data:remote.payload,dirty:false};conflict=false;
   }
  }else if(!remote){
   const old=legacy();
   if(Object.keys(old).length&&confirm('云端为空。确认本浏览器「'+user+'」的成绩、错题、待纠错、星标及进度均属于你，并复制到 '+displayName+' 吗？取消将使用空云端档案，原记录保留。'))
    next={version:0,data:old,dirty:true};
  }
  persist(next);
  if(!sessionStorage.getItem(marker))sessionStorage.removeItem(KEY+':active');
  sessionStorage.setItem(marker,id);
  status(conflict?'版本冲突 · 已保留本机':state.dirty?'待同步':'云端 · '+displayName);
  closeDialog();
  if(state.dirty)sync();
  restore();
 }
 function same(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
 }
 function backup(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(state.data)],{type:'application/json'}));
  a.download='exam-cloud-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
 }
 async function usernameAlias(username){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(username)));
  return Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('').slice(0,40)+'@exam-account.invalid';
 }
 function panel(){
  if(state){
   dialog('云端记录', '<p>'+esc(accountLabel)+' · '+esc(label)+'</p><p>换设备前请先同步并退出，另一台设备重新登录后读取最新记录。请勿同时作答。</p>'+
    (conflict?'<p>另一设备已更新。请先下载本机备份，再选择是否使用云端版本。</p>':''),
    '<button onclick="cloud.backup()">备份本机</button><button onclick="closeDialog()">返回</button>'+
    (conflict?'<button onclick="cloud.reloadRemote()">使用云端版本</button>':'<button onclick="closeDialog();cloud.sync()">立即同步</button>'));
   return;
  }
  dialog('登录云端账号','<p>本地档案 '+esc(user)+'。首次使用请设置云端用户名和个人密码，换设备时用同一组凭证登录。请勿使用题库密码。</p>'+
   '<form id="cloud-form"><label>云端用户名 <input name="identifier" required autocomplete="username" maxlength="254" value="'+esc(/^[a-zA-Z0-9_-]{3,32}$/.test(user)?user:'')+'"></label> '+
   '<label>个人密码 <input name="password" required type="password" autocomplete="current-password" maxlength="72"></label>'+
   '<div class="tools"><button class="blue" type="submit" value="login">登录并同步</button><button type="submit" value="register">首次创建账号</button></div>'+
   '<p class="muted">用户名可用 3–32 个英文字母、数字、下划线或连字符。注册密码至少 10 个字符。已有邮箱账号可在用户名框输入原邮箱。</p><p role="status"></p></form>',
   '<button id="cloud-cancel">继续本地使用</button>');
  const form=document.getElementById('cloud-form'),cancel=document.getElementById('cloud-cancel');
  cancel.onclick=()=>{sessionStorage.removeItem(marker);sessionStorage.removeItem(KEY+':active');closeDialog();home()};
  form.onsubmit=async e=>{
   e.preventDefault();
   const register=e.submitter?.value==='register';
   const identifier=form.elements.identifier.value.trim();
   const username=identifier.toLowerCase(),isUsername=/^[a-z0-9_-]{3,32}$/.test(username);
   const password=form.elements.password.value;
   const feedback=form.querySelector('[role=status]');
   if((register||!identifier.includes('@'))&&!isUsername){feedback.textContent='请填写有效的云端用户名。';return}
   if(register&&(password.length<10||new TextEncoder().encode(password).length>72)){
    feedback.textContent='密码至少 10 个字符，且 UTF-8 编码不超过 72 字节。';return;
   }
   const buttons=[...form.querySelectorAll('button'),cancel];
   buttons.forEach(b=>b.disabled=true);
   form.elements.password.value='';
   let created=false;
   try{
    if(register){await request('/functions/v1/exam-register',{username,password});created=true}
    await loginCloud(isUsername?await usernameAlias(username):identifier,password,isUsername?username:identifier);
   }catch(err){
    if(state){location.reload();return}
    release?.();auth=null;
    feedback.textContent=created?'账号已创建，请用刚设的密码重新登录。':
      err.message==='lock'?'请关闭同账号的其他标签页。':
      err.message==='different'?'请使用上次的云端账号，或先返回本地模式。':
      register&&err.message==='409'?'用户名已有账号，请登录或另选用户名。':
      register&&err.message==='429'?'今天的注册次数已用完，请稍后再试。':
      register&&err.message==='400'?'用户名或密码不符合要求。':'登录或连接失败，请检查用户名、密码和网络。';
    buttons.forEach(b=>b.disabled=false);
   }
  };
 }
 async function reloadRemote(){
  if(!conflict||!confirm('此操作会放弃本机未同步的更改，请确认已下载备份。'))return;
  try{
   const [r]=await rpc('exam_profiles?select=version,payload&owner=eq.'+auth.user.id);
   persist({version:r.version,data:r.payload,dirty:false});
   conflict=false;sessionStorage.removeItem(KEY+':active');status('已读取云端');home();
  }catch{alert('读取失败，请重新登录。')}
 }
 async function leave(){
  if(state){
   await sync();
   if(state.dirty&&!confirm('还有未同步的记录，仅保存在本机。确定退出吗？'))return false;
   clearTimeout(timer);
   request('/auth/v1/logout?scope=local',{},auth.access_token).catch(()=>{});
  }
  sessionStorage.removeItem(marker);return true;
 }
 addEventListener('online',sync);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)sync()});
 setInterval(()=>{if(state?.dirty)sync()},30000);
 return {button,panel,sync,leave,backup,reloadRemote,update,get active(){return !!state},
 read:(k,d)=>structuredClone(state.data[k]??d),start:()=>enabled&&sessionStorage.getItem(marker)?panel():restore()};
})();
