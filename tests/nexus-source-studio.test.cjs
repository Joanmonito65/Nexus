const test=require('node:test');
const assert=require('node:assert/strict');
const studio=require('../nexus-source-studio.js');
const core=require('../nexus-converter-core.js');
const fs=require('node:fs');
const vm=require('node:vm');

test('source registry recognizes primary and alternate extensions',()=>{
  for(const [id,,ext] of studio.languages)assert.equal(studio.languageFor('file.'+ext),id,ext);
  assert.equal(studio.languageFor('module.mjs'),'javascript');
  assert.equal(studio.languageFor('header.hpp'),'cpp');
  assert.equal(studio.languageFor('unknown.bin'),null);
  assert.equal(studio.isSubtitle('captions.VTT'),true);
});
test('basic diagnostics ignore strings and comments and escape highlighted content',()=>{
  assert.ok(studio.scan('const = 1;','javascript').errors.length);
  assert.ok(studio.scan('function f() {','javascript').errors.length);
  assert.equal(studio.scan('const s = "}"; // (\\n','javascript').errors.length,0);
  assert.ok(studio.scan('{"x": }','json').errors.length);
  assert.equal(studio.scan('{"x": [1, 2]}','json').errors.length,0);
  assert.equal(studio.scan("<p>Don't panic</p>",'html').errors.length,0);
  assert.ok(studio.scan('<p title="unfinished','html').errors.length);
  const html=studio.highlight('<script>&',[]);
  assert.ok(html.includes('&lt;script&gt;&amp;'));
  assert.equal(studio.scan('a'.repeat(250001),'python').limited,true);
});
test('SubRip and WebVTT cues preserve timing, text and WebVTT metadata',()=>{
  const srt='1\r\n00:00:01,250 --> 00:00:03,000\r\nHello 🌍\r\nSecond line\r\n';
  const parsed=studio.parseCues(srt,'srt');
  assert.equal(parsed.entries[0].start,1250);
  assert.equal(parsed.entries[0].text,'Hello 🌍\nSecond line');
  assert.equal(studio.parseCues(studio.buildCues(parsed),'srt').entries[0].end,3000);
  const vtt='WEBVTT\n\nNOTE example\nKeep this\n\nid-1\n00:01.000 --> 00:02.500 align:start\nHi\n';
  const v=studio.parseCues(vtt,'vtt');
  assert.equal(v.entries[0].kind,'raw');
  assert.equal(v.entries[1].settings,' align:start');
  assert.match(studio.buildCues(v),/NOTE example\nKeep this/);
  assert.match(studio.buildCues(v),/00:00:01.000 --> 00:00:02.500 align:start/);
  assert.throws(()=>studio.parseCues('1\n00:00:03,000 --> 00:00:01,000\nBad','srt'));
  assert.throws(()=>studio.parseCues('no header','vtt'));
  assert.throws(()=>studio.parseTime('00:60:00,000'));
});
test('source conversion options match supported text representations',()=>{
  for(const ext of Object.keys(core.sourceFormats)){
    assert.equal(core.kind('file.'+ext),'source',ext);
    assert.ok(core.targets('file.'+ext).includes('source-json'),ext);
    assert.ok(core.targets('file.txt').includes(ext),ext);
    assert.ok(core.targets('file.json').includes(ext),ext);
    assert.ok(studio.languageFor('file.'+ext),ext);
  }
  assert.equal(core.outputName('hello.py','source-json'),'hello-source.json');
  assert.equal(core.kind('file.mjs'),'source');
});
test('actual converter handles source wrappers and rejects mismatched JSON',async()=>{
  const window={NEXUSConverterCore:core};
  vm.runInNewContext(fs.readFileSync(require.resolve('../nexus-converter.js'),'utf8'),{window,Blob,AbortController,TextEncoder,TextDecoder,console});
  const convert=window.NEXUSFileConverter.convert;
  const file=(name,text)=>Object.assign(new Blob([text]),{name});
  const source='print("héllo 🌍")\r\n';
  const wrapped=JSON.parse(await (await convert(file('a.py',source),'source-json')).text());
  assert.equal(wrapped.format,'nexus-source-v1');
  assert.equal(wrapped.extension,'py');
  assert.equal(await (await convert(file('a.json',JSON.stringify(wrapped)),'py')).text(),source);
  assert.equal(await (await convert(file('a.txt',source),'py')).text(),source);
  await assert.rejects(()=>convert(file('a.json',JSON.stringify(wrapped)),'js'),/matching/);
  await assert.rejects(()=>convert(file('a.json','{"text":"not a source wrapper"}'),'py'),/matching/);
});

test('JavaScript parser catches syntax errors without executing source',()=>{
  assert.equal(studio.scan('const re = /[)]/; const n = 1;','javascript').errors.length,0);
  const bad=studio.scan('const x = ;','javascript');
  assert.equal(bad.checked,true);
  assert.match(bad.errors[0].message,/JavaScript/);
  assert.equal(studio.scan('throw new Error("never executed");','javascript').errors.length,0);
});

function editorHarness(){
  const elements=new Map(),listeners={};
  const node=()=>({value:'',textContent:'',innerHTML:'',classList:{toggle(){}}});
  const host={innerHTML:'',querySelector(selector){if(!elements.has(selector))elements.set(selector,node());return elements.get(selector);},querySelectorAll(){return [];},
    addEventListener(type,fn){listeners[type]=fn;},removeEventListener(type){delete listeners[type];}};
  const window={NEXUSSourceStudio:studio,NEXUSDialogs:{confirm:async()=>true}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../nexus-source-editor.js'),'utf8'),{window,Blob,URL,setTimeout,clearTimeout,Event,structuredClone,TextDecoder,console});
  return {host,window,listeners};
}
test('source editor reports saving only after persistence resolves',async()=>{
  const {host,window,listeners}=editorHarness();let resolve,received;
  const editor=window.NEXUSSourceEditor.mount(host,{name:'a.js',content:'const a=1;',getName:()=> 'a.js',onSave:value=>{received=value;return new Promise(r=>{resolve=r;});}});
  listeners.input({target:{value:'const a=2;',matches:s=>s==='[data-source-input]'}});
  const saved=editor.flush();
  await new Promise(r=>setImmediate(r));
  assert.equal(host.querySelector('[data-source-status]').textContent,'Saving…');
  assert.equal(received.content,'const a=2;');
  resolve();await saved;
  assert.equal(host.querySelector('[data-source-status]').textContent,'Saved');
  editor.destroy();
});
test('source editor exposes save failure and subtitle actions retain cues',async()=>{
  const {host,window,listeners}=editorHarness();let fail=true,received;
  const editor=window.NEXUSSourceEditor.mount(host,{name:'a.srt',content:'1\n00:00:00,000 --> 00:00:02,000\nHello\n',getName:()=> 'a.srt',onSave:async value=>{if(fail)throw new Error('Storage unavailable');received=value;}});
  listeners.click({target:{closest:()=>({dataset:{sourceAction:'add-cue'}})}});
  await assert.rejects(()=>editor.flush(),/Storage unavailable/);
  assert.match(host.querySelector('[data-source-status]').textContent,/Save failed/);
  fail=false;await editor.flush();
  assert.equal(studio.parseCues(received.content,'srt').entries.length,2);
  editor.destroy();
});

test('subtitle selection deletes multiple cues and undo restores them',async()=>{
  const {host,window,listeners}=editorHarness();let received;
  const editor=window.NEXUSSourceEditor.mount(host,{name:'a.srt',content:'1\n00:00:00,000 --> 00:00:01,000\nOne\n\n2\n00:00:01,000 --> 00:00:02,000\nTwo\n',getName:()=> 'a.srt',onSave:async v=>{received=v;}});
  const click=action=>listeners.click({target:{closest:()=>({dataset:{sourceAction:action}})}});
  await click('select-all');await click('delete-selected');await editor.flush();
  assert.equal(studio.parseCues(received.content,'srt').entries.filter(c=>c.kind==='cue').length,0);
  click('undo');await editor.flush();
  assert.equal(studio.parseCues(received.content,'srt').entries.filter(c=>c.kind==='cue').length,2);
  editor.destroy();
});
