// Read-only conversation projection: plain structured data, no executable HTML.
(() => {
'use strict';
const roleSelector='[data-message-author-role="user"],[data-message-author-role="assistant"],[data-author-role="user"],[data-author-role="assistant"],[data-message-content="user"],[data-message-content="assistant"],[data-testid="user-message"],[data-testid="user-message-content"],[data-message-type="user"],[data-message-content="prompt"]';
const commentarySelector='[data-message-type="commentary"],[data-channel="commentary"],[data-message-channel="commentary"],[data-testid*="commentary" i]';
const privateSelector='[data-message-type="analysis"],[data-channel="analysis"],[data-message-channel="analysis"],[data-message-type="reasoning"],[data-channel="reasoning"],[data-message-type="internal"],[data-testid*="reasoning-details" i],[data-testid*="thought-content" i],[data-testid*="analysis-content" i],[data-testid*="tool-output" i],[data-testid*="tool-result" i]';
const wrappersSelector='[data-virtualized-turn],[data-testid^="conversation-turn"],[data-talvt-turn-state]';
const generatedImageSelector='[data-testid*="generated-image" i],[data-testid*="image-gen" i],[data-testid*="imagegen" i],[data-testid*="image-output" i],[data-d-component="async-image"]';
const answerSelector='[data-message-content="assistant"],[data-message-content="response"],[data-testid*="assistant-message" i],[data-testid*="assistant-response" i],[data-message-type="assistant"],[data-message-type="final"],[data-channel="final"]';
const marker=/^\s*(?:(?:o\s+)?(?:utilizador|usuário|usuario|você|voce|user|you)\s+(?:disse|said|perguntou)|(?:o\s+)?(?:chatgpt|assistant|assistente)\s+(?:disse|said|respondeu|responded))\s*[:：]/i;
const roleOf=n=>/chatgpt|assistant|assistente/i.test(n)?'assistant':'user';
const trim=s=>String(s||'').replace(/\s+/g,' ').trim();
const q=(r,s)=>Array.from(r.querySelectorAll(s));
const candidatesSelector='a[href],[role="link"],button,[role="button"],a[download]';
const linkLabel=e=>[e.getAttribute('aria-label'),e.textContent,e.getAttribute('title'),e.getAttribute('download'),e.getAttribute('data-filename'),e.getAttribute('data-file-name')].map(trim).find(Boolean)||'';
const fileExt=/\.(?:zip|rar|7z|pdf|docx?|xlsx?|pptx?|apk|exe|msi|txt|csv|json|md|png|jpe?g|webp|gif|svg|mp[34]|wav|tar|gz|bat|ps1|py|java|js|cs|xml|log|rtf|odt|ods|odp|sql|yaml|yml|toml|ini|tsv|epub|mobi|webm|mov|avi|mkv|ogg|flac|aac|bmp|tiff?|ico|heic|avif|psd|fig|ttf|otf|woff2?|bin|dat|iso|db|sqlite3?|ts|tsx|jsx|cpp|h|kt|gradle|ipynb|sh|bz2|xz|zst)(?=$|[?#\s)])/i;
const fileNameRe=/([^\\/:*?"<>|\r\n]+?\.(?:zip|rar|7z|pdf|docx?|xlsx?|pptx?|apk|exe|msi|txt|csv|json|md|png|jpe?g|webp|gif|svg|mp[34]|wav|tar|gz|bat|ps1|py|java|js|cs|xml|log|rtf|odt|ods|odp|sql|yaml|yml|toml|ini|tsv|epub|mobi|webm|mov|avi|mkv|ogg|flac|aac|bmp|tiff?|ico|heic|avif|psd|fig|ttf|otf|woff2?|bin|dat|iso|db|sqlite3?|ts|tsx|jsx|cpp|h|kt|gradle|ipynb|sh|bz2|xz|zst))(?=$|[?#\s)]|Documento|Document|Abrir|Open)/i;
const downloadWords=/^(?:[⬇↓⇩⇓📥]\s*|\uFE0F\s*)*(?:baixar|descarregar|download|baix[e]|salvar(?: arquivo)?|guardar(?: ficheiro)?|transferir|transferência|descarregar ficheiro)(?:\b|$)/i;
const openFile=/^(?:open|abrir|visualizar|ver)\s+(?:file|arquivo|ficheiro|documento)\b/i;
const progressText=/^(?:o chatgpt est[aá] a responder|chatgpt is responding|a pensar|thinking|pensando|a responder|respondendo|escrevendo|working|processando|analisando|raciocinando)(?:\s*[.…:]+)?$/i;
const widgetSelector='[role="progressbar"],[data-testid*="thinking" i],[data-testid*="reasoning" i],[data-testid*="progress" i],[data-testid*="status" i],[data-testid*="activity" i],[data-testid*="tool-progress" i],[data-testid*="tool-status" i]';
// UI chrome, not a turn. Some layouts put the footer in an ordinary div.
const footerSelector='footer,[role="contentinfo"],[data-testid*="disclaimer" i],[data-testid*="composer-footer" i],[data-testid*="chat-footer" i],nav,header,aside,[role="toolbar"],[role="dialog"],[role="menu"],form,[data-composer-layout],[data-composer-body]';
const disclaimer=/^(?:(?:o )?chatgpt pode cometer erros(?:[.!…]\s*)?(?:verifique(?: as)? informa[cç][oõ]es importantes[.!…]?)?(?:\s*consulte[^.]*[.]?)?|chatgpt can make mistakes(?:[.!…]\s*)?(?:check important info(?:rmation)?[.!…]?)?)$/i;
const progressSelector='[role="status"],'+widgetSelector;
function fileName(e){
 const vals=[e.getAttribute('download'),e.getAttribute('data-filename'),e.getAttribute('data-file-name'),e.getAttribute('title'),linkLabel(e),e.textContent];
 const attachment=e.hasAttribute('download')||e.hasAttribute('data-download-url')||e.hasAttribute('data-library-file-id')||/^sandbox:/i.test(e.getAttribute('href')||'')||/^(?:open|abrir|baixar|download|descarregar|transferir)\s/i.test(linkLabel(e))||/download|attachment|file-card/i.test(e.getAttribute('data-testid')||'');
 if(attachment)for(const candidate of vals){
  const v=trim(candidate).replace(/^(?:(?:open|abrir|baixar|download|descarregar|transferir|visualizar|ver)\s+)+/i,'');
  if(/^[^\\/:*?"<>|]+\.[a-z0-9][a-z0-9_+-]{0,15}$/i.test(v))return v.slice(0,240);
 }
 if(openFile.test(linkLabel(e))||downloadWords.test(linkLabel(e))||/download/i.test(e.getAttribute('data-testid')||'')){
  for(const parent of [e.parentElement,e.parentElement?.parentElement]){
   if(!parent||parent.matches(roleSelector)||parent.textContent.length>500)continue;
   const names=new Set();
   for(const node of q(parent,'*')){
    if(node===e||e.contains(node)||node.contains(e)||node.childElementCount)continue;
    const v=trim(node.textContent);
    if(v.length<=240&&/^[^\\/:*?"<>|]+[.][a-z0-9_+-]{1,15}$/i.test(v)&&fileExt.test(v))names.add(v);
   }
   if(names.size===1)return [...names][0];
  }
  const parentTexts=[e.parentElement?.textContent,e.parentElement?.parentElement?.textContent];
  for(const raw of parentTexts){
   const m=/^([^\\/:*?"<>|\r\n]+?\.[a-z0-9][a-z0-9_+-]{0,15})(?=\s*(?:Documento|Document|Arquivo|File|Ficheiro|Abrir|Open))/i.exec(trim(raw));if(m)return trim(m[1]).slice(0,240);
  }
  // A standalone Baixar button can sit beside the file name, not contain it.
  // Only use a small ancestor with exactly one distinct file name.
  for(const raw of parentTexts){
   const v=trim(raw);
   if(v.length>360)continue;
   const names=[...v.matchAll(new RegExp(fileNameRe.source,'gi'))].map(m=>trim(m[1]).replace(/^(?:(?:baixar|download|abrir)\s+)+/i,''));
   if(names.length===1)return names[0].slice(0,240);
  }
 }
 for(let v of vals){v=trim(v).replace(/^(?:(?:open|abrir|baixar|download|descarregar|transferir|visualizar|ver)\s+)+/i,'').replace(/^[⬇↓⇩⇓📥\s]+/u,'');const m=fileNameRe.exec(v);if(m)return trim(m[1]).slice(0,240);}
 const href=e.getAttribute('href')||e.getAttribute('data-download-url')||'';if(!href)return '';try{const name=decodeURIComponent(new URL(href,location.href).pathname.split('/').pop());return fileExt.test(name)||attachment&&/\.[a-z0-9][a-z0-9_+-]{0,15}$/i.test(name)?name.slice(0,240):'';}catch{return '';}
}
function actualUrl(e){const h=e.getAttribute('href');if(!h||h.startsWith('#'))return '';try{const u=new URL(h,location.href);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function httpUrl(value){try{const u=new URL(value,location.href);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function libraryFileUrl(e){
 // Only a Library identifier actually associated with the clicked file is valid.
 // Never construct this URL from a filename, sandbox path or backing file_ ID.
 const raw=actualUrl(e);
 let id='';
 if(raw){const u=new URL(raw);if(u.origin==='https://chatgpt.com'&&/^\/library\/?$/.test(u.pathname))id=u.searchParams.get('file_id')||'';}
 if(!id&&(e.matches('a[href],[role="link"],a[download]')||/^(?:open|abrir|visualizar|ver)\s/i.test(linkLabel(e))||downloadWords.test(linkLabel(e))||/download/i.test(e.getAttribute('data-testid')||''))){const card=e.closest('[data-library-file-id]');id=card?.getAttribute('data-library-file-id')||'';}
 return /^libfile[-_][A-Za-z0-9_-]{8,240}$/.test(id)?'https://chatgpt.com/api/library/files/'+encodeURIComponent(id)+'/download':'';
}
function directUrl(e){
 const supplied=e.getAttribute('data-download-url');if(supplied){const url=httpUrl(supplied);if(url)return url;}
 const library=libraryFileUrl(e);if(library)return library;
 const url=actualUrl(e);if(!url)return '';const u=new URL(url);
 if(/^\/(?:mnt\/data|workspace)(?:\/|$)/i.test(u.pathname))return '';
 return e.hasAttribute('download')||/\/(?:backend-api\/(?:estuary\/content|files\/[^/]+\/download)|api\/library\/files\/[^/]+\/download)(?:\/|$)/i.test(u.pathname)||fileExt.test(u.pathname)?url:'';
}
function blobUrl(e){try{const u=new URL(e.getAttribute('data-download-url')||e.getAttribute('href')||'',location.href);return u.protocol==='blob:'&&u.origin===location.origin?u.href:'';}catch{return '';}}
function directFile(e){return !!directUrl(e)||!!blobUrl(e);}
function isDownload(e){const href=e.getAttribute('href')||'',name=fileName(e),label=linkLabel(e);return e.hasAttribute('download')||e.hasAttribute('data-download-url')||/^sandbox:/i.test(href)||directFile(e)||/download/i.test(e.getAttribute('data-testid')||'')||[label,e.getAttribute('title')||'',e.getAttribute('aria-label')||''].some(t=>downloadWords.test(trim(t)))||!!name&&(!href||href.startsWith('#')||/^blob:/i.test(href)||/\/(?:library|files|file)(?:[/?#]|$)/i.test(href)||/^(?:open|abrir|visualizar)\s/i.test(label)||/^(?:https:\/\/(?:chatgpt\.com|chat\.openai\.com))?\/(?:mnt\/data|workspace)\//i.test(href))||openFile.test(label)&&!!name;}
function isLink(e){return e.matches('a[href],[role="link"],a[download]')||(e.matches('button,[role="button"]')&&isDownload(e));}
function linkCandidates(root){return q(root,candidatesSelector).filter(isLink);}
function targetOf(e){return JSON.stringify([e.getAttribute('href')||'',linkLabel(e),e.getAttribute('download')||'',isDownload(e)]);}
const linkKeys=new WeakMap();let nextKey=0,nextLink=0;let liveNodeKeys=new WeakMap(),liveSequence=0;let links=new Map(),oldRoute='',history=[],slots=new Map(),elements=new WeakMap(),messageKeys=new Map();
function messageId(el){if(!el||el.nodeType!==1)return '';return el.getAttribute('data-message-id')||el.getAttribute('data-accepted-prompt-id')||'';}
function wrapperHints(el){
 const test=el.getAttribute('data-testid'),virt=el.getAttribute('data-virtualized-turn'),accepted=el.getAttribute('data-accepted-prompt-id')||q(el,'[data-accepted-prompt-id]')[0]?.getAttribute('data-accepted-prompt-id');
 return [test&&/^conversation-turn-./.test(test)?'test:'+test:'',virt&&virt!=='true'&&virt!=='false'?'virtual:'+virt:'',accepted&&accepted!=='true'?'prompt:'+accepted:''].filter(Boolean);
}
function turnOrdinal(el){
 const t=el?.getAttribute('data-testid')||'',v=el?.getAttribute('data-virtualized-turn')||'';
 const m=/^conversation-turn-(\d+)$/.exec(t);
 if(m)return Number(m[1]);
 return /^\d+$/.test(v)?Number(v):null;
}
function wrapperRecord(el,parts){
 const hints=wrapperHints(el), ids=parts.map(p=>messageId(p.source)).filter(Boolean);
 let rec=hints.map(h=>slots.get(h)).find(Boolean)||elements.get(el);
 // A recycled DOM node with a different explicit message ID is a new turn.
 if(rec&&ids.length&&rec.ids.size&&ids.some(id=>!rec.ids.has(id))&&!ids.some(id=>rec.ids.has(id)))rec=null;
 if(!rec)rec={id:'turn-'+(++nextKey),ids:new Set(),keys:new Map()};
 elements.set(el,rec);for(const h of hints)slots.set(h,rec);for(const id of ids)rec.ids.add(id);return rec;
}
function keyFor(rec,role,index,id){
 const slot=role+':'+index,alias=id?role+':'+id:'';
 let key=(alias&&messageKeys.get(alias))||rec.keys.get(slot);
 // An explicit new message must never inherit a key owned by another ID.
 if(alias&&key&&!messageKeys.has(alias)&&[...messageKeys].some(([a,k])=>k===key&&a!==alias))key=rec.id+':'+slot+':'+(++nextKey);
 if(!key)key=rec.id+':'+slot;
 rec.keys.set(slot,key);if(alias)messageKeys.set(alias,key);return key;
}
// Capture-local caches: never retain computed styles across DOM updates.
let captureStyles=new WeakMap(), captureHidden=new WeakMap();
function resetVisualCapture(){captureStyles=new WeakMap();captureHidden=new WeakMap();}
function styleOf(e){let c=captureStyles.get(e);if(!c){c=getComputedStyle(e);captureStyles.set(e,c);}return c;}
function cssHidden(e){if(captureHidden.has(e))return captureHidden.get(e);const c=styleOf(e);const hidden=c.display==='none'||c.visibility==='hidden'||c.visibility==='collapse'||c.opacity==='0';captureHidden.set(e,hidden);return hidden;}
function publicVisible(e){
 if(!e||e.hidden||e.closest('[hidden],[inert],'+privateSelector+','+footerSelector))return false;
 if(e.closest('[aria-hidden="true"]')&&!(e.tagName==='IMG'&&e.getAttribute('aria-hidden')==='true'&&window.FFImages?.candidate(e)))return false;
 if(e.isConnected){for(let p=e,i=0;p&&i<24;p=p.parentElement,i++){if(cssHidden(p))return false;}}
 return true;
}
function isControl(el){const t=el.tagName;return ['SCRIPT','STYLE','NOSCRIPT','SVG','INPUT','TEXTAREA','SELECT','VIDEO','AUDIO','IFRAME','CANVAS'].includes(t)||!publicVisible(el)||el.matches('[data-testid*="feedback" i],[data-testid*="turn-action" i],[data-testid*="copy-turn" i],[role="toolbar"]');}
function linkId(el, original, turnKey, ctx){const a=linkLabel(el);if(!a)return '';const target=targetOf(el);const candidates=linkCandidates(original).filter(x=>targetOf(x)===target);let real=el.isConnected?el:candidates.length===1?candidates[0]:null;if(!real||!isLink(real))return '';let entry=linkKeys.get(real);if(!entry||entry.target!==target){entry={target,id:'link-'+(++nextLink)};linkKeys.set(real,entry);}links.set(entry.id,{el:real,original,target,url:actualUrl(real),direct:directUrl(real),download:isDownload(real),name:fileName(real)});return entry.id;}
// Export a restricted SVG shape subset, never executable markup.
const iconRasterCache=new Map();
let iconCaptureCache=new WeakMap();
function cloneSource(e,original,ctx){
 if(e.isConnected)return e;
 if(!ctx.cloneSources)ctx.cloneSources=new Map();
 const tag=e.tagName.toLowerCase();let index=ctx.cloneSources.get(tag);
 if(!index){index=new Map();for(const x of q(original,tag)){const key=x.outerHTML;if(!index.has(key))index.set(key,x);}ctx.cloneSources.set(tag,index);}
 return index.get(e.outerHTML)||null;
}
let iconStats={};
function iconCount(k){iconStats[k]=(iconStats[k]||0)+1;}
function visualIcon(e){
 iconCount('visited');
 if(!e)return null;
 if(iconCaptureCache.has(e)){iconCount('captureHit');return iconCaptureCache.get(e);}
 if(!e.isConnected){iconCount('detached');return null;}
 // Decorative SVGs commonly have aria-hidden=true; that is accessibility metadata, not visual hiding.
 if(e.closest('[hidden],[inert],'+privateSelector+','+footerSelector)){iconCount('excluded');return null;}
 for(let p=e;p;p=p.parentElement){if(cssHidden(p)){iconCount('hidden');return null;}}
 const r=e.getBoundingClientRect();if(r.width<6||r.height<6||r.width>96||r.height>96){iconCount("size");return null;}
 const clone=e.cloneNode(true);const originals=[e,...e.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
 if(copies.length>100)return null;
 const allowed=new Set(['svg','g','path','circle','ellipse','rect','line','polyline','polygon','title','desc']);
 const attrs=new Set(['viewbox','d','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','width','height','points','transform','fill-rule','clip-rule']);
 for(let i=0;i<copies.length;i++){const c=copies[i];if(!allowed.has(c.localName)){iconCount("unsupported");return null;}for(const a of [...c.attributes])if(!attrs.has(a.name.toLowerCase()))c.removeAttribute(a.name);const css=styleOf(originals[i]);for(const k of ['fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','opacity','fill-opacity','stroke-opacity']){const v=css.getPropertyValue(k);if(v&&!/url\s*\(/i.test(v))c.setAttribute(k,v);}}
 clone.setAttribute('xmlns','http://www.w3.org/2000/svg');clone.setAttribute('width',String(r.width));clone.setAttribute('height',String(r.height));
 const raw=new XMLSerializer().serializeToString(clone);if(raw.length>12000)return null;
 iconCount('captured');const result={t:'icon',svg:raw,w:Math.round(r.width),h:Math.round(r.height)};
 iconCaptureCache.set(e,result);
 const cached=iconRasterCache.get(raw);if(cached){if(typeof cached==='string'){result.png=cached;iconCount('png');}return result;}
 if(iconRasterCache.size>=256)iconRasterCache.delete(iconRasterCache.keys().next().value);
 iconRasterCache.set(raw,true);
 const img=new Image();img.onload=()=>{try{const canvas=document.createElement('canvas');canvas.width=Math.ceil(r.width*3);canvas.height=Math.ceil(r.height*3);const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);canvas.toBlob(blob=>{if(!blob||blob.size>=74000){iconRasterCache.delete(raw);return;}const reader=new FileReader();reader.onload=()=>{if(iconRasterCache.has(raw)&&typeof reader.result==='string'&&reader.result.length<100000)iconRasterCache.set(raw,reader.result);};reader.onerror=()=>iconRasterCache.delete(raw);reader.readAsDataURL(blob);},'image/png');}catch{iconRasterCache.delete(raw);}};img.onerror=()=>iconRasterCache.delete(raw);img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(raw);
 return result;
}
function visualStyle(e){if(!e.isConnected)return {};const c=styleOf(e),out={};for(const [key,value] of [['fg',c.color],['bg',c.backgroundColor],['border',c.borderTopColor]])if(/^rgba?\([\d., %]+\)$/.test(value))out[key]=value;return out;}
function tree(node, original, turnKey, ctx, depth=0){
 if(depth>24||ctx.nodes++>3500||ctx.chars>=65000)return null;
 if(node.nodeType===3){let s=node.nodeValue||'';if(ctx.role!=='user'&&disclaimer.test(trim(s)))return null;if(ctx.role==='user'&&ctx.provisional){if(ctx.chars>0&&progressText.test(trim(s)))return null;const lines=s.split(/\r?\n/);while(lines.length>1&&(progressText.test(trim(lines.at(-1)))||!trim(lines.at(-1))))lines.pop();s=lines.join('\n');}s=s.slice(0,65000-ctx.chars);ctx.chars+=s.length;return s?{t:'#',v:s}:null;}
 if(node.nodeType!==1&&node.nodeType!==11)return null;
 if(node.nodeType===11)return {t:'div',c:[...node.childNodes].map(n=>tree(n,original,turnKey,ctx,depth+1)).filter(Boolean)};
 const e=node,tag=e.tagName.toLowerCase();if(tag==='svg'){if(ctx.role==='user')return null;return visualIcon(cloneSource(e,original,ctx));}if(isControl(e))return null;
 if(ctx.role!=='user'&&disclaimer.test(trim(e.textContent)))return null;
 if(e.matches(commentarySelector)&&ctx.role!=='commentary')return null;
 if(ctx.role!=='commentary'&&ctx.role&&e.matches(roleSelector)&&author(e)!==ctx.role)return null;
 // Preserve only the short public duration header, not expandable thought text.
 if(ctx.role!=='user'&&e.isConnected&&e.matches('button,summary,[role="button"],[role="status"]')&&!e.querySelector(privateSelector)){
  const label=trim(e.innerText||'');
  if(window.FFLive?.thoughtDone.test(label))return {t:'small',c:[{t:'#',v:label}]};
 }
 if(ctx.role!=='user'&&e.isConnected&&e.matches('[data-testid*="thinking" i],[data-testid*="reasoning" i]')){
  const heading=q(e,'button,summary,[role="button"],[role="status"]').find(n=>publicVisible(n)&&!n.querySelector(privateSelector)&&window.FFLive?.thoughtDone.test(trim(n.innerText||'')));
  if(heading)return {t:'small',c:[{t:'#',v:trim(heading.innerText)}]};
 }
 if(e.matches(widgetSelector)&&!(ctx.role==='commentary'&&e.matches(commentarySelector))&&!(ctx.role!=='user'&&window.FFImages&&q(e,'img').some(window.FFImages.candidate)))return null;
 if(e.matches('[role="status"]')&&!e.matches(roleSelector+','+commentarySelector+','+answerSelector)&&!(ctx.role!=='user'&&(q(e,'.markdown').length||q(e,'img').length)))return null;
 if(ctx.role==='user'&&ctx.provisional&&e.childElementCount===0&&progressText.test(trim(e.textContent)))return null;
 const d=(e.getAttribute('data-d-component')||'').toLowerCase();const cls=typeof e.className==='string'?e.className:'';
 const assistantImage=ctx.role==='assistant'||ctx.role==='commentary';
 const imageNode=img=>{
  if(!assistantImage||!window.FFImages)return null;
  let real=img;
  if(!img.isConnected){
   const src=img.getAttribute('src')||'',alt=img.getAttribute('alt')||'';
   const matches=q(original,'img').filter(x=>x.getAttribute('src')===src&&(!alt||x.getAttribute('alt')===alt));
   if(matches.length!==1)return null;real=matches[0];
  }
  return window.FFImages.register(real);
 };
 if(tag==='img'){
  const preview=imageNode(e);if(preview)return preview;
  return null;
 }
 if(isLink(e)||['button','summary'].includes(tag)||e.getAttribute('role')==='button'){
  const pictures=assistantImage?q(e,'img').map(imageNode).filter(Boolean):[];
  const a=linkLabel(e),download=isDownload(e);
  if(pictures.length){
   // Image viewers often wrap the picture in a button or anchor. Keep the
   // actual pixels, and retain any independently actionable download link.
   if(download&&a){const id=linkId(e,original,turnKey,ctx);if(id)pictures.push({t:'a',v:(fileName(e)||a).slice(0,1000),l:id,download:true});}
   return {t:'div',c:pictures};
  }
  if(isLink(e)&&a){const id=linkId(e,original,turnKey,ctx),name=download?fileName(e):'';return {t:'a',v:(name||a).slice(0,1000),l:id,download};}
  return null;
 }
 if(tag==='pre'){const c=[...e.childNodes].map(n=>tree(n,original,turnKey,ctx,depth+1)).filter(Boolean);return {t:'pre',c};}
 if(tag==='br'||tag==='hr')return {t:tag};
 if(trim(e.textContent)==='Converter em PDF')return null;
 let t=tag;
 const source=cloneSource(e,original,ctx);
 const css=source?styleOf(source):null;
 const framed=ctx.role!=='user'&&['div','section','article'].includes(tag)&&(d==='box'||d==='card'||(css&&parseFloat(css.borderTopWidth)>0&&parseFloat(css.borderBottomWidth)>0&&css.borderTopStyle!=='none'&&parseFloat(css.borderRadius)>0));
 if(framed||(tag==='div'&&q(e,'a').some(isDownload)&&e.isConnected&&parseFloat(styleOf(e).borderTopWidth)>0)||d==='card'||d==='writing-block'||d==='writingblock')t='card';else if(d==='title')t='h3';else if(d==='badge')t='badge';else if(d==='divider')t='hr';else if(d==='list')t='ul';else if(d==='list-item')t='li';else if(d==='caption')t='small';else if(d==='bold')t='strong';else if(d==='italic')t='em';
 else if(/(?:^|\s)font-(?:semibold|bold)(?:\s|$)/.test(cls)&&['span','div'].includes(tag))t='strong';
 if(!['div','p','span','strong','b','em','i','u','s','del','code','pre','h1','h2','h3','h4','h5','h6','ul','ol','li','blockquote','hr','br','a','card','badge','small','table','thead','tbody','tfoot','tr','td','th'].includes(t))t='div';
 const c=[...e.childNodes].map(n=>tree(n,original,turnKey,ctx,depth+1)).filter(Boolean);const result={t,c};Object.assign(result,visualStyle(source||e));if(css){const layout={};for(const k of ['display','flex-direction','align-items','justify-content','gap','padding','border-radius','border-width','border-style','font-size','font-weight','line-height','text-align','margin-top','margin-bottom','row-gap','column-gap','flex-wrap','white-space']){const v=css.getPropertyValue(k);if(v&&/^[a-z0-9 .,%()-]+$/i.test(v))layout[k]=v;}result.layout=layout;}if(css&&['flex','inline-flex'].includes(css.display)&&css.flexDirection==='row'&&t==='div')result.t='row';if(t==='badge'){result.color=/success|green/i.test(cls+' '+(e.getAttribute('data-color')||''))?'success':/error|red/i.test(cls)?'error':'neutral';}if(t==='card'&&q(e,'a').some(isDownload))result.file=true;return c.length||t==='hr'?result:null;
}
function markers(root){const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const hits=[];let n;while(n=w.nextNode()){if(!publicVisible(n.parentElement)||n.parentElement?.closest('button,script,style,[role="toolbar"],'+roleSelector+','+commentarySelector+','+progressSelector))continue;const h=marker.exec(n.nodeValue||'');if(h)hits.push({node:n,end:h[0].length,role:roleOf(h[0])});}return hits;}
function author(e){const content=e.getAttribute('data-message-content');return e.getAttribute('data-message-author-role')||e.getAttribute('data-author-role')||(content==='prompt'?'user':content)||(e.getAttribute('data-message-type')==='user'||/^user-message(?:-content)?$/.test(e.getAttribute('data-testid')||'')?'user':'');}
function documentOrder(a,b){
 if(a===b)return 0;
 if(typeof a?.compareDocumentPosition==='function'){const p=a.compareDocumentPosition(b);if(p&4)return -1;if(p&2)return 1;}
 const ordered=q(document,'*'),aa=a?.nodeType===3?a.parentElement:a,bb=b?.nodeType===3?b.parentElement:b;
 return ordered.indexOf(aa)-ordered.indexOf(bb);
}
function topmost(nodes){const set=new Set(nodes);return nodes.filter(e=>{for(let p=e.parentElement;p;p=p.parentElement)if(set.has(p))return false;return true;});}
function conversationRoots(options={}){
 // A streaming reply can appear in a new semantic message outside the
 // virtualized wrapper before the final turn mounts.
 const candidates=q(document,wrappersSelector+','+roleSelector+','+commentarySelector+','+answerSelector);
 candidates.push(...q(document,generatedImageSelector).filter(e=>q(e,'img').length));
 const marked=q(document,'[data-is-streaming="true"],[data-streaming="true"],[data-message-status="streaming"]').filter(e=>e.matches('.markdown')||q(e,'.markdown').length===1).filter(e=>!e.closest('form,[data-composer-layout]')&&!q(e,wrappersSelector).length);
 // Keep the document order even when the streamed block is outside the
 // virtualized wrapper. Hidden/private branches are never selected.
 const all=[...new Set([...candidates,...marked])].filter(publicVisible).sort(documentOrder);
 const users=all.filter(e=>e.matches('[data-message-author-role="user"],[data-author-role="user"]')||q(e,'[data-message-author-role="user"],[data-author-role="user"]').length||/^(?:voc[eê]|usu[aá]rio|utilizador|you)\s+(?:disse|said)/i.test(trim(e.innerText||e.textContent)));
 // Some generated media cards are siblings of all message wrappers and carry
 // neither a role nor an image-generation test ID. Only accept actually
 // visible raster images after a recognized user, within the chat content.
 if(window.FFImages&&users.length){
  const first=users[0],main=first.closest('main,[role="main"]');
  const composer=options.composer||q(document,'#prompt-textarea,[data-composer-body],[data-composer-layout]').find(e=>e.isConnected);
  let scope=main||first.parentElement;
  if(!main)while(scope?.parentElement&&scope!==document.body&&(!composer||!scope.contains(composer)))scope=scope.parentElement;
  if(scope)for(const image of q(scope,'img')){
   if(!publicVisible(image)||!window.FFImages.candidate(image)||image.closest('[data-message-author-role="user"],[data-author-role="user"],[data-testid="user-message"]'))continue;
   if(!first.contains(image)&&documentOrder(first,image)>=0)continue;
   if(composer&&(composer.contains(image)||documentOrder(image,composer)>=0))continue;
   if(!all.some(root=>root===image||root.contains(image)))all.push(image);
  }
 }
 return topmost(all.sort(documentOrder));
}
function follows(a,b){return documentOrder(a,b)<0;}
function markerHasPromptBefore(hit,e){
 if(!hit||!follows(hit.node,e))return false;
 try{
  const r=document.createRange();r.setStart(hit.node,hit.end);r.setEndBefore(e);
  const fragment=r.cloneContents();
  const body=tree(fragment,hit.node.parentElement,'',{chars:0,nodes:0,role:'user',provisional:true});
  return !!body&&!!trim(textOf(body));
 }catch{return false;}
}
function fallbackAnswers(el,explicit,hits,priorUser){
 if(hits.some(h=>h.role==='assistant'))return [];
 const user=explicit.filter(n=>author(n)==='user').at(-1);
 const userHit=hits.filter(h=>h.role==='user').at(-1);
 const contentSelector=answerSelector+',.markdown,'+generatedImageSelector;
 const candidates=(el.matches(contentSelector)?[el,...q(el,contentSelector)]:q(el,contentSelector)).filter(e=>{
  if(!publicVisible(e)||e.closest(roleSelector)||e.closest(widgetSelector)||e.closest(commentarySelector)||!trim(e.textContent)&&!q(e,'img').length)return false;
  if(e.matches(answerSelector)||e.matches(generatedImageSelector)&&q(e,'img').length)return true;
  // Public markdown after an identified prompt belongs to the reply, even
  // while author/streaming attributes have not yet been mounted by the site.
  if(user)return !user.contains(e)&&follows(user,e);
  if(userHit)return markerHasPromptBefore(userHit,e)||!!e.closest('[data-is-streaming="true"],[data-streaming="true"],[data-message-status="streaming"]')&&follows(userHit.node,e);
  // The new response can be mounted as a separate virtualized turn with no
  // author yet. Only accept markdown in a conversation wrapper which follows
  // a recognized user, not generic markdown elsewhere on the page.
  return !!priorUser&&(el.matches(wrappersSelector)||el.matches('[data-is-streaming="true"],[data-streaming="true"],[data-message-status="streaming"]'))&&!explicit.length;
 });
 return topmost(candidates);
}
function slices(el,priorUser){
 if(el.tagName==='IMG'&&priorUser&&window.FFImages?.candidate(el))return [{role:'assistant',root:el,source:el,provisional:true}];
 const explicit=(el.matches(roleSelector)?[el,...q(el,roleSelector)]:q(el,roleSelector)).filter(n=>{
  if(!publicVisible(n)||n.closest(commentarySelector)||author(n)!=='user'&&n.closest(widgetSelector))return false;
  const parent=n.parentElement?.closest(roleSelector);return !parent||!el.contains(parent)||author(parent)!==author(n);
 });
 const comments=topmost((el.matches(commentarySelector)?[el,...q(el,commentarySelector)]:q(el,commentarySelector)).filter(e=>publicVisible(e)&&!e.closest(widgetSelector)));
 const hits=markers(el),fallback=fallbackAnswers(el,explicit,hits,priorUser);
 const knownUser=explicit.filter(e=>author(e)==='user').at(-1);
 if(window.FFImages&&(priorUser||knownUser||hits.some(h=>h.role==='user'))){
  for(const image of q(el,'img').filter(window.FFImages.candidate)){
   if(!publicVisible(image)||image.closest('[data-message-author-role="user"],[data-author-role="user"]')||explicit.some(e=>e.contains(image))||comments.some(e=>e.contains(image))||fallback.some(e=>e===image||e.contains(image)))continue;
   if(knownUser&&!follows(knownUser,image))continue;
   const markerUser=hits.filter(h=>h.role==='user').at(-1);
   if(!knownUser&&markerUser&&!markerHasPromptBefore(markerUser,image))continue;
   fallback.push(image);
  }
 }
 const fromMarkers=hits.map((h,i)=>{
  const r=document.createRange();r.setStart(h.node,h.end);
  const next=hits[i+1];
  const boundary=[...comments,...fallback,...explicit.filter(x=>author(x)==='assistant')].filter(x=>follows(h.node,x)).sort(documentOrder)[0];
  if(h.role==='user'&&boundary&&(!next||follows(boundary,next.node))&&typeof r.setEndBefore==='function')r.setEndBefore(boundary);
  else if(next)r.setEnd(next.node,0);
  else r.setEnd(el,el.childNodes.length);
  return {role:h.role,root:r.cloneContents(),source:h.node,provisional:true};
 });
 const roles=new Set(explicit.map(author));
 const result=explicit.map(n=>({role:author(n),root:n,source:n,provisional:false}));
 for(const part of fromMarkers)if(!roles.has(part.role))result.push(part);
 for(const part of comments)result.push({role:'commentary',root:part,source:part,provisional:false});
 for(const part of fallback)result.push({role:'assistant',root:part,source:part,provisional:true});
 return result.sort((a,b)=>{
  // The outer assistant wrapper may hold both a public progress message and
  // the final answer. Treat the commentary as preceding the answer.
  if(a.role==='assistant'&&b.role==='commentary'&&a.source?.contains?.(b.source))return 1;
  if(b.role==='assistant'&&a.role==='commentary'&&b.source?.contains?.(a.source))return -1;
  return documentOrder(a.source,b.source);
 });
}
function textOf(n){return (n.v||'')+(n.c||[]).map(textOf).join(' ');}
function renderable(n){return !!n&&(n.t==='icon'||n.t==='img'&&!!n.i||n.t==='a'&&!!n.l||!!trim(n.v)||(n.c||[]).some(renderable));}
function hasMedia(n){return !!n&&(n.t==='img'||(n.c||[]).some(hasMedia));}
function plain(n){if(!n||n.t==='img')return '';return (n.v||'')+' '+(n.c||[]).map(plain).join(' ');}
function sameText(a,b){return a.length>=8&&(a===b||(' '+b+' ').includes(' '+a+' '));}

// A file can be painted twice: a response's formatted download row and the
// site's native attachment card. Project one compact file card, not all the
// repeated labels and buttons from the page's layout/accessibility wrappers.
const exactFileName=/^[^\\/:*?"<>|\r\n]{1,220}\.[a-z0-9][a-z0-9_+-]{0,15}$/i;
const fileMeta=/^(?:(?:[\d.,]+\s*(?:bytes?|[kmgt]i?b|b)|(?:zip|rar|7z|txt|pdf|docx?|xlsx?|pptx?|apk|jar|exe|msi|csv|json|png|webp|jpe?g|gif|arquivo|ficheiro|documento|file|document|download|baixar|abrir|open))(?:\s*[·•|–—-]\s*[^\r\n]{1,100})?)(?:[.!])?$/i;
function fileLinkName(node){
 if(node.t!=='a'||!node.download||!node.l)return '';
 const name=trim(links.get(node.l)?.name||node.v);
 return exactFileName.test(name)?name:'';
}
function attachmentIdentity(node){
 const link=links.get(node.l);
 const values=[link?.url,link?.direct,link?.target].filter(Boolean);
 const ids={};
 try{
  const href=JSON.parse(link?.target||'[]')[0]||'';
  const u=new URL(href,location.href);
  if(u.protocol==='sandbox:'||(['chatgpt.com','chat.openai.com'].includes(u.hostname)&&/^\/(?:mnt\/data|workspace)\//i.test(u.pathname)))ids.sandbox=decodeURIComponent(u.pathname);
 }catch{}
 for(const raw of values){
  const lib=String(raw).match(/libfile[-_][A-Za-z0-9_-]{8,240}/i);
  const file=String(raw).match(/(?:^|[^a-z0-9_])(file_[A-Za-z0-9]{8,})(?=$|[^a-z0-9_])/i);
  if(lib)ids.library=lib[0];
  if(file)ids.file=file[1];
 }
 return ids;
}
function compatibleIdentities(a,b){return !Object.keys(a).some(k=>b[k]&&b[k]!==a[k]);}
function fileLinkScore(node){
 const e=links.get(node.l);if(!e)return 0;
 return e.direct?(e.url===e.direct||e.el?.hasAttribute('data-download-url')?5:4):e.url?3:2;
}
function escapeRegex(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function attachmentCardInfo(node){
 if(!node||!['card','row','div','p'].includes(node.t))return null;
 const handles=[],icons=[],raw=[];let shaped=node.t==='card'||node.t==='row'||!!node.file,unrelated=false;
 function collect(n,caption=false){
  if(n.t==='card'||n.file)shaped=true;
  if(n.t==='a'){const name=fileLinkName(n);if(!name){unrelated=true;return;}handles.push({node:n,name,identity:attachmentIdentity(n)});return;}
  if(n.t==='icon'){icons.push(n);return;}
  if(['img','pre','code','table','ul','ol','blockquote','h1','h2','h3','h4','h5','h6'].includes(n.t)){unrelated=true;return;}
  const isCaption=caption||n.t==='small';
  if(n.v)raw.push({text:trim(n.v),caption:isCaption});
  // Keep a caption's combined text in one line when it has nested spans.
  if(n.t==='small'&&n.c&&!n.c.some(c=>c.t==='a'||c.t==='img'||c.t==='icon')){raw.push({text:trim(textOf(n)),caption:true});return;}
  for(const c of n.c||[])collect(c,isCaption);
 }
 collect(node);
 if(unrelated||!handles.length)return null;
 if(!shaped&&!icons.length&&node.t!=='p')return null;
 const name=handles[0].name,lc=name.toLowerCase();
 const identity={};
 for(const h of handles){
  if(h.name.toLowerCase()!==lc||!compatibleIdentities(identity,h.identity))return null;
  Object.assign(identity,h.identity);
 }
 const cleanName=new RegExp(escapeRegex(name),'gi'),metadata=[];
 for(const r of raw){
  let txt=trim(r.text.replace(cleanName,'')).replace(/^[·•|:–—\s]+|[·•|:–—\s]+$/g,'');
  if(!txt||/^(?:baixar|download|abrir|open|arquivo|file|documento|document|ficheiro)(?:\s+(?:arquivo|file|documento|document|ficheiro))?$/i.test(txt))continue;
  if(txt.length>140||(!fileMeta.test(txt)&&!r.caption))return null;
  if(!metadata.includes(txt))metadata.push(txt);
 }
 const best=handles.sort((a,b)=>fileLinkScore(b.node)-fileLinkScore(a.node))[0].node;
 return {name,identity,link:{...best,v:name},icon:icons[0]||null,metadata,shaped:shaped||icons.length>0};
}
function normalizedFileCard(info){
 const contents=[];
 // A single paragraph keeps the icon and actionable name on the same line
 // for the native renderer; metadata is a separate, smaller line.
 const title=[];
 if(info.icon)title.push(info.icon,{t:'#',v:' '});
 title.push(info.link);
 contents.push({t:'p',c:title});
 const metadata=info.metadata.filter(x=>!info.metadata.some(y=>y!==x&&y.includes(x)));
 if(metadata.length)contents.push({t:'p',c:[{t:'small',c:[{t:'#',v:metadata.join(' · ')}]}]});
 return {t:'card',file:true,c:contents};
}
function normalizeAttachments(turns){
 // Deduplicate within one prompt only. Different known file IDs with the
 // same display name stay independent. Do not mutate cached original trees.
 let seen=new Map();
 function project(n){
  if(!n||['table','thead','tbody','tfoot','tr','td','th','pre','code','ul','ol','li','blockquote','img'].includes(n.t))return n;
  const info=attachmentCardInfo(n);
  if(info){
   let records=seen.get(info.name.toLowerCase())||[];
   const prior=records.find(x=>(x.shaped||info.shaped)&&compatibleIdentities(x.identity,info.identity));
   if(prior){
    Object.assign(prior.identity,info.identity);prior.shaped=prior.shaped||info.shaped;
    if(fileLinkScore(info.link)>fileLinkScore(prior.link))prior.link=info.link;
    if(!prior.icon&&info.icon)prior.icon=info.icon;
    for(const line of info.metadata)if(!prior.metadata.includes(line))prior.metadata.push(line);
    const fresh=normalizedFileCard(prior);
    if(prior.card){Object.assign(prior.card,fresh);prior.card.t='card';prior.card.file=true;}
    return null;
   }
   // Ordinary single-link paragraphs stay ordinary unless there is an actual
   // file card/row for the same file; if it arrives later, promote the first.
   const card=info.shaped?normalizedFileCard(info):{...n,c:n.c?.slice()};
   const record={...info,card};
   records.push(record);seen.set(info.name.toLowerCase(),records);
   return card;
  }
  if(!n?.c?.length)return n;
  const c=n.c.map(project).filter(Boolean);
  if(c.length===n.c.length&&c.every((v,i)=>v===n.c[i]))return n;
  if(!c.length&&!n.v&&!['hr','br'].includes(n.t))return null;
  return {...n,c};
 }
 const result=[];
 for(const turn of turns){
  if(turn.role==='user'){seen=new Map();result.push(turn);continue;}
  if(!['assistant','commentary'].includes(turn.role)){result.push(turn);continue;}
  const root=project(turn.root);
  if(renderable(root))result.push({...turn,root});
 }
 return result;
}

// History is a per-conversation in-memory record, not a mirror of the
// currently mounted elements. No speculative prompt or hidden text is added.
const HISTORY_MAX_TURNS=120,HISTORY_MAX_BYTES=1800000,HISTORY_MAX_TURN_BYTES=420000;
const historyStats={merges:0,emptySnapshots:0,retained:0,compacted:0};
function turnText(t){return trim(textOf(t.root));}
function compatibleTurn(a,b){
 if(a.role!==b.role)return false;
 if(a.messageId&&b.messageId)return a.messageId===b.messageId;
 // A remount without a message ID can be matched only by the exact logical
 // position and text; identical prompts in different positions stay distinct.
 return Number.isInteger(a.ordinal)&&a.ordinal===b.ordinal&&(!a.promptKey||!b.promptKey||a.promptKey===b.promptKey)&&turnText(a)===turnText(b);
}
function mergeHistory(previous,current,opts={}){
 historyStats.merges++;
 const fresh=current.filter(t=>t&&t.key&&renderable(t.root));
 if(!fresh.length){if(previous.length)historyStats.emptySnapshots++;return previous;}
 if(!previous.length)return fresh;
 const old=previous.slice(),oldByKey=new Map(old.map(t=>[t.key,t]));
 const claimed=new Set(),newKeys=new Set(),incoming=[];
 for(let t of fresh){
  let prior=oldByKey.get(t.key);
  if(!prior){
   const matches=old.filter(p=>!claimed.has(p.key)&&compatibleTurn(p,t));
   if(matches.length===1){prior=matches[0];t={...t,key:prior.key};}
  }
  // A reused virtual slot without a message ID must not overwrite a
  // different confirmed prompt. Treat a substantially different user prompt
  // as a separate event unless it has an explicit matching identity.
  if(prior&&t.role==='user'&&turnText(t)!==turnText(prior)&&
      !(t.messageId&&prior.messageId&&t.messageId===prior.messageId)){
   const a=turnText(prior),b=turnText(t);
   if(a&&b&&!a.startsWith(b)&&!b.startsWith(a)){
    const stable=t.messageId||String(t.ordinal??'')+'-'+b.slice(0,120);
    let id=t.key+':prompt:'+stable;
    // A tiny deterministic hash prevents a long or user-derived key.
    let h=2166136261;for(let i=0;i<id.length;i++){h^=id.charCodeAt(i);h=Math.imul(h,16777619);}
    t={...t,key:t.key+':u'+(h>>>0).toString(36)};prior=oldByKey.get(t.key);
   }
  }
  if(newKeys.has(t.key))continue;newKeys.add(t.key);claimed.add(t.key);
  if(prior&&t.role===prior.role&&opts.liveActive&&!opts.finalComplete){
   const a=turnText(prior),b=turnText(t);
   // Avoid showing a shorter prefix while the renderer is remounting.
   if(a&&b&&a.length>b.length&&a.startsWith(b))t=prior;
  }
  if(prior&&t!==prior&&t.role===prior.role&&t.provisional===prior.provisional&&t.ordinal===prior.ordinal&&t.messageId===prior.messageId&&t.promptKey===prior.promptKey&&JSON.stringify(t.root)===JSON.stringify(prior.root))t=prior;
  incoming.push(t);
 }
 const byKey=new Map(incoming.map(t=>[t.key,t]));
 let result=old.map(t=>byKey.get(t.key)||t);
 // Drop an obsolete transient fallback only when the same explicit prompt
 // has a positive final answer that contains/replaces it. Never drop users
 // or confirmed semantic answers just because they are not visible.
 let owner='';
 result=result.filter(t=>{
  if(t.role==='user'){owner=t.key;return true;}
  if(byKey.has(t.key)||!t.liveFallback)return true;
  const user=incoming.find(x=>x.role==='user'&&x.key===(t.livePrompt||owner));
  if(!user)return true;
  const first=incoming.indexOf(user);const next=incoming.findIndex((x,i)=>i>first&&x.role==='user');
  const answers=incoming.slice(first+1,next<0?undefined:next).filter(x=>x.role==='assistant'&&!x.liveFallback&&!x.provisional);
  return !answers.some(a=>sameText(turnText(t),turnText(a))||opts.finalComplete&&t.role==='assistant');
 });
 function insertRun(run,nextKey,priorKey){
  if(!run.length)return;
  let at=nextKey?result.findIndex(t=>t.key===nextKey):-1;
  if(at<0){
   // Logical ordinals permit earlier backfill when the user scrolls up.
   const ordinal=run.find(t=>Number.isInteger(t.ordinal))?.ordinal;
   if(Number.isInteger(ordinal)){const i=result.findIndex(t=>Number.isInteger(t.ordinal)&&t.ordinal>ordinal);if(i>=0)at=i;}
  }
  if(at<0)at=result.length;
  if(priorKey){const lower=result.findIndex(t=>t.key===priorKey);if(lower>=0)at=Math.max(at,lower+1);}
  result.splice(at,0,...run);
 }
 const known=new Set(result.map(t=>t.key));let run=[],priorKey='';
 for(const t of incoming){
  if(known.has(t.key)){insertRun(run,t.key,priorKey);run=[];priorKey=t.key;}
  else run.push(t);
 }
 insertRun(run,'',priorKey);
 historyStats.retained=result.filter(t=>!byKey.has(t.key)).length;
 return result.length===previous.length&&result.every((t,i)=>t===previous[i])?previous:result;
}
function compactTurn(turn){
 const strip=node=>{
  if(!node)return node;
  const {png,layout,fg,bg,border,...rest}=node;
  if(node.c)rest.c=node.c.map(strip);
  return rest;
 };
 const compact={...turn,root:strip(turn.root)};
 if(new TextEncoder().encode(JSON.stringify(compact)).length<=HISTORY_MAX_TURN_BYTES)return compact;
 // Retain actual text and actionable links, without heavyweight duplicate
 // icon markup. The original visible content remains in the browser.
 const leaves=[];function walk(n){
  if(!n)return;
  if(n.t==='a'||n.t==='img')leaves.push({t:n.t,v:n.v,l:n.l,i:n.i,download:n.download,w:n.w,h:n.h});
  else if(n.v)leaves.push({t:'#',v:String(n.v).slice(0,65000)});
  if(n.t==='br'||n.t==='p'||n.t==='pre')leaves.push({t:'#',v:'\n'});
  for(const c of n.c||[])walk(c);
 }
 walk(compact.root);
 const encoder=new TextEncoder(),kept=[];let total=0;
 for(const n of leaves){const cost=encoder.encode(JSON.stringify(n)).length;if(total+cost>HISTORY_MAX_TURN_BYTES-1000)break;kept.push(n);total+=cost;}
 return {...turn,root:{t:'div',c:kept.length?kept:[{t:'#',v:'Conteúdo disponível na conversa original.'}]}};
}
const byteSizes=new WeakMap();
function measureTurn(t){let n=byteSizes.get(t);if(n==null){n=new TextEncoder().encode(JSON.stringify(t)).length;byteSizes.set(t,n);}return n;}
function boundHistory(turns){
 const bounded=[];let bytes=0;
 for(let i=turns.length-1;i>=0&&bounded.length<HISTORY_MAX_TURNS;i--){
  let t=turns[i],n=measureTurn(t);
  if(n>HISTORY_MAX_TURN_BYTES){t=compactTurn(t);n=measureTurn(t);historyStats.compacted++;}
  // Once the budget is full, retain the most recent contiguous history.
  // An oversized single response is compacted rather than blanking all turns.
  if(bytes+n>HISTORY_MAX_BYTES)break;
  bytes+=n;bounded.unshift(t);
 }
 return bounded.length===turns.length&&bounded.every((t,i)=>t===turns[i])?turns:bounded;
}

// Cache only stable semantic trees without resource registrations. The current
// DOM remains authoritative for ordering, deletion and provisional content.
let stableTrees=new Map();
const treeCacheStats={hits:0,misses:0,invalidations:0};
function invalidateTrees(records){
 if(!records){stableTrees.clear();return;}
 for(const m of records){const target=m.target.nodeType===1?m.target:m.target.parentElement;
  if(!target)continue;
  for(const [el] of stableTrees){if(!el.isConnected||el.contains(target)||target.contains(el)){stableTrees.delete(el);treeCacheStats.invalidations++;}}
 }
}
function cachedTree(part,el,k,ctx,stable){
 const source=part.root;
 const eligible=stable&&!part.provisional&&part.role!=='commentary'&&source.nodeType===1&&source.isConnected;
 const old=eligible&&stableTrees.get(source);
 if(old&&old.key===k&&old.role===part.role&&old.wrapper===el){treeCacheStats.hits++;return old.root;}
 treeCacheStats.misses++;
 const root=tree(source,el,k,ctx);
 // Links and media must re-register their live descriptors on every capture.
 if(eligible&&!source.matches('svg,img,a,button,[role="link"],[role="button"]')&&!source.querySelector('svg,img,a,button,[role="link"],[role="button"],canvas,video,[role="status"]')){
  stableTrees.set(source,{key:k,role:part.role,wrapper:el,root});
  if(stableTrees.size>48)stableTrees.delete(stableTrees.keys().next().value);
 }
 return root;
}
let shrinkSince=0,rememberedPrompt=null,promptSeenAt=0;
function read(route,options={}){
 resetVisualCapture();iconCaptureCache=new WeakMap();iconStats={};
 window.FFImages?.startRoute(route);
 if(oldRoute!==route){shrinkSince=0;rememberedPrompt=null;promptSeenAt=0;oldRoute=route;invalidateTrees();links.clear();history=[];slots.clear();elements=new WeakMap();messageKeys.clear();liveNodeKeys=new WeakMap();}
 // Retain link descriptors for displayed history; prune with the same history budget.
 let nodes=conversationRoots(options);
 const out=[], ids=new Set(),sources=new Map();let priorUser=false,currentUserKey='';
 const visibleNodes=nodes.slice(history.length?-36:-100);
 for(const [source] of stableTrees)if(!source.isConnected||!visibleNodes.some(el=>el.contains(source)))stableTrees.delete(source);
 for(const el of visibleNodes){
  const parts=slices(el,priorUser);if(parts.some(p=>p.role==="user"))priorUser=true;
  const rec=wrapperRecord(el,parts),counts={};
  for(const part of parts){
   if(!['assistant','user','commentary'].includes(part.role))continue;
   const index=counts[part.role]=(counts[part.role]||0)+1;
   let k=keyFor(rec,part.role,index,messageId(part.source));
   if(part.role==='user')currentUserKey=k;
   else if(part.role==='assistant'&&currentUserKey&&!messageId(part.source)){
    const previous=history.find(t=>t.key===k);
    if(previous?.promptKey&&previous.promptKey!==currentUserKey)k=k+':'+currentUserKey;
   }
   const ctx={chars:0,nodes:0,linkIndex:0,role:part.role,provisional:part.provisional};let root;try{root=cachedTree(part,el,k,ctx,visibleNodes.indexOf(el)<visibleNodes.length-2);}catch(e){console.warn('FloatingChat: falha ao projetar uma mensagem',e?.name);continue;}
   if(!renderable(root))continue;
   if(ids.has(k))continue;
   const prev=history.find(t=>t.key===k);
   // Never append a second user bubble just because transient status text
   // was added to a fallback wrapper. Semantic content can replace it later.
   if(part.role==='user'&&part.provisional&&prev){
    const before=trim(textOf(prev.root)),after=trim(textOf(root));
    if(after.startsWith(before+' ')&&before)root=prev.root;
   }
   ids.add(k);sources.set(k,part.source||el);out.push({key:k,role:part.role,root,promptKey:currentUserKey||undefined,ordinal:turnOrdinal(el),messageId:messageId(part.source)||undefined,provisional:part.role==='assistant'?!!part.provisional:part.role==='user'&&(part.provisional&&(!prev||prev.provisional))});
  }
 }
 // The site's live work UI may sit outside all semantic turn wrappers. A
 // bounded scan of public content after the latest prompt, before the composer,
 // supplies the missing plain paragraphs and icon/status labels.
 let prompt=out.filter(t=>t.role==='user').at(-1);
 const promptNow=Date.now();
 if(prompt&&(!rememberedPrompt||prompt.key!==rememberedPrompt.key)&&(!rememberedPrompt||!history.some(t=>t.key===prompt.key)||history.findIndex(t=>t.key===prompt.key)>=history.findIndex(t=>t.key===rememberedPrompt.key))){
  rememberedPrompt=prompt;promptSeenAt=promptNow;
 }else if(prompt&&rememberedPrompt?.key===prompt.key){rememberedPrompt=prompt;promptSeenAt=promptNow;}
 if(rememberedPrompt&&!out.some(t=>t.key===rememberedPrompt.key)&&(options.liveActive||promptNow-promptSeenAt<8000)){
  const previousIndex=history.findIndex(t=>t.key===rememberedPrompt.key);
  // Do not carry a user bubble across route changes or another known prompt.
  const after=out.findIndex(t=>{const index=history.findIndex(h=>h.key===t.key);return t.role!=='user'&&index>previousIndex;});
  if(previousIndex>=0&&(options.liveActive||after>=0)){
   const pos=after>=0?after:out.findIndex(t=>t.role!=='user'&&!history.some(h=>h.key===t.key));
   out.splice(pos<0?out.length:pos,0,rememberedPrompt);ids.add(rememberedPrompt.key);prompt=rememberedPrompt;
  }
 }

 if(window.FFLive&&prompt){
  const previousPrompt=history.find(t=>t.key===prompt.key);
  const projected=trim(textOf((prompt.provisional&&previousPrompt?previousPrompt:prompt).root));
  const expected=typeof options.promptHint==='string'&&options.promptHint&&projected.startsWith(trim(options.promptHint))?options.promptHint:projected;
  const live=window.FFLive.scan({route,key:prompt.key,prompt:expected,source:sources.get(prompt.key),composer:options.composer,finalComplete:!!options.finalComplete,liveActive:!!options.liveActive,
   represented:out.map(t=>({role:t.role,source:sources.get(t.key),text:textOf(t.root)}))});
  if(live.anchor&&prompt.provisional&&out.includes(prompt)){
   const cleanRoot=tree(live.anchor,live.anchor,prompt.key,{chars:0,nodes:0,role:'user',provisional:true});
   if(cleanRoot&&trim(textOf(cleanRoot))&&projected.startsWith(trim(textOf(cleanRoot)))){prompt.root=cleanRoot;sources.set(prompt.key,live.anchor);}
  }
  for(const entry of live.completed||[]){
   if(out.slice(out.indexOf(prompt)+1).some(t=>trim(textOf(t.root)).includes(entry.text)))continue;
   const key=prompt.key+':public-duration';
   if(ids.has(key))continue;
   const t={key,role:'commentary',root:{t:'small',c:[{t:'#',v:entry.text}]},provisional:false};
   const pos=out.findIndex(x=>x.key!==prompt.key&&sources.get(x.key)&&documentOrder(entry.el,sources.get(x.key))<0);
   if(pos<0)out.push(t);else out.splice(pos,0,t);
   ids.add(key);sources.set(key,entry.el);
  }
  for(const e of live.prose){
   let rec=liveNodeKeys.get(e);if(!rec||rec.prompt!==prompt.key){
    // Retain identity when a public paragraph is remounted while streaming.
    const candidate=trim(e.innerText||e.textContent);
    const old=history.filter(t=>t.liveFallback&&t.livePrompt===prompt.key&&!ids.has(t.key)).filter(t=>{const before=trim(textOf(t.root));return before.length>=12&&(candidate===before||candidate.startsWith(before));});
    rec={prompt:prompt.key,key:old.length===1?old[0].key:'live-'+(++liveSequence)};liveNodeKeys.set(e,rec);
   }
   if(ids.has(rec.key))continue;
   const root=tree(e,e,rec.key,{chars:0,nodes:0,linkIndex:0,role:'commentary',provisional:false});
   if(!renderable(root))continue;
   const projectedText=trim(plain(root));
   // Completed semantic answers own their descendants, including short cells
   // that cannot pass the generic eight-character duplicate threshold.
   if(out.slice(out.indexOf(prompt)+1).some(t=>t.role==='assistant'&&sources.get(t.key)?.contains?.(e)&&sameText(projectedText,trim(plain(t.root)))))continue;
   // A second DOM copy of the final text (outside semantic wrappers) is
   // not a new message. Keep the semantic copy and its formatting.
   if(projectedText&&out.slice(out.indexOf(prompt)+1).some(t=>t.role==='assistant'&&!hasMedia(root)&&sameText(projectedText,trim(plain(t.root)))))continue;
   const publicFinal=e.closest(answerSelector)||e.closest('.markdown')&&!e.closest(commentarySelector)&&!e.closest(widgetSelector);
   const t={key:rec.key,role:publicFinal?'assistant':'commentary',root,provisional:true,liveFallback:true,livePrompt:prompt.key};
   const pos=out.findIndex(x=>x.key!==prompt.key&&sources.get(x.key)&&documentOrder(e,sources.get(x.key))<0);
   if(pos<0)out.push(t);else out.splice(pos,0,t);
   ids.add(rec.key);sources.set(rec.key,e);
  }
 }else if(window.FFLive)window.FFLive.scan({route,key:options.liveActive?'active-public':'',prompt:'',source:null,composer:options.composer,liveActive:!!options.liveActive});
 // When a temporary answer is reparented into a new final wrapper, reuse
 // its identity only when it is absent from this snapshot and the same prompt
 // and a clear prefix match prove it is a continuation, not a second response.
 const oldPrompt=[...history].reverse().find(t=>t.role==='user');
 const newPrompt=[...out].reverse().find(t=>t.role==='user');
 if(oldPrompt&&newPrompt&&oldPrompt.key===newPrompt.key){
  const older=history.slice(history.indexOf(oldPrompt)+1).filter(t=>(t.role==='assistant'&&t.provisional||t.liveFallback)&&!ids.has(t.key));
  const promptIndex=out.indexOf(newPrompt);
  for(const t of out.slice(promptIndex+1)){
   if(!['assistant','commentary'].includes(t.role)||t.liveFallback||history.some(x=>x.key===t.key))continue;
   const text=trim(textOf(t.root));
   const matches=older.filter(x=>{const prior=trim(textOf(x.root));return prior.length>12&&(text===prior||text.startsWith(prior));});
   if(matches.length!==1)continue;
   const old=matches[0],replaced=t.key;t.key=old.key;ids.delete(replaced);ids.add(old.key);sources.set(old.key,sources.get(replaced));sources.delete(replaced);older.splice(older.indexOf(old),1);
   for(const rec of new Set(slots.values()))for(const [slot,k] of rec.keys)if(k===replaced)rec.keys.set(slot,old.key);
   for(const [alias,k] of messageKeys)if(k===replaced)messageKeys.set(alias,old.key);
   // A DOM-only wrapper may have no stable slot hints; preserve its record too.
   for(const e of nodes){const rec=elements.get(e);if(rec)for(const [slot,k] of rec.keys)if(k===replaced)rec.keys.set(slot,old.key);}
  }
 }
 // When the page briefly paints a second unlabelled text replica of an
 // explicit answer, prefer the explicit answer. Do not deduplicate two
 // independently authored turns or remove any inline image.
 for(let i=out.length-1;i>=0;i--){
  const t=out[i];
  if(t.role==='user'||!t.provisional||hasMedia(t.root))continue;
  let first=i;while(first>0&&out[first-1].role!=='user')first--;
  let end=i+1;while(end<out.length&&out[end].role!=='user')end++;
  const content=trim(plain(t.root));
  if(content&&out.slice(first,end).some(other=>other!==t&&other.role==='assistant'&&!other.provisional&&sameText(content,trim(plain(other.root))))){out.splice(i,1);ids.delete(t.key);}
 }
 const formatted=normalizeAttachments(out);out.splice(0,out.length,...formatted);
 // A virtualized DOM is only a viewport, not a deletion event. Retain
 // already captured messages for the same route, merge updates by identity
 // and let new messages appear without waiting for all older nodes to mount.
 history=mergeHistory(history,out,{liveActive:!!options.liveActive,finalComplete:!!options.finalComplete});
 history=boundHistory(history);
 const liveLinks=new Set();function collect(n){if(n.l)liveLinks.add(n.l);for(const c of n.c||[])collect(c);}
 for(const t of history)collect(t.root);
 for(const id of links.keys())if(!liveLinks.has(id))links.delete(id);
 const liveKeys=new Set(history.map(t=>t.key));
 for(const [hint,rec] of slots)if(![...rec.keys.values()].some(k=>liveKeys.has(k)))slots.delete(hint);
 for(const [alias,k] of messageKeys)if(!liveKeys.has(k))messageKeys.delete(alias);
 return history;
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let opening=false;let previewRequest=null;
const shown=e=>e?.isConnected&&!e.hidden&&!e.closest('[hidden],[aria-hidden="true"],[inert]')&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
function resolveEntry(entry){
 let e=entry.el;
 if(!e.isConnected||targetOf(e)!==entry.target){
  let found=entry.original.isConnected?linkCandidates(entry.original).filter(x=>targetOf(x)===entry.target):[];
  if(found.length!==1)found=linkCandidates(document).filter(x=>targetOf(x)===entry.target);
  e=found.length===1?found[0]:null;
 }
 return e;
}
const downloadControlSelector='button,[role="button"],a[href],[role="link"],[role="menuitem"]';
const previewSelector='[role="dialog"],[aria-modal="true"],aside,[data-testid*="preview" i],[data-testid*="artifact" i],[data-testid*="canvas" i],[data-testid*="file-viewer" i],[role="menu"]';
function actualDownloadControl(e){return shown(e)&&!openFile.test(linkLabel(e))&&(directFile(e)||e.hasAttribute('download')||[linkLabel(e),e.getAttribute('title')||'',e.getAttribute('aria-label')||'',...q(e,'svg title').map(n=>n.textContent)].some(t=>downloadWords.test(trim(t)))||/download|save-file/i.test(e.getAttribute('data-testid')||''));}
function mentionsFile(container,name){
 if(!container||!name)return false;
 const description=[container.getAttribute('aria-label'),container.getAttribute('title'),container.innerText||container.textContent].join(' ').toLowerCase();
 return description.includes(name.toLowerCase());
}
function previewButton(before,entry){
 const all=q(document,downloadControlSelector).filter(e=>actualDownloadControl(e)&&e!==entry.el);
 const newControl=e=>!before.has(e);
 // Prefer controls explicitly associated with this filename or its preview.
 const matches=all.filter(e=>{
  const preview=e.closest(previewSelector);if(preview&&mentionsFile(preview,entry.name))return true;
  if(before.has(e))return false;
  const inResponse=e.closest(roleSelector);if(inResponse&&!entry.original.contains(e))return false;
  const name=fileName(e);if(name&&entry.name&&name.toLowerCase()===entry.name.toLowerCase())return true;
  // Newly appeared menus can contain the actual Download action, while the
  // selected file title is in a separate header. Never use an old menu.
  if(newControl(e)&&preview?.getAttribute('role')==='menu'&&entry.name)return true;
  // A newly mounted standalone preview may not repeat the filename in the toolbar.
  if(newControl(e)&&preview&&!before.previews?.has(preview)&&!inResponse&&entry.name)return true;
  // A newer preview UI may use an unlabelled header instead of a dialog.
  // Search a small local ancestor chain, never the general chat/document.
  for(let n=e.parentElement,i=0;n&&i<4;i++,n=n.parentElement){
   if(['BODY','HTML','MAIN'].includes(n.tagName)||n.matches(roleSelector))break;
   if(mentionsFile(n,entry.name))return true;
  }
  return false;
 });
 // Avoid automatic action when two unrelated download actions are ambiguous.
 const fresh=matches.filter(e=>!before.has(e));
 if(fresh.length===1)return fresh[0];
 if(matches.length===1)return matches[0];
 return null;
}
function previewResource(request){
 const entry=request.entry;if(!entry.name)return null;
 const containers=q(document,previewSelector).filter(e=>shown(e)&&mentionsFile(e,entry.name));
 const urls=new Map();
 for(const container of containers){
  for(const media of q(container,'iframe[src],embed[src],object[data],a[download],a[data-download-url]')){
   if(!shown(media))continue;
   const raw=media.getAttribute('data-download-url')||media.getAttribute('src')||media.getAttribute('data')||media.getAttribute('href')||'';
   try{
    const u=new URL(raw,location.href);
    if(u.protocol==='blob:'&&u.origin===location.origin){urls.set(u.href,{ok:true,blob:u.href,name:entry.name});continue;}
    if(u.protocol!=='https:'||u.username||u.password)continue;
    const leaf=decodeURIComponent(u.pathname.split('/').pop());
    if(leaf.toLowerCase()===entry.name.toLowerCase()||/\/(?:backend-api\/(?:estuary\/content|files\/[^/]+\/download)|api\/library\/files\/[^/]+\/download)(?:\/|$)/i.test(u.pathname))urls.set(u.href,{ok:true,url:u.href,name:entry.name});
   }catch{}
  }
 }
 return urls.size===1?[...urls.values()][0]:null;
}
function tagControl(e,request){
 if(!shown(e))throw Error('O controle do arquivo não está disponível.');
 const token=crypto.randomUUID();e.setAttribute('data-ff-download-click',token);request.tags.push({e,token});return token;
}
chrome.runtime.onMessage?.addListener((m,sender,reply)=>{
 if(m?.type!=='ff-find-download-control'||sender.id!==chrome.runtime.id)return;
 const r=previewRequest;
 if(!r||m.requestId!==r.id||m.route!==r.route||r.route!==location.origin+location.pathname){reply({ok:false});return;}
 try{
  if(!r.choice){
   const e=previewButton(r.before,r.entry);
   if(e)r.choice={ok:true,url:directUrl(e),blob:blobUrl(e),name:fileName(e),token:tagControl(e,r)};
   else r.choice=previewResource(r);
  }
  reply(r.choice||{ok:false});
 }catch{reply({ok:false});}
});
async function open(id,route,requestId){
 if(route!==oldRoute||route!==location.origin+location.pathname)throw Error('A conversa mudou.');
 if(typeof requestId!=='string'||!requestId)throw Error('Solicitação de download inválida.');
 const entry=links.get(id);if(!entry)throw Error('Link indisponível. Recarregue o chat.');
 if(opening)throw Error('Já há um link sendo processado. Aguarde.');
 opening=true;let watchId='',request=null;
 const command=async(type,extra={})=>{
  const result=await chrome.runtime.sendMessage({type,route,requestId,...extra});
  if(!result?.ok)throw Error(result?.error||'O Chrome não confirmou a operação.');
  return result;
 };
 try{
  const e=resolveEntry(entry);
  const direct=e?directUrl(e):entry.direct;
  // Direct downloads work even when the original turn is virtualized or the tab
  // is not foregrounded. Only a definitively failed direct attempt can fall back.
  if(entry.download&&direct){
   try{const r=await command('ff-download-link',{url:direct,name:entry.name});return r.message;}
   catch(err){
    if(!e||!shown(e)||!(/Download interrompido|retornou uma página|Invalid URL|net::ERR|access denied|server failed|not found|forbidden|unauthorized/i.test(String(err.message))))throw err;
   }
  }
  if(!entry.download&&entry.url){await command('ff-open-link',{url:entry.url});return 'Link aberto no Chrome.';}
  if(!e||!shown(e))throw Error('O controle original não está disponível. Recarregue o chat.');
  if(!entry.download){e.click();return 'Link acionado no ChatGPT.';}
  const before=new Set(q(document,downloadControlSelector).filter(actualDownloadControl));
  before.previews=new Set(q(document,previewSelector).filter(shown));
  request={id:requestId,route,entry,before,tags:[],choice:null};previewRequest=request;
  const blob=blobUrl(e);
  const watcher=await command('ff-watch-download',{url:blob||entry.url,name:entry.name});watchId=watcher.watchId;
  const token=tagControl(e,request);
  const r=await command('ff-run-download',{watchId,token,blob});
  return r.message;
 }finally{
  if(request){for(const {e,token} of request.tags)if(e.getAttribute('data-ff-download-click')===token)e.removeAttribute('data-ff-download-click');if(previewRequest===request)previewRequest=null;}
  if(watchId)try{await command('ff-finish-download',{watchId});}catch{}
  opening=false;
 }
}
// Baseline pre-existing attachments when entering a route; do not download the history.
const assistantFileRoots='[data-message-author-role="assistant"],[data-author-role="assistant"],'+answerSelector;
const internalFilePath=/\/(?:backend-api\/(?:estuary\/content|files\/[^/]+\/download)|api\/library\/files\/[^/]+\/download)(?:\/|$)/i;
function autoFile(el){
 if(!publicVisible(el)||el.closest(commentarySelector)||el.closest('[data-message-author-role="user"],[data-author-role="user"],[data-message-content="user"],[data-testid="user-message"]'))return null;
 const name=fileName(el),href=el.getAttribute('href')||'';
 if(!name||!isDownload(el))return null;
 const direct=directUrl(el),actual=actualUrl(el);
 let internal=false;
 try{const u=new URL(actual||direct);internal=['chatgpt.com','chat.openai.com'].includes(u.hostname)&&internalFilePath.test(u.pathname);}catch{}
 const sandbox=/^(?:sandbox:|blob:|\/(?:mnt\/data|workspace)\/)/i.test(href)||/^https:\/\/(?:chatgpt\.com|chat\.openai\.com)\/(?:mnt\/data|workspace)\//i.test(href);
 if(!(sandbox||internal||el.hasAttribute('download')||el.hasAttribute('data-download-url')||libraryFileUrl(el)||openFile.test(linkLabel(el))||downloadWords.test(linkLabel(el))||/download|file-card|attachment/i.test(el.getAttribute('data-testid')||'')))return null;
 if(direct&&!/^https:\/\/(?:chatgpt\.com|chat\.openai\.com|[^/]+\.oaiusercontent\.com|[^/]+\.blob\.core\.windows\.net|[^/]+\.amazonaws\.com)\//i.test(direct))return null;
 // Prefer the actual file address or sandbox link over a generic card action.
 return {name,score:direct?4:sandbox?3:downloadWords.test(linkLabel(el))?2:1};
}
let autoRoute='',autoSeen=new Set(),autoFailures=new Map(),autoReady=false,autoRunning=false,autoTimer=0,autoDirty=true;
function autoCandidates(){
 const roots=topmost(q(document,assistantFileRoots).filter(e=>publicVisible(e)&&!e.closest(commentarySelector)&&!e.closest('[data-message-author-role="user"],[data-author-role="user"]')));
 const candidates=new Map();
 for(const root of roots){
  const wrapper=root.closest(wrappersSelector);
  const turn=messageId(root)||messageId(root.closest('[data-message-id]'))||wrapper?.getAttribute('data-testid')||wrapper?.getAttribute('data-virtualized-turn')||String(roots.indexOf(root));
  for(const el of linkCandidates(root)){
   const file=autoFile(el);if(!file)continue;
   const key=turn+'|'+file.name.toLowerCase();
   if(autoSeen.has(key))continue;
   const old=candidates.get(key);
   if(!old||file.score>old.score)candidates.set(key,{root,el,key,...file});
  }
 }
 return {roots,candidates:[...candidates.values()]};
}
async function autoScan(){
 if(autoRunning)return;
 const route=location.origin+location.pathname;
 if(autoRoute!==route){autoRoute=route;autoSeen=new Set();autoFailures=new Map();autoReady=false;}
 const {roots,candidates}=autoCandidates();
 if(!roots.length){if(document.querySelector('#prompt-textarea'))autoReady=true;return;}
 if(!autoReady){for(const x of candidates)autoSeen.add(x.key);autoReady=true;return;}
 if(opening||!candidates.length)return;
 const x=candidates.find(c=>(shown(c.el)||directUrl(c.el))&&(!autoFailures.has(c.key)||autoFailures.get(c.key).next<=Date.now()&&autoFailures.get(c.key).count<3));if(!x)return;
 autoRunning=true;let attempted=false,advance=false;
 const requestId='auto-'+crypto.randomUUID();
 try{
  const storageKey='ff-auto:'+route+':'+x.key;
  const prior=await chrome.storage.local.get(storageKey);if(prior[storageKey]){autoSeen.add(x.key);advance=true;return;}
  const grant=await chrome.runtime.sendMessage({type:'ff-auto-grant',route,requestId,key:storageKey});if(!grant?.ok){if(grant?.done){autoSeen.add(x.key);advance=true;}return;}
  if(oldRoute!==route)read(route);
  const id=linkId(x.el,x.root,x.key,{});if(!id)throw Error('Anexo indisponível');
  attempted=true;await open(id,route,requestId);await chrome.storage.local.set({[storageKey]:true});autoSeen.add(x.key);autoFailures.delete(x.key);advance=true;
 }catch(err){
  const message=String(err.message||err);
  // Retry confirmed failures, never blindly repeat a click whose result is unknown.
  const safe=!attempted||/interrompido|retornou uma página|Invalid URL|net::ERR|access denied|não autorizado|não permitiu automatizar|já há um clique|já há um link|controle original não está disponível|controle original indisponível|controle está coberto|fora da área visível|não está habilitado|anexo indisponível|endereço de arquivo inválido/i.test(message);
  const count=(autoFailures.get(x.key)?.count||0)+1;
  autoFailures.set(x.key,{count:safe?count:3,next:Date.now()+5000*count});
  advance=true;console.warn('FloatingChat download automático:',x.name,message);
 }
 finally{chrome.runtime.sendMessage({type:'ff-auto-release',requestId}).catch(()=>{});autoRunning=false;if(advance||autoDirty)scheduleAuto();}
}
function scheduleAuto(immediate=false){
 autoDirty=true;if(autoRunning)return;
 if(immediate===true){if(autoTimer)clearTimeout(autoTimer);autoTimer=0;autoDirty=false;autoScan().catch(console.warn);return;}
 if(autoTimer)return;
 autoTimer=setTimeout(()=>{autoTimer=0;autoDirty=false;autoScan().catch(console.warn);},700);
}
new MutationObserver(records=>{for(const r of records){const t=r.target.nodeType===1?r.target:r.target.parentElement;if(t?.closest(assistantFileRoots)||Array.from(r.addedNodes).some(n=>n.nodeType===1&&(n.matches(assistantFileRoots)||n.querySelector(assistantFileRoots)))){scheduleAuto();break;}}}).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['href','download','data-download-url','data-library-file-id','data-filename','data-file-name','aria-label','title','data-message-author-role','data-author-role','data-channel','data-testid']});
// The worker alarm already wakes the content script. Scan immediately instead
// of scheduling another timer which Chrome can throttle in background tabs.
chrome.runtime.onMessage.addListener((m,sender,reply)=>{if(m?.type==='ff-auto-scan'&&sender.id===chrome.runtime.id){scheduleAuto(true);reply({ok:true});}});
setInterval(scheduleAuto,15000);scheduleAuto(true);
window.FFConversation={read,open,roots:conversationRoots,invalidateTrees,treeCacheStats:()=>({...treeCacheStats,...historyStats}),iconStats:()=>({...iconStats})};
})();
