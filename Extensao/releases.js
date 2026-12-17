'use strict';
// Public release assets only; source archives and prereleases are not updates.
const FFRelease=(()=>{
 const repo='rickson173/FloatingChat';
 const page='https://github.com/'+repo+'/releases';
 const api='https://api.github.com/repos/'+repo+'/releases/latest';
 const version=v=>{const m=/^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v));return m?m.slice(1).map(Number):null;};
 function newer(a,b){const x=version(a),y=version(b);if(!x||!y)return false;for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i];}return false;}
 function parse(r,current){
  if(!r||r.draft||r.prerelease||!version(r.tag_name))return {kind:'unavailable'};
  const v=version(r.tag_name).join('.');
  if(!newer(v,current))return {kind:'current',version:v};
  const name='FloatingChat-'+v+'.zip';
  const a=(Array.isArray(r.assets)?r.assets:[]).find(a=>a.name===name&&a.state==='uploaded'&&a.size>0&&a.browser_download_url==='https://github.com/'+repo+'/releases/download/'+encodeURIComponent(r.tag_name)+'/'+name);
  return a?{kind:'available',version:v,url:a.browser_download_url,name}:{kind:'missing',version:v};
 }
 return {repo,page,api,parse,newer};
})();
if(typeof module!=='undefined')module.exports=FFRelease;
if(typeof document!=='undefined')(()=>{
 const el=id=>document.getElementById(id);
 const labels={
  en:{title:'Updates',installed:'Installed',loading:'Checking GitHub…',current:'You are up to date.',available:'Version {v} available.',missing:'Version {v} found; installer ZIP not published.',unavailable:'No public stable release found.',error:'Could not check GitHub. Try again.',download:'Download update',check:'Check again',github:'GitHub releases',started:'Download requested. Follow installation instructions in the release.',downloading:'Starting download…'},
  'pt-BR':{title:'Atualizações',installed:'Instalada',loading:'Consultando GitHub…',current:'Você está na versão atual.',available:'Versão {v} disponível.',missing:'Versão {v} encontrada; ZIP de instalação não publicado.',unavailable:'Nenhuma release pública estável encontrada.',error:'Não foi possível consultar o GitHub. Tente novamente.',download:'Baixar atualização',check:'Verificar novamente',github:'Releases no GitHub',started:'Download solicitado. Siga as instruções de instalação da release.',downloading:'Iniciando download…'}
 };
 const current=chrome.runtime.getManifest().version;
 let info={kind:'loading'},checking=false,downloading=false,message='';
 function paint(){
  const t=labels[FFLocale.language()]||labels.en;
  el('updatesTitle').textContent=t.title;el('currentVersion').textContent=t.installed+' '+current;
  el('releaseStatus').textContent=(t[message||info.kind]||t.error).replace('{v}',info.version||'');
  el('downloadRelease').hidden=info.kind!=='available';el('downloadRelease').disabled=checking||downloading;
  el('downloadRelease').textContent=t.download;el('checkRelease').textContent=t.check;el('checkRelease').disabled=checking||downloading;el('viewReleases').textContent=t.github;
 }
 async function check(force=false){
  if(checking||downloading)return;
  checking=true;message='loading';paint();
  try{
   const key='floatingChatReleaseCache';
   const cache=(await chrome.storage.local.get(key))[key];
   if(!force&&cache?.repo===FFRelease.repo&&Date.now()-cache.at<900000&&cache.at<=Date.now()){
    info=cache.status===404?{kind:'unavailable'}:FFRelease.parse(cache.release,current);
   }else{
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),10000);
    try{
     const r=await fetch(FFRelease.api,{headers:{Accept:'application/vnd.github+json'},signal:controller.signal,credentials:'omit',cache:'no-store'});
     if(r.status===404){info={kind:'unavailable'};await chrome.storage.local.set({[key]:{repo:FFRelease.repo,at:Date.now(),status:404}});}
     else if(r.ok){const release=await r.json();info=FFRelease.parse(release,current);await chrome.storage.local.set({[key]:{repo:FFRelease.repo,at:Date.now(),status:200,release}});}
     else throw Error('HTTP '+r.status);
    }finally{clearTimeout(timer);}
   }
   message='';
  }catch{info={kind:'error'};message='';}finally{checking=false;paint();}
 }
 el('checkRelease').addEventListener('click',()=>check(true));
 el('viewReleases').addEventListener('click',()=>chrome.tabs.create({url:FFRelease.page}));
 el('downloadRelease').addEventListener('click',async()=>{
  if(info.kind!=='available'||checking||downloading)return;
  downloading=true;message='downloading';paint();
  try{const id=await chrome.downloads.download({url:info.url,filename:info.name,saveAs:false,conflictAction:'uniquify'});message=Number.isInteger(id)?'started':'error';}catch{message='error';}finally{downloading=false;paint();}
 });
 FFLocale.onChange(paint);FFLocale.ready.then(()=>check());
})();
