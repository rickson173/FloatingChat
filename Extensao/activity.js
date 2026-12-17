// Only the visible/public UI is observed; the assistant's private reasoning is never read.
(() => {
'use strict';
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
const q=(el,s)=>el?Array.from(el.querySelectorAll(s)):[];
const roleSelector='[data-message-author-role="user"],[data-author-role="user"],[data-message-author-role="assistant"],[data-author-role="assistant"]';
const author=e=>e?.getAttribute('data-message-author-role')||e?.getAttribute('data-author-role')||'';
const commentarySelector='[data-message-type="commentary"],[data-channel="commentary"],[data-message-channel="commentary"],[data-testid*="commentary" i]';
const privateSelector='[data-message-type="analysis"],[data-channel="analysis"],[data-message-channel="analysis"],[data-message-type="reasoning"],[data-channel="reasoning"],[data-message-type="internal"],[data-testid*="reasoning-details" i],[data-testid*="thought-content" i],[data-testid*="analysis-content" i],[data-testid*="tool-output" i],[data-testid*="tool-result" i]';
const visible=e=>!!e&&e.isConnected&&!e.hidden&&!e.closest('[hidden],[aria-hidden="true"],[inert],.sr-only,.visually-hidden,'+privateSelector)&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
const activeState=/^(?:streaming|generating|thinking|reasoning|working|running|pending|in[-_ ]?progress|responding|processing|searching|waiting|loading)$/i;
const doneState=/^(?:complete|completed|finished|done|success|succeeded|settled|cancelled|canceled|failed|error|stopped)$/i;
const specificStop=/^(?:stop[-_ ]?button|stop[-_ ]?generating[-_ ]?button|stop[-_ ]?(?:generating|response|streaming|generation|responding)|stop generating response|parar (?:de (?:gerar|responder|escrever|raciocinar|pensar)|resposta|geração|a resposta|a geração|geração de resposta)|interromper (?:a )?(?:resposta|geração)|cancelar (?:a )?geração)(?:[.!…:]|\s|$)/i;
const bareStop=/^(?:stop|parar|interromper|cancelar resposta)[.!…]?$/i;
const progressCaption=/^(?:(?:o )?chatgpt (?:est[aá] (?:a )?(?:responder|respondendo|pensando|a pensar)|is (?:responding|thinking|working))|(?:a )?pensar|pensando|thinking|reasoning|raciocinando|(?:a )?responder|respondendo|escrevendo|writing|working|trabalhando|processando|processing|analisando|analyzing|searching|pesquisando|a pesquisar|a trabalhar)(?:[.…:\s]|$)/i;
const thinkingCaption=/^(?:(?:a )?pensar|pensando|thinking|reasoning|raciocinando|(?:o )?chatgpt (?:est[aá] (?:a pensar|pensando)|is thinking))(?:\s|[.…:]|$)/i;
const doneCaption=/^(?:pensou por|pensamento conclu[ií]do|processou durante|processed for|thought for|reasoned for|finished thinking|conclu[ií]do|completed|done|resposta conclu[ií]da)(?:\s|[.…:]|$)/i;
const statusSelector='[role="status"],[role="progressbar"],[aria-live="polite"],[aria-live="assertive"],[data-testid*="thinking" i],[data-testid*="reasoning" i],[data-testid*="progress" i],[data-testid*="status" i],[data-testid*="activity" i],[data-testid*="tool-progress" i],[data-testid*="tool-status" i],[data-message-type="commentary"],[data-channel="commentary"],[data-message-channel="commentary"],[data-testid*="commentary" i]';
function buttonLabels(e){return [e.getAttribute('data-testid'),e.getAttribute('aria-label'),e.getAttribute('title'),e.textContent].map(clean).filter(Boolean);}
function stoppedControl(scopes){
 const explicit=scopes.flatMap(s=>q(s,'button,[role="button"]')).some(b=>buttonLabels(b).some(t=>specificStop.test(t))&&visible(b));
 if(explicit)return true;
 return scopes.some(s=>q(s,'button,[role="button"]').some(b=>buttonLabels(b).some(t=>bareStop.test(t))&&visible(b)));
}
function captionOf(e){
 if(!visible(e))return '';
 const publicComment=e.closest(commentarySelector);if(publicComment&&publicComment!==e)return '';
 if(e.querySelector(privateSelector))return '';
 // For reasoning/progress widgets use only the short public label, never text
 // from expanded reasoning details, hidden nodes, or a whole live answer.
 if(e.matches('[data-testid*="reasoning" i],[data-testid*="thinking" i]')&&!e.matches('button,[role="button"],[role="status"],[role="progressbar"]')){
  const heading=q(e,'button,[role="button"],[role="status"],h2,h3,h4').find(visible);
  if(heading&&heading!==e)return captionOf(heading);
  if(e.childElementCount>2&&!e.getAttribute('aria-label'))return '';
 }
 const aria=clean(e.getAttribute('aria-label')||e.getAttribute('title'));
 const lines=String(e.innerText||'').split(/\r?\n/).map(clean).filter(Boolean);
 const commentary=e.matches(commentarySelector);
 if(author(e.closest(roleSelector))==='user'&&!e.matches('[role="status"],[role="progressbar"],[data-testid*="thinking" i],[data-testid*="progress" i],[data-testid*="status" i]'))return '';
 if(!commentary&&e.matches('[aria-live]')&&!e.matches('[role="status"],[role="progressbar"]')&&!progressCaption.test(aria||lines[0]||''))return '';
 const visibleLabel=(commentary?lines.join(' '):lines[0])||'';
 const label=visibleLabel&&!window.FFLive?.generic.test(visibleLabel)?visibleLabel:aria||visibleLabel;
 if(/^(?:copy|copiar|fechar|close|mostrar mais|show more|mostrar menos|show less|expandir|expand|recolher|collapse|mais op[cç][oõ]es|more options|stop|parar|interromper|enviar|send)(?:[.!…]|\s)?$/i.test(label))return '';
 if(!label||doneCaption.test(label)||/^(?:chatgpt|assistant|assistente|voc[eê]|you|carregando conversa|loading conversation)$/i.test(label))return '';
 if(!commentary&&lines.length>4&&!aria&&!progressCaption.test(label))return '';
 return label.slice(0,240);
}
const genericCaption=/^(?:(?:o )?chatgpt (?:est[aá] (?:a )?(?:responder|respondendo|pensando|a pensar)|is (?:responding|thinking|working))|(?:a )?pensar|pensando|thinking|reasoning|raciocinando|(?:a )?responder|respondendo|escrevendo|writing|working|trabalhando|processando|processing)[\s.…:]*$/i;
function stepKind(text){
 if(/\b(?:ficheiros?|arquivos?|files?|documentos?|documents?|pastas?|folders?|lendo|reading|lidos?|read|baixando|download)\b/i.test(text))return 'file';
 if(/\b(?:pesquis\w*|search\w*|busc\w*|consult\w*|web)\b/i.test(text))return 'search';
 if(/\b(?:compil\w*|c[oó]digo|code|scripts?|terminal|comandos?|commands?|execut\w*|implement\w*|test\w*|ajust\w*|corrig\w*|program\w*)\b/i.test(text))return 'code';
 return 'activity';
}
function asStep(value){const text=clean(value).slice(0,240);return !text||genericCaption.test(text)||doneCaption.test(text)||window.FFLive?.generic.test(text)?null:{text,kind:stepKind(text)};}
function signals(last,scopes=[]){
 const root=last?.el||null,state=clean(last?.state);
 const roots=last?.activityRoots?.length?last.activityRoots:root?[root]:[];
 const stop=stoppedControl(scopes);
 const stream=q(document,'[data-is-streaming="true"],[data-streaming="true"],[data-message-status="streaming"],[data-is-generating="true"],[data-message-status="in_progress"]').some(visible);
 let detail='',currentDetail='',generic='',explicitProgress=false,thinking=false,commentaryProgress=false;const steps=[];
 // Only inspect recent visible progress UI, not archived messages or content.
 const publicWidgets=roots.flatMap(r=>q(r,'[data-testid*="thinking" i],[data-testid*="reasoning" i],[data-testid*="progress" i],[data-testid*="activity" i]'));
 const publicHeadings=publicWidgets.filter(visible).flatMap(widget=>q(widget,'button,[role="button"],summary,[role="status"],h2,h3,h4'));
 const candidates=[...new Set([...roots.flatMap(r=>[...(r.matches(statusSelector)?[r]:[]),...q(r,statusSelector)]),...publicHeadings,...scopes.flatMap(s=>q(s,statusSelector))])];
 commentaryProgress=roots.some(r=>(r.matches(commentarySelector)&&visible(r))||q(r,commentarySelector).some(visible));
 for(const e of candidates.slice(-48)){
  const caption=captionOf(e);if(!caption)continue;
  if(progressCaption.test(caption))explicitProgress=true;if(thinkingCaption.test(caption))thinking=true;
  const commentary=e.matches(commentarySelector);
  if(commentary)commentaryProgress=true;
  if(genericCaption.test(caption))generic=caption;
  const step=asStep(caption);if(step){detail=caption;if(!steps.some(x=>x.text===step.text))steps.push(step);
   if(e.closest('[aria-current="true"],[aria-busy="true"],[data-status="running"],[data-state="active"],[data-state="running"]'))currentDetail=caption;
  }
 }
 // Some layouts have a public activity row rather than a semantic status
 // element. Accept only short visible leaves inside explicit activity widgets,
 // or generic processing captions outside user/assistant text.
 for(const scope of roots){
  const leaves=q(scope,'span,div,p,button').slice(-180);
  for(const e of leaves){
   if(e.childElementCount>0||!visible(e)||e.closest(commentarySelector))continue;
   const t=clean(e.innerText||e.textContent);
   if(!t||t.length>160||doneCaption.test(t))continue;
   const row=e.closest('[data-testid*="tool-progress" i],[data-testid*="tool-status" i],[data-testid*="activity" i],[data-testid*="progress" i]');
   if(row&&!e.closest(privateSelector)){
    const step=asStep(t);if(step&&!/^(?:expandir|recolher|mostrar mais|mostrar menos|show more|show less|copy|copiar)$/i.test(t)){
     if(!steps.some(x=>x.text===step.text))steps.push(step);
     detail=t;
     if(e.closest('[aria-current="true"],[aria-busy="true"],[data-status="running"],[data-state="active"],[data-state="running"]'))currentDetail=t;
    }
   }else if(!e.closest(roleSelector)&&progressCaption.test(t)){
    explicitProgress=true;if(thinkingCaption.test(t))thinking=true;
    if(genericCaption.test(t))generic=t;else if(!detail){detail=t;const step=asStep(t);if(step&&!steps.some(x=>x.text===step.text))steps.push(step);}
   }
  }
 }
 if(currentDetail)detail=currentDetail;if(!detail)detail=generic;
 // The visual public caption is authoritative over accessibility labels
 // like "Command executed", which describe the control, not its task.
 const observed=window.FFLive?.current();
 if(observed?.thinking)thinking=true;
 if(observed?.publicProgress)explicitProgress=true;
 if(observed?.detail){
  detail=observed.detail;
  for(const step of observed.steps||[])if(!steps.some(s=>s.text===step.text))steps.push(step);
 }
 if(window.FFLive?.generic.test(detail))detail='';
 const doneAction=q(root,'button,[role="button"]').some(b=>buttonLabels(b).some(t=>/^(?:copy response|copy answer|good response|bad response|regenerate response|copiar resposta|boa resposta|resposta ruim|regenerar resposta)[.!]?$/i.test(t))&&visible(b));
 // The original composer is authoritative when it exposes its send control.
 const composerSend=scopes.some(s=>q(s,'button,[role="button"]').some(b=>visible(b)&&buttonLabels(b).some(t=>/^(?:send(?:[- ]button| message| prompt)?|enviar(?: mensagem| prompt)?|send now|enviar agora)[.!]?$/i.test(t))));
 const voiceIdle=scopes.some(s=>q(s,'button,[role="button"]').some(b=>visible(b)&&buttonLabels(b).some(t=>/^(?:voice[-_ ]?(?:mode|button)|start voice(?: mode)?|advanced voice|modo de voz|iniciar (?:modo de )?voz|voice mode)[.!]?$/i.test(t))));
 // A send/voice button may coexist with a live streaming response. Strong
 // streaming signals outrank it. A stale status cannot override an enabled
 // send or voice control, preserving the image-generation idle guard.
 const enabledSend=scopes.some(s=>q(s,'button,[role="button"]').some(b=>visible(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'&&buttonLabels(b).some(t=>/^(?:send(?:[- ]button| message| prompt)?|enviar(?: mensagem| prompt)?|send now|enviar agora)[.!]?$/i.test(t))));
 const composerIdle=(composerSend||voiceIdle)&&!stop&&!stream&&(!observed?.publicProgress||enabledSend||voiceIdle);
 const completed=doneState.test(state)||doneAction;
 const generation=(!composerIdle&&(!completed||stop||stream))?(observed?.generation||{active:false,percent:null}):{active:false,percent:null};
 const hard=stop||stream||(!composerIdle&&!completed&&(activeState.test(state)||explicitProgress||generation.active));
 return {hard,stop,stream,generation,observableProgress:!!observed?.publicProgress&&!completed,turnCompleted:completed,detail,steps:steps.slice(-8),explicitProgress,thinking:thinking||/^(?:thinking|reasoning)$/i.test(state),commentaryProgress,composerIdle,completed:composerIdle||completed};
}
function textTree(node){if(!node)return '';return (node.v||'')+(node.c||[]).map(textTree).join(' ');}
function createTracker(){
 let route='',userKey='',answerKey='',answer='',messageKey='',messageBody='',lastGrowth=0,waitingSince=0,lastDetail='',lastProgress=0,steps=[];
 return function update(input){
  const t=input.now,turns=input.turns||[],sig=input.signals||{};
  const user=[...turns].reverse().find(x=>x.role==='user');
  const userIndex=user?turns.indexOf(user):-1,recent=turns.slice(userIndex+1);
  const assistant=[...recent].reverse().find(x=>x.role==='assistant');
  const latestMessage=[...recent].reverse().find(x=>x.role==='assistant'||x.role==='commentary');
  const u=user?.key||'',a=assistant?.key||'',body=clean(textTree(assistant?.root));
  const m=latestMessage?.key||'',mb=clean(textTree(latestMessage?.root));
  const freshRoute=route!==input.route;
  if(freshRoute){route=input.route;userKey=u;answerKey=a;answer=body;messageKey=m;messageBody=mb;lastGrowth=0;waitingSince=input.awaiting?t:0;lastDetail='';lastProgress=0;steps=[];}
  else{
   if(u&&u!==userKey){userKey=u;waitingSince=t;lastGrowth=0;lastDetail='';lastProgress=0;steps=[];messageKey='';messageBody='';}
   if(m&&mb&&(m!==messageKey||mb!==messageBody)){
    lastGrowth=t;
    if(latestMessage.role==='assistant')waitingSince=0;else if(!waitingSince)waitingSince=t;
   }
   answerKey=a;answer=body;messageKey=m;messageBody=mb;
  }
  if(input.awaiting&&!assistant&&!waitingSince)waitingSince=t;
  const meaningful=sig.detail&&!genericCaption.test(sig.detail)&&!doneCaption.test(sig.detail)&&!window.FFLive?.generic.test(sig.detail);
  if(meaningful&&(!sig.completed&&!input.done||sig.hard||sig.observableProgress||!!u&&(!assistant||latestMessage?.role==='commentary'))){
   if(sig.detail!==lastDetail){lastProgress=t;lastDetail=sig.detail;}
  }else if(sig.hard&&!lastDetail&&sig.detail)lastDetail=sig.detail;
  const grew=!!lastGrowth&&t-lastGrowth<2600;
  const answerGrowing=grew&&latestMessage?.role==='assistant';
  const waiting=!!waitingSince&&t-waitingSince<90000;
  const done=(!!sig.completed||!!input.done)&&!sig.hard;
  const actualHard=!!sig.hard;
  const recentProgress=!!lastProgress&&t-lastProgress<12000&&(!done||!assistant||latestMessage?.role==='commentary');
  const active=actualHard||(!done&&(grew||recentProgress||waiting||!!input.awaiting&&!assistant))||
    (!assistant&&!!waitingSince&&t-waitingSince<5000)||
    (!!sig.observableProgress&&(!assistant||latestMessage?.role==='commentary'))||
    (answerGrowing&&!input.done&&(!sig.completed||sig.composerIdle&&!sig.turnCompleted))||(recentProgress&&(!assistant||latestMessage?.role==='commentary'));
  let mode='idle';
  if(active){
   if(answerGrowing||(actualHard&&assistant&&body&&latestMessage?.role==='assistant'&&(sig.stream||!sig.thinking)))mode='writing';
   else mode='thinking';
  }
  if(sig.generation?.active)mode='image';
  // The visible step list is a snapshot too: if a public activity row is
  // removed, do not preserve stale copies in the floating window.
  steps=[];
  if(mode!=='idle'){
   for(const step of (sig.steps||[]))if(!steps.some(x=>x.text===step.text))steps.push(step);
   if(meaningful){const current=(sig.steps||[]).find(x=>x.text===sig.detail)||asStep(sig.detail);if(current){steps=steps.filter(x=>x.text!==current.text);steps.push(current);}}
  }
  steps=steps.slice(-10);
  if(mode==='idle'&&done){lastDetail='';lastProgress=0;waitingSince=0;steps=[];}
  if(mode==='writing'&&!sig.detail&&latestMessage?.role==='assistant')lastDetail='';
  const percent=mode==='image'&&Number.isInteger(sig.generation?.percent)?sig.generation.percent:null;
  const detail=mode==='image'?'Gerando imagem'+(percent===null?'…':' · '+percent+'%'):mode==='idle'?'':meaningful?sig.detail:'';
  if(mode==='image')steps=[{text:detail,kind:'image'}];
  return {activity:mode,detail,imagePercent:percent,steps:mode==='idle'?[]:steps.slice(),busy:actualHard,streamKey:active&&latestMessage?latestMessage.key:''};
 };
}
window.FFActivity={signals,createTracker,activeState,doneState};
})();
