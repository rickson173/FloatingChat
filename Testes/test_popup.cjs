const assert=require('assert'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync('Extensao/bridge.js','utf8').split('// All link actions')[0];
function event(){const callbacks=[];return {addListener:fn=>callbacks.push(fn),emit:(...args)=>callbacks.map(fn=>fn(...args))};}
function port(name='native',sender={}){return {name,sender,onMessage:event(),onDisconnect:event(),sent:[],postMessage(m){this.sent.push(m)},disconnect(){}};}
let saved={},native=port(),page=port('ff-floating-chat-auto',{tab:{id:42},frameId:0,url:'https://chatgpt.com/c/test'}),lang='en';
const onConnect=event(),onMessage=event(),onClicked=event();
const chrome={runtime:{id:'x',getURL:x=>'chrome-extension://x/'+x,getManifest:()=>({version:'0.4.53'}),onConnect,onMessage,connectNative:()=>native},storage:{session:{get:async()=>({}),set:async()=>{}},local:{get:async()=>saved,set:async x=>Object.assign(saved,x)}},action:{onClicked,setBadgeText:async()=>{},setTitle:async()=>{}},notifications:{create:async()=>{}},tabs:{query:async()=>[{id:42,active:true,url:'https://chatgpt.com/c/test'}],get:async()=>({id:42,url:'https://chatgpt.com/c/test'}),sendMessage:async()=>({ok:true})}};
const ctx={chrome,FFLocale:{t:s=>s,message:s=>s,ready:Promise.resolve(),language:()=>lang,set:async v=>lang=v},importScripts(){},replayDownloads(){},setTimeout:()=>1,clearTimeout(){},console,URL};
vm.createContext(ctx);vm.runInContext(src,ctx);
const popup={id:'x',url:'chrome-extension://x/popup.html'};
function action(action,props={},sender=popup){return new Promise(resolve=>onMessage.emit({type:'ff-popup',action,...props},sender,resolve));}
(async()=>{
 assert.equal((await action('status')).enabled,true);
 await Promise.all(onConnect.emit(page));assert.equal(native.sent[0].type,'initialize');assert.equal(native.sent[0].language,'en');
 native.onMessage.emit({type:'nativeReady',language:'en',version:'0.4.53'});
 assert.equal((await action('status')).connected,true);
 await action('enabled',{enabled:false});assert.equal(saved.ffOverlayEnabled,false);assert.equal(native.sent.at(-1).type,'overlayEnabled');assert.equal(native.sent.at(-1).enabled,false);
 assert.equal((await action('toggle')).reason,'disabled');
 const denied=port('ff-floating-chat-auto',{tab:{id:43},frameId:0,url:'https://chatgpt.com/c/test2'});await Promise.all(onConnect.emit(denied));assert.equal(denied.sent[0].type,'ignored');
 await action('enabled',{enabled:true});assert.equal(saved.ffOverlayEnabled,true);assert.equal(native.sent.at(-1).enabled,true);
 await action('language',{language:'pt-BR'});assert.equal(lang,'pt-BR');assert.equal(native.sent.at(-1).type,'uiLanguage');assert.equal(native.sent.at(-1).language,'pt-BR');
 assert.equal((await action('enabled',{enabled:false},{id:'x',url:'https://chatgpt.com/',tab:{id:42}})).reason,'unauthorized');
 native.onMessage.emit({type:'closed',reason:'language'});native.onDisconnect.emit();
 const second=port('ff-floating-chat',{tab:{id:42},frameId:0,url:'https://chatgpt.com/c/test'});native=port();await Promise.all(onConnect.emit(second));assert.equal(native.sent[0].language,'pt-BR');
 native.onMessage.emit({type:'nativeReady',language:'pt-BR',version:'0.4.53'});
 const requested=await action('toggle');assert.equal(requested.closing,true);assert.equal(requested.closed,true);assert.equal(native.sent.at(-1).type,'closeWindow');
 native.onMessage.emit({type:'closed',reason:'user'});native.onDisconnect.emit();
 assert.equal((await action('status')).connected,false);assert.equal((await action('status')).closed,true);
 const blocked=port('ff-floating-chat-auto',{tab:{id:42},frameId:0,url:'https://chatgpt.com/c/test'});await Promise.all(onConnect.emit(blocked));assert.equal(blocked.sent[0].type,'ignored');
 await action('toggle');
 const third=port('ff-floating-chat',{tab:{id:42},frameId:0,url:'https://chatgpt.com/c/test'});native=port();await Promise.all(onConnect.emit(third));native.onMessage.emit({type:'nativeReady',language:'pt-BR',version:'0.4.53'});assert.equal((await action('status')).connected,true);assert.equal((await action('status')).closed,false);
 assert(fs.readFileSync('Windows/FloatingChat.cs','utf8').includes('if(Str(m,"type")=="closeWindow"){closeReason="user";Close();return;}'));
 const m=JSON.parse(fs.readFileSync('Extensao/manifest.json'));assert.equal(m.action.default_popup,'popup.html');
 console.log('PASS: popup authentication, default language, native boot, persistent on/off, no auto-open while disabled, and preference survives reconnect.');
})().catch(e=>{console.error(e);process.exitCode=1});
