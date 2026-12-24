/* NEXUS source editor and subtitle studio. */
(function(root){
  'use strict';
  const core=root.NEXUSSourceStudio;
  const mount=(host,{name,content,getName,onSave,project})=>{
    const language=core.languageFor(name),subtitle=core.isSubtitle(name),format=language;
    if(!subtitle&&root.NEXUSCodeWorkbench)return root.NEXUSCodeWorkbench.mount(host,{name,content,getName,onSave,project});
    const original=String(content||''),normalized=core.normalize(original),eol=original.includes('\r\n')?'\r\n':original.includes('\r')?'\r':'\n';
    let fileSelectionOpen=false,selectedFiles=new Set();
    let cueLimit=200,selected=new Set(),history=[],historyIndex=0,lastCueInput=null,playhead=0,playing=false,frame=0,lastFrame=0,lastPaint=0,playerEnd=0,compact=true,moreOpen=false,selectMode=false,expanded=new Set();
    let text=normalized,doc=null,mode=subtitle?'cues':'code',timer=0,previewTimer=0,checkTimer=0,revision=0,saved=0,queue=Promise.resolve(),destroyed=false,diagnostics=[];
    const stamp=d=>{let i=0;for(const c of d.entries)if(c.kind==='cue')c._origin=i++;return d;};
    if(subtitle){try{doc=stamp(core.parseCues(text,format));}catch{mode='raw';}}
    const originalTimes=doc?doc.entries.filter(c=>c.kind==='cue').map(c=>[c.start,c.end]):[];
    const snapshot=()=>{let current=doc;if(subtitle&&mode==='raw'){try{current=stamp(core.parseCues(text,format));}catch{current=null;}}
      return {text,doc:current?structuredClone(current):null};};
    if(subtitle)history=[snapshot()];
    const esc=core.escape;
    const $=s=>host.querySelector(s),all=s=>[...host.querySelectorAll(s)];
    const status=(message,error=false)=>{const el=$('[data-source-status]');if(el){el.textContent=message;el.classList.toggle('is-error',error);}};
    const codePane=()=>`<div class="source-code-area"><div class="source-lines" aria-hidden="true"><pre data-source-lines></pre></div><div class="source-code-stack"><pre class="source-highlight" aria-hidden="true"><code data-source-highlight></code></pre><textarea class="source-input" data-source-input spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Source code" maxlength="2000000"></textarea></div></div>`;
    const cueRows=()=>{
      if(!doc)return '';
      const query=String($('[data-cue-search]')?.value||'').toLowerCase();let number=0,matched=0;const rows=[];
      doc.entries.forEach((cue,index)=>{
        if(cue.kind!=='cue')return;
        number++;if(query&&!cue.text.toLowerCase().includes(query))return;
        matched++;if(matched>cueLimit)return;
        const selection=selectMode?'<input type="checkbox" data-cue-select="'+index+'" '+(selected.has(index)?'checked':'')+' aria-label="Select cue '+number+'">':'';
        if(compact&&!expanded.has(index)){
          rows.push(`<div class="source-transcript-row ${selected.has(index)?'is-selected':''}">${selection}<button type="button" data-cue-expand="${index}" class="source-transcript-open"><span class="source-transcript-time">${core.formatTime(cue.start,format)}</span><span>${esc(cue.text)||'Empty subtitle'}</span></button></div>`);return;
        }
        rows.push(`<article class="source-cue" data-cue-index="${index}"><header><div class="source-cue-select">${selection}<strong>Cue ${number}</strong></div><div class="source-actions">${compact?'<button type="button" class="button button-small" data-cue-collapse="'+index+'">Collapse</button>':''}<button type="button" class="button button-small" data-cue-duplicate="${index}">Duplicate</button><button type="button" class="button button-small" data-cue-delete="${index}">Delete</button></div></header><div class="source-cue-times"><label>Start<input class="input-control" data-cue-start value="${core.formatTime(cue.start,format)}"></label><label>End<input class="input-control" data-cue-end value="${core.formatTime(cue.end,format)}"></label></div><label>Subtitle text<textarea class="textarea-control" data-cue-text rows="2">${esc(cue.text)}</textarea></label><small class="source-cue-error" data-cue-error></small></article>`);
      });
      if(matched>cueLimit)rows.push('<button type="button" class="button" data-source-action="more-cues">Show more cues ('+(matched-cueLimit)+' remaining)</button>');
      return rows.join('')||'<p class="footer-note">'+(query?'No matching cues.':'No cues yet. Add a cue to begin.')+'</p>';
    };
    const render=()=>{
      host.innerHTML=`<div class="source-studio"><div class="source-bar"><span class="type-pill">${esc(core.languages.find(x=>x[0]===language)?.[1]||'Text')}</span><span data-source-status role="status">Saved</span><span class="toolbar-spacer"></span>${subtitle?'<button class="button button-small" data-source-mode="cues">Cue editor</button><button class="button button-small" data-source-mode="raw">Raw file</button><button class="button button-small" data-source-action="select-mode">Select subtitles</button><button class="button button-small" data-source-action="undo">Undo</button><button class="button button-small" data-source-action="redo">Redo</button><button class="button button-small" data-source-action="import">Import cues</button><input type="file" data-cue-import accept=".srt,.vtt" hidden>':'<button class="button button-small" data-source-mode="code">Source</button>'}${subtitle&&project?'<button class="button button-small" data-source-action="select-files">Select files</button>':''}${language==='html'?'<button class="button button-small" data-source-mode="preview">HTML preview</button>':''}${language==='json'?'<button class="button button-small" data-source-action="format-json">Format JSON</button>':''}<button class="button button-small" data-source-action="download">Download</button><button class="button button-primary button-small" data-source-action="save">Save</button></div>
      <div class="source-pane" ${mode==='code'||mode==='raw'?'':'hidden'}>${codePane()}<div class="source-diagnostics"><strong>Diagnostics</strong><span data-source-count></span><div data-source-errors></div></div></div>
      ${subtitle&&project?'<section class="source-file-selection" data-sub-files hidden></section>':''}
      ${subtitle?`<div class="source-cues-pane" ${mode==='cues'?'':'hidden'}>
      <div class="source-cue-tools"><input class="input-control" data-cue-search placeholder="Find subtitle text" aria-label="Find subtitle text"><button class="button button-primary button-small" data-source-action="add-cue">New subtitle</button><button class="button button-small" data-source-action="more" aria-expanded="${moreOpen}">${moreOpen?'Show less':'More'}</button></div>
      <div class="source-selection-tools" data-sub-selection ${selectMode?'':'hidden'}><button class="button button-small" data-source-action="select-visible">Select visible</button><button class="button button-small" data-source-action="select-all">Select all</button><button class="button button-small" data-source-action="clear-selection">Clear</button><span data-selection-count role="status"></span><button class="button button-small" data-source-action="delete-selected">Delete selected</button><button class="button button-small" data-source-action="duplicate-selected">Duplicate</button><button class="button button-small" data-source-action="merge-selected">Merge</button></div>
      <div data-sub-advanced ${moreOpen?'':'hidden'}>
      <div class="source-cue-tools"><button class="button button-small" data-source-action="toggle-compact">${compact?'Full details':'Transcript view'}</button><button class="button button-small" data-source-action="sort-time">Sort by time</button><label>Shift seconds<input class="input-control" data-cue-shift type="number" step="0.001" value="0"></label><select class="select-control" data-shift-scope aria-label="Shift scope"><option value="all">All cues</option><option value="selected">Selected cues</option></select><button class="button button-small" data-source-action="shift">Apply shift</button><button class="button button-small" data-source-action="reset-times">Reset timing</button></div>
      <section class="source-player"><div class="source-player-head"><strong>Subtitle preview</strong><button class="button button-small" data-source-action="play">Play</button><span data-player-time></span></div><div class="source-player-screen"><span data-player-caption>No active subtitle</span></div><input type="range" data-player-seek min="0" max="1" step="1" value="0" aria-label="Preview position"></section>
      <div class="source-selection-tools"><span>Text formatting</span><button class="button button-small" data-source-action="bold"><b>B</b></button><button class="button button-small" data-source-action="italic"><i>I</i></button><button class="button button-small" data-source-action="underline"><u>U</u></button><button class="button button-small" data-source-action="line-break">Line break</button><button class="button button-small" data-source-action="split-cue">Split</button></div></div>
      <div data-cue-list></div></div>`:''}
      ${language==='html'?`<div class="source-preview" ${mode==='preview'?'':'hidden'}><iframe title="HTML preview" sandbox="" data-source-preview></iframe></div>`:''}
      </div>`;
      const input=$('[data-source-input]');if(input)input.value=text;
      if(subtitle&&doc)$('[data-cue-list]').innerHTML=cueRows();
      all('[data-source-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.sourceMode===mode);b.setAttribute('aria-pressed',String(b.dataset.sourceMode===mode));});
      updateSelection();updatePlayer();refreshCode();if(fileSelectionOpen)renderFileSelection();if(mode==='preview')refreshPreview();
    };
    const duration=()=>doc?doc.entries.reduce((max,c)=>c.kind==='cue'?Math.max(max,c.end):max,0):0;
    const updatePlayer=()=>{
      const seek=$('[data-player-seek]'),caption=$('[data-player-caption]'),time=$('[data-player-time]');
      if(!seek||!caption||!time)return;
      const end=duration();playhead=Math.max(0,Math.min(playhead,end));seek.max=String(Math.max(1,end));seek.value=String(Math.round(playhead));
      time.textContent=core.formatTime(Math.round(playhead),'vtt')+' / '+core.formatTime(end,'vtt');
      const active=(doc?.entries||[]).filter(c=>c.kind==='cue'&&c.start<=playhead&&playhead<c.end).map(c=>c.text);
      caption.innerHTML=active.length?active.map(t=>esc(t).replace(/&lt;(\/?(?:b|i|u))&gt;/gi,'<$1>')).join('<br>'):'<span class="source-player-empty">No active subtitle</span>';
      const play=$('[data-source-action="play"]');if(play)play.textContent=playing?'Pause':'Play';
    };
    const stopPlayer=()=>{playing=false;if(frame)cancelAnimationFrame(frame);frame=0;lastFrame=0;updatePlayer();};
    const tick=now=>{
      if(!playing)return;if(lastFrame)playhead+=now-lastFrame;lastFrame=now;
      if(playhead>=playerEnd){playhead=playerEnd;stopPlayer();return;}
      if(now-lastPaint>=33){updatePlayer();lastPaint=now;}frame=requestAnimationFrame(tick);
    };
    const updateSelection=()=>{
      const count=$('[data-selection-count]');if(count)count.textContent=selected.size+' selected';
      for(const action of ['delete-selected','duplicate-selected']){const b=$('[data-source-action="'+action+'"]');if(b)b.disabled=!selected.size;}
      const merge=$('[data-source-action="merge-selected"]');if(merge)merge.disabled=selected.size<2;
      all('[data-cue-select]').forEach(c=>{c.checked=selected.has(Number(c.dataset.cueSelect));c.closest('[data-cue-index]')?.classList.toggle('is-selected',c.checked);});
    };
    const refreshCues=()=>{const list=$('[data-cue-list]');if(list)list.innerHTML=cueRows();updateSelection();updatePlayer();};
    const restore=step=>{
      const next=historyIndex+step;if(next<0||next>=history.length)return;
      historyIndex=next;text=history[next].text;doc=history[next].doc?structuredClone(history[next].doc):null;selected.clear();lastCueInput=null;
      if(mode==='cues'&&!doc){try{doc=stamp(core.parseCues(text,format));}catch{mode='raw';}}
      render();scheduleSave();
    };
    const refreshPreview=()=>{const frame=$('[data-source-preview]');if(frame)frame.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:">'+text;};
    const refreshCode=()=>{
      const input=$('[data-source-input]');if(!input)return;
      const result=core.scan(text,subtitle?'text':language);diagnostics=result.errors;
      const high=$('[data-source-highlight]');if(high)high.innerHTML=result.limited?esc(text)+'\n':core.highlight(text,result.tokens);
      const lines=$('[data-source-lines]');if(lines)lines.textContent=Array.from({length:Math.min(50000,text.split('\n').length)},(_,i)=>i+1).join('\n')+'\n';
      const count=$('[data-source-count]'),errors=$('[data-source-errors]');
      if(count)count.textContent=result.limited?'Checks paused for large files':diagnostics.length?diagnostics.length+' issue(s)':result.checked?'No JavaScript syntax errors found':'No issues found by basic checks';
      if(errors)errors.innerHTML=diagnostics.map((e,i)=>{const p=core.position(text,e.at);return `<button type="button" data-diagnostic="${i}">Line ${p.line}, column ${p.column} · ${esc(e.message)}</button>`;}).join('');
    };
    const syncScroll=()=>{const input=$('[data-source-input]'),high=$('.source-highlight'),lines=$('.source-lines');if(input&&high&&lines){high.scrollTop=input.scrollTop;high.scrollLeft=input.scrollLeft;lines.scrollTop=input.scrollTop;}};
    const validCues=()=>!all('[data-cue-error]').some(el=>el.textContent);
    const currentText=()=>text===normalized?original:text.replace(/\n/g,eol);
    const flush=()=>{
      clearTimeout(timer);timer=0;
      if(subtitle&&mode==='cues'&&!validCues())return Promise.reject(new Error('Correct invalid cue times before saving.'));
      if(revision===saved)return queue;
      const version=revision,value=currentText(),filename=getName();
      status('Saving…');
      const task=queue.catch(()=>{}).then(()=>onSave({name:filename,content:value})).then(()=>{saved=version;if(!destroyed&&revision===version)status('Saved');});
      queue=task.catch(error=>{if(!destroyed)status('Save failed · '+error.message,true);throw error;});
      return queue;
    };
    const scheduleSave=()=>{revision++;status('Unsaved changes');clearTimeout(timer);timer=setTimeout(()=>{void flush().catch(()=>{});},450);};
    const changed=()=>{
      if(subtitle&&history[historyIndex]?.text!==text){
        history.splice(historyIndex+1);history.push(snapshot());
        while(history.length>30||(history.length>2&&history.reduce((n,h)=>n+h.text.length,0)>8000000))history.shift();
        historyIndex=history.length-1;
      }
      scheduleSave();
    };
    const updateCue=(target)=>{
      const row=target.closest('[data-cue-index]');if(!row||!doc)return;
      const cue=doc.entries[Number(row.dataset.cueIndex)],error=row.querySelector('[data-cue-error]');
      try{
        const start=core.parseTime(row.querySelector('[data-cue-start]').value),end=core.parseTime(row.querySelector('[data-cue-end]').value);
        if(end<=start)throw new Error('End must follow start.');
        cue.start=start;cue.end=end;cue.text=row.querySelector('[data-cue-text]').value;error.textContent='';
        text=core.buildCues(doc);const input=$('[data-source-input]');if(input)input.value=text;updatePlayer();changed();
      }catch(e){error.textContent=e.message;status('Correct invalid cue times before saving.',true);}
    };
    const renderFileSelection=()=>{
      const panel=$('[data-sub-files]');if(!panel||!project)return;panel.hidden=!fileSelectionOpen;if(!fileSelectionOpen)return;
      const files=project.entries.filter(x=>x.type==='file').sort((a,b)=>a.path.localeCompare(b.path));
      panel.innerHTML='<header><strong>Workspace files</strong><span data-sub-file-count role="status">'+selectedFiles.size+' selected</span><button class="button button-small" data-sub-file-action="all">Select all</button><button class="button button-small" data-sub-file-action="clear">Clear</button><button class="button button-small" data-sub-file-action="delete" '+(selectedFiles.size?'':'disabled')+'>Move selected to Trash</button></header><div class="source-file-list">'+(files.map(f=>'<label><input type="checkbox" data-sub-file-check="'+esc(f.id)+'" '+(selectedFiles.has(f.id)?'checked':'')+'><span>'+esc(f.path)+'</span></label>').join('')||'<p>No files available.</p>')+'</div>';
    };
    const updateFileCount=()=>{
      const n=$('[data-sub-file-count]'),b=$('[data-sub-file-action="delete"]');if(n)n.textContent=selectedFiles.size+' selected';if(b)b.disabled=!selectedFiles.size;
    };
    const onInput=event=>{
      const t=event.target;
      if(t.matches('[data-player-seek]')){playhead=Number(t.value);updatePlayer();return;}
      if(t.matches('[data-source-input]')){text=t.value;clearTimeout(checkTimer);if(text.length>25000)checkTimer=setTimeout(refreshCode,120);else refreshCode();changed();if(mode==='preview'){clearTimeout(previewTimer);previewTimer=setTimeout(refreshPreview,250);}return;}
      if(t.matches('[data-sub-file-check]')){t.checked?selectedFiles.add(t.dataset.subFileCheck):selectedFiles.delete(t.dataset.subFileCheck);updateFileCount();return;}
      if(t.matches('[data-cue-select]')){const i=Number(t.dataset.cueSelect);t.checked?selected.add(i):selected.delete(i);updateSelection();return;}
      if(t.matches('[data-cue-text]'))lastCueInput=t;
      if(t.matches('[data-cue-search]')){if(!validCues()){status('Correct invalid cue times before filtering.',true);return;}cueLimit=200;refreshCues();return;}
      if(t.matches('[data-cue-start],[data-cue-end],[data-cue-text]'))updateCue(t);
    };
    const onClick=async event=>{
      const b=event.target.closest('button');if(!b)return;
      if(b.dataset.subFileAction&&project){
        const a=b.dataset.subFileAction;if(a==='all')project.entries.filter(x=>x.type==='file').forEach(x=>selectedFiles.add(x.id));
        if(a==='clear')selectedFiles.clear();
        if(a==='delete'){if(selectedFiles.size)await project.trash([...selectedFiles]);return;}
        renderFileSelection();return;
      }
      if(b.dataset.sourceAction==='select-files'&&project){fileSelectionOpen=!fileSelectionOpen;if(!fileSelectionOpen)selectedFiles.clear();b.textContent=fileSelectionOpen?'Done selecting files':'Select files';renderFileSelection();return;}
      if(b.dataset.sourceMode){
        const next=b.dataset.sourceMode;if(next===mode)return;
        if(mode==='cues'&&!validCues()){status('Correct invalid cue times first.',true);return;}
        if(next==='cues'){try{doc=doc&&core.buildCues(doc)===text?doc:stamp(core.parseCues(text,format));selected.clear();}catch(e){status(e.message,true);return;}}
        if(next!=='cues')stopPlayer();mode=next;render();return;
      }
      if(b.dataset.diagnostic!==undefined){const e=diagnostics[Number(b.dataset.diagnostic)],input=$('[data-source-input]');if(e&&input){input.focus();input.setSelectionRange(e.at,e.at);}return;}
      if(b.dataset.cueDelete!==undefined||b.dataset.sourceAction==='delete-selected'){
        if(!validCues())return;const count=b.dataset.cueDelete!==undefined?1:selected.size;if(!count)return;
        if(!await root.NEXUSDialogs.confirm('Delete '+count+' subtitle'+(count===1?'':'s')+'?',{title:'Confirm deletion',confirmText:'Yes, delete',cancelText:'Cancel',danger:true}))return;
      }
      if(b.dataset.cueExpand!==undefined||b.dataset.cueCollapse!==undefined){
        if(!validCues())return;const i=Number(b.dataset.cueExpand??b.dataset.cueCollapse);
        b.dataset.cueExpand!==undefined?expanded.add(i):expanded.delete(i);refreshCues();return;
      }
      if(b.dataset.sourceAction==='more'){
        moreOpen=!moreOpen;if(!moreOpen)stopPlayer();
        const panel=$('[data-sub-advanced]');if(panel)panel.hidden=!moreOpen;
        b.textContent=moreOpen?'Show less':'More';b.setAttribute('aria-expanded',String(moreOpen));return;
      }
      if(b.dataset.sourceAction==='select-mode'){
        if(!validCues())return;selectMode=!selectMode;if(!selectMode)selected.clear();
        const panel=$('[data-sub-selection]');if(panel)panel.hidden=!selectMode;b.textContent=selectMode?'Done selecting':'Select subtitles';refreshCues();return;
      }
      if(b.dataset.sourceAction==='toggle-compact'){
        if(!validCues())return;compact=!compact;b.textContent=compact?'Full details':'Transcript view';refreshCues();return;
      }
      if(b.dataset.sourceAction==='play'){
        if(playing){stopPlayer();return;}if(!duration())return;if(playhead>=duration())playhead=0;playing=true;lastFrame=0;lastPaint=0;playerEnd=duration();updatePlayer();frame=requestAnimationFrame(tick);return;
      }
      if(b.dataset.sourceAction==='import'){$('[data-cue-import]')?.click();return;}
      if(['merge-selected','sort-time','split-cue'].includes(b.dataset.sourceAction)&&doc){
        if(!validCues())return;const action=b.dataset.sourceAction;
        if(action==='merge-selected'){
          const indexes=[...selected].sort((a,b)=>a-b);if(indexes.length<2)return;
          const cues=indexes.map(i=>doc.entries[i]).filter(c=>c?.kind==='cue');if(cues.length<2)return;
          const first=cues[0];first.start=Math.min(...cues.map(c=>c.start));first.end=Math.max(...cues.map(c=>c.end));first.text=cues.map(c=>c.text).join('\n');
          const remove=new Set(indexes.slice(1));doc.entries=doc.entries.filter((c,i)=>!remove.has(i));selected.clear();
        }else if(action==='sort-time'){
          const sorted=doc.entries.filter(c=>c.kind==='cue').sort((a,b)=>a.start-b.start||a.end-b.end);let i=0;
          doc.entries=doc.entries.map(c=>c.kind==='cue'?sorted[i++]:c);selected.clear();
        }else{
          if(!lastCueInput?.isConnected){status('Focus a subtitle text field first.',true);return;}
          const row=lastCueInput.closest('[data-cue-index]'),index=Number(row?.dataset.cueIndex),cue=doc.entries[index],at=lastCueInput.selectionStart;
          if(!cue||at<=0||at>=cue.text.length||cue.end-cue.start<2){status('Place the cursor inside the subtitle text to split.',true);return;}
          const mid=cue.start+Math.max(1,Math.min(cue.end-cue.start-1,Math.round((cue.end-cue.start)*at/cue.text.length)));
          const next={...cue,id:'',_origin:undefined,start:mid,text:cue.text.slice(at)};cue.text=cue.text.slice(0,at);cue.end=mid;doc.entries.splice(index+1,0,next);selected.clear();
        }
        text=core.buildCues(doc);lastCueInput=null;refreshCues();changed();return;
      }
      if(b.dataset.sourceAction==='undo'||b.dataset.sourceAction==='redo'){if(validCues())restore(b.dataset.sourceAction==='undo'?-1:1);return;}
      if(['bold','italic','underline','line-break'].includes(b.dataset.sourceAction)){
        if(!lastCueInput?.isConnected){status('Focus a subtitle text field first.',true);return;}
        const input=lastCueInput,tag={bold:'b',italic:'i',underline:'u'}[b.dataset.sourceAction],a=input.selectionStart,z=input.selectionEnd;
        input.setRangeText(tag?'<'+tag+'>'+input.value.slice(a,z)+'</'+tag+'>':'\n',a,z,'select');input.focus();updateCue(input);return;
      }
      if(['select-visible','select-all','clear-selection','delete-selected','duplicate-selected','reset-times'].includes(b.dataset.sourceAction)&&doc){
        if(!validCues())return;const action=b.dataset.sourceAction;
        if(action==='select-visible'){all('[data-cue-select]').forEach(c=>selected.add(Number(c.dataset.cueSelect)));updateSelection();return;}
        if(action==='select-all'){doc.entries.forEach((c,i)=>{if(c.kind==='cue')selected.add(i);});updateSelection();return;}
        if(action==='clear-selection'){selected.clear();updateSelection();return;}
        if(action==='delete-selected'){if(!selected.size)return;doc.entries=doc.entries.filter((c,i)=>!selected.has(i));selected.clear();}
        if(action==='duplicate-selected'){if(!selected.size)return;doc.entries=doc.entries.flatMap((c,i)=>selected.has(i)?[c,{...c,id:'',_origin:undefined}]:[c]);selected.clear();}
        if(action==='reset-times'){for(const [i,c] of doc.entries.entries())if(c.kind==='cue'&&(!selected.size||selected.has(i))&&originalTimes[c._origin])[c.start,c.end]=originalTimes[c._origin];}
        text=core.buildCues(doc);refreshCues();changed();return;
      }
      if(b.dataset.sourceAction==='format-json'){
        try{const formatted=JSON.stringify(JSON.parse(text),null,2)+'\n';if(formatted!==text){text=formatted;const input=$('[data-source-input]');if(input)input.value=text;refreshCode();changed();}}catch(error){status('Invalid JSON: '+error.message,true);}return;
      }
      if(b.dataset.sourceAction==='more-cues'){if(!validCues())return;cueLimit+=200;refreshCues();return;}
      if(b.dataset.cueDuplicate!==undefined&&doc){if(!validCues())return;const i=Number(b.dataset.cueDuplicate);doc.entries.splice(i+1,0,{...doc.entries[i],id:'',_origin:undefined});selected.clear();}
      else if(b.dataset.cueDelete!==undefined&&doc){if(!validCues())return;doc.entries.splice(Number(b.dataset.cueDelete),1);selected.clear();}
      else if(b.dataset.sourceAction==='add-cue'&&doc){if(!validCues())return;const last=doc.entries.filter(x=>x.kind==='cue').at(-1),start=last?last.end:0;doc.entries.push({kind:'cue',id:'',start,end:start+2000,settings:'',text:'New subtitle'});}
      else if(b.dataset.sourceAction==='shift'&&doc){
        if(!validCues())return;const rawShift=Number($('[data-cue-shift]').value)*1000,shift=Math.round(rawShift);
        const only=$('[data-shift-scope]')?.value==='selected';if(only&&!selected.size){status('Select cues to shift.',true);return;}
        if(!Number.isSafeInteger(shift)||Math.abs(rawShift-shift)>0.000001||doc.entries.some((x,i)=>x.kind==='cue'&&(!only||selected.has(i))&&x.start+shift<0)){status('Shift must keep all times non-negative.',true);return;}
        for(const [i,cue] of doc.entries.entries())if(cue.kind==='cue'&&(!only||selected.has(i))){cue.start+=shift;cue.end+=shift;}
      }else if(b.dataset.sourceAction==='save'){void flush().catch(()=>{});return;}
      else if(b.dataset.sourceAction==='download'){
        if(mode==='cues'&&!validCues())return;
        const url=URL.createObjectURL(new Blob([currentText()],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=getName();a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);return;
      }else return;
      text=core.buildCues(doc);const input=$('[data-source-input]');if(input)input.value=text;refreshCues();changed();
      if(b.dataset.sourceAction==='add-cue')$('[data-cue-index="'+(doc.entries.length-1)+'"] [data-cue-text]')?.focus?.();
    };
    const onChange=async event=>{
      const input=event.target;if(!input.matches('[data-cue-import]'))return;
      const file=input.files?.[0];input.value='';if(!file||!doc||!validCues())return;
      try{
        const ext=core.extension(file.name);if(!['srt','vtt'].includes(ext)||file.size>2000000)throw new Error('Choose an SRT or VTT file up to 2 MB.');
        const incoming=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()),parsed=core.parseCues(incoming,ext);
        const entries=parsed.entries.filter(c=>c.kind==='cue'||ext===format).map(c=>c.kind==='cue'?{...c,id:ext===format?c.id:'',settings:ext===format?c.settings:'',_origin:undefined}:c);
        if(!entries.some(c=>c.kind==='cue'))throw new Error('No subtitle cues found.');
        doc.entries.push(...entries);text=core.buildCues(doc);refreshCues();changed();status('Cues imported · unsaved changes');
      }catch(error){status('Import failed · '+error.message,true);}
    };
    const onFocus=event=>{if(event.target.matches('[data-cue-text]'))lastCueInput=event.target;};
    const onKey=event=>{
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();event.stopPropagation();void flush().catch(()=>{});return;}
      if(!event.target.matches('[data-source-input]'))return;
      const input=event.target;
      if(event.key==='Tab'&&!event.shiftKey){event.preventDefault();input.setRangeText('  ',input.selectionStart,input.selectionEnd,'end');input.dispatchEvent(new Event('input',{bubbles:true}));}
      else if(event.key==='Enter'&&!event.ctrlKey&&!event.metaKey){const before=input.value.slice(0,input.selectionStart),indent=before.split('\n').at(-1).match(/^\s*/)[0];event.preventDefault();input.setRangeText('\n'+indent,input.selectionStart,input.selectionEnd,'end');input.dispatchEvent(new Event('input',{bubbles:true}));}
      event.stopPropagation();
    };
    render();host.addEventListener('input',onInput);host.addEventListener('change',onChange);host.addEventListener('focusin',onFocus);host.addEventListener('click',onClick);host.addEventListener('keydown',onKey);host.addEventListener('scroll',syncScroll,true);
    return {flush,changed,destroy(){destroyed=true;stopPlayer();clearTimeout(timer);clearTimeout(previewTimer);clearTimeout(checkTimer);host.removeEventListener('input',onInput);host.removeEventListener('change',onChange);host.removeEventListener('focusin',onFocus);host.removeEventListener('click',onClick);host.removeEventListener('keydown',onKey);host.removeEventListener('scroll',syncScroll,true);}};
  };
  root.NEXUSSourceEditor={mount};
})(window);
