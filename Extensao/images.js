// Read and transmit only actual raster images shown in the public conversation.
// Image bytes are sent separately from the rapidly changing text snapshots.
(() => {
'use strict';
const MAX_EDGE=1280,MAX_BYTES=850*1024,MAX_INPUT=15*1024*1024,MAX_IMAGES=24;
const imageType=/^image\/(?:png|jpeg|jpg|webp|gif|avif|bmp|x-ms-bmp)(?:;|$)/i;
const entries=new Map(),bySource=new Map();let next=0,route='',port=null,live=new Set(),available=new Set(),inFlight=0;
function urlOf(e){
 const raw=e.currentSrc||e.getAttribute('src')||'';
 try{
  const u=new URL(raw,location.href);if(!raw)return '';
  if(u.protocol==='blob:'&&u.origin===location.origin)return u.href;
  if(u.protocol==='data:'&&/^data:image\/(?:png|jpeg|jpg|webp|gif|avif|bmp);base64,/i.test(raw)&&raw.length<MAX_INPUT*1.4)return raw;
  if(u.protocol!=='https:'||u.username||u.password)return '';
  return u.href;
 }catch{return '';}
}
function dimensions(e){
 const r=e.getBoundingClientRect?.()||{},w=Number(e.naturalWidth)||Number(e.getAttribute('width'))||r.width||0,h=Number(e.naturalHeight)||Number(e.getAttribute('height'))||r.height||0;
 return {w:Math.max(0,Math.min(32768,Math.round(w))),h:Math.max(0,Math.min(32768,Math.round(h)))};
}
function visible(e){
 if(!e?.isConnected||e.hidden||e.closest('[hidden],[inert],[data-message-type="analysis"],[data-channel="analysis"],[data-message-type="reasoning"],[data-channel="reasoning"],[data-message-type="internal"],[data-message-channel="analysis"],[data-testid*="analysis-content" i],[data-testid*="reasoning-details" i],[data-testid*="thought-content" i],[data-testid*="tool-output" i],[data-testid*="tool-result" i]'))return false;
 const hidden=e.closest('[aria-hidden="true"]');
 if(hidden){
  // An image can be decorative to assistive technology yet have visible
  // pixels in a public generation card. Only allow that exact image, not
  // hidden ancestors or unrelated decorative/private content.
  const box=e.getBoundingClientRect?.();
  const known=/^(?:imagem (?:criada|gerada)|generated image|image generated)/i.test(e.getAttribute('alt')||'')||e.closest('[data-testid*="generated-image" i],[data-testid*="image-gen" i],[data-testid*="imagegen" i]');
  if(hidden!==e||e.parentElement?.closest('[aria-hidden="true"]')||!known||!box||box.width<48||box.height<48)return false;
 }
 if(e.getClientRects().length===0)return false;for(let n=e,i=0;n&&i<24;n=n.parentElement,i++){const css=getComputedStyle(n);if(css.display==='none'||css.visibility==='hidden'||css.visibility==='collapse'||css.opacity==='0')return false;}return true;
}
function candidate(e){
 if(!visible(e)||!urlOf(e)||e.closest('[role="toolbar"],[data-testid*="avatar" i],[data-testid*="feedback" i]'))return false;
 const {w,h}=dimensions(e),actual=e.getBoundingClientRect?.()||{};
 // Ignore avatars, favicon-like elements and tiny loading placeholders.
 const known=!!e.closest('[data-testid*="generated-image" i],[data-testid*="image-gen" i],[data-testid*="imagegen" i],[data-d-component="async-image"]')||/^(?:imagem (?:criada|gerada)|generated image|image generated)/i.test(e.getAttribute('alt')||'');
 if(actual.width>0&&actual.height>0&&Math.min(actual.width,actual.height)<48&&!known)return false;
 return (w>=96&&h>=96)||known&&(!e.complete||w>=48&&h>=48);
}
function startRoute(nextRoute){
 if(route===nextRoute)return;route=nextRoute;entries.clear();bySource.clear();live=new Set();available=new Set();
}
function register(e){
 if(!candidate(e))return null;
 const source=urlOf(e),d=dimensions(e);
 let record=bySource.get(source);
 if(!record){
  record={id:'im-'+(++next),source,route,element:e,data:null,error:false,attempts:0,retryAt:0,working:false,sent:null};
  bySource.set(source,record);entries.set(record.id,record);
 }else record.element=e;
 return {t:'img',i:record.id,v:(e.getAttribute('alt')||'Imagem').trim().slice(0,180)||'Imagem',w:d.w,h:d.h};
}
function idsOf(turns){
 const ids=[];function visit(n){if(!n)return;if(n.t==='img'&&n.i&&!ids.includes(n.i))ids.push(n.i);for(const c of n.c||[])visit(c);}
 for(const t of turns)visit(t.root);return ids;
}
async function boundedBlob(response){
 if(!response.ok)throw Error('Imagem indisponível.');
 const type=response.headers.get('content-type')||'';
 if(type&&!imageType.test(type)&&!/^application\/octet-stream/i.test(type))throw Error('Não é uma imagem.');
 const advertised=Number(response.headers.get('content-length'));if(advertised>MAX_INPUT)throw Error('Imagem muito grande.');
 if(!response.body?.getReader){
  const blob=await response.blob();if(blob.size>MAX_INPUT)throw Error('Imagem muito grande.');return blob;
 }
 const reader=response.body.getReader(),parts=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_INPUT){await reader.cancel();throw Error('Imagem muito grande.');}parts.push(value);}}
 finally{reader.releaseLock();}
 return new Blob(parts,{type:imageType.test(type)?type:'application/octet-stream'});
}
function toBase64(bytes){let result='';for(let i=0;i<bytes.length;i+=24576)result+=String.fromCharCode(...bytes.subarray(i,i+24576));return btoa(result);}
function canvasBlob(canvas,type,quality){return new Promise((resolve,reject)=>{try{canvas.toBlob(b=>b?resolve(b):reject(Error('Falha ao preparar imagem.')),type,quality);}catch(e){reject(e);}});}
async function encode(drawable,w,h){
 if(!w||!h||w*h>64000000)throw Error('Dimensões de imagem inválidas.');
 let scale=Math.min(1,MAX_EDGE/Math.max(w,h));let width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)throw Error('Canvas indisponível.');
 ctx.drawImage(drawable,0,0,width,height);
 // Preserve transparent PNG previews when small; JPEG keeps photographic
 // previews and the native messaging payload bounded.
 let blob=await canvasBlob(canvas,'image/png');
 if(blob.size>MAX_BYTES)for(const quality of [.9,.78,.62,.45]){blob=await canvasBlob(canvas,'image/jpeg',quality);if(blob.size<=MAX_BYTES)break;}
 if(!blob.size||blob.size>MAX_BYTES)throw Error('Prévia muito grande.');
 return {data:toBase64(new Uint8Array(await blob.arrayBuffer())),mime:blob.type,width,height};
}
async function fetchFromPage(source){
 const u=new URL(source,location.href);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{return await boundedBlob(await fetch(source,{credentials:u.origin===location.origin?'same-origin':'omit',signal:controller.signal,cache:'default'}));}
 finally{clearTimeout(timer);}
}
async function fetchFromCdn(source){
 const u=new URL(source,location.href);if(u.protocol!=='https:'||!u.hostname.endsWith('.oaiusercontent.com'))throw Error('Origem não autorizada.');
 const r=await chrome.runtime.sendMessage({type:'ff-image-cdn',url:source,route});
 if(!r?.ok||typeof r.data!=='string'||r.data.length>Math.ceil(MAX_INPUT*4/3)+8||!imageType.test(r.mime))throw Error('Imagem indisponível.');
 const bytes=Uint8Array.from(atob(r.data),c=>c.charCodeAt(0));return new Blob([bytes],{type:r.mime});
}
async function capture(record){
 const e=record.element;
 // Use the browser's decoded pixels whenever allowed. This also handles
 // native WebP/AVIF and avoids additional authenticated requests.
 if(e?.complete&&e.naturalWidth&&e.naturalHeight&&urlOf(e)===record.source){
  try{return await encode(e,e.naturalWidth,e.naturalHeight);}catch{}
 }
 let blob;try{blob=await fetchFromPage(record.source);}catch{blob=await fetchFromCdn(record.source);}
 const bitmap=await createImageBitmap(blob);
 try{return await encode(bitmap,bitmap.width,bitmap.height);}finally{bitmap.close?.();}
}
function send(record){
 if(!port||!live.has(record.id)||record.route!==route||record.sent===port)return;
 const payload=record.data?{type:'imagePreview',route,id:record.id,ok:true,...record.data}:record.error?{type:'imagePreview',route,id:record.id,ok:false}:null;
 if(!payload)return;
 try{port.postMessage(payload);record.sent=port;}catch{}
}
function pump(){
 if(!port)return;
 // Latest conversation images are prioritized when there is a long history.
 for(const id of [...live].reverse()){
  const record=entries.get(id);if(!record)continue;
  send(record);
  if(inFlight>=2||record.working||record.data||record.error||Date.now()<record.retryAt)continue;
  record.working=true;inFlight++;record.attempts++;
  capture(record).then(data=>{if(entries.get(id)===record&&record.route===route&&live.has(id)){record.data=data;send(record);}},()=>{
   if(entries.get(id)!==record)return;
   if(record.attempts>=3){record.error=true;send(record);}else record.retryAt=Date.now()+1200*record.attempts;
  }).finally(()=>{record.working=false;inFlight--;pump();});
 }
}
function sync(nextRoute,turns,nextPort){
 startRoute(nextRoute);port=nextPort;
 const all=new Set(idsOf(turns));available=all;const previous=live;
 live=new Set([...all].slice(-MAX_IMAGES));
 // Preserve descriptor identities for older retained history, but release
 // their pixel buffers. Only the newest 24 previews are decoded in memory.
 for(const [id,r] of entries){
  if(!all.has(id)&&!r.working){entries.delete(id);if(bySource.get(r.source)===r)bySource.delete(r.source);}
  else if(previous.has(id)&&!live.has(id)){r.data=null;r.sent=null;r.error=false;r.attempts=0;r.retryAt=0;}
 }
 pump();
}
function loaded(e){
 const r=bySource.get(urlOf(e));
 if(!r||!e.naturalWidth||!e.naturalHeight||r.data||r.working)return;
 // A lazy image may become available after the earlier request failed.
 r.error=false;r.attempts=0;r.retryAt=0;r.sent=null;r.element=e;pump();
}
// Save the actual raster bytes, not the resized/converted WPF preview.
// This is a separate, explicitly user-initiated request; normal preview
// synchronization never writes a file.
async function rasterFormat(blob){
 const b=new Uint8Array(await blob.slice(0,32).arrayBuffer());
 const str=(start,n)=>String.fromCharCode(...b.subarray(start,start+n));
 if(b.length>=8&&b[0]===137&&str(1,3)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10)return ['png','image/png'];
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return ['jpg','image/jpeg'];
 if(str(0,4)==='RIFF'&&str(8,4)==='WEBP')return ['webp','image/webp'];
 if(['GIF87a','GIF89a'].includes(str(0,6)))return ['gif','image/gif'];
 if(str(4,4)==='ftyp'&&['avif','avis'].includes(str(8,4)))return ['avif','image/avif'];
 if(str(0,2)==='BM'&&b.length>=14)return ['bmp','image/bmp'];
 throw Error('O endereço não retornou um arquivo de imagem reconhecido.');
}
async function download(id,expectedRoute,requestId){
 const record=entries.get(id);
 if(!record||!available.has(id)||record.route!==expectedRoute||route!==expectedRoute||!port)throw Error('Imagem não está mais disponível nesta conversa.');
 if(typeof requestId!=='string'||!requestId)throw Error('Solicitação inválida.');
 let blob;
 // The source was registered from a public rendered image in this conversation.
 // Same-origin authentication stays in the tab; CDN fallback is restricted as
 // for previews. No resizing, re-encoding or silent preview substitution.
 try{blob=await fetchFromPage(record.source);}catch{blob=await fetchFromCdn(record.source);}
 if(!blob.size||blob.size>MAX_INPUT)throw Error('Imagem vazia ou superior a 15 MB.');
 const [ext,mime]=await rasterFormat(blob);
 if(route!==expectedRoute||location.origin+location.pathname!==expectedRoute||entries.get(id)!==record||!available.has(id)||!port)throw Error('A conversa mudou. Tente novamente.');
 const name='Imagem-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+id+'.'+ext;
 const url=URL.createObjectURL(new Blob([blob],{type:mime}));
 try{
  const result=await chrome.runtime.sendMessage({type:'ff-save-image',route:expectedRoute,requestId,imageId:id,blob:url,name});
  if(!result?.ok)throw Error(result?.error||'Não foi possível baixar a imagem.');
  return result.message;
 }finally{
  // Chrome has registered the download by the time the worker acknowledges it.
  // Retain the blob briefly so asynchronous writing can complete.
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
}
function detach(oldPort){if(port===oldPort)port=null;}
window.FFImages={startRoute,register,sync,detach,candidate,loaded,download};
})();
