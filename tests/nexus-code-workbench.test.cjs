const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const core=require('../nexus-source-studio.js');
function harness(){
  const nodes=new Map(),events=new Map(),storage=new Map();
  const make=()=>({dataset:{},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},contains(){return false;},remove(){}},value:'',textContent:'',innerHTML:'',selectionStart:0,selectionEnd:0,scrollTop:0,scrollLeft:0,
    setAttribute(){},matches(){return false;},focus(){},setSelectionRange(){},getBoundingClientRect(){return {left:0,top:0,width:1000,height:500};}});
  const host={clientWidth:1000,innerHTML:'',querySelector(s){if(!nodes.has(s))nodes.set(s,make());return nodes.get(s);},querySelectorAll(){return [];},closest(){return null;},
    addEventListener(k,f){const a=events.get(k)||[];a.push(f);events.set(k,a);},removeEventListener(k,f){events.set(k,(events.get(k)||[]).filter(x=>x!==f));}};
  const window={NEXUSSourceStudio:core};
  vm.runInNewContext(fs.readFileSync(require.resolve('../nexus-code-workbench.js'),'utf8'),{window,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},setTimeout,clearTimeout,Blob,URL,console});
  const fire=(type,event)=>{for(const f of events.get(type)||[])f(event);};
  return {host,window,fire,storage,nodes};
}
test('HTML starts in split view, updates preview and saves edited source',async()=>{
  const {host,window,fire}=harness();let saved;
  const editor=window.NEXUSCodeWorkbench.mount(host,{name:'page.html',content:'<h1>One</h1>',getName:()=> 'page.html',onSave:async v=>{saved=v;}});
  assert.equal(host.querySelector('[data-wb-panes]').dataset.view,'split');
  assert.match(host.querySelector('[data-wb-frame]').srcdoc,/<h1>One/);
  const input=host.querySelector('[data-wb-input]');input.value='<h1>Two</h1>';
  fire('input',{target:input});
  await new Promise(r=>setTimeout(r,240));
  assert.match(host.querySelector('[data-wb-frame]').srcdoc,/<h1>Two/);
  await editor.flush();assert.equal(saved.content,'<h1>Two</h1>');editor.destroy();
});
test('split resizing persists and settings can switch preview layout',()=>{
  const {host,window,fire,storage}=harness();
  const editor=window.NEXUSCodeWorkbench.mount(host,{name:'a.html',content:'',getName:()=> 'a.html',onSave:async()=>{}});
  const divider={closest:s=>s==='[data-wb-divider]'?divider:null,setPointerCapture(){}};
  fire('pointerdown',{target:divider,pointerId:1,preventDefault(){}});
  fire('pointermove',{pointerId:1,clientX:710,clientY:100});fire('pointerup',{pointerId:1});
  assert.equal(JSON.parse(storage.get('nexus-code-workbench-v1')).share,71);
  const pref={dataset:{wbPref:'layout'},value:'rows',matches:s=>s==='[data-wb-pref]'};
  fire('change',{target:pref});assert.equal(host.querySelector('[data-wb-panes]').dataset.layout,'rows');editor.destroy();
});

test('local suggestions can be accepted with the keyboard',async()=>{
  const {host,window,fire}=harness();let saved;
  const editor=window.NEXUSCodeWorkbench.mount(host,{name:'a.js',content:'',getName:()=> 'a.js',onSave:async v=>{saved=v;}});
  const input=host.querySelector('[data-wb-input]');
  input.value='cons';input.selectionStart=input.selectionEnd=4;
  input.setRangeText=(value,a,z)=>{input.value=input.value.slice(0,a)+value+input.value.slice(z);input.selectionStart=input.selectionEnd=a+value.length;};
  fire('input',{target:input});
  assert.equal(host.querySelector('[data-wb-suggestions]').hidden,false);
  fire('keydown',{target:input,key:'Tab',preventDefault(){},stopPropagation(){}});
  assert.equal(input.value,'const');await editor.flush();assert.equal(saved.content,'const');editor.destroy();
});
