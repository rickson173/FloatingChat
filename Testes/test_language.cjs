const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync('Extensao/i18n.js','utf8');
function context(locale,stored){
 const listeners=[]; const writes=[];
 const ctx={chrome:{i18n:{getUILanguage:()=>locale},storage:{local:{get:async()=>stored?{ffUiLanguageChoice:stored}:{},set:async obj=>{writes.push(obj);listeners.forEach(fn=>fn({ffUiLanguageChoice:{newValue:obj.ffUiLanguageChoice}},'local'));}},onChanged:{addListener:fn=>listeners.push(fn)}}},console};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 return {ctx,writes,change:v=>listeners.forEach(fn=>fn({ffUiLanguageChoice:{newValue:v}},'local'))};
}
(async()=>{
 const a=context('pt-BR'); await a.ctx.FFLocale.ready;
 assert.equal(a.ctx.FFLocale.language(),'en');
 assert.equal(a.ctx.FFLocale.t('Tarefas'),'Tasks');
 await a.ctx.FFLocale.set('en');assert.equal(a.ctx.FFLocale.t('Tarefas'),'Tasks');
 assert.equal(a.ctx.FFLocale.message('Download interrompido pelo Chrome: example.zip'),'Download interrupted by Chrome: example.zip');
 assert.equal(a.ctx.FFLocale.t('Um conteúdo personalizado'),'Um conteúdo personalizado');
 assert.equal(a.writes[0].ffUiLanguageChoice,'en');await a.ctx.FFLocale.set('invalid');assert.equal(a.writes.length,1);
 a.change('pt-BR');assert.equal(a.ctx.FFLocale.t('Tarefas'),'Tarefas');
 const b=context('en-US','pt-BR');await b.ctx.FFLocale.ready;assert.equal(b.ctx.FFLocale.language(),'pt-BR');
 const c=context('es-ES');await c.ctx.FFLocale.ready;assert.equal(c.ctx.FFLocale.language(),'en');assert.equal(c.ctx.FFLocale.t('Enviar'),'Send');
 const m=JSON.parse(fs.readFileSync('Extensao/manifest.json','utf8'));
 assert.equal(m.version,'0.4.53');assert.equal(m.content_scripts[0].js[0],'i18n.js');
 for(const locale of ['en','pt_BR','pt_PT']){const messages=JSON.parse(fs.readFileSync('Extensao/_locales/'+locale+'/messages.json'));assert(messages.description.message&&messages.actionTitle.message);}
 const win=fs.readFileSync('Windows/FloatingChat.cs','utf8');const langs=fs.readFileSync('Windows/Language.cs','utf8');
 assert(win.includes('Task.Factory.StartNew<Dictionary<string,object>>(new Func<Dictionary<string,object>>(ReadInitialFrame))'));
 assert(!win.includes('Task.Factory.StartNew(ReadInitialFrame)'));
 assert(win.includes('{"language",FFText.Language}'));assert(win.includes('Str(q, "text"), 13, White'));assert(win.includes('linkNotice=="Processando link…"'));
 for(const key of ['Tarefas','Enviar','Pensando…','Gerando imagem','Pronto','Idioma / Language'])assert(langs.includes(JSON.stringify(key)));
 assert(fs.readFileSync('Windows/Instalar.ps1','utf8').includes("'Language.cs'"));
 console.log('PASS: browser default, persisted preference, locale switch, fallback, status translation, unchanged content path and installer wiring.');
})().catch(e=>{console.error(e);process.exitCode=1});
