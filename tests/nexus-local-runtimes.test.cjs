const test=require('node:test'),assert=require('node:assert/strict'),{Worker}=require('node:worker_threads'),path=require('node:path'),fs=require('node:fs');
function run(language,source,stdin=''){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(path.join(__dirname,'..','nexus-runtime-worker.js')),messages=[];
  const timer=setTimeout(()=>{worker.terminate();reject(new Error('Runtime timed out: '+language));},30000);
  const finish=()=>{clearTimeout(timer);worker.terminate();resolve(messages);};
  worker.on('message',m=>{messages.push(m);if(['done','failed','compiled'].includes(m.type))finish();});
  worker.on('error',e=>{clearTimeout(timer);reject(e);});worker.postMessage({language,source,stdin});
 });
}
test('real Python runtime supports imports, loops and standard input',async()=>{
 const m=await run('python','import math\nprint(math.factorial(6))\nprint(input())','hello');
 assert.ok(m.some(x=>x.type==='log'&&x.text==='720'));assert.ok(m.some(x=>x.text==='hello'));assert.equal(m.at(-1).type,'done');
});
test('SQLite executes multiple statements and returns query results',async()=>{
 const m=await run('sql','CREATE TABLE t(x); INSERT INTO t VALUES(2),(3); SELECT SUM(x) AS total FROM t;');
 assert.ok(m.some(x=>x.type==='log'&&x.text==='5'));assert.equal(m.at(-1).type,'done');
});
test('Lua executes loops',async()=>{
 const m=await run('lua','local n=0; for i=1,5 do n=n+i end; print(n)');
 assert.ok(m.some(x=>x.type==='log'&&x.text==='15'));assert.equal(m.at(-1).type,'done');
});
test('TypeScript compiles types and reports syntax errors',async()=>{
 const m=await run('typescript','const n: number = 42; console.log(n);');
 assert.match(m.at(-1).text,/const n = 42/);
 const bad=await run('typescript','const = ;');assert.equal(bad.at(-1).type,'failed');
});
test('runtime failures are reported',async()=>{
 const m=await run('python','raise ValueError("example")');assert.equal(m.at(-1).type,'failed');assert.match(m.at(-1).text,/example/);
});
test('both studio pages use the shared selection system',()=>{
 const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
 assert.match(app,/workspaceSelectionSections=new Set\(\[[^\]]*'code-studio','subtitle-studio'/);
 assert.ok(app.includes('data-source-item='));assert.ok(app.includes("querySelectorAll('[data-source-item]')"));
});
