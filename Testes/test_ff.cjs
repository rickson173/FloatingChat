const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync('Extensao/conversation.js','utf8').replace('setInterval(scheduleAuto,15000);scheduleAuto(true);','globalThis.test={fileName,autoFile,autoScan,scheduleAuto,autoCandidates,directUrl};');
const calls=[],saved={},roots=[];
class E{
 constructor(tag,attrs={},text='',children=[]){this.tagName=tag.toUpperCase();this.attrs=attrs;this.textContent=text;this.children=children;this.childElementCount=children.length;this.nodeType=1;this.isConnected=true;this.hidden=false;this.disabled=false;for(const c of children)c.parentElement=this;}
 getAttribute(k){return this.attrs[k]??null} hasAttribute(k){return k in this.attrs}
 matches(sel){if(sel==='*')return true;if(sel.includes('a[href]')&&this.tagName==='A'&&this.hasAttribute('href'))return true;if(sel.includes('button')&&this.tagName==='BUTTON')return true;if(sel.includes('[data-message-id]')&&this.hasAttribute('data-message-id'))return true;if(sel.includes('[data-channel="final"]')&&this.attrs['data-channel']==='final')return true;if(sel.includes('[data-message-author-role="assistant"]')&&this.attrs['data-message-author-role']==='assistant')return true;return false}
 closest(s){for(let x=this;x;x=x.parentElement)if(x.matches(s))return x;return null}
 querySelectorAll(s){let out=[];for(const c of this.children){if(c.matches(s))out.push(c);out.push(...c.querySelectorAll(s))}return out}
 contains(x){return this===x||this.children.some(c=>c.contains(x))}
 getClientRects(){return [1]}
}
const ctx={URL,location:{href:'https://chatgpt.com/c/test',origin:'https://chatgpt.com',pathname:'/c/test'},document:{documentElement:{},querySelectorAll:s=>roots.filter(r=>r.matches(s)),querySelector:()=>null},getComputedStyle:()=>({visibility:'visible',display:'block',opacity:'1'}),MutationObserver:class{observe(){}},chrome:{runtime:{onMessage:{addListener(){}},sendMessage:async()=>({ok:true})}},crypto:require('crypto').webcrypto,console,Map,Set,WeakMap,Date,clearTimeout,setTimeout};
ctx.window=ctx;vm.createContext(ctx);vm.runInContext(source,ctx);
const t=ctx.test;
function root(id,...children){const r=new E('div',{'data-channel':'final','data-message-id':id},'',children);roots.push(r);return r;}
const sandbox=new E('a',{href:'/mnt/data/FloatingChat-teste.txt'},'FloatingChat-teste.txt');
const name=new E('span',{},'FloatingChat-teste.txt'), caption=new E('span',{},'TXT · 100 bytes'), button=new E('button',{},'Baixar');
const card=new E('div',{},'FloatingChat-teste.txtTXT · 100 bytesBaixar',[name,caption,button]);
root('r',sandbox,card);
assert.equal(t.autoFile(sandbox).name,'FloatingChat-teste.txt');
assert.equal(t.autoFile(button).name,'FloatingChat-teste.txt');
assert.equal(t.autoCandidates().candidates.length,1);
assert.equal(t.autoCandidates().candidates[0].el,sandbox);
const direct=new E('a',{href:'/backend-api/estuary/content?id=file_abc'},'novo.txt');root('direct',direct);
assert.equal(t.autoFile(direct).name,'novo.txt');
assert.equal(t.directUrl(direct),'https://chatgpt.com/backend-api/estuary/content?id=file_abc');
const ext=new E('a',{href:'https://example.com/file.txt'},'file.txt');root('ext',ext);
assert.equal(t.autoFile(ext),null);
console.log('PASS: relative sandbox, filename on card, deduplication, backend URL, unrelated link exclusion');
