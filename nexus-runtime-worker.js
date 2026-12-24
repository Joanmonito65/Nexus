/* Local language runtimes. Each run gets a fresh worker and fresh language state. */
(function(){
  'use strict';
  const node=typeof process==='object'&&!!process.versions?.node;
  const path=node?require('node:path'):null;
  const send=node?m=>require('node:worker_threads').parentPort.postMessage(m):m=>self.postMessage(m);
  const listen=node?fn=>require('node:worker_threads').parentPort.once('message',fn):fn=>{self.onmessage=e=>fn(e.data);};
  const local=name=>node?path.join(__dirname,'vendor',name):new URL('./vendor/'+name,self.location.href).href;
  const loadScript=name=>node?require(local(name)): (importScripts(local(name)),self);
  const display=v=>{if(typeof v==='string')return v;try{return JSON.stringify(v)??String(v);}catch{return String(v);}};
  let count=0;
  const output=(type,text)=>{if(count++<1000)send({type,text:String(text).slice(0,16000)});};
  listen(async request=>{
    const {language,source}=request,lines=request.stdin?String(request.stdin).split(/\r?\n/):[];let cursor=0,phase='load';
    const read=()=>cursor<lines.length?lines[cursor++]:null;
    try{
      send({type:'status',text:'Loading local runtime…'});
      if(language==='python'){
        const url=node?require('node:url').pathToFileURL(local('pyodide/pyodide.mjs')).href:local('pyodide/pyodide.mjs');
        const {loadPyodide}=await import(url);
        const py=await loadPyodide({indexURL:local('pyodide/'),stdout:s=>output('log',s),stderr:s=>output('error',s)});
        py.setStdin({stdin:read});phase='run';send({type:'status',text:'Running Python'});
        const result=await py.runPythonAsync(source);
        if(result!==undefined&&result!==null){output('info',String(result));result?.destroy?.();}
      }else if(language==='sql'){
        const init=node?loadScript('sqljs/sql-wasm.js'):(loadScript('sqljs/sql-wasm.js'),self.initSqlJs);
        const SQL=await init({locateFile:()=>local('sqljs/sql-wasm.wasm')});phase='run';send({type:'status',text:'Running SQLite'});
        const db=new SQL.Database();try{
          const results=db.exec(source);
          if(!results.length)output('system','Query completed with no result rows.');
          for(const result of results){output('info',result.columns.join(' | '));for(const row of result.values.slice(0,500))output('log',row.map(display).join(' | '));if(result.values.length>500)output('warn','Showing the first 500 rows.');}
        }finally{db.close();}
      }else if(language==='lua'){
        const lib=node?loadScript('wasmoon/index.js'):(loadScript('wasmoon/index.js'),self.wasmoon);
        const factory=new lib.LuaFactory(local('wasmoon/glue.wasm')),lua=await factory.createEngine();
        phase='run';send({type:'status',text:'Running Lua'});
        try{
          lua.global.set('print',(...args)=>output('log',args.map(display).join('\t')));
          lua.global.set('__nexusRead',()=>read());
          await lua.doString('io.read = function(...) return __nexusRead() end');
          const result=await lua.doString(source);if(result!==undefined&&result!==null)output('info',display(result));
        }finally{lua.global.close();}
      }else if(language==='typescript'){
        const ts=node?loadScript('typescript/typescript.js'):(loadScript('typescript/typescript.js'),self.ts);
        phase='run';const result=ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}});
        const errors=(result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
        if(errors.length){for(const d of errors)output('error',ts.flattenDiagnosticMessageText(d.messageText,'\n'));send({type:'failed'});return;}
        send({type:'compiled',text:result.outputText});return;
      }else throw new Error('No local runtime is available for this language.');
      send({type:'done'});
    }catch(error){send({type:'failed',phase,text:String(error?.message||error)});}
  });
})();
