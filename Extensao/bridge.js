'use strict';
importScripts('i18n.js');
const tr=FFLocale.t, trMessage=FFLocale.message;
const HOST='com.focusflow.floatingchat';
let active=null, closedByUser=false, overlayEnabled=true;
const enabledKey='ffOverlayEnabled';
// A trusted click requires a recent explicit native hyperlink command.
const linkGrants=new Map();
const debuggingTabs=new Set();
function clearGrants(tabId){for(const [id,g] of linkGrants)if(g.tabId===tabId)linkGrants.delete(id);}

const closedKey='ffClosedByUser';
const chatUrl=/^https:\/\/(chatgpt\.com|chat\.openai\.com)\//;
let stateReady=Promise.all([chrome.storage.session.get(closedKey).then(s=>{closedByUser=!!s[closedKey];}).catch(()=>{}),chrome.storage.local.get(enabledKey).then(s=>{overlayEnabled=s[enabledKey]!==false;}).catch(()=>{}),FFLocale.ready]);
function badge(text,title){chrome.action.setBadgeText({text}).catch(()=>{});chrome.action.setTitle({title:trMessage(title)}).catch(()=>{});}
function notifyClosed(){
 badge('','FloatingChat: clique para abrir novamente');
 chrome.notifications.create('ff-closed',{type:'basic',iconUrl:'icon128.png',title:tr('Chat flutuante fechado'),message:tr('Para abrir novamente, clique no ícone da extensão FloatingChat no Chrome.')}).catch(()=>{});
}
function rememberClosed(v){closedByUser=v;return chrome.storage.session.set({[closedKey]:v}).catch(()=>{});}
chrome.runtime.onConnect.addListener(async page=>{
 const auto=page.name==='ff-floating-chat-auto';
 if((!auto&&page.name!=='ff-floating-chat')||!page.sender?.tab?.id||page.sender.frameId!==0||!chatUrl.test(page.sender.url||'')){page.disconnect();return;}
 let gone=false;page.onDisconnect.addListener(()=>{gone=true;});
 await stateReady;if(gone)return;
 const reject=()=>{try{page.postMessage({type:'ignored'});page.disconnect();}catch{}};
 if(!overlayEnabled||(auto&&closedByUser)){reject();return;}
 if(active){if(!auto&&!active.closing){try{active.native.postMessage({type:'show'});}catch{}}reject();return;}
 if(!auto)rememberClosed(false);
 let native;try{native=chrome.runtime.connectNative(HOST);}catch(e){badge('!','FloatingChat: execute Instalar-Janela.bat e recarregue a extensão.');reject();return;}
 const link={page,native,expected:false,ready:false,liveTimer:0,heartbeatTimer:0,heartbeatSeq:0,heartbeatPending:null,heartbeatStats:{},language:FFLocale.language(),restartLanguage:false};active=link;
 const close=()=>{if(active!==link)return;active=null;if(link.liveTimer)clearTimeout(link.liveTimer);if(link.heartbeatTimer)clearTimeout(link.heartbeatTimer);clearGrants(page.sender.tab.id);try{native.disconnect();}catch{}try{page.disconnect();}catch{}};
 native.onMessage.addListener(m=>{
  if(active!==link||!m)return;
  if(m.type==='closed'){
   if(link.expected)return;link.expected=true;
   if(m.reason==='language'&&!link.closing){link.restartLanguage=true;}else{rememberClosed(true);notifyClosed();}
   try{page.postMessage({type:'closed'});}catch{}return;
  }
  if(m.type==='nativeReady'){link.ready=true;link.version=m.version||'';link.language=m.language==='pt-BR'?'pt-BR':'en';badge('','FloatingChat');if(!overlayEnabled)native.postMessage({type:'overlayEnabled',enabled:false});if(link.language!==FFLocale.language())native.postMessage({type:'uiLanguage',language:FFLocale.language()});replayDownloads(link);startLivePoll(link);startHeartbeat(link);return;}
  if(m.type==='heartbeatPong'){if(link.heartbeatPending&&m.seq===link.heartbeatPending.seq){link.heartbeatStats.nativeMs=Date.now()-link.heartbeatPending.at;link.heartbeatPending=null;}return;}
  if(m.type==='resync'){try{page.postMessage({type:'resync'});}catch{close();}return;}
  if(m.type==='command')try{
   if(m.action==='deleteDownloadedFile'){
    const request=typeof m.id==='string'?m.id:'';
    if(!request)return;
    deleteTrackedFile(m.downloadId).then(()=>{try{native.postMessage({type:'ack',id:request,ok:true,message:'Arquivo excluído.'});}catch{}},e=>{try{native.postMessage({type:'ack',id:request,ok:false,error:e.message||'Falha ao excluir o arquivo.'});}catch{}});
    return;
   }
   if((m.action==='openContentLink'||m.action==='downloadImage'&&/^im-\d{1,12}$/.test(m.taskId||''))&&typeof m.id==='string'&&m.id.length<=100&&typeof m.route==='string'&&chatUrl.test(m.route)){
    for(const [key,g] of linkGrants)if(g.until<Date.now())linkGrants.delete(key);
    linkGrants.set(m.id,{tabId:page.sender.tab.id,route:m.route,until:Date.now()+(m.action==='downloadImage'?90000:45000),imageId:m.action==='downloadImage'?m.taskId:null});
   }
   page.postMessage(m);
  }catch{close();}
 });
 page.onMessage.addListener(m=>{
  if(active!==link||!m)return;
  if(m.type==='imagePreview'){
   if(m.route!==link.route||!/^im-\d{1,12}$/.test(m.id||'')||typeof m.ok!=='boolean')return;
   if(m.ok&&(!/^image\/(?:png|jpeg)$/.test(m.mime||'')||typeof m.data!=='string'||m.data.length>1161000||!Number.isInteger(m.width)||!Number.isInteger(m.height)||m.width<1||m.height<1||m.width>1280||m.height>1280))return;
   try{native.postMessage(m);}catch{close();}return;
  }
  if(!['state','ack','show','toggle'].includes(m.type))return;
  try{
   if(m.type==='state'&&typeof m.route==='string'&&chatUrl.test(m.route))link.route=m.route;
   if(m.type==='ack')linkGrants.delete(m.id);
   native.postMessage(m);
  }catch{close();}
 });
 native.onDisconnect.addListener(()=>{
  const error=chrome.runtime.lastError?.message;
  if(!link.expected&&active===link){badge('!', 'FloatingChat: conexão encerrada. Clique para tentar novamente. '+(error||''));try{page.postMessage({type:'bridgeError',message:error||'Conexão encerrada'});}catch{}}
  const restart=link.restartLanguage, tabId=page.sender.tab.id;close();
  if(restart&&overlayEnabled&&!closedByUser){setTimeout(()=>{if(overlayEnabled&&!closedByUser&&!active)openWindow(tabId).catch(()=>{});},350);}
 });
 page.onDisconnect.addListener(close);
 try{native.postMessage({type:'initialize',language:FFLocale.language()});page.postMessage({type:'ready'});if(!auto)native.postMessage({type:'show'});}catch{close();}
});
// Native-port-backed worker heartbeat. A message event is not dependent on
// the content tab's heavily throttled setInterval when it is in background.
// DOM mutations still deliver immediate snapshots in the foreground.
function startLivePoll(link){
 if(active!==link||!link.ready||link.liveTimer)return;
 link.liveTimer=setTimeout(async()=>{
  link.liveTimer=0;if(active!==link||!link.ready)return;
  try{await Promise.race([chrome.tabs.sendMessage(link.page.sender.tab.id,{type:'ff-live-poll'}),new Promise(r=>setTimeout(r,1200))]);}catch{}
  if(active===link)startLivePoll(link);
 },500);
}
function startHeartbeat(link){
 if(active!==link||link.heartbeatTimer)return;
 link.heartbeatTimer=setTimeout(async()=>{
  link.heartbeatTimer=0;if(active!==link)return;
  if(link.heartbeatPending)link.heartbeatStats.nativeTimeouts=(link.heartbeatStats.nativeTimeouts||0)+1;
  const seq=++link.heartbeatSeq;link.heartbeatPending={seq,at:Date.now()};
  try{link.native.postMessage({type:'heartbeatPing',seq});}catch{}
  const started=Date.now();let timer;
  try{const result=await Promise.race([chrome.tabs.sendMessage(link.page.sender.tab.id,{type:'ff-heartbeat'}),new Promise(r=>{timer=setTimeout(()=>r(null),1200);})]);link.heartbeatStats.pageMs=result?.ok?Date.now()-started:null;if(!result?.ok)link.heartbeatStats.pageTimeouts=(link.heartbeatStats.pageTimeouts||0)+1;}catch{link.heartbeatStats.pageErrors=(link.heartbeatStats.pageErrors||0)+1;}finally{clearTimeout(timer);}
  if(active===link){try{link.page.postMessage({type:'heartbeatStats',stats:link.heartbeatStats});}catch{}startHeartbeat(link);}
 },5000);
}
// Popup actions are accepted only from our own extension page (not a content script).
async function openWindow(preferredTabId){
 await stateReady;
 if(!overlayEnabled)return {ok:false,reason:'disabled'};
 if(active){if(active.closing)return {ok:false,reason:'closing'};active.native.postMessage({type:'show'});return {ok:true};}
 await rememberClosed(false);
 let target=null;
 if(preferredTabId)try{const tab=await chrome.tabs.get(preferredTabId);if(chatUrl.test(tab.url||''))target=tab;}catch{}
 if(!target){const tabs=await chrome.tabs.query({url:['https://chatgpt.com/*','https://chat.openai.com/*']});target=tabs.find(t=>t.active)||tabs[0];}
 if(!target?.id)return {ok:true,waiting:true};
 try{await chrome.tabs.sendMessage(target.id,{type:'ff-open-window'});return {ok:true};}
 catch{return {ok:false,reason:'reload'};}
}
function popupStatus(){return {ok:true,enabled:overlayEnabled,connected:!!active?.ready,closing:!!active?.closing,closed:closedByUser,opening:!!active&&!active.ready,language:FFLocale.language(),nativeLanguage:active?.ready?active.language:null,nativeVersion:active?.ready?active.version:null,updateRequired:!!active?.ready&&active.version!==chrome.runtime.getManifest().version};}
async function popupAction(m){
 await stateReady;
 if(m.action==='status')return popupStatus();
 if(m.action==='language'){
  if(!['en','pt-BR'].includes(m.language))return {ok:false,reason:'invalid'};
  await FFLocale.set(m.language);
  if(active?.ready&&!active.closing&&active.language!==m.language){try{active.native.postMessage({type:'uiLanguage',language:m.language});}catch{}}
  return popupStatus();
 }
 if(m.action==='enabled'){
  if(typeof m.enabled!=='boolean')return {ok:false,reason:'invalid'};
  overlayEnabled=m.enabled;await chrome.storage.local.set({[enabledKey]:overlayEnabled});
  if(!overlayEnabled){if(active)try{active.native.postMessage({type:'overlayEnabled',enabled:false});}catch{}return popupStatus();}
  if(active){try{active.native.postMessage({type:'overlayEnabled',enabled:true});if(active.ready&&active.language!==FFLocale.language())active.native.postMessage({type:'uiLanguage',language:FFLocale.language()});}catch{}return popupStatus();}
  return {...popupStatus(),...await openWindow(m.tabId)};
 }
 if(m.action==='toggle'){
  if(!overlayEnabled)return {ok:false,reason:'disabled'};
  if(active){
   const link=active;
   if(link.closing)return popupStatus();
   link.closing=true;link.restartLanguage=false;
   await rememberClosed(true);
   if(active===link){try{link.native.postMessage({type:'closeWindow'});}catch{link.expected=true;try{link.native.disconnect();}catch{}}}
   return popupStatus();
  }
  return {...popupStatus(),...await openWindow(m.tabId)};
 }
 return {ok:false,reason:'invalid'};
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(m?.type!=='ff-popup')return;
 if(sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('popup.html')||sender.tab){reply({ok:false,reason:'unauthorized'});return;}
 popupAction(m).then(reply,()=>reply({ok:false,reason:'error'}));return true;
});
// No popup support on older Chrome builds: keep the action fallback harmless.
chrome.action.onClicked.addListener(tab=>{popupAction({action:'toggle',tabId:tab.id}).catch(()=>{});});

// All link actions are scoped to the chat tab connected to the native window.
const watches=new Map();
function safeHttp(value){try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function sourceOk(value){try{const u=new URL(value);return ['chatgpt.com','chat.openai.com'].includes(u.hostname)||u.hostname.endsWith('.oaiusercontent.com')||u.hostname.endsWith('.blob.core.windows.net')||u.hostname.endsWith('.amazonaws.com')||u.protocol==='blob:'&&/^blob:https:\/\/(chatgpt\.com|chat\.openai\.com)\//i.test(value);}catch{return false;}}
function downloadName(value){
 const name=String(value||'').split(/[\\/]/).pop().replace(/[<>:"|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').trim().slice(0,240);
 if(!name||name==='.'||name==='..'||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))return '';
 return name;
}
function basename(value){return String(value||'').split(/[\\/]/).pop().replace(/ \(\d+\)(?=\.[^.]+$)/,'').toLowerCase();}
function watchedMatch(item,w){
 if(Date.parse(item.startTime)<w.started-50)return false;
 const exact=!!w.url&&(item.url===w.url||item.finalUrl===w.url);
 if(exact)return true;
 return !!w.name&&basename(item.filename)===basename(w.name)&&[item.url,item.finalUrl,item.referrer].some(sourceOk);
}
async function stateOf(id){const items=await chrome.downloads.search({id});return items[0]||null;}
// Monitor browser downloads locally, including other tabs.
const trackedDownloads=new Map();
let downloadSequence=0,downloadPoll=0;
function safeText(value,max=2048){return typeof value==='string'?value.slice(0,max):'';}
function finiteNumber(n){return Number.isFinite(n)?Math.max(0,Math.floor(n)):0;}
function sendDownload(record,force=false){
 const data=record.data;if(!data||!active?.ready)return;
 const sig=JSON.stringify(data);
 if(!force&&record.sent===sig)return;
 try{active.native.postMessage(data);record.sent=sig;}catch{}
}
function trackDownload(item,requestedName=''){
 if(!item||!Number.isInteger(item.id))return;
 let record=trackedDownloads.get(item.id);
 if(record && requestedName)record.requestedName=safeText(requestedName,240);
 if(!record){
  record={id:item.id,sequence:++downloadSequence,requestedName:safeText(requestedName,240),data:null,sent:'',refreshing:false};
  trackedDownloads.set(item.id,record);
 }
 const wrongType=item.mime==='text/html'&&record.requestedName&&!/\.html?$/i.test(record.requestedName);
 const path=wrongType?'':safeText(item.filename,4096);
 const actualName=path.split(/[\\/]/).pop();
 const data={type:'downloadState',downloadId:item.id,sequence:record.sequence,
  name:actualName||record.requestedName||'Arquivo',path,state:wrongType?'invalid':safeText(item.state,40)||'in_progress',
  danger:safeText(item.danger,64),bytesReceived:finiteNumber(item.bytesReceived),
  totalBytes:finiteNumber(item.totalBytes),exists:!wrongType&&item.exists!==false,error:wrongType?'O endereço retornou uma página em vez do arquivo.':safeText(item.error,100)};
 record.data=data;sendDownload(record);
 // Bound local history.
 while(trackedDownloads.size>12){
  const old=[...trackedDownloads.values()].find(r=>r.data?.state!=='in_progress'&&r.id!==item.id);
  if(!old)break;trackedDownloads.delete(old.id);
 }
 scheduleDownloadPoll();
}
async function refreshDownload(id){
 const record=trackedDownloads.get(id);if(!record||record.refreshing||['removed','deleted'].includes(record.data?.state))return;
 record.refreshing=true;
 try{
  const item=await stateOf(id);
  if(trackedDownloads.get(id)!==record||['removed','deleted'].includes(record.data?.state))return;
  if(item)trackDownload(item,record.requestedName);
 }catch{}finally{record.refreshing=false;}
}
function scheduleDownloadPoll(){
 if(downloadPoll||!active?.ready||![...trackedDownloads.values()].some(r=>r.data?.state==='in_progress'))return;
 downloadPoll=setTimeout(async()=>{
  downloadPoll=0;
  if(!active?.ready)return;
  await Promise.all([...trackedDownloads.values()].filter(r=>r.data?.state==='in_progress').map(r=>refreshDownload(r.id)));
  scheduleDownloadPoll();
 },700);
}
async function replayDownloads(link){
 try { const items=await chrome.downloads.search({orderBy:["-startTime"],limit:12}); if(active!==link)return; for(const item of items.reverse())if(!trackedDownloads.has(item.id))trackDownload(item); }catch(e){console.warn("Download history",e);}
 if(active!==link)return;
 for(const r of trackedDownloads.values()){sendDownload(r,true);refreshDownload(r.id);}
 scheduleDownloadPoll();
}
chrome.downloads.onCreated.addListener(item=>trackDownload(item));
chrome.downloads.onChanged.addListener(delta=>{if(trackedDownloads.has(delta.id))refreshDownload(delta.id);else stateOf(delta.id).then(item=>{if(item)trackDownload(item);}).catch(()=>{});});
chrome.downloads.onErased?.addListener(id=>{
 const r=trackedDownloads.get(id);if(!r||!r.data||r.data.state==='deleted')return;
 r.data={...r.data,state:'removed',exists:false,path:''};sendDownload(r);
});
async function deleteTrackedFile(id){
 if(!Number.isInteger(id))throw Error('Arquivo inválido.');
 const r=trackedDownloads.get(id);
 if(!r||r.data?.state!=='complete'||!r.data.exists||!r.data.path)throw Error('O arquivo não está disponível para exclusão.');
 const item=await stateOf(id);
 if(!item||item.state!=='complete'||item.exists===false||item.filename!==r.data.path)throw Error('O arquivo foi movido, excluído ou alterado.');
 await chrome.downloads.removeFile(id);
 r.data={...r.data,state:'deleted',exists:false,error:''};sendDownload(r,true);
}
async function directDownload(url,name){
 const options={url,conflictAction:'uniquify',saveAs:false};
 const filename=downloadName(name);if(filename)options.filename=filename;
 const id=await chrome.downloads.download(options);
 const until=Date.now()+2200;let item;
 do{
  item=await stateOf(id);
  if(item?.mime==='text/html'&&name&&!/\.html?$/i.test(name)&&item.state==='complete'){
   // Only discard the HTML error page generated by this specific direct request.
   try{await chrome.downloads.removeFile(id);await chrome.downloads.erase({id});}catch{}
   throw Error('O endereço retornou uma página, não o arquivo esperado.');
  }
  if(item)trackDownload(item,name);
  if(item?.state==='interrupted')throw Error('Download interrompido pelo Chrome: '+(item.error||'verifique Ctrl+J'));
  if(item?.state==='complete')return {message:'Download concluído no Chrome.'};
  await new Promise(r=>setTimeout(r,220));
 }while(Date.now()<until);
 if(!item)throw Error('O Chrome não confirmou o arquivo. Verifique Ctrl+J.');
 return {message:'Download iniciado no Chrome.'};
}
// Only locate the DOM element tagged by the isolated content script. No arbitrary
// CDP command, script, network/cookie inspection, or access to other tabs.
function locateClick(token,route){
 return `(() => {
  if(location.origin+location.pathname!==${JSON.stringify(route)})return {error:"A conversa mudou."};
  const nodes=document.querySelectorAll('[data-ff-download-click]');
  const found=Array.from(nodes).filter(e=>e.getAttribute('data-ff-download-click')===${JSON.stringify(token)});
  if(found.length!==1)return {error:"Controle original indisponível."};
  const e=found[0];
  if(!e.matches('a,button,[role="button"],[role="link"],[role="menuitem"]')||e.disabled||e.getAttribute('aria-disabled')==='true')return {error:"O controle não está habilitado."};
  e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  for(const r of e.getClientRects()){
   const left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
   if(right-left<2||bottom-top<2)continue;
   for(const fy of [.5,.25,.75])for(const fx of [.5,.25,.75]){
    const x=left+(right-left)*fx,y=top+(bottom-top)*fy;
    const hit=document.elementFromPoint(x,y);
    if(hit&&(hit===e||e.contains(hit)))return {x,y};
   }
  }
  return {error:"O controle está coberto ou fora da área visível."};
 })()`;
}
async function withDownloadTab(tabId,route,w,operation){
 if(debuggingTabs.has(tabId))throw Error('Já há um clique em andamento.');
 if(!chrome.debugger?.attach)throw Error('A extensão precisa da permissão de depuração para baixar anexos internos.');
 const target={tabId};let attached=false,focus=false,releaseTimer=0;
 debuggingTabs.add(tabId);
 try{
  const tab=await chrome.tabs.get(tabId);
  if(!chatUrl.test(tab.url||'')||new URL(tab.url).origin+new URL(tab.url).pathname!==route)throw Error('A aba de origem mudou.');
  await chrome.debugger.attach(target,'1.3');attached=true;
  releaseTimer=setTimeout(()=>{chrome.debugger.detach(target).catch(()=>{});},35000);
  // Keep the renderer able to process its own UI even while another tab/window is active.
  // Neither command activates the tab or the Windows browser window.
  try{await chrome.debugger.sendCommand(target,'Emulation.setFocusEmulationEnabled',{enabled:true});focus=true;}catch{}
  try{await chrome.debugger.sendCommand(target,'Page.setWebLifecycleState',{state:'active'});}catch{}
  return await operation(target);
 }catch(e){
  const error=String(e?.message||e);
  if(/another debugger|already attached|cannot attach/i.test(error))throw Error('Feche o DevTools desta aba e tente novamente. O Chrome não permitiu automatizar o clique.');
  throw Error(error);
 }finally{
  if(releaseTimer)clearTimeout(releaseTimer);
  if(attached&&focus)try{await chrome.debugger.sendCommand(target,'Emulation.setFocusEmulationEnabled',{enabled:false});}catch{}
  if(attached)try{await chrome.debugger.detach(target);}catch{}
  debuggingTabs.delete(tabId);
 }
}
async function clickTagged(target,token,route,w){
 if(!/^[a-f0-9-]{36}$/i.test(token||''))throw Error('Identificador de clique inválido.');
 if(w.clicks>=3)throw Error('Limite de cliques para este anexo atingido.');
 requireGrant({requestId:w.requestId,route},target.tabId);
 const evaluation=await chrome.debugger.sendCommand(target,'Runtime.evaluate',{expression:locateClick(token,route),returnByValue:true,userGesture:true});
 const point=evaluation?.result?.value;
 if(!point||point.error||!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<0||point.y<0)throw Error(point?.error||'Não foi possível localizar o anexo.');
 w.clicks++;
 await chrome.debugger.sendCommand(target,'Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',buttons:1,clickCount:1});
 await chrome.debugger.sendCommand(target,'Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',buttons:0,clickCount:1});
}
function trustedClick(tabId,token,route,w){return withDownloadTab(tabId,route,w,target=>clickTagged(target,token,route,w));}
function blobForRoute(value,route){try{const u=new URL(value);return u.protocol==='blob:'&&u.origin===new URL(route).origin?u.href:'';}catch{return '';}}
async function saveBlob(target,url,name,route){
 const blob=blobForRoute(url,route),filename=downloadName(name);
 if(!blob||!filename)throw Error('Anexo temporário sem nome ou origem válida.');
 const expression=`(() => {if(location.origin+location.pathname!==${JSON.stringify(route)})return false;
 const a=document.createElement('a');a.href=${JSON.stringify(blob)};a.download=${JSON.stringify(filename)};document.body.appendChild(a);a.click();a.remove();return true;})()`;
 const result=await chrome.debugger.sendCommand(target,'Runtime.evaluate',{expression,returnByValue:true,userGesture:true});
 if(result?.result?.value!==true)throw Error('Não foi possível salvar o arquivo temporário.');
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function checkWatch(w,route){
 const items=await chrome.downloads.search({startedAfter:new Date(w.started-100).toISOString(),orderBy:['-startTime'],limit:30});
 let found=items.find(item=>watchedMatch(item,w));
 if(!found){
  const matching=items.filter(item=>{try{const u=new URL(item.referrer);const ext=w.name.match(/\.[^.]+$/)?.[0]?.toLowerCase();return Date.parse(item.startTime)>=w.started-50&&u.origin+u.pathname===route&&(!ext||basename(item.filename).endsWith(ext))&&[item.url,item.finalUrl,item.referrer].some(sourceOk);}catch{return false;}});
  if(matching.length===1)found=matching[0];
 }
 if(!found||['removed','deleted'].includes(trackedDownloads.get(found.id)?.data?.state))return {found:false};
 if(found.mime==='text/html'&&w.name&&!/\.html?$/i.test(w.name))return {found:false};
 trackDownload(found,w.name);return {found:true,state:found.state};
}
function watchResult(c){
 if(!c.found)return null;
 if(c.state==='interrupted')throw Error('Download interrompido no Chrome. Verifique Ctrl+J.');
 return {message:c.state==='complete'?'Download concluído no Chrome.':'Download iniciado no Chrome.'};
}
function viewerResource(value,w,route){
 const blob=blobForRoute(value,route);if(blob&&w.name)return {blob};
 const url=safeHttp(value);if(!url||!sourceOk(url))return null;
 const u=new URL(url);let leaf='';
 try{leaf=decodeURIComponent(u.pathname.split('/').pop());}catch{}
 const sameName=w.name&&basename(leaf)===basename(w.name);
 if(sameName||/\/(?:backend-api\/(?:estuary\/content|files\/[^/]+\/download)|api\/library\/files\/[^/]+\/download)(?:\/|$)/i.test(u.pathname))return {url};
 return null;
}
async function backgroundDownload(tabId,m,w){
 const route=m.route;
 return withDownloadTab(tabId,route,w,async target=>{
  let opened=null,clickAt=0;
  // Some file viewers (notably plain text) open the actual content rather
  // than a download. Capture only the window-open event caused by our own
  // identified attachment click, not general tab navigation or network data.
  const onWindow=(source,method,params)=>{
   if(source.tabId!==tabId||method!=='Page.windowOpen'||!clickAt||Date.now()-clickAt>2000||params?.userGesture===false)return;
   const resource=viewerResource(params?.url,w,route);if(resource)opened=resource;
  };
  chrome.debugger.onEvent?.addListener(onWindow);
  try{
   try{await chrome.debugger.sendCommand(target,'Page.enable');}catch{}
   const firstBlob=blobForRoute(m.blob,route);
   if(firstBlob){w.url=firstBlob;await saveBlob(target,firstBlob,w.name,route);}
   else {clickAt=Date.now();await clickTagged(target,m.token,route,w);}
   let previewClicked=!!firstBlob,resourceUsed=false;const started=Date.now();
   while(Date.now()-started<25000){
    requireGrant(m,tabId);
    const confirmed=watchResult(await checkWatch(w,route));if(confirmed)return confirmed;
    if(opened&&!resourceUsed&&Date.now()-clickAt>=650){
     resourceUsed=true;previewClicked=true;
     if(opened.url)return await directDownload(opened.url,w.name);
     if(opened.blob){w.url=opened.blob;await saveBlob(target,opened.blob,w.name,route);}
    }
    if(!previewClicked&&Date.now()-started>=400){
     // This timer belongs to the worker, not the potentially throttled page.
     let choice;try{choice=await Promise.race([chrome.tabs.sendMessage(tabId,{type:'ff-find-download-control',route,requestId:m.requestId}),pause(900).then(()=>null)]);}catch{}
     if(choice?.ok){
      const already=watchResult(await checkWatch(w,route));if(already)return already;
      const url=safeHttp(choice.url),blob=blobForRoute(choice.blob,route);
      previewClicked=true;
      if(url){if(linkGrants.get(m.requestId)?.auto&&!sourceOk(url))throw Error('Endereço de arquivo inválido.');return await directDownload(url,w.name||choice.name);}
      if(blob){w.url=blob;await saveBlob(target,blob,w.name||choice.name,route);}
      else {clickAt=Date.now();await clickTagged(target,choice.token,route,w);}
     }
    }
    await pause(280);
   }
   throw Error(previewClicked?'O controle de download foi acionado, mas o Chrome não registrou o arquivo.':'O anexo não retornou um download nem um botão Baixar identificado.');
  }finally{chrome.debugger.onEvent?.removeListener(onWindow);}
 });
}
async function saveOriginalImage(tabId,m){
 const grant=requireGrant(m,tabId);
 if(!grant.imageId||grant.imageId!==m.imageId||grant.used||active?.route!==m.route)throw Error('Download de imagem não autorizado.');
 const url=blobForRoute(m.blob,m.route),name=downloadName(m.name);
 if(!url||!name||!/^Imagem-[A-Za-z0-9-]+\.(?:png|jpg|webp|gif|avif|bmp)$/i.test(name))throw Error('Arquivo de imagem inválido.');
 grant.used=true;
 return withDownloadTab(tabId,m.route,null,async target=>{
  const started=Date.now();
  await saveBlob(target,url,name,m.route);
  while(Date.now()-started<25000){
   requireGrant(m,tabId);
   const items=await chrome.downloads.search({startedAfter:new Date(started-100).toISOString(),orderBy:['-startTime'],limit:30});
   const item=items.find(x=>Date.parse(x.startTime)>=started-100&&(x.url===url||x.finalUrl===url));
   if(item){
    if(item.mime&&!imageMime.test(item.mime)&&item.mime!=='application/octet-stream')throw Error('O arquivo recebido não é uma imagem.');
    trackDownload(item,name);
    if(item.state==='interrupted')throw Error('Download interrompido pelo Chrome.');
    return {message:item.state==='complete'?'Download concluído no Chrome.':'Download iniciado no Chrome.'};
   }
   await pause(250);
  }
  throw Error('O Chrome não confirmou o download. Confira Ctrl+J.');
 });
}
function requireGrant(m,tabId){
 const g=linkGrants.get(m.requestId);
 if(!g||g.tabId!==tabId||g.until<Date.now()||g.route!==m.route)throw Error('Clique não autorizado pela janela flutuante.');
 return g;
}
// Only the OpenAI asset CDN is granted cross-origin fetching, and only
// for previews requested by the linked top-frame content script. No cookies,
// general network interception, arbitrary proxy or filesystem writes.
const imageMime=/^image\/(?:png|jpeg|jpg|webp|gif|avif|bmp|x-ms-bmp)(?:;|$)/i;
const imageInputLimit=15*1024*1024;
let imageFetches=0;
async function assetRaster(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||!u.hostname.endsWith('.oaiusercontent.com'))throw Error('Origem de imagem não autorizada.');
 if(imageFetches>=2)throw Error('Aguarde as outras imagens.');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);imageFetches++;
 try{
  const response=await fetch(u.href,{credentials:'omit',redirect:'error',signal:controller.signal});
  const mime=(response.headers.get('content-type')||'').split(';')[0];
  if(!response.ok||!imageMime.test(mime)||Number(response.headers.get('content-length'))>imageInputLimit)throw Error('Imagem indisponível.');
  const reader=response.body?.getReader();if(!reader)throw Error('Imagem indisponível.');
  let bytes=0;const pieces=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>imageInputLimit){await reader.cancel();throw Error('Imagem muito grande.');}pieces.push(value);}}
  finally{reader.releaseLock();}
  const all=new Uint8Array(bytes);let offset=0;for(const piece of pieces){all.set(piece,offset);offset+=piece.byteLength;}
  let str='';for(let i=0;i<all.length;i+=24576)str+=String.fromCharCode(...all.subarray(i,i+24576));
  return {mime,data:btoa(str)};
 }finally{clearTimeout(timer);imageFetches--;}
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(m?.type==='ff-background-send'){
  const tabId=sender.tab?.id;
  if(sender.id!==chrome.runtime.id||sender.frameId!==0||!active||tabId!==active.page.sender.tab.id||!chatUrl.test(sender.url||'')||new URL(sender.url).origin+new URL(sender.url).pathname!==m.route||typeof m.text!=='string'||!m.text.trim()||m.text.length>50000){reply({ok:false,error:'Aba de envio não autorizada.'});return;}
  let insertionAttempted=false;
  (async()=>{const deadline=Date.now()+38000;while(debuggingTabs.has(tabId)&&Date.now()<deadline)await new Promise(r=>setTimeout(r,250));return withDownloadTab(tabId,m.route,null,async target=>{
   const expression=`(()=>{const e=['#prompt-textarea','[contenteditable="true"][data-composer-markdown]','[data-composer-body] [contenteditable="true"]','form [contenteditable="true"][role="textbox"]','form textarea'].map(s=>document.querySelector(s)).find(e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');if(!e||String(e.value??e.innerText??e.textContent??'').trim())return false;e.focus({preventScroll:true});return document.activeElement===e||e.contains(document.activeElement);})()`;
   const r=await chrome.debugger.sendCommand(target,'Runtime.evaluate',{expression,returnByValue:true,userGesture:true});
   if(r.result?.value!==true)throw Error('Não foi possível focar o editor em segundo plano.');
   insertionAttempted=true;await chrome.debugger.sendCommand(target,'Input.insertText',{text:m.text});
   let result;
   for(let attempt=0;attempt<12;attempt++){
    await new Promise(r=>setTimeout(r,250));
    result=await chrome.tabs.sendMessage(tabId,{type:'ff-background-submit',route:m.route,text:m.text});
    if(result?.ok||!result?.retryable)break;
   }
   if(!result?.ok)throw Error(result?.error||'Envio não confirmado.');
  });})().then(()=>reply({ok:true}),e=>reply({ok:false,error:e.message,safeToRetry:!insertionAttempted}));return true;
 }
 if(m?.type==='ff-image-cdn'){
  if(sender.id!==chrome.runtime.id||sender.frameId!==0||!active||sender.tab?.id!==active.page.sender.tab.id||!chatUrl.test(sender.url||'')||active.route!==m.route){reply({ok:false,error:'Aba não conectada.'});return;}
  assetRaster(m.url).then(result=>reply({ok:true,...result}),()=>reply({ok:false,error:'Não foi possível obter a imagem.'}));return true;
 }
 if(m?.type==='ff-auto-grant'){
  const tabId=sender.tab?.id;
  if(sender.id!==chrome.runtime.id||sender.frameId!==0||!tabId||!chatUrl.test(sender.url||'')||new URL(sender.url).origin+new URL(sender.url).pathname!==m.route||!/^auto-[a-f0-9-]{36}$/.test(m.requestId||'')){reply({ok:false});return;}
  for(const [id,g] of linkGrants)if(g.until<Date.now())linkGrants.delete(id);
  const key=m.key;
  if(typeof key!=='string'||key.length>2048||!key.startsWith('ff-auto:'+m.route+':')){reply({ok:false});return;}
  if(debuggingTabs.has(tabId)||[...linkGrants.values()].some(g=>g.auto&&g.key===key)){reply({ok:false});return;}
  const reservation={tabId,route:m.route,until:Date.now()+90000,auto:true,key};
  linkGrants.set(m.requestId,reservation);
  chrome.storage.local.get(key).then(prior=>{if(linkGrants.get(m.requestId)!==reservation){reply({ok:false});return;}if(prior[key]){linkGrants.delete(m.requestId);reply({ok:false,done:true});return;}reply({ok:true});},()=>{linkGrants.delete(m.requestId);reply({ok:false});});return true;
 }
 if(m?.type==='ff-auto-release'){const g=linkGrants.get(m.requestId);if(g?.auto&&g.tabId===sender.tab?.id)linkGrants.delete(m.requestId);return;}
 const actions=['ff-download-link','ff-open-link','ff-watch-download','ff-check-download','ff-finish-download','ff-trusted-click','ff-run-download','ff-save-image'];
 if(!m||!actions.includes(m.type))return;
 if(sender.id!==chrome.runtime.id||sender.frameId!==0||(!linkGrants.get(m.requestId)?.auto&&(!active||sender.tab?.id!==active.page.sender.tab.id))||!chatUrl.test(sender.url||'')){reply({ok:false,error:'Aba do chat não conectada.'});return;}
 const tabId=sender.tab.id;
 const task=async()=>{
  const grant=requireGrant(m,tabId);
  if(m.type==='ff-save-image')return await saveOriginalImage(tabId,m);
  if(grant.auto&&m.type==='ff-open-link')throw Error('Abertura automática não permitida.');
  if(grant.imageId)throw Error('Este clique autoriza apenas a imagem selecionada.');
  if(m.type==='ff-download-link'||m.type==='ff-open-link'){
   const url=safeHttp(m.url);if(!url||(grant.auto&&!sourceOk(url)))throw Error('Endereço de arquivo inválido.');
   if(m.type==='ff-open-link'){await chrome.tabs.create({url,active:true});return {};}
   return await directDownload(url,typeof m.name==='string'?m.name.slice(0,240):'');
  }
  if(m.type==='ff-watch-download'){
   for(const [id,w] of watches)if(Date.now()-w.started>45000)watches.delete(id);
   const watchId=crypto.randomUUID();watches.set(watchId,{tabId,requestId:m.requestId,started:Date.now(),clicks:0,url:safeHttp(m.url),name:typeof m.name==='string'?m.name.slice(0,240):''});return {watchId};
  }
  const w=watches.get(m.watchId);if(!w||w.tabId!==tabId||w.requestId!==m.requestId)throw Error('Monitor de download expirou.');
  if(m.type==='ff-run-download')return await backgroundDownload(tabId,m,w);
  if(m.type==='ff-trusted-click')return await trustedClick(tabId,m.token,m.route,w);
  if(m.type==='ff-finish-download'){watches.delete(m.watchId);return {};}
  return await checkWatch(w,m.route);
 };
 task().then(result=>reply({ok:true,...result}),e=>reply({ok:false,error:e.message||'Falha no Chrome.'}));return true;
});

// Reload only when all chat tabs report idle, then reconnect their content scripts.
const updateTabsQuery={url:['https://chatgpt.com/*','https://chat.openai.com/*']};
let updateChecking=false;
async function checkUpdate(){
 if(updateChecking)return;updateChecking=true;
 try{
  const r=await fetch(chrome.runtime.getURL('manifest.json')+'?t='+Date.now(),{cache:'no-store'});
  const m=await r.json();if(m.version===chrome.runtime.getManifest().version)return;
  const tabs=await chrome.tabs.query(updateTabsQuery);
  for(const t of tabs){try{const state=await chrome.tabs.sendMessage(t.id,{type:'ff-update-idle'});if(!state?.idle)return;}catch{return;}}
  await chrome.storage.local.set({ffUpdateTabs:tabs.map(t=>({id:t.id,url:t.url})),ffUpdateTarget:m.version});
  chrome.runtime.reload();
 }catch(e){console.warn('FloatingChat update',e);}finally{updateChecking=false;}
}
async function reconnectUpdatedTabs(){
 await FFLocale.ready;
 const s=await chrome.storage.local.get(['ffUpdateTabs','ffUpdateTarget']);
 if(s.ffUpdateTarget!==chrome.runtime.getManifest().version)return;
 const remaining=[];
 for(const t of s.ffUpdateTabs||[]){try{const current=await chrome.tabs.get(t.id);if(current.url===t.url)await chrome.tabs.reload(t.id);}catch(e){console.warn(e);}}
 await chrome.storage.local.remove(['ffUpdateTabs','ffUpdateTarget']);
 chrome.notifications.create('ff-update',{type:'basic',iconUrl:'icon128.png',title:tr('FloatingChat atualizado'),message:tr('Versão ')+chrome.runtime.getManifest().version+tr(' instalada.')}).catch(()=>{});
}
chrome.alarms.create('ff-update-check',{periodInMinutes:0.5});
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='ff-update-check'){reconnectUpdatedTabs().then(checkUpdate);}});
chrome.runtime.onInstalled.addListener(()=>{reconnectUpdatedTabs();});
reconnectUpdatedTabs();

// Poll all ChatGPT tabs independently of the floating window.
async function pollAutoTabs(){try{const tabs=await chrome.tabs.query(updateTabsQuery);for(const t of tabs)chrome.tabs.sendMessage(t.id,{type:'ff-auto-scan'}).catch(()=>{});}catch{}}
chrome.alarms.create('ff-auto-scan',{periodInMinutes:0.5});
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='ff-auto-scan')pollAutoTabs();});
