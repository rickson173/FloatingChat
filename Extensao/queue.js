(() => {
'use strict';
if (document.getElementById('ffcq-launcher')) return;
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s,r=document) => [...r.querySelectorAll(s)];
const now = () => Date.now();
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const visible = e => !!e && e.isConnected && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
const clean = s => String(s||'').replace(/\s+/g,' ').trim();
const editor = () => ['#prompt-textarea','[contenteditable="true"][data-composer-markdown]','[data-composer-body] [contenteditable="true"]','form [contenteditable="true"][role="textbox"]','form textarea'].map(s=>$(s)).find(visible);
function area(e=editor()) {return e?.closest('form') || e?.closest('[data-composer-body]') || e?.closest('[data-composer-layout]') || null;}
function label(e) {return clean([e.getAttribute('data-testid'),e.getAttribute('aria-label'),e.getAttribute('title'),e.textContent].join(' '));}
let activitySignalsCache=null,activitySignalsAt=0;
function readSignals(l=latest(),force=false){
 const t=now();
 if(!force&&activitySignalsCache&&t-activitySignalsAt<75)return activitySignalsCache;
 activitySignalsAt=t;activitySignalsCache=window.FFActivity.signals(l,composerScopes());
 return activitySignalsCache;
}
function busy(){return readSignals().hard;}
function composerScopes(e=editor()) {
 if(!e)return [];
 const selectors=['[data-composer-body]','[data-composer-layout]','[data-composer-input]','form'];
 return [...new Set(selectors.map(x=>e.closest(x)).filter(Boolean))];
}
function sendButton(e=editor()) {
 const scopes=composerScopes(e);const buttons=[...new Set(scopes.flatMap(r=>$$('button,[role="button"]',r)))].filter(visible);
 const exact=buttons.find(b=>[b.getAttribute('data-testid'),b.getAttribute('aria-label'),b.getAttribute('title'),b.textContent].some(t=>/^(?:send(?:[- ]button| message| prompt)?|enviar(?: mensagem| prompt)?|send now|enviar agora)[.!]?$/i.test(clean(t))));
 if(exact)return exact;
 const submits=buttons.filter(b=>b.matches('button[type="submit"]')&&!/stop|parar|cancel|interromper/i.test(label(b)));
 return submits.length===1?submits[0]:null;
}
const enabled = b => visible(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true';
function value(e=editor()) {return clean(e?.value ?? e?.innerText ?? e?.textContent ?? '');}
function latest() {
 let nodes=window.FFConversation.roots();
 const userRole='[data-message-author-role="user"],[data-author-role="user"],[data-message-content="user"],[data-testid="user-message"],[data-testid="user-message-content"],[data-message-type="user"],[data-message-content="prompt"]';
 let first=nodes.length-1;
 for(let i=nodes.length-1;i>=Math.max(0,nodes.length-10);i--){
  if(nodes[i].matches(userRole)||$(userRole,nodes[i])||/^(?:voc[eê]|usu[aá]rio|utilizador|you)\s+(?:disse|said)/i.test(clean(nodes[i].innerText||nodes[i].textContent))){first=i;break;}
 }
 const activityRoots=nodes.slice(Math.max(0,first));
 const el=nodes.at(-1);
 if(!el)return {el:null,key:'',text:'',count:0,state:''};
 const values=activityRoots.flatMap(r=>[r,...$$('[data-talvt-turn-state],[data-turn-state],[data-message-status]',r)]).flatMap(n=>['data-talvt-turn-state','data-turn-state','data-message-status'].map(a=>n.getAttribute(a))).filter(Boolean);
 const latestValues=[el,...$$('[data-talvt-turn-state],[data-turn-state],[data-message-status]',el)].flatMap(n=>['data-talvt-turn-state','data-turn-state','data-message-status'].map(a=>n.getAttribute(a))).filter(Boolean);
 const state=latestValues.find(v=>window.FFActivity.activeState.test(v))||latestValues.find(v=>window.FFActivity.doneState.test(v))||values.find(v=>window.FFActivity.activeState.test(v))||latestValues[0]||'';
 return {el,activityRoots,key:el.getAttribute('data-accepted-prompt-id')||$('[data-accepted-prompt-id]',el)?.getAttribute('data-accepted-prompt-id')||el.getAttribute('data-message-id')||el.getAttribute('data-virtualized-turn')||el.getAttribute('data-testid')||String(nodes.length),text:clean(el.innerText||el.textContent),count:nodes.length,state};
}
function snapshot(){const l=latest();return {key:l.key,text:l.text,count:l.count,state:l.state};}
function fingerprint(s){return [s.key,s.count,s.state,s.text].join('|');}
function explicitDone(l=latest()){
 if(/^(?:complete|completed|finished|done|success|succeeded|settled)$/i.test(l.state))return true;
 return !!l.el && $$('button,[role="button"]',l.el).some(b=>visible(b)&&/\b(?:copy response|copy answer|good response|bad response|regenerate response|copiar resposta|boa resposta|resposta ruim|regenerar resposta)\b/i.test(label(b)));
}
function attached(l=latest()){return !!l.el && $$('a[href], [role="link"],button',l.el).some(e=>/\.(zip|rar|7z|pdf|docx|xlsx|pptx|apk|exe|txt|csv)(?:\b|$)|baixar (?:arquivo|anexo)|download (?:file|attachment)/i.test(label(e)+' '+(e.getAttribute('href')||'')));}
function composerScope(){const e=editor();return e?.closest('form')||e?.closest('[data-composer-layout]')||area(e);}
function attachmentEvidence(names=[]){
 const scopes=composerScopes();let controls=0, previews=0, named=0;
 for(const r of scopes){
  const removes=$$('button,[role="button"]',r).filter(e=>visible(e)&&[e.getAttribute('aria-label'),e.getAttribute('title'),e.getAttribute('data-testid')].some(t=>/^(?:remove|remover|excluir|retirar|delete)(?:$|[ -].*)/i.test(clean(t)))&&!/clear (?:text|draft)|limpar (?:texto|rascunho)|remove (?:tool|model)|remover (?:ferramenta|modelo)/i.test(label(e)));
  // Generic remove buttons count only inside an attachment-like element or alongside an image.
  const verified=removes.filter(e=>/attachment|file|image|anexo|arquivo|imagem|\.(?:png|jpe?g|webp|gif|bmp)/i.test(label(e))||e.closest('[data-testid*="attachment" i],[data-testid*="file-preview" i],[data-testid*="upload" i]')||e.parentElement?.querySelector('img')||e.parentElement?.parentElement?.querySelector('img'));
  controls=Math.max(controls,verified.length);
  const imgs=$$('img',r).filter(e=>visible(e)&&((e.getAttribute('src')||'').startsWith('blob:')||(e.getAttribute('src')||'').startsWith('data:image/')||e.closest('[data-testid*="attachment" i],[data-testid*="file-preview" i],[data-testid*="upload" i]')));
  previews=Math.max(previews,imgs.length);
  const labels=$$('[title],[aria-label],[alt]',r).filter(e=>visible(e)&&!editor()?.contains(e)).map(e=>[e.title,e.getAttribute('aria-label'),e.getAttribute('alt')].join(' ')).join('\n').toLowerCase();
  named=Math.max(named,new Set(names.filter(n=>n&&labels.includes(n.toLowerCase())).map(n=>n.toLowerCase())).size);
 }
 return {count:Math.max(controls,previews,named),controls,previews,named};
}
function composerAttachmentCount(){return attachmentEvidence().count;}
let imageBatch=null, imageRecovery=null;
function recoverable(){if(!imageRecovery)return false;const l=snapshot();if(imageRecovery.route!==tabRoute()||l.key!==imageRecovery.baseline.key||l.count!==imageRecovery.baseline.count||busy()){imageRecovery=null;return false;}return initialized&&!running&&!inFlight;}
function imageDebug(names=[]){const a=attachmentEvidence(names),b=sendButton();return `Anexos detectados: ${a.count}; botão: ${!b?'não encontrado':enabled(b)?'liberado':'bloqueado'}.`;}
function insertImageText(text){const e=editor();if(!e)throw Error('Editor não encontrado.');if(value(e)===clean(text))return;if(value(e))throw Error('Rascunho alterado na aba original.');if(!text)return;e.focus({preventScroll:true});if(e instanceof HTMLTextAreaElement||e instanceof HTMLInputElement){const proto=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,text);e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:text}));}else document.execCommand('insertText',false,text);}
function acceptImageChunk(m){
 if(!imageBatch||imageBatch.id!==m.id||imageBatch.route!==route||route!==tabRoute())throw Error('Transferência de imagens inválida.');
 if(!Number.isInteger(m.index)||m.index<0||m.index>=imageBatch.count||!Number.isInteger(m.length)||m.length<1||m.length>20*1024*1024||!Number.isInteger(m.offset)||m.offset<0||typeof m.data!=='string'||m.data.length>270000||!/^image\/(?:png|jpeg|webp|gif|bmp)$/.test(m.mime)||typeof m.name!=='string'||m.name.length>255)throw Error('Imagem inválida.');
 let f=imageBatch.files[m.index];if(!f){if(m.offset!==0)throw Error('Bloco fora de ordem.');f={name:m.name,mime:m.mime,length:m.length,received:0,parts:[]};imageBatch.files[m.index]=f;}
 if(f.received!==m.offset||f.length!==m.length||f.name!==m.name||f.mime!==m.mime)throw Error('Bloco fora de ordem.');
 const bytes=Uint8Array.from(atob(m.data),c=>c.charCodeAt(0));if(!bytes.length||f.received+bytes.length>f.length||imageBatch.total+bytes.length>20*1024*1024)throw Error('Limite de imagens excedido.');
 f.parts.push(bytes);f.received+=bytes.length;imageBatch.total+=bytes.length;
}
async function uploadAndSendImages(text,batch,resume=false){
 const old=resume?imageRecovery:null;
 if(busy()||running||inFlight)throw Error('Chat ocupado. Confira a aba original.');
 if(resume){if(!recoverable()||!old||old.text!==text)throw Error('O rascunho mudou. Confira a aba original.');}
 else {if(value()||composerAttachmentCount()||imageRecovery)throw Error('Há um rascunho ou anexos na aba original. Confira antes de enviar.');if(!batch||batch.files.filter(f=>f&&f.received===f.length).length!==batch.count)throw Error('Transferência de imagens incompleta.');}
 const ticket=generation,r=route;if(!editor()||!area())throw Error('Editor não encontrado.');
 const names=resume?old.names:batch.files.map(f=>f.name), count=resume?old.count:batch.count;
 const baseline=resume?old.baseline:snapshot();let injected=resume, clicked=false;
 running=true;singleRun=true;phase='sending';note=resume?'Confirmando envio dos anexos existentes…':'Anexando imagens…';render();
 const check=()=>{if(ticket!==generation||r!==tabRoute()||!running||busy()||!editor())throw Error('O chat foi alterado. Confira a aba original.');};
 try{
  if(!resume){
   const dt=new DataTransfer();for(const f of batch.files)dt.items.add(new File(f.parts,f.name,{type:f.mime}));
   const e=editor();e.focus({preventScroll:true});
   const candidates=[...new Set(composerScopes(e).flatMap(x=>$$('input[type="file"]',x)))].filter(x=>!x.disabled&&(!x.accept||/image|png|jpg|jpeg|\*/i.test(x.accept)));
   const input=candidates.find(x=>x.multiple)||(batch.count===1?candidates[0]:null);
   injected=true;
   if(input){input.files=dt.files;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
   else e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true,composed:true}));
   await sleep(500);
  }
  // The editor can be recreated as attachments appear. Insert text into the current editor, not a stale node.
  const deadline=now()+65000;let stableSince=0,button=null;
  while(now()<deadline){
   check();insertImageText(text);const evidence=attachmentEvidence(names);const b=sendButton();
   if(value()===clean(text)&&enabled(b)&&(resume||evidence.count>=count)){
    if(!stableSince||button!==b){stableSince=now();button=b;}
    if(now()-stableSince>=1000)break;
   }else{stableSince=0;button=null;}
   note='Preparando envio. '+imageDebug(names);await sleep(350);
  }
  check();const b=sendButton();if(!stableSince||now()-stableSince<1000||b!==button||!enabled(b)||value()!==clean(text)||(!resume&&attachmentEvidence(names).count<count))throw Error('Envio não liberado. '+imageDebug(names)+' Confira a aba original.');
  watch=newWatch();const before=watch.baseline;clicked=true;imageRecovery=null;b.click();phase='waiting';note='Aguardando confirmação do envio…';render();scheduleNativePush(0,true);
  const confirmUntil=now()+20000;let accepted=false;while(now()<confirmUntil){if(ticket!==generation||r!==tabRoute())throw Error('Conversa alterada após o clique. Confira o envio.');const l=snapshot();if(!value()&&(busy()||l.key!==before.key||l.count!==before.count)){accepted=true;break;}await sleep(300);}
  if(!accepted)throw Error('Clique realizado, mas o envio não foi confirmado. Confira a conversa; não reenvie automaticamente.');
 }catch(err){if(ticket===generation){if(injected&&!clicked&&r===tabRoute())imageRecovery={route:r,baseline,text,names,count};pause(err.message); }throw err;}
}
const keyPrefix='ffcq03:';
let tabKey;try{tabKey=sessionStorage.getItem('ffcq.tab');if(!tabKey){tabKey=crypto.randomUUID();sessionStorage.setItem('ffcq.tab',tabKey);}}catch{tabKey=crypto.randomUUID();}
let singleRun=false;
let storageKey='', route='', queue=[], delay=30, pauseFiles=false, running=false, phase='paused', note='Adicione tarefas e clique em Iniciar.', inFlight=null, watch=null, initialized=false, locked=false, pip=null, embedded=false, lastTick=0, finishedAt=0, generation=0, attachmentHint='';
const tabRoute=()=>location.origin+location.pathname;
const base=()=>({queue,delay,pauseFiles});
async function save(){if(storageKey)try{await chrome.storage.local.set({[storageKey]:base()});}catch(e){console.warn('FF Queue storage',e);}}
async function load(){const ticket=++generation;running=false;singleRun=false;phase='paused';watch=null;inFlight=null;initialized=false;currentPreview='';responseSignature=null;route=tabRoute();storageKey=keyPrefix+tabKey+':'+route;try{const s=(await chrome.storage.local.get(storageKey))[storageKey]||{};if(ticket!==generation)return;queue=Array.isArray(s.queue)?s.queue:[];delay=Math.max(5,Math.min(300,Number(s.delay)||30));pauseFiles=!!s.pauseFiles;for(const q of queue)if(q.status==='sending'||q.status==='waiting')q.status='review';note=queue.some(q=>q.status==='review')?'Envio anterior incerto. Revise a tarefa antes de continuar.':'Fila pausada. Clique em Iniciar quando quiser.';initialized=true;await save();renderQueue();render();}catch(e){note='Não foi possível carregar a fila.';render();}}
const launcher=document.createElement('button');launcher.id='ffcq-launcher';launcher.textContent='Chat flutuante';launcher.title='FloatingChat Queue';Object.assign(launcher.style,{position:'fixed',bottom:'88px',right:'16px',zIndex:'2147483646',background:'#212121',color:'#ececec',border:'1px solid #454545',borderRadius:'12px',padding:'10px 14px',font:'600 13px system-ui',cursor:'pointer',boxShadow:'0 4px 20px #0005'});launcher.hidden=true;launcher.style.display="none";document.body.append(launcher);
const host=document.createElement('div');host.id='ffcq-panel';const root=host.attachShadow({mode:'open'});root.innerHTML=`<style>
:host{display:block;height:100%;color:#ececec;font:14px/1.5 system-ui,sans-serif;box-sizing:border-box;color-scheme:dark;background:transparent;overflow:hidden}*{box-sizing:border-box} [hidden]{display:none!important} button,textarea,input{font:inherit;color:inherit}button{border:0;cursor:pointer;background:transparent}button:disabled{opacity:.35;cursor:default}button:focus-visible,textarea:focus-visible,input:focus-visible{outline:2px solid #858585;outline-offset:2px}button:hover:not(:disabled){background:#ffffff13} .shell{height:100%;position:relative;display:flex;flex-direction:column;overflow:hidden;border:1px solid #404040;border-radius:24px;background:rgba(33,33,33,.96);padding:0 12px 11px;isolation:isolate} .head{display:flex;align-items:center;gap:8px;padding:10px 4px 5px;min-height:34px;font-size:12px;color:#a5a5a5} .head .state{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1} .dot{width:6px;height:6px;border-radius:50%;background:#767676;flex:none}.on .dot{background:#a3d6b1}.icon{display:inline-grid;place-items:center;border-radius:50%;height:32px;width:32px;padding:0;flex:none;position:relative}.icon svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.small{width:26px;height:26px}.response{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#505050 transparent;padding:8px 8px 15px;white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.65 system-ui,sans-serif;user-select:text}.answer+.answer{margin-top:20px;border-top:1px solid #383838;padding-top:18px}.empty{color:#9b9b9b;font-size:13px}.composer{flex:none;background:rgba(49,49,49,.90);border:1px solid #424242;border-radius:23px;padding:10px 10px 8px;box-shadow:0 4px 14px #0002;display:flex;flex-direction:column;gap:3px}.composer textarea{border:0;background:transparent;resize:none;width:100%;min-height:40px;max-height:128px;outline:none!important;padding:2px 6px;line-height:1.5}.composer textarea::placeholder{color:#a3a3a3}.actions{display:flex;align-items:center;justify-content:flex-end;gap:8px}.send{background:#ececec;color:#212121;width:34px;height:34px}.send:hover:not(:disabled){background:#fff}.plus{border:1px solid #575757;width:34px;height:34px}.badge{position:absolute;top:-4px;right:-5px;background:#dedede;color:#212121;border-radius:10px;min-width:16px;height:16px;padding:0 3px;font-size:10px;line-height:16px}.queueview{position:absolute;inset:0;display:flex;flex-direction:column;gap:12px;padding:16px;background:#212121;border-radius:23px;z-index:2}.qhead{display:flex;align-items:center;gap:8px}.qhead strong{font-size:16px;flex:1}.qhead .sub{color:#aaa;font-size:12px}.jobs{flex:1;min-height:0;overflow:auto;scrollbar-width:thin;display:flex;flex-direction:column;gap:8px}.job{background:#2c2c2c;border:1px solid #3d3d3d;border-radius:13px;padding:10px}.jobtext{white-space:pre-wrap;overflow-wrap:anywhere;max-height:110px;overflow:auto}.tag{font-size:11px;color:#b0b0b0;margin-bottom:4px}.job .controls{display:flex;justify-content:flex-end;gap:3px;margin-top:5px;flex-wrap:wrap}.job button,.textbtn{padding:5px 8px;border-radius:8px;font-size:12px;color:#d4d4d4}.primary{background:#ececec;color:#212121!important;font-weight:600;border-radius:20px;padding:8px 14px;font-size:13px}.primary:hover:not(:disabled){background:#fff}.qactions{display:flex;align-items:center;justify-content:space-between;gap:8px}.qactions>div{display:flex;gap:5px}.qdraft{background:#2c2c2c;border:1px solid #444;border-radius:15px;padding:10px;resize:vertical;min-height:65px;width:100%}.settings{font-size:12px;color:#aaa}.settings summary{cursor:pointer}.settings label{display:block;margin-top:7px}.settings input[type=number]{width:56px;border:1px solid #555;background:#303030;border-radius:6px;padding:2px 4px}.qnote{font-size:12px;color:#b5b5b5;overflow-wrap:anywhere}.warn{color:#f0c39c}
</style><div class="shell"><div class="head" id="status"><span class="dot"></span><span id="note" class="state" role="status"></span><button class="icon small" id="close" title="Fechar painel" aria-label="Fechar painel">×</button></div><div class="response" id="response" aria-label="Respostas do ChatGPT"></div><div class="composer"><textarea id="draft" rows="2" placeholder="Pergunte alguma coisa" aria-label="Mensagem"></textarea><div class="actions"><button class="icon plus" id="add" title="Adicionar à fila / abrir tarefas" aria-label="Adicionar à fila ou abrir tarefas"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span class="badge" id="badge" hidden></span></button><button class="icon send" id="send" title="Enviar mensagem" aria-label="Enviar mensagem"><svg viewBox="0 0 24 24"><path d="M12 19V5m-6 6 6-6 6 6" stroke-width="2.4"/></svg></button></div></div><section class="queueview" id="queueview" hidden><div class="qhead"><button class="icon" id="back" title="Voltar ao chat" aria-label="Voltar ao chat"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button><strong>Tarefas</strong><span class="sub" id="count"></span></div><div class="qnote" id="qnote" role="status"></div><div class="jobs" id="jobs"></div><textarea class="qdraft" id="qdraft" placeholder="Próxima tarefa…" aria-label="Próxima tarefa"></textarea><div class="qactions"><div><button class="textbtn" id="start">Iniciar</button><button class="textbtn" id="pause">Pausar</button></div><button class="primary" id="qadd">Adicionar</button></div><details class="settings"><summary>Opções</summary><label>Intervalo após resposta: <input id="delay" type="number" min="5" max="300" value="30"> s</label><label><input id="files" type="checkbox"> Pausar se houver anexo</label><button class="textbtn" id="clearDone">Limpar concluídas</button><button class="textbtn" id="copy">Copiar última resposta</button><button class="textbtn" id="chat">Abrir chat original</button></details></section></div>`;
const ui=id=>root.getElementById(id);
const tr=window.FFLocale?.t||((s)=>s), trMessage=window.FFLocale?.message||tr;
// Capture only static, extension-authored DOM labels before any messages are rendered.
const fixedLabels=[];
for(const el of root.querySelectorAll('[title],[aria-label],[placeholder]'))for(const attr of ['title','aria-label','placeholder'])if(el.hasAttribute(attr))fixedLabels.push([el,attr,el.getAttribute(attr)]);
for(const el of root.querySelectorAll('.qhead strong,.qactions button,.settings summary,.settings label,.settings button'))for(const node of el.childNodes)if(node.nodeType===3)fixedLabels.push([node,null,node.nodeValue]);
function localizePanel(){
 for(const [node,attr,original] of fixedLabels) {
  if(attr)node.setAttribute(attr,tr(original));
  else {const lead=original.match(/^\s*/)[0],tail=original.match(/\s*$/)[0];node.nodeValue=lead+tr(original.trim())+tail;}
 }
 launcher.textContent=tr('Chat flutuante');responseSignature=null;
}

let currentPreview='';let responseSignature=null;
// New UI variants can wrap a user prompt and assistant answer in the same virtualized turn.
// Only display a positive assistant-role match or the part after the explicit assistant label.
function assistantText(el){
 if(!el)return '';
 const explicit=el.matches?.('[data-message-author-role="assistant"],[data-author-role="assistant"]')?[el]:$$('[data-message-author-role="assistant"],[data-author-role="assistant"]',el);
 if(explicit.length)return explicit.map(e=>(e.innerText||e.textContent||'').trim()).filter(Boolean).join('\n\n');
 const text=(el.innerText||el.textContent||'').trim();
 const marker=/(?:^|\n)[ \t]*(?:O[ \t]+)?ChatGPT[ \t]+(?:disse|said|respondeu|responded)[ \t]*[:：][ \t]*/im;
 const hit=marker.exec(text)||/(?:^|\s)(?:O\s+)?ChatGPT\s+(?:disse|said|respondeu|responded)\s*[:：]\s*/i.exec(text);if(!hit)return '';
 return text.slice(hit.index+hit[0].length).trim();
}
function renderAnswers(){
 let nodes=$$('[data-virtualized-turn]');if(!nodes.length)nodes=$$('[data-testid^="conversation-turn"], [data-talvt-turn-state]');if(!nodes.length)nodes=$$('[data-message-author-role="assistant"],[data-author-role="assistant"]');
 // Use stable keys where possible; display visible history in page order. Do not retain stale turns across navigation.
 const answers=[];for(const el of nodes){const a=assistantText(el);if(a&&!answers.includes(a))answers.push(a);}
 currentPreview=answers.at(-1)||'';const sig=JSON.stringify(answers);if(sig===responseSignature)return;responseSignature=sig;
 const r=ui('response'),bottom=r.scrollHeight-r.scrollTop-r.clientHeight<40||!r.childElementCount;const top=r.scrollTop;r.replaceChildren();
 if(!answers.length){const x=r.ownerDocument.createElement('div');x.className='empty';x.textContent=tr(busy()?'Aguardando resposta…':'As respostas aparecem aqui.');r.append(x);}else for(const a of answers){const x=r.ownerDocument.createElement('div');x.className='answer';x.textContent=a;r.append(x);}
 r.scrollTop=bottom?r.scrollHeight:top;
}
function render(){const b=busy();let status=note;if(running&&phase==='cooldown')status=`Próxima em ${Math.max(0,Math.ceil((finishedAt+delay*1000-now())/1000))} s`;const pending=queue.filter(q=>['pending','review','sending','waiting'].includes(q.status)).length;let main=b?'Respondendo…':running?phase==='cooldown'?status:'Em andamento…':queue.some(q=>q.status==='review')?'Revisar fila':pending?'Fila pausada':'';ui('status').hidden=!main&&!embedded;ui('close').hidden=!embedded;ui('note').textContent=trMessage(main);ui('note').title=trMessage(status);ui('qnote').textContent=trMessage(status);ui('status').classList.toggle('on',running||b);ui('start').disabled=!initialized||running||!queue.some(q=>q.status==='pending'||q.status==='waiting');ui('pause').disabled=!running;ui('count').textContent=pending?(window.FFLocale?.language()==='en'?`${pending} pending`:`${pending} pendente${pending===1?'':'s'}`):tr('Nenhuma pendência');ui('badge').hidden=!pending;ui('badge').textContent=pending>99?'99+':pending;ui('delay').disabled=running;ui('files').disabled=running;if(root.activeElement!==ui('delay'))ui('delay').value=delay;ui('files').checked=pauseFiles;ui('send').disabled=!initialized||b||running||!!inFlight||!!value()||!ui('draft').value.trim();if(embedded||(pip&&!pip.closed))renderAnswers();}
function renderQueue(){const p=ui('jobs');p.replaceChildren();const names={pending:'Aguardando',sending:'Enviando',waiting:'Respondendo',review:'Revisar envio'};const active=queue.filter(q=>q.status!=='done');if(!active.length){const e=p.ownerDocument.createElement('div');e.className='empty';e.textContent=tr('Nenhuma tarefa na fila.');p.append(e);return;}queue.forEach((q,i)=>{if(q.status==='done')return;const d=p.ownerDocument,row=d.createElement('div');row.className='job';const tag=d.createElement('div');tag.className='tag';tag.textContent=`${active.indexOf(q)+1} · ${tr(names[q.status]||q.status)}`;const t=d.createElement('div');t.className='jobtext';t.textContent=q.text;row.append(tag,t);const controls=d.createElement('div');controls.className='controls';const btn=(s,fn)=>{const b=d.createElement('button');b.textContent=tr(s);b.onclick=fn;controls.append(b);return b;};if(q.status==='pending'){btn('Editar',()=>{if(ui('qdraft').value.trim())return;ui('qdraft').value=q.text;queue.splice(i,1);save();renderQueue();render();});btn('↑',()=>move(i,-1));btn('↓',()=>move(i,1));btn('Excluir',()=>{queue.splice(queue.indexOf(q),1);save();renderQueue();render();});}if(q.status==='review'){btn('Excluir',()=>{if(!running&&(pip||window).confirm(tr('Descartar tarefa incerta sem reenviar?'))){queue.splice(queue.indexOf(q),1);save();renderQueue();render();}});btn('Concluída',()=>{if(!running){q.status='done';save();renderQueue();render();}});btn('Recolocar',()=>{if(!running&&(pip||window).confirm(tr('Confira no chat se a mensagem não foi enviada. Recolocar na fila?'))){q.status='pending';save();renderQueue();render();}});}row.append(controls);p.append(row);});}
function move(i,d){const j=i+d;if(j<0||j>=queue.length||queue[i]?.status!=='pending'||queue[j].status!=='pending')return;[queue[i],queue[j]]=[queue[j],queue[i]];save();renderQueue();}
function openQueue(){ui('queueview').hidden=false;renderQueue();render();}
// Adding a task never starts a stopped queue. A running queue may finish its current turn and continue normally.
async function enqueueDeferred(text){
 queue.push({id:crypto.randomUUID(),text,status:'pending'});
 if(running&&(phase==='sending'||phase==='waiting')&&!queue.some(q=>q.status==='review'))singleRun=false;
 if(!running&&!inFlight)note='Tarefa guardada. Clique em Iniciar para executar a fila.';
 await save();renderQueue();render();
}
function addFrom(field){if(!initialized)return false;const text=field.value.trim();if(!text)return false;field.value='';enqueueDeferred(text);return true;}
function direct(){if(ui('send').disabled)return;const text=ui('draft').value.trim();if(!text)return;queue.unshift({id:crypto.randomUUID(),text,status:'pending'});ui('draft').value='';singleRun=true;save();renderQueue();start();}
function pause(message,uncertain=false){running=false;phase=(!uncertain&&inFlight&&watch&&phase==='waiting')?'waiting':'paused';note=message;if(uncertain&&inFlight){inFlight.status='review';inFlight=null;watch=null;save();renderQueue();}render();}
function newWatch(l=snapshot(),saw=busy()){return {baseline:l,last:fingerprint(l),changedAt:now(),since:now(),sawBusy:saw,changed:false,accepted:false};}
async function start(){if(!initialized||running)return;if(!singleRun&&queue.some(q=>q.status==='review')){note='Resolva as tarefas com envio incerto antes de iniciar.';render();return;}if(!queue.some(q=>q.status==='pending')&&!inFlight){note='Adicione uma tarefa.';render();return;}if(!editor()){note='Editor do ChatGPT não encontrado.';render();return;}running=true;if(inFlight&&watch){phase='waiting';note='Aguardando a resposta da tarefa enviada.';}else if(busy()){watch=newWatch();phase='waiting';note='Aguardando a resposta que já está em andamento.';}else{phase='ready';note='Preparando a próxima tarefa.';}render();await tick(true);}
async function send(q){let attempted=false;const ticket=generation;const e=editor();if(!e||busy()||value(e)||composerAttachmentCount()||imageRecovery){pause('Editor ocupado ou com rascunho/anexos. Confira o chat.');return;}if(!area(e)){pause('Não foi possível identificar o editor com segurança.');return;}inFlight=q;watch=newWatch();q.status='sending';phase='sending';await save();renderQueue();render();if(ticket!==generation||tabRoute()!==route||!running){if(ticket===generation){q.status='pending';inFlight=null;watch=null;pause('Envio interrompido antes da inserção.');await save();renderQueue();}return;}try{
 if(document.hidden&&nativePort){
 attempted=true;const result=await chrome.runtime.sendMessage({type:'ff-background-send',route,text:q.text});
 if(result?.safeToRetry===true)attempted=false;
 if(!result?.ok)throw Error(result?.error||'Envio em segundo plano não confirmado.');
 }else{
 e.focus({preventScroll:true});if(!e.isConnected||value(e)||busy())throw Error('Editor indisponível antes da inserção.');attempted=true;if(e instanceof HTMLTextAreaElement||e instanceof HTMLInputElement){const proto=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,q.text);e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:q.text}));}else{const ok=document.execCommand('insertText',false,q.text);if(!ok&&value(e)!==clean(q.text))throw Error('O navegador não aceitou a inserção.');}
 let b=null;for(let i=0;i<12;i++){await sleep(250);if(ticket!==generation||tabRoute()!==route)return;if(!running||busy()||value(e)!==clean(q.text))throw Error('Editor alterado ou envio pausado.');b=sendButton(e);if(enabled(b))break;}if(!enabled(b))throw Error('Botão Enviar não reconhecido.');b.click(); }
 q.status='waiting';phase='waiting';note='Mensagem enviada; aguardando confirmação e resposta.';await save();renderQueue();render();scheduleNativePush(0,true);
 }catch(err){if(ticket===generation){if(!attempted){q.status='pending';inFlight=null;watch=null;pause(err.message+' Nenhum texto inserido; tarefa pendente.');await save();renderQueue();}else pause(err.message+' Confira o chat; não haverá reenvio automático.',true);}}}
async function tick(force=false){if(locked||!initialized)return;const t=now();if(!force&&t-lastTick<300)return;lastTick=t;locked=true;try{
 if(tabRoute()!==route){imageBatch=null;imageRecovery=null;await load();return;}
 if(!running&&!(phase==='waiting'&&inFlight&&watch)){if(embedded||pip)render();return;}
 if(phase==='ready'){if(busy()){watch=newWatch();phase='waiting';note='Aguardando geração em andamento.';}else{const q=queue.find(q=>q.status==='pending');if(!q){pause('Todas as tarefas foram concluídas.');return;}await send(q);}return;}
 if(phase==='waiting'&&watch){const l=snapshot(),f=fingerprint(l),b=busy();if(b)watch.sawBusy=true;if(f!==watch.last){watch.last=f;watch.changedAt=t;watch.changed=true;}
 if(inFlight&&!watch.accepted){const newTurn=l.key!==watch.baseline.key||l.count!==watch.baseline.count;watch.accepted=(!value()&&(watch.sawBusy||newTurn||watch.changed));if(!watch.accepted&&t-watch.since>25000){pause('O envio não foi confirmado.',true);return;}}
 const quiet=t-watch.changedAt;const positivelyDone=(explicitDone()||readSignals(l).composerIdle)&&(watch.changed||watch.sawBusy||watch.accepted);const estimatedDone=watch.sawBusy&&watch.changed&&quiet>=15000;const canFinish=(!inFlight||watch.accepted)&&!b&&!value()&&!!editor()&&quiet>=(singleRun&&positivelyDone?700:8000)&&(positivelyDone||estimatedDone);
 if(canFinish){const hadFile=attached();if(inFlight){inFlight.status='done';inFlight=null;await save();renderQueue();}watch=null;finishedAt=t;if(!running||singleRun){singleRun=false;pause(queue.some(q=>q.status==='pending')?'Resposta concluída. Fila pausada.':'Resposta concluída.');return;}if(!queue.some(q=>q.status==='pending')){pause('Fila concluída.');return;}if(hadFile&&pauseFiles){pause('Resposta com anexo. Confira o arquivo antes de continuar.');return;}phase='cooldown';note='Resposta concluída; intervalo antes da próxima tarefa.';}
 else if(t-watch.since>30*60*1000){pause('Não foi possível confirmar o fim da resposta. Revise o chat.',!!inFlight);return;}else note=b?'ChatGPT está respondendo…':'Aguardando confirmação de conclusão…';
 }else if(phase==='cooldown'&&t>=finishedAt+delay*1000){if(busy()||value()){pause('Há nova geração ou rascunho no chat. Confira antes de continuar.');return;}phase='ready';}
 render();
 }catch(err){pause('Erro no monitor: '+err.message,!!inFlight);}finally{locked=false;}}
function embed(){embedded=true;host.style.cssText='position:fixed;right:16px;bottom:145px;width:min(390px,calc(100vw - 32px));height:min(650px,calc(100vh - 160px));z-index:2147483647;border-radius:24px;overflow:hidden;box-shadow:0 8px 40px #0009;background:transparent;';document.body.append(host);note='Modo interno: Picture-in-Picture indisponível. '+note;render();}
function openBrowserPanel(){return (async()=>{if(pip&&!pip.closed){pip.focus();return;}if(embedded){host.remove();embedded=false;return;}try{if(!window.documentPictureInPicture)throw Error('PiP indisponível');pip=await window.documentPictureInPicture.requestWindow({width:400,height:620});pip.document.title='ChatGPT';pip.document.documentElement.style.cssText='margin:0;height:100%;background:#111111;color-scheme:dark';pip.document.body.style.cssText='margin:0;height:100%;box-sizing:border-box;padding:6px;overflow:hidden;background:#111111;color-scheme:dark';host.style.cssText='height:100%;width:100%;border-radius:24px;overflow:hidden;background:transparent;';pip.document.body.append(host);pip.addEventListener('pagehide',()=>{pip=null;host.remove();},{once:true});render();}catch(e){embed();}})();}
ui('close').onclick=()=>{if(pip&&!pip.closed)pip.close();else{host.remove();embedded=false;}};
ui('chat').onclick=()=>{window.focus();};
ui('add').onclick=()=>{addFrom(ui('draft'));openQueue();};ui('back').onclick=()=>{ui('queueview').hidden=true;ui('draft').focus();};ui('qadd').onclick=()=>addFrom(ui('qdraft'));ui('send').onclick=direct;ui('start').onclick=()=>{singleRun=false;start();};ui('pause').onclick=()=>pause('Fila pausada. A resposta atual continua.');
ui('clearDone').onclick=()=>{queue=queue.filter(q=>q.status!=='done');save();renderQueue();render();};
ui('delay').onchange=()=>{if(!running){delay=Math.max(5,Math.min(300,Number(ui('delay').value)||30));save();render();}};ui('files').onchange=()=>{if(!running){pauseFiles=ui('files').checked;save();}};
ui('copy').onclick=async()=>{try{await (pip?.navigator||navigator).clipboard.writeText(currentPreview);}catch{note='Não foi possível copiar; selecione o texto manualmente.';render();}};
ui('draft').addEventListener('input',render);ui('draft').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();direct();}});ui('qdraft').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();addFrom(ui('qdraft'));}});
// Manual submission while the queue is running pauses automation to prevent mixed turns.
document.addEventListener('keydown',e=>{if(e.isTrusted&&running&&e.key==='Enter'&&!e.shiftKey&&editor()?.contains(e.target)){pause('Envio manual detectado. Fila pausada.',!!inFlight);}},true);
document.addEventListener('click',e=>{if(e.isTrusted&&running&&sendButton()?.contains(e.target)){pause('Envio manual detectado. Fila pausada.',!!inFlight);}},true);
// Observe the chat region and composer separately. The discovery observer only
// notices replacement of these regions, not individual text/style mutations.
let observedChat=null, observedComposer=null;
const composerSelector='form,[data-composer-body],[data-composer-layout]';
const chatObserver=new MutationObserver(records=>{
 if(!nativePort&&!running&&!embedded&&!pip)return;
 window.FFConversation.invalidateTrees(records);
 let changed=false;
 for(const m of records){const e=m.target.nodeType===1?m.target:m.target.parentElement;
  if(!e||e.closest('#ffcq-panel,#ffcq-launcher')||observedComposer?.contains(e)||e.closest(composerSelector))continue;
  changed=true;break;
 }
 if(changed){activitySignalsCache=null;conversationDirty=true;scheduleNativePush(180);}
});
const composerObserver=new MutationObserver(()=>{if(!nativePort&&!running&&!embedded&&!pip)return;activitySignalsCache=null;scheduleNativePush(90);});
const chatAttributes=['aria-label','title','aria-live','aria-hidden','aria-expanded','aria-busy','aria-current','aria-valuenow','aria-valuemin','aria-valuemax','value','max','hidden','role','data-state','data-status','data-testid','data-talvt-turn-state','data-turn-state','data-message-status','data-is-streaming','data-streaming','data-is-generating','data-message-author-role','data-author-role','data-message-type','data-channel','data-message-channel','data-message-content','class','style','src','srcset','sizes','alt','width','height'];
function bindObservers(){
 const active=!!(nativePort||running||embedded||pip);
 const chat=active?(document.querySelector('main,[role="main"]')||document.body):null;
 const edit=active?(editor()?.closest('[data-composer-layout]')||area()):null;
 if(chat!==observedChat){window.FFConversation.invalidateTrees();chatObserver.disconnect();observedChat=chat;if(chat)chatObserver.observe(chat,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:chatAttributes});conversationDirty=true;activitySignalsCache=null;}
 if(edit!==observedComposer){composerObserver.disconnect();observedComposer=edit;if(edit)composerObserver.observe(edit,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled','aria-disabled','aria-label','aria-busy','hidden','data-state','data-status','class','style']});activitySignalsCache=null;}
}
document.addEventListener('input',e=>{if(observedComposer?.contains(e.target)){activitySignalsCache=null;scheduleNativePush(90);}},true);
document.addEventListener('load',e=>{if(e.target?.tagName==='IMG'&&observedChat?.contains(e.target)){window.FFImages?.loaded(e.target);window.FFConversation.invalidateTrees([{target:e.target}]);conversationDirty=true;scheduleNativePush(90);}},true);

// Native messaging: bound to this tab; no local TCP listener or API credentials.
let nativePort=null, nativeSignature='', nativeLast=0, bridgeError='';
let nativePushTimer=0,nativeMicrotask=false;
let lastFullAt=0,lastSentActivity='idle';
let stateRevision=0, sentTurns=null, sentTurnsRoute='', sentTurnsRevision=0, sentTurnsSignature='', serializedTurns=null, serializedTurnsSignature='';
let captureMs=0;
const perfStats={captures:0,captureTotalMs:0,captureMaxMs:0,states:0,serializationMs:0,bytesApprox:0,posts:0,postErrors:0,lastError:'',lastBlock:[],polls:0};
function sendBlocks(generationBusy,attachments){return [!initialized&&'NOT_READY',route!==tabRoute()&&'ROUTE_CHANGED',generationBusy&&'CHAT_BUSY',running&&'QUEUE_RUNNING',!!inFlight&&'SEND_PENDING',!!value()&&'DRAFT_EXISTS',!!attachments&&'ATTACHMENT_PENDING',!!imageRecovery&&'IMAGE_RECOVERY'].filter(Boolean);}

let conversationDirty=true,cachedTurns=[],cachedRoute="",cachedDone=false,lastCapture=0;
const activityTracker=window.FFActivity.createTracker();
let confirmationRoute='', confirmationTimers=[], confirmationDue=false;
function confirmHistoryShrink(){
 perfStats.historyShrinkHeld=(perfStats.historyShrinkHeld||0)+1;
 const r=tabRoute();if(confirmationTimers.length&&confirmationRoute===r)return;
 for(const timer of confirmationTimers)clearTimeout(timer);
 confirmationRoute=r;
 confirmationTimers=[300,800,1600].map((delay,index)=>setTimeout(()=>{
  if(index===2)confirmationTimers=[];
  if(!nativePort||tabRoute()!==r)return;
  confirmationDue=true;conversationDirty=true;
  window.FFConversation.invalidateTrees();
  perfStats.historyConfirmations=(perfStats.historyConfirmations||0)+1;
  scheduleNativePush(0);
 },delay));
}

function scheduleNativePush(delay=90,force=false){
 if(!nativePort)return;
 if(force){activitySignalsCache=null;conversationDirty=true;if(nativePushTimer){clearTimeout(nativePushTimer);nativePushTimer=0;}}
 if(nativePushTimer)return;
 nativePushTimer=setTimeout(()=>{nativePushTimer=0;try{nativeState(false);}catch(e){console.warn('FloatingChat state',e);}},Math.max(delay,180-(now()-nativeLast),0));
}
function nativeState(force=false,fromMutation=false){
 if(!nativePort)return;
 bindObservers();
 const pendingRecords=chatObserver.takeRecords();
 if(pendingRecords.length){window.FFConversation.invalidateTrees(pendingRecords);conversationDirty=true;activitySignalsCache=null;}
 const t=now();if(!force&&t-nativeLast<180){if(!fromMutation)scheduleNativePush(180-(t-nativeLast));return;}nativeLast=t;
 const canReviewImages=recoverable();
 const last=latest();
 const pre=readSignals(last,true);
 const liveActive=pre.stop||pre.stream||pre.hard||!!inFlight&&phase==='waiting';
 const done=explicitDone(last)&&!liveActive;
 // Poll the painted UI even if Chrome deferred mutation callbacks or
 // the live activity row sits outside the observed chat subtree.
 const pollCapture=fromMutation&&t-lastCapture>=(liveActive?650:cachedDone?2000:1000);
 if(cachedRoute!==tabRoute()||cachedDone!==done||force||confirmationDue||pollCapture||(conversationDirty&&t-lastCapture>=250)){
  if(force)window.FFConversation.invalidateTrees();
  else if(pollCapture&&last.el)window.FFConversation.invalidateTrees([{target:last.el}]);
  confirmationDue=false;const started=performance.now();const captureRoute=tabRoute();try{cachedTurns=window.FFConversation.read(captureRoute,{composer:area(),promptHint:inFlight?.text||"",finalComplete:done,liveActive,onTransientShrink:confirmHistoryShrink});}catch(e){perfStats.captureErrors=(perfStats.captureErrors||0)+1;perfStats.lastCaptureError=String(e?.name||'CaptureError');if(cachedRoute!==captureRoute)return;conversationDirty=true;return;}if(captureRoute!==tabRoute())return;cachedRoute=captureRoute;cachedDone=done;conversationDirty=false;lastCapture=t;captureMs=Math.round(performance.now()-started);perfStats.captures++;perfStats.captureTotalMs+=captureMs;perfStats.captureMaxMs=Math.max(perfStats.captureMaxMs,captureMs);
 }
 const turns=cachedTurns;
 const signals=readSignals(last,true), generationBusy=signals.hard;
 const lastTurn=turns.at(-1);
 const activityInfo=activityTracker({route:tabRoute(),turns,signals,now:t,awaiting:!!inFlight&&phase==='waiting'&&(!lastTurn||lastTurn.role!=='assistant'),done:lastTurn?.role==='assistant'&&done});
 const attachments=composerAttachmentCount();perfStats.lastBlock=sendBlocks(generationBusy,attachments);
 perfStats.liveState={activity:activityInfo.activity,hard:generationBusy,stop:signals.stop,stream:signals.stream,composerIdle:signals.composerIdle,completed:signals.completed,turns:turns.length,roles:turns.slice(-6).map(x=>x.role),detailPresent:!!activityInfo.detail,streamKeyPresent:!!activityInfo.streamKey};
 const payload={type:'state',route:tabRoute(),ready:initialized&&route===tabRoute(),busy:generationBusy,activity:activityInfo.activity,activityDetail:activityInfo.detail,imagePercent:activityInfo.imagePercent,activitySteps:activityInfo.steps,streamKey:activityInfo.streamKey,running,phase,note,delay,pauseFiles,
 canSend:perfStats.lastBlock.length===0,
 canReviewImages,
 turns,iconStats:window.FFConversation.iconStats(),
 tasks:queue.filter(q=>q.status!=='done').map(q=>({id:q.id,text:q.text,status:q.status})),
 images:attachments};
 const serialStart=performance.now();
 const {turns:history,...metadata}=payload;
 if(serializedTurns!==history){serializedTurnsSignature=JSON.stringify(history);serializedTurns=history;}
 const sig=JSON.stringify(metadata), historyChanged=sentTurnsRoute!==payload.route||sentTurnsSignature!==serializedTurnsSignature;
 perfStats.states++;perfStats.serializationMs+=performance.now()-serialStart;
 if(force||sig!==nativeSignature||historyChanged){
  // History changes carry complete snapshots; status-only changes use
  // small metadata frames, so the native window does not rebuild history.
  const full=force||!sentTurns||historyChanged;
  const revision=stateRevision+1;
  const frame=full?{...payload,revision,historyRevision:revision}:{...metadata,revision,historyRevision:sentTurnsRevision};
  try{nativePort.postMessage(frame);stateRevision=revision;nativeSignature=sig;lastSentActivity=activityInfo.activity;if(full){lastFullAt=t;sentTurns=history;sentTurnsRoute=payload.route;sentTurnsRevision=revision;sentTurnsSignature=serializedTurnsSignature;}perfStats.posts++;perfStats.bytesApprox+=sig.length+(full?serializedTurnsSignature.length:0);perfStats[full?'fullFrames':'metadataFrames']=(perfStats[full?'fullFrames':'metadataFrames']||0)+1;}catch(e){perfStats.postErrors++;perfStats.lastError=String(e?.name||"PostError");}
 }
 // Large preview bytes never enter the text-state signature/animation loop.
 window.FFImages?.sync(tabRoute(),turns,nativePort);
}
const nativeSends=new Map();
async function nativeCommand(m){
 const commandPort=nativePort;
 if(m.action==='imageChunk'){try{acceptImageChunk(m);}catch{imageBatch=null;}return;}
 // Commands are not replayed while a prior send with the same ID is in progress.
 const sendKey=['send','resumeImages','sendImages'].includes(m.action)&&typeof m.id==='string'?m.route+':'+m.action+':'+m.id:'';
 if(sendKey){const prior=nativeSends.get(sendKey);if(prior){if(prior.ack)try{nativePort?.postMessage(prior.ack);}catch{}return;}nativeSends.set(sendKey,{ack:null});if(nativeSends.size>120)for(const [k,v] of nativeSends){if(v.ack&&k!==sendKey){nativeSends.delete(k);break;}}}
 let ok=false,error='',message='';try{
 if(m.route!==route||route!==tabRoute()||!initialized)throw Error('Conversa alterada ou ainda carregando.');
 const text=typeof m.text==='string'?m.text.trim():'';
 if(text.length>50000)throw Error('Mensagem muito longa.');
 const i=queue.findIndex(q=>q.id===m.taskId),q=queue[i];
 switch(m.action){
 case 'send':
  if(!text)throw Error('Mensagem vazia.');if(!editor())throw Error('EDITOR_MISSING');const blocks=sendBlocks(busy(),composerAttachmentCount());if(blocks.length)throw Error(blocks.join(', '));
  queue.unshift({id:crypto.randomUUID(),text,status:'pending'});singleRun=true;await save();renderQueue();await start();if(!running&&phase==='paused')throw Error(note);break;
 case 'add':
  if(!text)throw Error('Escreva uma tarefa.');
  await enqueueDeferred(text);break;
 case 'start':singleRun=false;start();break;
 case 'pause':pause('Fila pausada. A resposta atual continua.');break;
 case 'delete':if(!q||!['pending','review'].includes(q.status))throw Error('Tarefa não pode ser excluída.');queue.splice(i,1);save();renderQueue();break;
 case 'edit':if(q?.status!=='pending'||!text)throw Error('Tarefa não está pendente ou texto vazio.');q.text=text;save();renderQueue();break;
 case 'up':case 'down':if(q?.status!=='pending')throw Error('Tarefa não está pendente.');move(i,m.action==='up'?-1:1);break;
 case 'reviewDone':case 'reviewRetry':if(running||q?.status!=='review')throw Error('Tarefa não está em revisão.');q.status=m.action==='reviewDone'?'done':'pending';save();renderQueue();break;
 case 'liveDiagnostics': {
  nativeState(true);
  const d=window.FFLive?.diagnostics()||{};
  message=JSON.stringify({version:chrome.runtime.getManifest().version,visibleUI:d,roots:window.FFConversation.roots().length,mode:document.visibilityState,focused:document.hasFocus(),captureMs,performance:perfStats,treeCache:window.FFConversation.treeCacheStats(),phase,note,dirty:conversationDirty,stop:readSignals(latest(),true).stop});
  break;
 }
 case 'openContentLink': message=await window.FFConversation.open(m.taskId,route,m.id);break;
 case 'downloadImage': message=await window.FFImages.download(m.taskId,route,m.id);break;
 case 'settings':if(running)throw Error('Pause a fila primeiro.');delay=Math.max(5,Math.min(300,Number(m.delay)||30));pauseFiles=!!m.pauseFiles;save();break;
 case 'imageBegin':
  if(imageRecovery)throw Error('Revise os anexos existentes antes de transferir novamente.');
  if(!Number.isInteger(m.count)||m.count<1||m.count>10||running||busy()||inFlight||value()||composerAttachmentCount())throw Error('Chat ocupado ou quantidade inválida.');
  imageBatch={id:m.id,route, count:m.count,files:[],total:0};return;
 case 'resetImages': if(!recoverable()||value()||composerAttachmentCount())throw Error('Limpe o rascunho e todos os anexos na aba original primeiro.');imageRecovery=null;note='Revisão cancelada; pode reenviar as imagens.';break;
 case 'resumeImages': await uploadAndSendImages(text,null,true);break;
 case 'sendImages': {
  const batch=imageBatch;imageBatch=null;if(!batch||batch.id!==m.id||batch.route!==route)throw Error('Transferência interrompida.');await uploadAndSendImages(text,batch);break;
 }
 default:throw Error('Comando desconhecido.');}
 ok=true;render();
 }catch(e){error=e.message;}
 const ack={type:'ack',id:m.id,ok,error,message};if(sendKey&&nativeSends.has(sendKey))nativeSends.get(sendKey).ack=ack;
 try{if(nativePort===commandPort)commandPort?.postMessage(ack);}catch{}if(nativePort===commandPort)nativeState(true);
}
let reconnectTimer=0,reconnectAttempts=0;
function openNative(auto=false){
 if(reconnectTimer){clearTimeout(reconnectTimer);reconnectTimer=0;}
 if(!auto)reconnectAttempts=0;
 if(nativePort){if(!auto)try{nativePort.postMessage({type:'show'});}catch{}return;}
 bridgeError='';nativeSignature='';lastFullAt=0;lastSentActivity='idle';stateRevision=0;sentTurns=null;sentTurnsRoute='';sentTurnsRevision=0;sentTurnsSignature='';let p;
 try{p=chrome.runtime.connect({name:auto?'ff-floating-chat-auto':'ff-floating-chat'});nativePort=p;let unexpected=false;
 p.onMessage.addListener(m=>{if(nativePort!==p)return;if(m.type==='ready'||m.type==='resync')nativeState(true);else if(m.type==='heartbeatStats')perfStats.heartbeat=m.stats;else if(m.type==='command')nativeCommand(m);else if(m.type==='bridgeError'){unexpected=true;bridgeError=m.message;console.warn('FloatingChat:',m.message);}else if(m.type==='closed'||m.type==='ignored'){unexpected=false;bridgeError='';}});
 p.onDisconnect.addListener(()=>{const e=chrome.runtime.lastError?.message;if(nativePort!==p)return;window.FFImages?.detach(p);nativePort=null;bindObservers();imageBatch=null;launcher.title=trMessage(bridgeError)||'FloatingChat';if(bridgeError)console.warn('FloatingChat:',bridgeError);if((unexpected||e)&&reconnectAttempts<3){const wait=1000*Math.pow(2,reconnectAttempts++);reconnectTimer=setTimeout(()=>{reconnectTimer=0;if(!nativePort)openNative(true);},wait);}});
 }catch(e){nativePort=null;console.warn('FloatingChat:',e);}
}
launcher.onclick=()=>openNative(false);
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(sender.id!==chrome.runtime.id)return;
 if(m?.type==='ff-background-submit'){
  try{const e=editor();if(!nativePort||m.route!==route||route!==tabRoute()||!running||phase!=='sending'||inFlight?.text!==m.text||busy())throw Error('Estado do envio alterado.');if(value(e)!==clean(m.text)||!enabled(sendButton(e))){reply({ok:false,retryable:true,error:'Editor ou botão Enviar não confirmado.'});return;}sendButton(e).click();reply({ok:true});}catch(e){reply({ok:false,error:e.message});}return;
 }
 if(m?.type==='ff-update-idle'){reply({idle:initialized&&!busy()&&!running&&!inFlight&&!value()&&!composerAttachmentCount()&&!ui('draft').value.trim()});return;}
 if(m?.type==='ff-heartbeat'){reply({ok:!!nativePort});return;}
 if(m?.type==='ff-live-poll'){perfStats.polls++;if(nativePort)try{if(running||inFlight||tabRoute()!==route)tick(true);nativeState(false,true);}catch(e){console.warn('FloatingChat live',e);}reply({ok:!!nativePort});return;}
 if(m?.type!=='ff-open-window')return;
 openNative(false);reply({ok:true});
});
let autoAttempted=false;
function autoOpen(){if(autoAttempted||!initialized||document.visibilityState!=='visible')return;autoAttempted=true;openNative(true);}
document.addEventListener('visibilitychange',()=>{autoOpen();scheduleNativePush(0,true);});
// Worker heartbeat is the primary polling source.
setInterval(()=>{if(nativePort&&now()-nativeLast>2500)nativeState(false,true);},3000);

setInterval(()=>{if(running||inFlight||tabRoute()!==route)tick();if(!nativePort&&(running||embedded||pip||observedChat))bindObservers();},500);localizePanel();window.FFLocale?.onChange(()=>{localizePanel();if(embedded||(pip&&!pip.closed)){renderQueue();render();}});load().then(autoOpen);
})();
