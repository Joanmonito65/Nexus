/* Local code workbench for NEXUS. */
(function(root){
  'use strict';
  const core=root.NEXUSSourceStudio;
  const defaults={font:'system',size:14,spacing:1.6,tab:2,tabs:false,guides:false,ruler:0,wrap:false,lines:true,overview:false,colors:true,diagnostics:true,autocomplete:true,activeLine:true,indent:true,pairs:true,live:true,runScripts:false,delay:200,layout:'auto',theme:'nexus',accent:'',share:55,views:{}};
  const fonts={system:'ui-monospace, SFMono-Regular, Consolas, monospace',consolas:'Consolas, monospace',menlo:'Menlo, Monaco, monospace',courier:'"Courier New", monospace',mono:'monospace'};
  const key='nexus-code-workbench-v1';
  const read=()=>{try{const p=JSON.parse(localStorage.getItem(key)||'{}');return {...defaults,...p,views:{...p.views}};}catch{return {...defaults,views:{}};}};
  const write=p=>{try{localStorage.setItem(key,JSON.stringify(p));return true;}catch{return false;}};
  const esc=core.escape;
  const mount=(host,{name,content,getName,onSave,project})=>{
    const language=core.languageFor(name),previewable=['html','markdown','json','xml','text'].includes(language);
    const original=String(content||''),normal=core.normalize(original),eol=original.includes('\r\n')?'\r\n':original.includes('\r')?'\r':'\n';
    let text=normal,p=read(),view=previewable?(p.views[language]||(language==='html'?'split':'code')):'code';
    if(!['code','split','preview'].includes(view))view='code';
    let worker=null,runTimer=0,consoleOpen=false,previewExpanded=false,runPreview=false;
    let suggestions=[],suggestIndex=0,suggestStart=0,filesOpen=false,selectFiles=false,fileRoot=project?.rootId||null,chosenFiles=new Set(),openFolders=new Set(),previewVersion=0,destroyed=false;
    let rev=0,saved=0,queue=Promise.resolve(),saveTimer=0,previewTimer=0,checkTimer=0,settingsOpen=false,findOpen=false,errors=[],drag=null;
    const $=s=>host.querySelector(s),all=s=>[...host.querySelectorAll(s)];
    const button=(id,label)=>'<button type="button" class="button button-small" data-wb-action="'+id+'">'+label+'</button>';
    const check=(id,label)=>'<label class="wb-setting"><span>'+label+'</span><input type="checkbox" data-wb-pref="'+id+'"></label>';
    const range=(id,label,min,max,step)=>'<label class="wb-setting"><span>'+label+'</span><input type="range" data-wb-pref="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'"><output data-wb-value="'+id+'"></output></label>';
    const select=(id,label,values)=>'<label class="wb-setting"><span>'+label+'</span><select class="select-control" data-wb-pref="'+id+'">'+Object.entries(values).map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select></label>';
    const status=(s,error=false)=>{const n=$('[data-wb-status]');if(n){n.textContent=s;n.classList.toggle('is-error',error);}};
    const settings=()=>'<dialog class="wb-settings" data-wb-settings aria-label="Editor preferences"><header><strong>Editor preferences</strong>'+button('reset','Restore defaults')+button('settings','Close')+'</header><div class="wb-settings-grid">'+
      select('font','Font',{system:'System monospace',consolas:'Consolas',menlo:'Menlo / Monaco',courier:'Courier New',mono:'Browser monospace'})+
      range('size','Font size',10,26,1)+range('spacing','Line height',1.2,2.4,.1)+select('tab','Indent width',{2:'2 spaces',4:'4 spaces',8:'8 spaces'})+
      select('ruler','Column ruler',{0:'Off',80:'80 columns',100:'100 columns',120:'120 columns'})+check('tabs','Indent with tabs')+check('guides','Indent guides')+select('theme','Editor colors',{nexus:'NEXUS',dim:'Dim',light:'Light',contrast:'High contrast'})+
      '<label class="wb-setting"><span>Accent hex</span><input class="input-control" data-wb-pref="accent" maxlength="7" placeholder="#8294ff"></label>'+
      check('wrap','Word wrap')+check('lines','Line numbers')+check('overview','Code overview')+check('colors','Syntax colors')+check('diagnostics','Diagnostics')+check('autocomplete','Code suggestions')+check('activeLine','Highlight current line')+
      check('indent','Auto-indent')+check('pairs','Auto-close brackets')+check('live','Live preview')+check('runScripts','Run local scripts in preview')+range('delay','Preview delay (ms)',100,1200,100)+
      select('layout','Split direction',{auto:'Automatic',columns:'Side by side',rows:'Stacked'})+'</div><small>Drag the divider to resize. Preferences are stored in this browser. Ctrl+Space opens suggestions. Ctrl+F searches the source.</small></dialog>';
    host.innerHTML='<div class="wb"><div class="wb-bar"><strong>'+esc(core.languages.find(x=>x[0]===language)?.[1]||'Source')+'</strong><span data-wb-status role="status">Saved</span><span class="toolbar-spacer"></span>'+
      (previewable?'<div class="wb-views" role="group" aria-label="View">'+button('code','Code')+button('split','Split')+button('preview','Preview')+'</div>':'')+
      (project?button('files','Files')+button('select-files','Select files'):'')+button('console','Console')+button('run','Run')+button('find','Find / replace')+(language==='json'?button('format','Format JSON'):'')+button('focus','Focus')+button('settings','Settings')+button('download','Download')+button('save','Save')+'</div>'+settings()+
      '<section class="wb-files" data-wb-files hidden></section>'+
      '<div class="wb-find" data-wb-find hidden><label>Find <input class="input-control" data-wb-query></label><label>Replace <input class="input-control" data-wb-replace></label><label><input type="checkbox" data-wb-case> Match case</label>'+button('next','Next')+button('replace','Replace')+button('replace-all','Replace all')+button('find','Close')+'<span data-wb-find-status role="status"></span></div>'+
      '<div class="wb-panes" data-wb-panes><section class="wb-code"><div class="wb-label">Source</div><div class="wb-editor"><div class="wb-gutter" data-wb-gutter aria-hidden="true"></div><div class="wb-stack"><pre data-wb-highlight aria-hidden="true"></pre><textarea data-wb-input aria-autocomplete="list" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Source code" maxlength="2000000"></textarea><div class="wb-suggestions" data-wb-suggestions role="listbox" aria-label="Code suggestions" hidden></div></div><canvas class="wb-map" data-wb-map title="Code overview"></canvas></div></section>'+
      '<div class="wb-divider" data-wb-divider role="separator" tabindex="0" aria-label="Resize panes" aria-valuemin="20" aria-valuemax="80"></div>'+
      '<section class="wb-preview"><div class="wb-label"><span>Local preview</span><div class="wb-preview-actions">'+button('refresh','Refresh')+button('preview-full','Full screen')+button('preview-tab','New tab')+'</div></div><iframe sandbox="" title="Local preview" data-wb-frame></iframe></section></div>'+
      '<section class="wb-console" data-wb-console hidden><header><strong>Console</strong><span data-wb-run-status role="status">Ready</span>'+button('run','Run')+button('stop-run','Stop')+button('clear-console','Clear')+button('console','Close')+'</header><div class="wb-console-options"><label>Standard input<textarea class="textarea-control" data-wb-stdin rows="2" placeholder="One input value per line"></textarea></label><label>Time limit (seconds)<input class="input-control" type="number" data-wb-timeout min="5" max="120" value="30"></label><small>Local runtimes · JavaScript, TypeScript, Python, SQL and Lua. HTML runs in preview.</small></div><div data-wb-output class="wb-output" role="log" aria-live="polite"></div></section>'+
      '<footer class="wb-footer"><span data-wb-position>Ln 1, Col 1</span><span data-wb-count role="status"></span></footer><div class="wb-diagnostics" data-wb-errors hidden></div></div>';
    const input=$('[data-wb-input]');input.value=text;
    const apply=()=>{
      const wb=$('.wb'),panes=$('[data-wb-panes]');
      wb.dataset.theme=p.theme;wb.style.setProperty('--wb-font',fonts[p.font]||fonts.system);
      wb.style.setProperty('--wb-size',p.size+'px');wb.style.setProperty('--wb-spacing',p.spacing);
      wb.style.setProperty('--wb-tab',p.tab);wb.style.setProperty('--wb-share',p.share+'%');
      if(/^#[\da-f]{6}$/i.test(p.accent))wb.style.setProperty('--wb-accent',p.accent);else wb.style.removeProperty('--wb-accent');
      wb.classList.toggle('wb-guides',!!p.guides);wb.classList.toggle('wb-ruler',Number(p.ruler)>0);wb.style.setProperty('--wb-ruler',String(p.ruler)+'ch');wb.classList.toggle('wb-active-line',!!p.activeLine);wb.classList.toggle('wb-wrap',!!p.wrap);wb.classList.toggle('wb-no-lines',!p.lines);wb.classList.toggle('wb-map-on',!!p.overview);
      panes.dataset.view=view;panes.dataset.layout=p.layout==='auto'?(host.clientWidth<720?'rows':'columns'):p.layout;
      input.wrap=p.wrap?'soft':'off';$('[data-wb-find]').hidden=!findOpen;
      for(const el of all('[data-wb-pref]')){const v=p[el.dataset.wbPref];if(el.type==='checkbox')el.checked=!!v;else el.value=String(v??'');}
      for(const el of all('[data-wb-value]'))el.textContent=String(p[el.dataset.wbValue]);
      for(const b of all('[data-wb-action]'))if(['code','split','preview'].includes(b.dataset.wbAction)){b.classList.toggle('active',b.dataset.wbAction===view);b.setAttribute('aria-pressed',String(b.dataset.wbAction===view));}
      const d=$('[data-wb-divider]');d.setAttribute('aria-orientation',panes.dataset.layout==='columns'?'vertical':'horizontal');d.setAttribute('aria-valuenow',p.share);
    };
    const position=()=>{const pos=core.position(text,input.selectionStart);$('[data-wb-position]').textContent='Ln '+pos.line+', Col '+pos.column;
      $('.wb-stack').style.setProperty('--wb-active-y',(10+(pos.line-1)*p.size*p.spacing-input.scrollTop)+'px');};
    const map=()=>{
      const c=$('[data-wb-map]');if(!p.overview||!c.clientWidth||!c.clientHeight)return;
      const w=c.clientWidth,h=c.clientHeight,ratio=Math.min(2,root.devicePixelRatio||1);c.width=w*ratio;c.height=h*ratio;
      const ctx=c.getContext('2d');ctx.scale(ratio,ratio);ctx.fillStyle=getComputedStyle($('.wb')).color;ctx.globalAlpha=.4;
      const lines=text.split('\n'),step=Math.min(3,Math.max(.5,h/Math.max(1,lines.length)));
      for(let i=0;i<lines.length&&i*step<h;i++){const l=lines[i];ctx.fillRect(Math.min(w-2,l.length-l.trimStart().length),i*step,Math.min(w-2,l.trim().length),Math.max(.5,step*.6));}
      ctx.globalAlpha=.2;ctx.fillRect(0,(input.scrollTop/Math.max(1,input.scrollHeight-input.clientHeight))*Math.max(0,h-25),w,25);ctx.globalAlpha=1;
    };
    const scroll=()=>{const high=$('[data-wb-highlight]'),g=$('[data-wb-gutter]');high.scrollTop=input.scrollTop;high.scrollLeft=input.scrollLeft;g.scrollTop=input.scrollTop;position();map();};
    const gutter=()=>{
      const g=$('[data-wb-gutter]'),lines=text.split('\n').slice(0,50000);
      if(p.wrap&&lines.length<=3000){
        g.style.setProperty('--wb-content-width',Math.max(20,input.clientWidth-20)+'px');
        g.innerHTML=lines.map((line,i)=>'<div class="wb-gutter-line"><span>'+(i+1)+'</span><div class="wb-gutter-measure">'+esc(line||'\u200b')+'</div></div>').join('');
      }else g.textContent=lines.map((_,i)=>i+1).join('\n')+'\n';
      g.classList.toggle('wb-wrap-limit',p.wrap&&lines.length>3000);
    };
    const refresh=()=>{
      const result=core.scan(text,language);errors=result.errors;
      $('[data-wb-highlight]').innerHTML=p.colors&&!result.limited?core.highlight(text,result.tokens):esc(text)+'\n';
      gutter();
      $('[data-wb-count]').textContent=p.diagnostics?(result.limited?'Checks paused for large files':errors.length?errors.length+' issue(s)':result.checked?'JavaScript syntax valid':'No issues found by basic checks'):'';
      const panel=$('[data-wb-errors]');panel.hidden=!p.diagnostics||!errors.length;
      panel.innerHTML=p.diagnostics?errors.map((e,i)=>{const pos=core.position(text,e.at);return '<button class="button button-small" data-wb-error="'+i+'">Ln '+pos.line+', Col '+pos.column+' · '+esc(e.message)+'</button>';}).join(''):'';
      scroll();position();
    };
    const preview=async()=>{
      if(!previewable||view==='code')return;
      const frame=$('[data-wb-frame]'),csp='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:">';
      if(language==='html'){
        const version=++previewVersion;let html=text;
        if(project&&root.NEXUSCodeProject){try{html=await root.NEXUSCodeProject.buildPreview(text,project.path,project.entries,project.read,{scripts:p.runScripts||runPreview});}catch{html=text;}}
        if(destroyed||version!==previewVersion)return;
        const scripts=p.runScripts||runPreview;
        frame.setAttribute('sandbox',scripts?'allow-scripts':'');
        const policy=scripts?csp.replace("default-src","script-src 'unsafe-inline' data:; default-src"):csp;
        const bridge=scripts?'<script>(function(){for(const level of ["log","info","warn","error","debug"]){console[level]=(...args)=>parent.postMessage({nexusPreviewConsole:true,type:level,text:args.map(v=>{try{return typeof v==="string"?v:JSON.stringify(v)}catch{return String(v)}}).join(" ")},"*")}addEventListener("error",e=>parent.postMessage({nexusPreviewConsole:true,type:"error",text:e.message},"*"))})()<\/script>':'';
        const doctype=html.match(/^\s*<!doctype[^>]*>/i);frame.srcdoc=doctype?doctype[0]+policy+bridge+html.slice(doctype[0].length):policy+bridge+html;return;}
      let body=esc(text);
      if(language==='json'){try{body=esc(JSON.stringify(JSON.parse(text),null,2));}catch{}}
      if(language==='markdown'){
        let fence=false;const parts=[];
        for(const line of text.split('\n')){
          if(line.startsWith('\x60\x60\x60')){fence=!fence;parts.push(fence?'<pre>':'</pre>');continue;}
          if(fence){parts.push(esc(line)+'\n');continue;}
          const h=line.match(/^(#{1,6})\s+(.+)$/);parts.push(h?'<h'+h[1].length+'>'+esc(h[2])+'</h'+h[1].length+'>':'<p>'+esc(line)+'</p>');
        }
        if(fence)parts.push('</pre>');body=parts.join('');
        frame.srcdoc=csp+'<style>body{font:16px/1.5 system-ui;padding:16px;overflow-wrap:anywhere}</style>'+body;return;
      }
      frame.srcdoc=csp+'<style>body{font:14px/1.5 monospace;white-space:pre-wrap;overflow-wrap:anywhere;padding:12px}</style><body>'+body+'</body>';
    };
    const consoleStatus=message=>{const n=$('[data-wb-run-status]');if(n)n.textContent=message;};
    const output=(type,message)=>{
      const box=$('[data-wb-output]');if(!box)return;
      const row=document.createElement('div');row.className='wb-output-line wb-output-'+(['log','info','warn','error','debug','system'].includes(type)?type:'log');
      row.textContent=String(message);box.appendChild(row);while(box.children.length>1000)box.firstElementChild.remove();box.scrollTop=box.scrollHeight;
    };
    const showConsole=show=>{consoleOpen=show;$('[data-wb-console]').hidden=!show;};
    const stopRun=()=>{clearTimeout(runTimer);if(worker){worker.terminate();worker=null;}consoleStatus('Stopped');};
    const run=()=>{
      showConsole(true);stopRun();
      const runtime=root.NEXUSCodeConsole,stdin=$('[data-wb-stdin]')?.value||'';
      const seconds=Math.max(5,Math.min(120,Number($('[data-wb-timeout]')?.value)||30));
      const watch=active=>{
        runTimer=setTimeout(()=>{if(worker===active){stopRun();output('warn','Execution stopped at the time limit.');}},seconds*1000);
      };
      const runJS=source=>{
        const url=URL.createObjectURL(new Blob([runtime.workerSource(source,stdin)],{type:'text/javascript'}));
        try{worker=new Worker(url,{type:'module'});}finally{URL.revokeObjectURL(url);}
        const active=worker;consoleStatus('Running JavaScript');watch(active);
        active.onmessage=e=>{if(worker!==active)return;const m=e.data||{};if(m.type==='done'){stopRun();consoleStatus('Finished');}else output(m.type,m.text);};
        active.onerror=e=>{if(worker!==active)return;output('error',e.message||'JavaScript execution failed.');stopRun();consoleStatus('Failed');};
      };
      if(language==='html'){runPreview=true;if(view==='code'){view='split';apply();}void preview();consoleStatus('HTML preview running');return;}
      try{
        if(language==='javascript'&&runtime){runJS(text);return;}
        if(!['python','sql','lua','typescript'].includes(language)){output('system','No local runtime for this language. Available runtimes are listed above.');consoleStatus('Unavailable');return;}
        const url=new URL('nexus-runtime-worker.js',document.baseURI);
        if(url.protocol==='file:'){output('system','For the full local runtime, open NEXUS through run-nexus.bat or run-nexus.sh. Direct file URLs cannot reliably load WebAssembly runtimes.');consoleStatus('Local server required');return;}
        worker=new Worker(url);const active=worker;consoleStatus('Loading local runtime…');watch(active);
        active.onmessage=e=>{
          if(worker!==active)return;const m=e.data||{};
          if(m.type==='status'){consoleStatus(m.text);return;}
          if(m.type==='compiled'){
            stopRun();try{output('system','TypeScript transpiled · syntax checks only');runJS(m.text);}catch(error){output('error',error.message);consoleStatus('Failed');}return;
          }
          if(m.type==='done'){stopRun();consoleStatus('Finished');return;}
          if(m.type==='failed'){output('error',(m.phase==='load'?'Runtime could not load: ':'')+(m.text||'Execution failed.'));stopRun();consoleStatus('Failed');return;}
          output(m.type,m.text);
        };
        active.onerror=e=>{if(worker!==active)return;output('error',e.message||'Local runtime failed to load.');stopRun();consoleStatus('Failed');};
        active.postMessage({language,source:text,stdin});
      }catch(e){stopRun();output('error','Runtime unavailable: '+e.message);consoleStatus('Failed');}
    };
    const onPreviewMessage=e=>{if(e.source===$('[data-wb-frame]')?.contentWindow&&e.data?.nexusPreviewConsole===true){showConsole(true);output(e.data.type,e.data.text);}};
    const syncFullscreen=()=>{
      const panel=$('.wb-preview'),b=$('[data-wb-action="preview-full"]');if(!panel||!b)return;
      b.textContent=(document.fullscreenElement===panel||previewExpanded)?'Exit full screen':'Full screen';
    };
    const escapePreview=e=>{if(e.key==='Escape'&&previewExpanded){previewExpanded=false;$('.wb-preview').classList.remove('wb-preview-expanded');syncFullscreen();}};
    const fullPreview=async()=>{
      const panel=$('.wb-preview');
      if(document.fullscreenElement===panel){await document.exitFullscreen();return;}
      if(previewExpanded){previewExpanded=false;panel.classList.remove('wb-preview-expanded');syncFullscreen();return;}
      try{if(panel.requestFullscreen){await panel.requestFullscreen();return;}}catch{}
      previewExpanded=true;panel.classList.add('wb-preview-expanded');syncFullscreen();
    };
    const openPreviewTab=()=>{
      const frame=$('[data-wb-frame]'),html=frame?.srcdoc;if(!html)return;
      const wrapper='<!doctype html><meta charset="utf-8"><title>NEXUS preview</title><style>html,body,iframe{width:100%;height:100%;margin:0;border:0;display:block}</style><iframe sandbox="'+(frame.getAttribute('sandbox')||'')+'" srcdoc="'+esc(html)+'"></iframe>';
      const url=URL.createObjectURL(new Blob([wrapper],{type:'text/html'}));window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),60000);
    };
    const flush=()=>{
      clearTimeout(saveTimer);if(rev===saved)return queue;
      const version=rev,value=text===normal?original:text.replace(/\n/g,eol),filename=getName();status('Saving…');
      const task=queue.catch(()=>{}).then(()=>onSave({name:filename,content:value})).then(()=>{saved=version;if(rev===version)status('Saved');});
      queue=task.catch(e=>{status('Save failed · '+e.message,true);throw e;});return queue;
    };
    const changed=()=>{rev++;status('Unsaved changes');clearTimeout(saveTimer);saveTimer=setTimeout(()=>{void flush().catch(()=>{});},450);};
    const vocabulary={
      html:'html head body div span p h1 h2 h3 section article header footer main nav a img button input form label ul li table tr td style script',
      css:'display position color background margin padding width height flex grid border font-size font-family align-items justify-content gap',
      javascript:'const let var function return if else for while class new import export from async await try catch throw true false null undefined this',
      typescript:'const let function return interface type string number boolean class import export from async await extends implements unknown',
      python:'def class return if elif else for while import from as in not and or True False None try except with pass yield',
      json:'true false null',sql:'SELECT FROM WHERE JOIN INSERT UPDATE DELETE CREATE TABLE AND OR ORDER BY GROUP'
    };
    const closeSuggestions=()=>{suggestions=[];const box=$('[data-wb-suggestions]');box.hidden=true;box.innerHTML='';};
    const suggest=(force=false)=>{
      if(!p.autocomplete&&!force)return closeSuggestions();
      const end=input.selectionStart;if(end!==input.selectionEnd)return closeSuggestions();
      const prefix=text.slice(0,end).match(/[A-Za-z_$][\w$-]*$/)?.[0]||'';
      if(!force&&prefix.length<2)return closeSuggestions();
      const words=new Set((vocabulary[language]||'').split(' ').filter(Boolean));
      for(const match of text.slice(0,100000).matchAll(/[A-Za-z_$][\w$-]*/g)){words.add(match[0]);if(words.size>5000)break;}
      suggestions=[...words].filter(w=>w!==prefix&&w.toLowerCase().startsWith(prefix.toLowerCase())).sort().slice(0,8);
      if(!suggestions.length)return closeSuggestions();
      suggestStart=end-prefix.length;suggestIndex=0;showSuggestions();
    };
    const showSuggestions=()=>{
      const box=$('[data-wb-suggestions]');box.hidden=false;
      box.innerHTML=suggestions.map((word,i)=>'<button type="button" role="option" aria-selected="'+(i===suggestIndex)+'" data-wb-suggest="'+i+'">'+esc(word)+'</button>').join('');
    };
    const acceptSuggestion=()=>{
      const word=suggestions[suggestIndex];if(!word)return;
      replace(word,suggestStart,input.selectionStart);closeSuggestions();
    };
    const edit=()=>{text=input.value;changed();clearTimeout(checkTimer);if(text.length>25000)checkTimer=setTimeout(refresh,120);else refresh();
      suggest();if(p.live&&view!=='code'){clearTimeout(previewTimer);previewTimer=setTimeout(preview,Number(p.delay)||200);}};
    const replace=(value,a,z,selection='end')=>{input.setRangeText(value,a,z,selection);input.focus();edit();};
    const find=(mode='next')=>{
      const q=$('[data-wb-query]').value,match=$('[data-wb-case]').checked,n=$('[data-wb-find-status]');
      if(!q){n.textContent='Enter text to find.';return;}
      if(mode==='replace-all'){
        const escaped=q.replace(/[.*+?^()|[\]\\]/g,'\\$&');let count=0;
        const next=text.replace(new RegExp(escaped,match?'g':'gi'),()=>{count++;return $('[data-wb-replace]').value;});
        if(count){input.value=next;edit();}n.textContent=count+' replaced';return;
      }
      const hay=match?text:text.toLowerCase(),needle=match?q:q.toLowerCase();
      let at=hay.indexOf(needle,input.selectionEnd);if(at<0)at=hay.indexOf(needle);
      if(at<0){n.textContent='No matches';return;}
      if(view==='preview'){view='split';apply();preview();}
      input.focus();input.setSelectionRange(at,at+q.length);n.textContent='Match found';
      if(mode==='replace'){replace($('[data-wb-replace]').value,at,at+q.length);n.textContent='Replaced one';}
    };
    const renderFiles=()=>{
      const panel=$('[data-wb-files]');if(!panel||!project)return;panel.hidden=!filesOpen;if(!filesOpen)return;
      const rows=[],visible=[],seen=new Set(),walk=(parent,depth)=>{
        for(const entry of project.entries.filter(x=>x.parentId===parent).sort((a,b)=>(a.type===b.type?0:a.type==='folder'?-1:1)||a.name.localeCompare(b.name))){
          if(seen.has(entry.id))continue;seen.add(entry.id);visible.push(entry.id);
          const folder=entry.type==='folder',open=openFolders.has(entry.id);
          rows.push('<div class="wb-file-row" style="--depth:'+depth+'">'+(selectFiles?'<input type="checkbox" data-wb-file-check="'+esc(entry.id)+'" '+(chosenFiles.has(entry.id)?'checked':'')+' aria-label="Select '+esc(entry.name)+'">':'')+
            '<button type="button" data-wb-file="'+esc(entry.id)+'" class="'+(entry.path===project.path?'active':'')+'">'+(folder?(open?'▾ ':'▸ '):'· ')+esc(entry.name)+'</button>'+(folder?'<button type="button" class="button button-small wb-enter-folder" data-wb-root="'+esc(entry.id)+'" title="Browse this folder">Open folder</button>':'')+'</div>');
          if(folder&&open)walk(entry.id,depth+1);
        }
      };walk(fileRoot,0);
      panel._visibleIds=visible;
      const selectButton=$('[data-wb-action="select-files"]');if(selectButton){selectButton.textContent=selectFiles?'Done selecting':'Select files';selectButton.setAttribute('aria-pressed',String(selectFiles));}
      panel.innerHTML='<header><strong>Project files · '+esc(project.entries.find(x=>x.id===fileRoot)?.path||'/')+'</strong>'+(fileRoot?button('file-up','Up'):'')+button('file-new','New file')+button('folder-new','New folder')+(selectFiles?'<span>'+chosenFiles.size+' selected</span>'+button('file-all','Select visible')+button('file-clear','Clear')+button('file-delete','Move selected to Trash'):'')+'</header><div class="wb-file-tree">'+(rows.join('')||'<p>No files in this folder.</p>')+'</div>';
    };
    const onClick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.wbRoot!==undefined&&project){fileRoot=b.dataset.wbRoot;chosenFiles.clear();openFolders.clear();renderFiles();return;}
      if(b.dataset.wbFile!==undefined&&project){
        const id=b.dataset.wbFile,entry=project.entries.find(x=>x.id===id);if(!entry)return;
        if(entry.type==='folder'){openFolders.has(id)?openFolders.delete(id):openFolders.add(id);renderFiles();}
        else if(selectFiles){chosenFiles.has(id)?chosenFiles.delete(id):chosenFiles.add(id);renderFiles();}
        else if(entry.path!==project.path)void project.open(id);return;
      }
      if(b.dataset.wbSuggest!==undefined){suggestIndex=Number(b.dataset.wbSuggest);acceptSuggestion();return;}
      if(b.dataset.wbError!==undefined){const d=errors[+b.dataset.wbError];if(d){input.focus();input.setSelectionRange(d.at,d.at);}return;}
      const a=b.dataset.wbAction;if(!a)return;
      if(a==='files'){filesOpen=!filesOpen;renderFiles();return;}
      if(a==='select-files'){filesOpen=true;selectFiles=!selectFiles;if(!selectFiles)chosenFiles.clear();b.textContent=selectFiles?'Done selecting':'Select files';b.setAttribute('aria-pressed',String(selectFiles));renderFiles();return;}
      if(a==='console'){showConsole(!consoleOpen);return;}
      if(a==='run'){run();return;}
      if(a==='stop-run'){stopRun();const wasPreview=runPreview;runPreview=false;if(wasPreview&&!p.runScripts)void preview();return;}
      if(a==='clear-console'){$('[data-wb-output]').textContent='';return;}
      if(a==='preview-full'){void fullPreview();return;}
      if(a==='preview-tab'){openPreviewTab();return;}
      if(a==='file-all'){for(const id of $('[data-wb-files]')._visibleIds||[])chosenFiles.add(id);renderFiles();return;}
      if(a==='file-clear'){chosenFiles.clear();renderFiles();return;}
      if(a==='file-up'){fileRoot=project?.entries.find(x=>x.id===fileRoot)?.parentId||null;chosenFiles.clear();openFolders.clear();renderFiles();return;}
      if(a==='file-new'){void project?.newFile(fileRoot);return;}
      if(a==='folder-new'){void project?.newFolder(fileRoot);return;}
      if(a==='file-delete'){if(chosenFiles.size)void project?.trash([...chosenFiles]);return;}
      if(['code','split','preview'].includes(a)){view=a;p.views[language]=a;write(p);apply();preview();}
      else if(a==='focus'){const modal=host.closest('.editor-modal');if(modal){modal.classList.toggle('wb-focus');b.textContent=modal.classList.contains('wb-focus')?'Exit focus':'Focus';}}
      else if(a==='format'){try{input.value=JSON.stringify(JSON.parse(text),null,2)+'\n';edit();}catch(e){status('Invalid JSON · '+e.message,true);}}
      else if(a==='settings'){const dialog=$('[data-wb-settings]');if(dialog.open)dialog.close();else{dialog.showModal();settingsOpen=true;}}
      else if(a==='reset'){p={...defaults,views:{}};write(p);apply();refresh();preview();}
      else if(a==='find'){findOpen=!findOpen;if(view==='preview'&&findOpen)view='split';apply();preview();if(findOpen)$('[data-wb-query]').focus();}
      else if(['next','replace','replace-all'].includes(a))find(a);
      else if(a==='refresh')preview();
      else if(a==='save')void flush().catch(()=>{});
      else if(a==='download'){const value=text===normal?original:text.replace(/\n/g,eol),url=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=getName();link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
    };
    const pref=e=>{
      const el=e.target,id=el.dataset.wbPref;if(!Object.hasOwn(defaults,id))return;
      if(id==='accent'&&el.value&&!/^#[\da-f]{6}$/i.test(el.value))return;
      p[id]=el.type==='checkbox'?el.checked:['size','spacing','tab','delay','ruler'].includes(id)?Number(el.value):el.value;
      const ok=write(p);apply();refresh();if(p.live)preview();if(!ok)status('Preferences could not be saved',true);
    };
    const onInput=e=>{if(e.target===input)edit();else if(e.target.matches('[data-wb-pref]'))pref(e);};
    const onChange=e=>{if(e.target.matches('[data-wb-file-check]')){const id=e.target.dataset.wbFileCheck;e.target.checked?chosenFiles.add(id):chosenFiles.delete(id);renderFiles();}else if(e.target.matches('[data-wb-pref]'))pref(e);};
    const onKey=e=>{
      const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
      if(e.target===input&&mod&&e.code==='Space'){e.preventDefault();e.stopPropagation();suggest(true);return;}
      if(e.target===input&&suggestions.length&&['ArrowDown','ArrowUp','Enter','Tab','Escape'].includes(e.key)){
        e.preventDefault();e.stopPropagation();
        if(e.key==='Escape')closeSuggestions();
        else if(e.key==='Enter'||e.key==='Tab')acceptSuggestion();
        else{suggestIndex=(suggestIndex+(e.key==='ArrowDown'?1:-1)+suggestions.length)%suggestions.length;showSuggestions();}return;
      }
      if(e.key==='Escape'&&settingsOpen){e.stopPropagation();return;}
      if(e.key==='Escape'&&host.closest('.editor-modal')?.classList.contains('wb-focus')){e.preventDefault();e.stopPropagation();host.closest('.editor-modal').classList.remove('wb-focus');const b=$('[data-wb-action="focus"]');if(b)b.textContent='Focus';return;}
      if(mod&&k==='s'){e.preventDefault();e.stopPropagation();void flush().catch(()=>{});return;}
      if(mod&&(k==='f'||k==='h')){e.preventDefault();e.stopPropagation();findOpen=true;if(view==='preview')view='split';apply();preview();$('[data-wb-query]').focus();return;}
      if(e.target===$('[data-wb-query]')&&e.key==='Enter'){e.preventDefault();find();return;}
      if(e.target!==input)return;
      const a=input.selectionStart,z=input.selectionEnd,indent=p.tabs?'\t':' '.repeat(p.tab||2);
      if(mod&&e.key==='/'){
        const prefixes={javascript:'// ',typescript:'// ',jsx:'// ',tsx:'// ',c:'// ',cpp:'// ',csharp:'// ',java:'// ',go:'// ',rust:'// ',swift:'// ',kotlin:'// ',python:'# ',ruby:'# ',shell:'# ',powershell:'# ',r:'# ',yaml:'# ',sql:'-- '};
        const prefix=prefixes[language];if(!prefix)return;
        e.preventDefault();const start=text.lastIndexOf('\n',a-1)+1,end=text.indexOf('\n',z),stop=end<0?text.length:end,lines=text.slice(start,stop).split('\n');
        const remove=lines.every(l=>l.trimStart().startsWith(prefix.trimEnd()));
        replace(lines.map(l=>remove?l.replace(prefix,''):prefix+l).join('\n'),start,stop,'select');
      }
      else if(e.key==='Tab'){e.preventDefault();if(a!==z||e.shiftKey){const start=text.lastIndexOf('\n',a-1)+1,end=text.indexOf('\n',z),stop=end<0?text.length:end;
        replace(text.slice(start,stop).split('\n').map(l=>e.shiftKey?l.replace(new RegExp('^(?:\t| {1,'+(p.tab||2)+'})'),''):indent+l).join('\n'),start,stop,'select');}
        else replace(indent,a,z);}
      else if(e.key==='Enter'&&p.indent&&!mod){e.preventDefault();const line=text.slice(0,a).split('\n').at(-1),space=line.match(/^\s*/)[0];replace('\n'+space+(/[{:]\s*$/.test(line)?indent:''),a,z);}
      else if(p.pairs&&!mod&&['(','[','{','"',"'"].includes(e.key)&&text[a-1]!=='\\'){
        e.preventDefault();const end={'(':')','[':']','{':'}','"':'"',"'":"'"}[e.key],part=text.slice(a,z);replace(e.key+part+end,a,z,'select');input.setSelectionRange(a+1,a+1+part.length);
      }
      e.stopPropagation();
    };
    const down=e=>{if(e.target.closest('[data-wb-suggest]')){e.preventDefault();return;}if(e.target.closest('[data-wb-divider]')){e.preventDefault();const panes=$('[data-wb-panes]');drag={id:e.pointerId,rect:panes.getBoundingClientRect(),columns:panes.dataset.layout==='columns'};e.target.setPointerCapture(e.pointerId);}
      else if(e.target.matches('[data-wb-map]')){const r=e.target.getBoundingClientRect();input.scrollTop=(e.clientY-r.top)/r.height*input.scrollHeight;scroll();}};
    const move=e=>{if(!drag||drag.id!==e.pointerId)return;const r=drag.rect;p.share=Math.max(20,Math.min(80,Math.round(100*(drag.columns?(e.clientX-r.left)/r.width:(e.clientY-r.top)/r.height))));apply();};
    const up=e=>{if(drag&&drag.id===e.pointerId){drag=null;write(p);}};
    const dividerKey=e=>{if(!e.target.matches('[data-wb-divider]')||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
      e.preventDefault();p.share=e.key==='Home'?55:Math.max(20,Math.min(80,p.share+(['ArrowLeft','ArrowUp'].includes(e.key)?-5:5)));apply();write(p);};
    const blur=e=>{if(e.target===input)closeSuggestions();};
    const selection=()=>position(),resize=()=>{apply();gutter();map();};
    const handlers=[['click',onClick],['input',onInput],['change',onChange],['keydown',onKey],['keydown',dividerKey],['keyup',selection],['focusout',blur],['click',selection],['scroll',scroll,true],['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',up]];
    window.addEventListener?.('message',onPreviewMessage);
    if(typeof document!=='undefined'){document.addEventListener('fullscreenchange',syncFullscreen);document.addEventListener('keydown',escapePreview);}
    const settingsDialog=$('[data-wb-settings]'),onSettingsClose=()=>{settingsOpen=false;};
    settingsDialog.addEventListener?.('close',onSettingsClose);
    apply();refresh();preview();for(const [event,fn,capture] of handlers)host.addEventListener(event,fn,!!capture);
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;observer?.observe(host);
    return {flush,changed,destroy(){destroyed=true;stopRun();window.removeEventListener?.('message',onPreviewMessage);if(typeof document!=='undefined'){document.removeEventListener('fullscreenchange',syncFullscreen);document.removeEventListener('keydown',escapePreview);}host.closest('.editor-modal')?.classList.remove('wb-focus');settingsDialog.removeEventListener?.('close',onSettingsClose);if(settingsDialog.open)settingsDialog.close();clearTimeout(saveTimer);clearTimeout(previewTimer);clearTimeout(checkTimer);observer?.disconnect();for(const [event,fn,capture] of handlers)host.removeEventListener(event,fn,!!capture);}};
  };
  root.NEXUSCodeWorkbench={mount};
})(window);
