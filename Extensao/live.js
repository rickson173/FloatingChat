// Public live conversation UI fallback. No network interception, private
// reasoning, hidden text, internal state, or program output are inspected.
(() => {
'use strict';
const q=(r,s)=>r?Array.from(r.querySelectorAll(s)):[];
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
const userSelector='[data-message-author-role="user"],[data-author-role="user"],[data-message-content="user"],[data-testid="user-message"],[data-testid="user-message-content"],[data-message-type="user"],[data-message-content="prompt"]';
const privateSelector='[data-message-type="analysis"],[data-channel="analysis"],[data-message-channel="analysis"],[data-message-type="reasoning"],[data-channel="reasoning"],[data-message-type="internal"],[data-testid*="reasoning-details" i],[data-testid*="thought-content" i],[data-testid*="analysis-content" i],[data-testid*="tool-output" i],[data-testid*="tool-result" i]';
const ignored='[hidden],[aria-hidden="true"],[inert],.sr-only,.visually-hidden,script,style,nav,header,footer,aside,[role="contentinfo"],[data-testid*="disclaimer" i],[data-testid*="composer-footer" i],[data-testid*="chat-footer" i],[role="toolbar"],[role="menu"],[role="dialog"],[data-composer-layout],[data-composer-body],form,[contenteditable="true"],'+privateSelector;
const toolWidget='[role="status"],[role="progressbar"],[data-testid*="thinking" i],[data-testid*="reasoning" i],[data-testid*="activity" i],[data-testid*="progress" i],[data-testid*="tool-status" i],[data-testid*="tool-progress" i]';
const publicCommentary='[data-message-type="commentary"],[data-channel="commentary"],[data-message-channel="commentary"],[data-testid*="commentary" i]';
const publicStatus='[role="status"],[role="progressbar"],[aria-live="polite"],[aria-live="assertive"],[data-testid*="tool-progress" i],[data-testid*="tool-status" i],[data-testid*="activity" i],[data-testid*="progress" i]';
const thinkingLabel=/^(?:pensando|a pensar|thinking|raciocinando|reasoning|(?:o )?chatgpt (?:is thinking|est[aá] pensando|est[aá] a pensar))[\s.…:]*$/i;
const thoughtDone=/^(?:pensou(?: por| durante)?|thought for|reasoned for|processou durante|processed for)\s+(?:\d+(?:[.,]\d+)?\s*(?:h(?:oras?)?|hours?|m(?:in(?:utos?)?)?|minutes?|s(?:eg(?:undos?)?)?|seconds?|ms)(?:\s*(?:e|and)?\s*\d+(?:[.,]\d+)?\s*(?:h(?:oras?)?|hours?|m(?:in(?:utos?)?)?|minutes?|s(?:eg(?:undos?)?)?|seconds?|ms))*)[.!…]?$/i;
const thoughtWidget='[data-testid*="thinking" i],[data-testid*="reasoning" i],[data-testid*="thought" i],[data-testid*="analysis" i]';
const control=/^(?:chatgpt|assistant|assistente|voc[eê]|you|copy|copiar|close|fechar|expandir|recolher|mostrar mais|mostrar menos|show more|show less|send|enviar|stop|parar|interromper|regenerar|regenerate|converter em pdf|abrir|open|download|baixar|more options|mais op[cç][oõ]es|pergunte alguma coisa|ask anything|(?:o )?chatgpt pode cometer erros.*|chatgpt can make mistakes.*)(?:[.!…:\s]*)$/i;
const generic=/^(?:(?:o )?chatgpt (?:est[aá] (?:a )?(?:responder|respondendo|pensando|a pensar)|is (?:responding|thinking|working))|(?:a )?pensar|pensando|thinking|reasoning|raciocinando|(?:a )?responder|respondendo|escrevendo|writing|working|trabalhando|processando|processing|comando executado|a executar comando|executando (?:o )?comando|command (?:executed|completed|running)|running (?:a )?(?:command|tool)|tool (?:called|running|completed)|ferramenta executada|a utilizar ferramenta|a executar ferramenta|executando ferramenta|feito|done|conclu[ií]do|completed|pensou por \d+.*|thought for \d+.*|processou durante \d+.*|processed for \d+.*)[\s.…:]*$/i;
const action=/^(?:a\s+)?(?:refin\w*|refinando|reformul\w*|improv\w*|melhor\w*|review\w*|validat\w*|investigat\w*|investig\w*|evaluat\w*|compar\w*|determin\w*|draft\w*|prepar\w*|preparing|inspect\w*|inspec\w*|list\w*|check\w*|verific\w*|read\w*|lendo|ler|analys\w*|analyz\w*|analis\w*|implement\w*|adjust\w*|ajust\w*|test\w*|build\w*|compil\w*|criando|criar|creat\w*|gerando|gerar|generat\w*|search\w*|pesquis\w*|busc\w*|consult\w*|revis\w*|review\w*|organiz\w*|compress\w*|compar\w*|convert\w*|calcul\w*|atualiz\w*|updat\w*|valid\w*|corrig\w*|fix\w*|execut\w*|running|process\w*|salv\w*|sav\w*|carreg\w*|load\w*|escrev\w*|writ\w*|mont\w*|packag\w*|empacot\w*|baix\w*|download\w*|fetch\w*|obte\w*|captur\w*|render\w*|finaliz\w*|finish\w*|abrindo|abrir|open\w*|examin\w*|acess\w*|access\w*|detect\w*|identific\w*|identif\w*|separ\w*|separating|remov\w*|delet\w*|extra\w*|extract\w*|chec\w*|checando|pesquisa|procur\w*|find\w*|explor\w*|determin\w*|assess\w*|resolv\w*|selecion\w*|select\w*|avali\w*|evaluat\w*)\s+\S/i;
const actionDone=/^(?:ficheiros?|arquivos?|files?|documentos?|imagens?|images?|sources?|fontes?)\s+(?:lidos?|read|analisados?|analyzed|encontrados?|found|criados?|created|processed|processados?|salvos?|saved)(?:\s|$)/i;
const imageWidget='[data-testid*="image-gen" i],[data-testid*="imagegen" i],[data-testid*="generated-image" i],[data-testid*="image-generation" i],[data-testid*="image-progress" i],[data-testid*="image-loading" i],[data-d-component="image-generation"],[data-d-component="imagegen"]';
const imageCaption=/^(?:(?:a )?(?:gerar|criar|gerando|criando|renderizando) (?:(?:a|uma|as|duas|sua|sua nova|a sua) )?image(?:m|ns)|(?:generating|creating|rendering) (?:(?:an?|the|your|a new) )?images?|image generation(?: in progress)?|imagem (?:sendo gerada|em gera[cç][aã]o)|gera[cç][aã]o de imagem(?: em andamento)?)(?:\s*[.…:–—-]*\s*(?:\d{1,3}\s*%)?)?[.…]*$/i;
const activeImageState=/^(?:streaming|generating|working|running|pending|in[-_ ]?progress|processing|waiting|loading)$/i;
const finishedImageState=/^(?:complete|completed|finished|done|success|succeeded|settled|cancelled|canceled|failed|error|stopped)$/i;
function imageGeneration(candidates,scope,after){
 const widgets=q(scope,imageWidget).filter(e=>after(e)&&shown(e));
 const imageLabel=e=>imageCaption.test(txt(e))||e.matches('[role="status"],[role="progressbar"],progress')&&imageCaption.test(clean(e.getAttribute("aria-label")));
 const labels=[...new Set([...candidates,...q(scope,"progress").filter(after)])].filter(e=>shown(e)&&e.childElementCount===0&&imageLabel(e)&&(!e.closest('.markdown,[data-message-author-role="assistant"],[data-author-role="assistant"]')||e.closest(imageWidget+', [role="status"],[role="progressbar"]')||shimmer(e)));
 const imageState=e=>String(e.getAttribute('data-state')||e.getAttribute('data-status')||e.getAttribute('data-message-status')||'');
 const running=widgets.filter(e=>!finishedImageState.test(imageState(e))&&(activeImageState.test(imageState(e))||e.getAttribute('aria-busy')==='true'||q(e,'[role="progressbar"],progress').some(shown)||labels.some(n=>e.contains(n))));
 const activeLabels=labels.filter(e=>!e.closest('button,[role="button"],'+userSelector)&&!widgets.some(w=>w.contains(e)&&finishedImageState.test(imageState(w))));
 if(!running.length&&!activeLabels.length)return {active:false,percent:null};
 // Percentages come only from the visible image generation widget or its
 // explicitly associated progress row. No timing estimate or private data.
 const progress=q(scope,'[role="progressbar"],progress').filter(e=>after(e)&&shown(e)&&(running.some(w=>w===e||w.contains(e))||activeLabels.some(n=>e.contains(n)||n.parentElement===e.parentElement||n.parentElement?.contains(e))||imageCaption.test(clean(e.getAttribute('aria-label')))));
 let pct=null;
 for(const e of progress){
  const raw=e.getAttribute('aria-valuenow')??e.getAttribute('value');
  if(raw==null||raw==='')continue;
  const value=Number(raw),min=Number(e.getAttribute('aria-valuemin')||0),max=Number(e.getAttribute('aria-valuemax')||e.getAttribute('max')||100);
  if(Number.isFinite(value)&&Number.isFinite(min)&&Number.isFinite(max)&&max>min&&value>=min&&value<=max)pct=Math.round(100*(value-min)/(max-min));
 }
 if(pct===null)for(const e of [...activeLabels,...running,...progress,...activeLabels.map(e=>e.parentElement).filter(e=>e&&txt(e).length<=160&&shown(e))]){
  const matches=[...(txt(e)||clean(e.getAttribute("aria-label"))).matchAll(/(?:^|\D)(\d{1,3})\s*%/g)].map(m=>Number(m[1])).filter(n=>n>=0&&n<=100);
  if(matches.length===1)pct=matches[0];
 }
 if(pct===100)return {active:false,percent:null};
 return {active:true,percent:pct};
}
let route='',promptKey='',seq=0,records=new WeakMap(),visibleMemo=new WeakMap(),last={detail:'',steps:[],prose:[],stats:{}};
function order(a,b){
 if(!a||!b||a===b)return 0;
 if(typeof a.compareDocumentPosition==='function'){const p=a.compareDocumentPosition(b);if(p&4)return -1;if(p&2)return 1;}
 const nodes=q(document,'*');return nodes.indexOf(a)-nodes.indexOf(b);
}
function shown(e){
 if(!e)return false;if(visibleMemo.has(e))return visibleMemo.get(e);
 let result=!!e.isConnected&&!e.closest(ignored)&&e.getClientRects().length>0;
 if(result)for(let n=e,i=0;n&&i<20;n=n.parentElement,i++){
  const s=getComputedStyle(n);if(s.display==='none'||s.visibility==='hidden'||s.visibility==='collapse'||s.opacity==='0'){result=false;break;}
 }
 visibleMemo.set(e,result);return result;
}
function txt(e){return clean(e?.innerText??e?.textContent);}
function shimmer(e){
 for(let n=e,i=0;n&&i<4;n=n.parentElement,i++){
  const c=String(n.className||''),s=getComputedStyle(n);
  if(/(?:shimmer|text-gradient|animate-pulse|animate-shimmer|thinking-shimmer|text-shine)/i.test(c)||s.backgroundClip==='text'&&s.animationName&&s.animationName!=='none')return true;
 }
 return false;
}
function kind(t){
 if(/\b(?:ficheir\w*|arquivo\w*|files?|document\w*|pastas?|folders?|lendo|reading|lidos?|read|baixando|download|previews?|imagens?|images?)\b/i.test(t))return 'file';
 if(/\b(?:pesquis\w*|search\w*|busc\w*|consult\w*|web)\b/i.test(t))return 'search';
 if(/\b(?:compil\w*|c[oó]digo|code|scripts?|terminal|comandos?|commands?|execut\w*|implement\w*|test\w*|ajust\w*|corrig\w*|program\w*)\b/i.test(t))return 'code';return 'activity';
}
function findPrompt(source,prompt){
 let e=source?.nodeType===3?source.parentElement:source;
 if(e?.isConnected&&e.matches(userSelector)&&shown(e))return e;
 const exact=clean(prompt);
 const explicit=q(document,userSelector).filter(shown);
 if(explicit.length){
  if(exact){const match=explicit.filter(n=>txt(n)===exact||txt(n).includes(exact)).at(-1);if(match)return match;}
  // Prefer a matching visible user bubble. A newly mounted prompt can replace
  // its old container while the answer is streaming.
  if(!exact&&(!source||!source.isConnected||e&&explicit.some(n=>e.contains(n))))return explicit.at(-1);
 }
 if(!e?.isConnected||!exact)return null;
 // A marker-only turn may contain other messages. Locate the actual user
 // bubble by its already-projected text, not the whole wrapper.
 let scope=e;
 for(let i=0;i<5&&scope.parentElement;i++,scope=scope.parentElement){
  const matching=q(scope,'div,p,span,[data-message-content="user"]').filter(n=>!n.contains(e)&&order(e,n)<0&&shown(n)&&txt(n)===exact);
  if(matching.length)return matching.find(n=>!matching.some(m=>m!==n&&n.contains(m)))||matching[0];
  const prefix=q(scope,'[data-message-content="user"],[data-testid="user-message"],.whitespace-pre-wrap,p').filter(n=>!n.contains(e)&&order(e,n)<0&&shown(n)&&txt(n).length>0&&exact.startsWith(txt(n))&&!n.closest(toolWidget));
  if(prefix.length)return prefix[0];
 }
 return null;
}
function scan(options){
 const {route:nextRoute,key,prompt,source,represented=[],composer,finalComplete=false}=options;visibleMemo=new WeakMap();
 const samePrompt=route===nextRoute&&promptKey===key;
 if(!samePrompt){route=nextRoute;promptKey=key;seq=0;records=new WeakMap();}
 const anchor=findPrompt(source,prompt);
 const explicitLive='[data-is-streaming="true"],[data-streaming="true"],[data-message-status="streaming"],[data-is-generating="true"]';
 const fallbackRoot=!anchor&&options.liveActive?(q(document,explicitLive).filter(shown).at(-1)||(samePrompt&&shown(last.activeElement)?last.activeElement:null)):null;
 if(!anchor&&!fallbackRoot||!key){last={detail:'',steps:[],prose:[],stats:{anchor:false}};return last;}
 const basis=anchor||fallbackRoot;
 const main=basis.closest('main,[role="main"]');
 let scope=fallbackRoot||main||basis.parentElement;
 if(!main)while(scope?.parentElement&&scope!==document.body&&(!composer||!scope.contains(composer)))scope=scope.parentElement;
 scope=scope||document.body||document;
 const after=e=>anchor?e!==anchor&&!anchor.contains(e)&&!e.contains(anchor)&&order(anchor,e)<0&&(!composer||e!==composer&&!composer.contains(e)&&!e.contains(composer)):fallbackRoot.contains(e);
 const insideUser=e=>!!e.closest(userSelector);
 const candidates=[...(fallbackRoot?[fallbackRoot]:[]),...q(scope,'p,div,span,button,summary,pre,ul,ol,blockquote,h1,h2,h3,h4,h5,h6,[role="status"],[role="progressbar"],[role="button"]')].filter(e=>after(e)&&!insideUser(e)).slice(0,1800);
 const generation=imageGeneration(candidates,scope,after);
 // Only labels actually painted on the public UI. Never open or traverse
 // private reasoning, thought details or tool results.
 let thinking=false,publicProgress=false;const completed=[];
 const semantic=e=>e.closest(publicStatus)||e.closest(publicCommentary)||e.matches('button,summary,[role="button"]')&&e.closest(thoughtWidget);
 for(const e of candidates){
  if(!shown(e)||!semantic(e)||e.querySelector(privateSelector))continue;
  const t=txt(e);
  if(!t||t.length>160)continue;
  if(thinkingLabel.test(t)&&(e.matches('button,summary,[role="button"]')||!e.childElementCount)){thinking=true;publicProgress=true;}
  if(thoughtDone.test(t)&&(e.matches('button,summary,[role="button"],[role="status"]')||!e.childElementCount)&&!completed.some(x=>x.text===t))completed.push({el:e,text:t});
 }

 const rowMap=new Map();
 function rowOf(e){
  for(let n=e,i=0;n&&i<5&&(n!==scope||n===fallbackRoot);n=n.parentElement,i++){
   if(anchor&&n.contains(anchor)||n.closest(privateSelector)||n.querySelector(privateSelector))break;
   if(q(n,'svg').length&&txt(n).length<=220&&txt(n).length-txt(e).length<=45&&!q(n,'p').some(p=>p!==e&&!p.contains(e)&&!e.contains(p)))return n;
   if(n.matches('[role="status"],[role="progressbar"],[data-testid*="tool-progress" i],[data-testid*="tool-status" i]')&&txt(n).length<=200)return n;
  }
  return null;
 }
 // Read leaf labels first. Generic tooltip/ARIA names are deliberately not
 // used as the live caption when the visible label has a more specific text.
 for(const e of candidates){
  let isShown=shown(e);
  // Some accessibility trees intentionally hide the animated duplicate span,
  // although its actual pixels are visible. Only allow that exact span when
  // it is painted within a public icon/status row; never descend hidden parents.
  if(!isShown&&e.getAttribute('aria-hidden')==='true'&&e.parentElement&&shown(e.parentElement)&&!e.hidden&&!e.closest(privateSelector)&&shimmer(e)&&rowOf(e)){
   const rect=e.getBoundingClientRect?.(),css=getComputedStyle(e);
   isShown=!!rect&&rect.width>4&&rect.height>4&&css.display!=='none'&&css.visibility!=='hidden'&&css.opacity!=='0';
  }
  if(!isShown||e.querySelector(privateSelector)||e.childElementCount>0&&q(e,'p,div,span').some(x=>shown(x)&&txt(x)))continue;
  const t=txt(e);
  if(t.length<4||t.length>240||control.test(t)||generic.test(t)||thoughtDone.test(t))continue;
  const row=rowOf(e),lit=shimmer(e),widget=e.closest(toolWidget);
  const publicRow=e.closest(publicStatus),comment=e.closest(publicCommentary);
  const explicitPublic=!!publicRow&&!e.closest(thoughtWidget)||!!comment;
  if(!row&&!lit&&!widget&&!explicitPublic)continue;
  if(!action.test(t)&&!actionDone.test(t)&&!lit&&!explicitPublic)continue;
  const header=e.closest('button,summary,[role="button"]');
  if(e.closest(thoughtWidget)&&!header&&!e.closest(publicStatus))continue;
  if(header&&header.querySelector(privateSelector))continue;
  const holder=row||publicRow||comment||e,prior=rowMap.get(holder);
  const weight=(lit?4:0)+(action.test(t)?2:0)+(row?1:0);
  if(!prior||weight>prior.weight||weight===prior.weight&&t.length>prior.text.length)rowMap.set(holder,{el:e,holder,text:t,kind:kind(t),weight,lit});
 }
 const rows=[...rowMap.values()].sort((a,b)=>order(a.holder,b.holder));
 for(const x of rows){
  let r=records.get(x.holder);
  if(!r||r.text!==x.text){r={text:x.text,seq:++seq};records.set(x.holder,r);}
  x.seq=r.seq;
 }
 // A changed public caption outranks an earlier static completed row.
 // Explicit shimmer is preferred when several rows mounted together.
 publicProgress=publicProgress||rows.some(x=>!!x.el.closest('[aria-busy="true"],[aria-current="true"],[data-state="running"],[data-status="running"],[data-is-streaming="true"],[data-streaming="true"]')||x.lit&&!x.el.closest(publicCommentary));
 const active=rows.slice().sort((a,b)=>b.seq-a.seq||Number(b.lit)-Number(a.lit)||order(b.holder,a.holder))[0];
 const isActivity=e=>rows.some(r=>r.holder===e||r.holder.contains(e)||e.contains(r.holder));
 const covered=(e,t)=>represented.some(r=>r.role!=='user'&&r.source&&(
  (r.source===e||r.source.contains?.(e)||e.contains(r.source))&&clean(r.text).includes(t)
 ));
 // Structured answer descendants are not independent live messages. The
 // semantic conversation projection owns their layout and content.
 const structured='table,thead,tbody,tfoot,tr,td,th,[role="table"],[role="row"],[role="cell"],[role="columnheader"],[data-d-component="table"],[data-d-component="table-row"],[data-d-component="table-cell"],[data-d-component="card"]';
 const prose=[];
 for(const e of candidates){
  if(!shown(e)||e.closest('button,[role="button"],'+thoughtWidget+', [data-testid*="tool-progress" i],[data-testid*="tool-status" i],[data-testid*="progress" i],[data-testid*="activity" i],[role="progressbar"]')||isActivity(e))continue;
  const owner=e.closest(structured);
  if(owner&&represented.some(r=>r.role==='assistant'&&r.source&&(r.source===owner||r.source.contains?.(owner))))continue;
  if(represented.some(r=>r.role==='assistant'&&r.source&&(r.source===e||r.source.contains?.(e))&&clean(r.text).includes(txt(e))))continue;
  if(finalComplete&&represented.some(r=>r.role==='assistant'))continue;
  const t=txt(e);if(!t||t.length<3||t.length>65000||control.test(t)||generic.test(t)||thoughtDone.test(t)||imageCaption.test(t)||covered(e,t))continue;
  if(generation.active&&/^(?:\d{1,3}\s*%)$/.test(t))continue;
  // Visible paragraphs/lists/headers are actual prose. Also accept a bare
  // text container with paragraph styling and an otherwise unmarked block
  // immediately after the prompt. Exclude unlabelled control rows.
  const semantic=e.matches('p,pre,ul,ol,blockquote,h1,h2,h3,h4,h5,h6,.markdown,[data-message-content="assistant"]');
  const proseClass=/\b(?:markdown|prose|whitespace-pre-wrap|whitespace-pre-line|text-base|text-message|text-token-text-primary)\b/i.test(String(e.className||''));
  const bare=e.tagName==='DIV'&&e.childElementCount===0&&t.length>=14&&(/[.!?…]$/.test(t)||/\s/.test(t));
  if(!semantic&&!proseClass&&!bare)continue;
  if(e.tagName==='SPAN'&&!semantic)continue;
  if(!semantic&&q(e,'p,pre,ul,ol,blockquote').some(n=>shown(n)&&txt(n)))continue;
  if(e.matches('p')&&!proseClass&&t.length<4)continue;
  if(q(e,'svg').length&&t.length<220)continue;
  if(prose.some(n=>n.contains(e)))continue;
  prose.push(e);
 }
 last={anchor,generation,thinking,publicProgress,completed,activeElement:active?.holder||null,detail:active?.text||'',steps:rows.map(x=>({text:x.text,kind:x.kind})).slice(-10),prose:prose.slice(0,24),stats:{anchor:!!anchor,fallbackRoot:!!fallbackRoot,generatingImage:generation.active,imagePercent:generation.percent,scope:scope.tagName,rows:rows.length,prose:prose.length,scanned:candidates.length,images:q(scope,'img').filter(e=>after(e)&&shown(e)).length,caption:active?.text||'',sample:candidates.filter(e=>shown(e)&&e.childElementCount===0&&txt(e)).slice(0,14).map(e=>({tag:e.tagName,classes:String(e.className||'').split(/\s+/).filter(c=>/^[a-z0-9_-]{1,60}$/i.test(c)).slice(0,5),length:txt(e).length,icon:!!rowOf(e)}))}};
 return last;
}
window.FFLive={scan,current:()=>last,generic,kind,thoughtDone,diagnostics:()=>({...last.stats})};
})();
