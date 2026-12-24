const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const runtime=require('../nexus-code-console.js');
const studio=require('../nexus-source-studio.js');
test('basic Python prints Unicode, values and variables',()=>{
  assert.deepEqual(runtime.pythonOutput('name = "World"\nprint("Hello", name, 42, True, None)'),{lines:['Hello World 42 True None']});
  assert.deepEqual(runtime.pythonOutput('print("a,b", "line\\nnext")'),{lines:['a,b line\nnext']});
});
test('unsupported Python is reported without pretending to run it',()=>{
  const result=runtime.pythonOutput('print("ok")\nfor x in range(5):');
  assert.deepEqual(result.lines,['ok']);assert.match(result.error,/Line 2.*full Python runtime/);
});
test('JavaScript worker console emits messages and finishes',()=>{
  const messages=[],context={postMessage:m=>messages.push(m),console:{},globalThis:null};context.globalThis=context;
  vm.runInNewContext(runtime.workerSource('const format = "hello"; console.log(format); console.warn(42);'),context);
  assert.deepEqual(messages.map(m=>[m.type,m.text]),[['log','hello'],['warn','42'],['done','Finished']]);
});
test('HTML highlights embedded languages and common language-specific words',()=>{
  const html=studio.scan('<style>p { color: red }</style><script>const value = 42;</script>','html');
  assert.ok(html.tokens.some(t=>t.kind==='property'));assert.ok(html.tokens.some(t=>t.kind==='keyword'));
  const py=studio.scan('def greet():\n  print("hello")','python');
  assert.ok(py.tokens.some(t=>t.kind==='function'));assert.ok(py.tokens.some(t=>t.kind==='keyword'));
  assert.ok(studio.scan('# Heading','markdown').tokens.some(t=>t.kind==='tag'));
});
test('editor controls are present in the top toolbar and preview',()=>{
  const fs=require('node:fs'),code=fs.readFileSync(require.resolve('../nexus-code-workbench.js'),'utf8'),sub=fs.readFileSync(require.resolve('../nexus-source-editor.js'),'utf8');
  for(const id of ['select-files','console','run','preview-full','preview-tab'])assert.ok(code.includes("button('"+id+"'"));
  assert.ok(sub.includes('data-source-action="select-files"'));assert.ok(sub.includes('data-source-action="select-mode"'));
});
