'use strict';
const $=id=>document.getElementById(id);
const strings={
 en:{enable:'Floating window',desc:'Show the floating chat and its bubble.',language:'Language',open:'Open FloatingChat',close:'Close FloatingChat',closing:'Closing…',opening:'Opening…',closed:'Window closed',apply:'Apply language now',connecting:'Connecting…',active:'Window enabled',off:'Window disabled',waiting:'Enabled · open a ChatGPT tab',pending:'Language saved. Finish any current response or draft, then apply again or close and reopen the window.',reload:'Reload the ChatGPT tab, then try again.',error:'Could not connect. Try again.',update:'The Windows window is from an older version. Run Instalar-Janela.bat from this release.',saved:'Settings saved.',disabled:'Enable the floating window first.'},
 'pt-BR':{enable:'Janela flutuante',desc:'Exibir o chat flutuante e sua bolinha.',language:'Idioma',open:'Abrir FloatingChat',close:'Fechar FloatingChat',closing:'Fechando…',opening:'Abrindo…',closed:'Janela fechada',apply:'Aplicar idioma agora',connecting:'Conectando…',active:'Janela ativada',off:'Janela desativada',waiting:'Ativada · abra uma aba do ChatGPT',pending:'Idioma salvo. Termine a resposta ou o rascunho atual e aplique novamente, ou feche e reabra a janela.',reload:'Recarregue a aba do ChatGPT e tente novamente.',error:'Não foi possível conectar. Tente novamente.',update:'A janela do Windows é de uma versão antiga. Execute Instalar-Janela.bat desta versão.',saved:'Configurações salvas.',disabled:'Ative a janela flutuante primeiro.'}
};
let state=null,locked=false,tabId=null,transient='',error=false;
const L=()=>strings[FFLocale.language()]||strings.en;
function paint(){
 const t=L();document.documentElement.lang=FFLocale.language();$('enableLabel').textContent=t.enable;$('enableDescription').textContent=t.desc;$('languageLabel').textContent=t.language;$('toggle').textContent=state?.closing?t.closing:state?.opening?t.opening:state?.connected?t.close:t.open;$('apply').textContent=t.apply;
 const enabled=state?.enabled!==false,connected=!!state?.connected,pending=connected&&state.nativeLanguage!==state.language,needsUpdate=!!state?.updateRequired;
 $('enabled').checked=enabled;$('language').value=FFLocale.language();
 $('status').textContent=!state?t.connecting:!enabled?t.off:state.closing?t.closing:state.opening?t.opening:connected?t.active:state.closed?t.closed:t.waiting;$('status').dataset.state=enabled&&connected?'on':'off';
 $('enabled').disabled=locked||!state||needsUpdate;$('language').disabled=locked||!state;$('toggle').disabled=locked||!state||!enabled||needsUpdate||!!state?.closing||!!state?.opening;
 $('apply').hidden=!pending||!enabled||needsUpdate;$('apply').disabled=locked;
 $('notice').textContent=needsUpdate?t.update:transient?t[transient]||t.error:pending?t.pending:'';$('notice').dataset.error=String(error);
}
async function call(action,extra={}){
 return chrome.runtime.sendMessage({type:'ff-popup',action,tabId,...extra});
}
async function refresh(){
 if(locked)return;
 try{const r=await call('status');if(r?.ok){state=r;if(state.connected&&transient==='waiting')transient='';}else{transient='error';error=true;}}catch{transient='error';error=true;}paint();
}
async function change(action,extra={}){
 if(locked)return;locked=true;transient='';error=false;paint();
 try{const r=await call(action,extra);if(r?.ok){state=r;transient=r.waiting?'waiting':'';}else{transient=r?.reason==='reload'?'reload':r?.reason==='disabled'?'disabled':'error';error=true;}}
 catch{transient='error';error=true;}
 finally{locked=false;paint();setTimeout(refresh,600);}
}
$('enabled').addEventListener('change',e=>change('enabled',{enabled:e.target.checked}));
$('language').addEventListener('change',e=>change('language',{language:e.target.value}));
$('toggle').addEventListener('click',()=>change('toggle'));
$('apply').addEventListener('click',()=>change('language',{language:FFLocale.language()}));
FFLocale.onChange(paint);
(async()=>{await FFLocale.ready;try{tabId=(await chrome.tabs.query({active:true,currentWindow:true}))[0]?.id??null;}catch{}await refresh();setInterval(refresh,1000);})();
