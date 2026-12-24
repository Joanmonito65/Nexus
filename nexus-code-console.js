/* Local output console helpers for Code Studio. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NEXUSCodeConsole=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  // A deliberately small Python console language for print statements and simple values.
  function pythonOutput(source){
    const vars=Object.create(null),out=[];
    const value=(raw)=>{
      const s=raw.trim();
      if(/^(['"])[\s\S]*\1$/.test(s)){
        const q=s[0];let result='';
        for(let i=1;i<s.length-1;i++){if(s[i]==='\\'&&i+1<s.length-1){const c=s[++i];result+=({n:'\n',t:'\t',r:'\r','\\':'\\',"'":"'",'"':'"'})[c]??('\\'+c);}else if(s[i]===q)throw new Error('Unexpected quote in string.');else result+=s[i];}
        return result;
      }
      if(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))return Number(s);
      if(s==='True')return true;if(s==='False')return false;if(s==='None')return null;
      if(Object.hasOwn(vars,s))return vars[s];
      throw new Error('Only literals and assigned variables are supported in the Python console.');
    };
    const args=s=>{if(!s.trim())return [];const parts=[];let start=0,quote='',escaped=false;
      for(let i=0;i<s.length;i++){const c=s[i];if(escaped){escaped=false;continue;}if(quote&&c==='\\'){escaped=true;continue;}if(quote){if(c===quote)quote='';}else if(c==='"'||c==="'")quote=c;else if(c===','){parts.push(s.slice(start,i));start=i+1;}}
      if(quote)throw new Error('Unclosed string.');parts.push(s.slice(start));return parts.map(value);
    };
    for(const [index,line] of String(source).split(/\r?\n/).entries()){
      const s=line.trim();if(!s||s.startsWith('#'))continue;
      try{
        const print=s.match(/^print\s*\(([\s\S]*)\)\s*$/),assign=s.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);
        if(print)out.push(args(print[1]).map(v=>v===null?'None':v===true?'True':v===false?'False':String(v)).join(' '));
        else if(assign)vars[assign[1]]=value(assign[2]);
        else throw new Error('This statement needs a full Python runtime. The local console supports print and simple assignments.');
      }catch(e){return {lines:out,error:'Line '+(index+1)+': '+e.message};}
    }
    return {lines:out};
  }
  // Runs JavaScript in a disposable worker. Worker lifetime is controlled by the editor.
  const workerPrelude=[
    '{ const format = v => { if(typeof v === "string") return v; try { return typeof v === "object" ? JSON.stringify(v) : String(v); } catch { return String(v); } };',
    'for (const level of ["log","info","warn","error","debug","table","dir"]) console[level] = (...args) => postMessage({type:level,text:args.map(format).join(" ")});',
    'console.assert = (condition,...args) => { if(!condition) console.error("Assertion failed:",...args); };',
    'const timers = new Map(); console.time = (label="default") => timers.set(label,performance.now()); console.timeEnd = (label="default") => { if(timers.has(label)){ console.log(label+": "+(performance.now()-timers.get(label)).toFixed(2)+" ms"); timers.delete(label); } };',
    'globalThis.fetch = undefined; globalThis.XMLHttpRequest = undefined; globalThis.WebSocket = undefined; }'
  ].join('\n');
  const workerSource=(source,stdin='')=>workerPrelude+'\n'+
    'globalThis.readLine = (() => { const lines = '+JSON.stringify(stdin?String(stdin).split(/\r?\n/):[])+'; let i=0; return () => i<lines.length ? lines[i++] : null; })();\n'+String(source)+'\n;postMessage({type:"done",text:"Finished"});';
  return {pythonOutput,workerSource};
});
