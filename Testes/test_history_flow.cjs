const vm=require('vm'),fs=require('fs'),assert=require('assert');
let doc;
class T{constructor(s){this.nodeType=3;this.nodeValue=s;this.textContent=s;}compareDocumentPosition(b){return order(this,b);}}
function order(a,b){const all=[];function walk(x){all.push(x);for(const c of x.childNodes||[])walk(c)}walk(doc);return all.indexOf(a)<all.indexOf(b)?4:2}
class E{
 constructor(tag,attr={},children=[]){this.nodeType=1;this.tagName=tag.toUpperCase();this.attrs=attr;this.childNodes=children.map(c=>typeof c==='string'?new T(c):c);for(const c of this.childNodes)c.parentElement=this;this.hidden=false;this.disabled=false;}
 get children(){return this.childNodes.filter(c=>c.nodeType===1)}get childElementCount(){return this.children.length}get textContent(){return this.childNodes.map(c=>c.textContent).join(' ')}get innerText(){return this.textContent}get className(){return this.attrs.class||''}
 get isConnected(){return doc.contains(this)}getAttribute(k){return this.attrs[k]??null}hasAttribute(k){return k in this.attrs}
 matches(selectors){return selectors.split(',').some(raw=>{let s=raw.trim();if(!s||s.includes('>'))return false;
 let m=s.match(/^[a-z][a-z0-9-]*/i);if(m&&this.tagName!==m[0].toUpperCase())return false;if(s.startsWith('#')&&this.attrs.id!==s.slice(1))return false;
 for(const c of s.matchAll(/\.([a-zA-Z0-9_-]+)(?![^\[]*\])/g))if(!this.className.split(' ').includes(c[1]))return false;
 for(const a of s.matchAll(/\[([\w-]+)(?:([*^$|~]?=)"([^"]*)"\s*(i)?)?\]/g)){let v=this.getAttribute(a[1]);if(v===null)return false;if(a[2]){let target=a[3];if(a[4]){v=v.toLowerCase();target=target.toLowerCase()}if(a[2]==='='&&v!==target||a[2]==='*='&&!v.includes(target)||a[2]==='^='&&!v.startsWith(target))return false;}}
 return true;});}
 closest(s){for(let n=this;n?.nodeType===1;n=n.parentElement)if(n.matches(s))return n;return null}
 contains(e){return this===e||this.childNodes.some(c=>c===e||c.contains?.(e))}
 querySelectorAll(s){let list=[];for(const c of this.children){if(c.matches(s))list.push(c);list.push(...c.querySelectorAll(s))}return list}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 getClientRects(){return this.isConnected?[{width:100,height:20}]:[]}getBoundingClientRect(){return {width:100,height:20}}
 compareDocumentPosition(b){return order(this,b)}
 append(c){c.parentElement=this;this.childNodes.push(c)}
 remove(c){this.childNodes=this.childNodes.filter(x=>x!==c);c.parentElement=null}
}
const el=(tag,attr,...c)=>new E(tag,attr,c);
const composer=el('form',{},el('textarea',{id:'prompt-textarea'}));
const user=el('div',{'data-message-type':'user','data-message-id':'u1'},'Minha pergunta nova');
const header=el('button',{'aria-expanded':'false'},el('svg',{}),el('span',{},'Refining file candidate rules'));
const status=el('div',{'data-testid':'tool-progress','aria-busy':'true'},header);
const main=el('main',{},composer,user,status);
doc=el('body',{},main);doc.body=doc;doc.documentElement=doc;doc.createTreeWalker=(n)=>{let a=[];function w(x){if(x.nodeType===3)a.push(x);for(const c of x.childNodes||[])w(c)}w(n);let i=0;return {nextNode:()=>a[i++]||null}};
const cs={display:'block',visibility:'visible',opacity:'1',borderTopWidth:'0',borderBottomWidth:'0',borderTopStyle:'none',borderRadius:'0',getPropertyValue:()=>''};
const ctx={document:doc,window:null,NodeFilter:{SHOW_TEXT:4},getComputedStyle:()=>cs,MutationObserver:class{observe(){}},chrome:{runtime:{onMessage:{addListener(){}}}},URL,location:{href:'https://chatgpt.com/c/test',origin:'https://chatgpt.com',pathname:'/c/test'},console,TextEncoder,clearTimeout,setTimeout};ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync('Extensao/live.js','utf8'),ctx);vm.runInContext(fs.readFileSync('Extensao/activity.js','utf8'),ctx);
vm.runInContext(fs.readFileSync('Extensao/conversation.js','utf8').replace('setInterval(scheduleAuto,15000);scheduleAuto(true);',''),ctx);
const route='https://chatgpt.com/c/test',read=()=>ctx.FFConversation.read(route,{composer,liveActive:true});
let turns=read();
console.log('initial roles',turns.map(t=>t.role),ctx.FFLive.diagnostics());
assert(turns.some(t=>t.role==='user'),'new role recognized');
assert.equal(ctx.FFLive.current().detail,'Refining file candidate rules');
const userKey=turns.find(t=>t.role==='user').key;header.children[1].childNodes=[new T('Validating downloaded files')];header.children[1].childNodes[0].parentElement=header.children[1];
turns=read();assert.equal(ctx.FFLive.current().detail,'Validating downloaded files');
const a=el('div',{'data-message-author-role':'assistant','data-message-id':'a','data-is-streaming':'true'},el('p',{},'Primeira parte da resposta.'));
main.append(a);turns=read();assert(turns.some(t=>t.role==='assistant'&&JSON.stringify(t.root).includes('Primeira parte')));
main.remove(user);turns=read();assert(turns.some(t=>t.role==='user'&&t.key===userKey),'preserve remounted user');
a.children[0].childNodes=[new T('Primeira parte da resposta. Segunda parte.')];a.children[0].childNodes[0].parentElement=a.children[0];turns=read();assert(turns.some(t=>t.role==='assistant'&&JSON.stringify(t.root).includes('Segunda parte')));
console.log('PASS: composer before chat, real public status label, changed public row, user remount, assistant streaming');
main.remove(a);main.remove(status);
turns=ctx.FFConversation.read(route,{composer,liveActive:false});
assert(turns.some(t=>t.role==='user'&&t.key===userKey),'empty DOM preserves history');
assert(turns.some(t=>t.role==='assistant'&&JSON.stringify(t.root).includes('Segunda parte')),'empty DOM preserves assistant');
const user2=el('div',{'data-message-author-role':'user','data-message-id':'u2'},'Outra pergunta');main.append(user2);
turns=ctx.FFConversation.read(route,{composer,liveActive:true});
assert(turns.filter(t=>t.role==='user').length===2,'new prompt retains prior history');
main.remove(user2);
turns=ctx.FFConversation.read('https://chatgpt.com/c/other',{composer,liveActive:false});
assert.equal(turns.length,0,'no history across route');
console.log('PASS: full projected history retained during unmount and new request; route isolation');
