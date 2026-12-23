/* NEXUS local file converter. Files and results live only in this tab. */
(() => {
  'use strict';
  const core=window.NEXUSConverterCore;
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const queue=[],results=[];let host=null,controller=null,busy=false,nextId=1;
  const mediaTypes={'audio-webm':'audio/webm;codecs=opus','audio-ogg':'audio/ogg;codecs=opus','audio-mp4':'audio/mp4',webm:'video/webm',mp4:'video/mp4'};
  const mediaTargets=()=>{
    const supported=typeof MediaRecorder==='undefined'?[]:Object.keys(mediaTypes).filter(id=>MediaRecorder.isTypeSupported(mediaTypes[id])&&(!['webm','mp4'].includes(id)||!!(document.createElement('video').captureStream||document.createElement('video').mozCaptureStream)));
    try{const canvas=document.createElement('canvas');canvas.width=canvas.height=1;if(canvas.toDataURL('image/avif').startsWith('data:image/avif'))supported.push('avif');}catch{}
    return supported;
  };
  const el=selector=>host?.querySelector(selector);
  const status=(message,error=false)=>{const node=el('#converterStatus');if(node){node.textContent=message;node.classList.toggle('is-error',error);}};
  const sizeLabel=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
  const download=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};
  const asBlob=(value,type)=>value instanceof Blob?new Blob([value],{type}):new Blob([value],{type});
  const canvasBlob=(canvas,type,quality)=>new Promise((resolve,reject)=>canvas.toBlob(blob=>!blob?reject(new Error('Image encoding failed.')):blob.type!==type?reject(new Error('This browser cannot encode '+type+'.')):resolve(blob),type,quality));
  const imageCanvas=async (file,maxSide,white=false)=>{
    let bitmap,url;
    try{
      if(core.extension(file.name)==='tiff'){
        const decoded=core.tiffDecode(await file.arrayBuffer()),source=document.createElement('canvas');source.width=decoded.width;source.height=decoded.height;
        const ctx=source.getContext('2d'),image=ctx.createImageData(decoded.width,decoded.height);image.data.set(decoded.rgba);ctx.putImageData(image,0,0);bitmap=source;
      }else if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(file);
      else{url=URL.createObjectURL(file);bitmap=new Image();bitmap.src=url;await bitmap.decode();}
      const w=bitmap.width,h=bitmap.height;if(!w||!h||w*h>40000000)throw new Error('Image exceeds the 40 megapixel limit.');
      const scale=Math.min(1,maxSide/Math.max(w,h)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas is unavailable.');
      if(white){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);}ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);return canvas;
    }finally{bitmap?.close?.();if(url)URL.revokeObjectURL(url);}
  };
  const textPdf=async text=>{
    if(text.length>120000)throw new Error('PDF text is limited to 120,000 characters.');
    const pages=[];let canvas,ctx,y;
    const fresh=()=>{canvas=document.createElement('canvas');canvas.width=1240;canvas.height=1754;ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1240,1754);ctx.fillStyle='#111';ctx.font='22px sans-serif';y=85;};
    const save=async()=>{if(pages.length>=100)throw new Error('PDF exceeds 100 pages.');pages.push({bytes:await (await canvasBlob(canvas,'image/jpeg',.92)).arrayBuffer(),width:canvas.width,height:canvas.height});};
    fresh();
    for(const line of text.replace(/\r\n?/g,'\n').split('\n')){
      let row='';
      const flush=async()=>{if(y>1660){await save();fresh();}ctx.fillText(row,85,y);y+=32;row='';};
      for(const ch of line.replace(/\t/g,'    ')){if(row&&ctx.measureText(row+ch).width>1070)await flush();row+=ch;}await flush();
    }
    await save();return core.jpegPdf(pages);
  };
  const recordStream=(stream,type,signal,start,cleanup)=>new Promise((resolve,reject)=>{
    let recorder;const chunks=[];
    const finish=()=>{signal.removeEventListener('abort',abort);cleanup();stream.getTracks().forEach(t=>t.stop());};
    const abort=()=>{if(recorder?.state==='recording')recorder.stop();finish();reject(new Error('Conversion cancelled.'));};
    try{
      if(signal.aborted){abort();return;}
      recorder=new MediaRecorder(stream,{mimeType:type});
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onerror=()=>{finish();reject(new Error('Media recording failed.'));};
      recorder.onstop=()=>{finish();if(!signal.aborted)resolve(new Blob(chunks,{type:type.split(';')[0]}));};
      signal.addEventListener('abort',abort,{once:true});recorder.start();Promise.resolve(start(()=>{if(recorder.state==='recording')recorder.stop();})).catch(error=>{if(recorder.state==='recording')recorder.stop();finish();reject(error);});
    }catch(error){finish();reject(error);}
  });
  const audioConvert=async (file,target,signal)=>{
    const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio is unavailable.');
    const context=new Audio();
    try{
      const data=await file.arrayBuffer(),ext=core.extension(file.name);let buffer;
      if(ext==='aiff'||ext==='au'){
        const decoded=core.pcmDecode(data,ext);
        if(['wav24','aiff','au'].includes(target))return asBlob(core.pcmEncode(decoded.channels,decoded.sampleRate,target),core.formats[target][1]);
        if(target==='wav')return asBlob(core.wavEncode(decoded.channels,decoded.sampleRate),'audio/wav');
        buffer=context.createBuffer(decoded.channels.length,decoded.channels[0].length,decoded.sampleRate);decoded.channels.forEach((c,i)=>buffer.copyToChannel(c,i));
      }else buffer=await context.decodeAudioData(data);
      if(signal.aborted)throw new Error('Conversion cancelled.');
      if(target==='wav')return new Blob([core.wavEncode(Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),buffer.sampleRate)],{type:'audio/wav'});
      if(['wav24','aiff','au'].includes(target))return asBlob(core.pcmEncode(Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),buffer.sampleRate,target),core.formats[target][1]);
      await context.resume();const source=context.createBufferSource(),dest=context.createMediaStreamDestination();source.buffer=buffer;source.connect(dest);
      return await recordStream(dest.stream,mediaTypes[target],signal,stop=>{source.onended=stop;source.start();},()=>{try{source.stop();}catch{}context.close().catch(()=>{});});
    }finally{if(context.state!=='closed')await context.close().catch(()=>{});}
  };
  const videoConvert=async (file,target,signal)=>{
    const video=document.createElement('video'),url=URL.createObjectURL(file);video.src=url;video.playsInline=true;video.muted=true;
    const cleanup=()=>{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);};
    try{
      await new Promise((resolve,reject)=>{const abort=()=>reject(new Error('Conversion cancelled.'));signal.addEventListener('abort',abort,{once:true});video.onloadedmetadata=()=>{signal.removeEventListener('abort',abort);resolve();};video.onerror=()=>{signal.removeEventListener('abort',abort);reject(new Error('This browser cannot decode the video.'));};if(signal.aborted)abort();});
      const capture=video.captureStream||video.mozCaptureStream;if(!capture)throw new Error('Video capture is unavailable in this browser.');
      const stream=capture.call(video);return await recordStream(stream,mediaTypes[target],signal,stop=>{video.onended=stop;return video.play();},cleanup);
    }catch(error){cleanup();throw error;}
  };
  const convert=async (file,target,options={},signal=new AbortController().signal)=>{
    if(signal.aborted)throw new Error('Conversion cancelled.');
    const kind=core.kind(file.name),ext=core.extension(file.name),type=core.formats[target]?.[1];
    if(!type)throw new Error('Unsupported output format.');
    if(kind==='sheet'||kind==='text'&&ext==='json'&&['csv','tsv','xlsx','ods'].includes(target)){
      const value=core.sheetConvert(await file.arrayBuffer(),ext,target,window.XLSX,options.headers!==false);return asBlob(value,type);
    }
    if(kind==='text'||kind==='document'){
      let text=kind==='document'?core.documentRead(await file.arrayBuffer(),ext,window.XLSX,DOMParser):core.decodeText(await file.arrayBuffer());
      if(target==='pdf'){if(kind==='text'&&['html','htm','xml'].includes(ext))text=core.markupText(text);return textPdf(text);}
      if(target==='docx'||target==='odt'){if(kind==='text')text=core.textConvert(text,ext,'txt');return asBlob(await core.documentWrite(text,target),type);}
      return asBlob(core.textConvert(text,kind==='document'?'txt':ext,target),type);
    }
    if(kind==='image'){
      const canvas=await imageCanvas(file,options.originalSize?Infinity:Math.max(64,Math.min(8192,Number(options.maxSide)||4096)),['jpg','bmp','pdf'].includes(target));
      if(['bmp','tiff','gif'].includes(target)){const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height),encode=target==='bmp'?core.bmpEncode:target==='tiff'?core.tiffEncode:core.gifEncode;return asBlob(encode(data.data,canvas.width,canvas.height),type);}
      if(target==='svg')return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="'+canvas.width+'" height="'+canvas.height+'" viewBox="0 0 '+canvas.width+' '+canvas.height+'"><image width="'+canvas.width+'" height="'+canvas.height+'" href="'+canvas.toDataURL('image/png')+'"/></svg>'],{type});
      if(target==='pdf'){const jpeg=await canvasBlob(canvas,'image/jpeg',.94);return core.jpegPdf([{bytes:await jpeg.arrayBuffer(),width:canvas.width,height:canvas.height}]);}
      return canvasBlob(canvas,type,Math.max(.1,Math.min(1,Number(options.quality)||.9)));
    }
    if(kind==='audio'||kind==='video'){
      if(target==='webm'||target==='mp4')return videoConvert(file,target,signal);
      return audioConvert(file,target,signal);
    }
    throw new Error('This file type is not supported.');
  };
  const renderQueue=()=>{
    const node=el('#converterQueue');if(!node)return;
    node.innerHTML=queue.length?queue.map(item=>`<article class="converter-file"><div class="converter-file-head"><div><strong>${escape(item.file.name)}</strong><small>${sizeLabel(item.file.size)} · ${escape(core.kind(item.file.name))}</small></div><div class="converter-actions"><button class="button button-small" data-converter-all="${item.id}" ${busy||!item.targets.length?'disabled':''}>${item.selected.size===item.targets.length?'Deselect all':'Select all'}</button><button class="button button-small" data-converter-remove="${item.id}" ${busy?'disabled':''}>Remove</button></div></div>
      ${item.targets.length?`<div class="converter-targets">${item.targets.map(id=>`<label><input type="checkbox" data-converter-target="${item.id}" value="${id}" ${item.selected.has(id)?'checked':''} ${busy?'disabled':''}>${escape(core.formats[id][0])}</label>`).join('')}</div>`:'<p class="footer-note">No supported conversions for this file.</p>'}</article>`).join(''):'<p class="footer-note">Choose files or drop them here to see available formats.</p>';
  };
  const renderResults=()=>{
    const node=el('#converterResults');if(!node)return;
    node.innerHTML=results.length?results.map((r,i)=>`<div class="converter-result"><div><strong>${escape(r.name)}</strong><small>${r.error?escape(r.error):sizeLabel(r.blob.size)}</small></div>${r.error?'':`<button class="button button-small" data-converter-download="${i}">Download</button>`}</div>`).join(''):'<p class="footer-note">Converted files will appear here.</p>';
    const zip=el('#converterZip');if(zip)zip.disabled=!results.some(r=>r.blob)||busy;
  };
  const addFiles=files=>{
    if(busy)return;
    let skipped=0;
    for(const file of files){
      if(queue.length>=20||file.size>30*1024*1024||core.kind(file.name)==='unknown'){skipped++;continue;}
      const targets=core.targets(file.name,mediaTargets());queue.push({id:nextId++,file,targets,selected:new Set(targets.slice(0,1))});
    }
    renderQueue();status(skipped?skipped+' file(s) skipped. Use supported files up to 30 MB each, 20 files maximum.':'Files added. Select one or more output formats.',!!skipped);
  };
  const run=async ()=>{
    if(busy)return;const jobs=queue.flatMap(item=>[...item.selected].map(target=>({item,target})));
    if(!jobs.length){status('Select at least one output format.',true);return;}
    busy=true;controller=new AbortController();results.length=0;renderQueue();renderResults();el('#converterCancel').disabled=false;el('#converterRun').disabled=true;
    const options={quality:Number(el('#converterQuality')?.value)/100,maxSide:Number(el('#converterMaxSide')?.value),originalSize:el('#converterOriginalSize')?.checked,headers:el('#converterHeaders')?.checked};
    try{
      for(let i=0;i<jobs.length;i++){
        if(controller.signal.aborted)break;
        const {item,target}=jobs[i];status('Converting '+(i+1)+' of '+jobs.length+' · '+item.file.name);
        await new Promise(resolve=>setTimeout(resolve,0));
        const name=core.outputName(item.file.name,target);
        try{const blob=await convert(item.file,target,options,controller.signal);if(!controller.signal.aborted)results.push({name,blob});}
        catch(error){if(!controller.signal.aborted)results.push({name,error:error.message||'Conversion failed.'});}
        renderResults();
      }
      status(controller.signal.aborted?'Conversion cancelled.':'Finished. '+results.filter(r=>r.blob).length+' output(s) ready; '+results.filter(r=>r.error).length+' failed.');
    }finally{busy=false;controller=null;renderQueue();renderResults();if(el('#converterRun'))el('#converterRun').disabled=false;if(el('#converterCancel'))el('#converterCancel').disabled=true;}
  };
  const mount=target=>{
    if(!target)return;host=target;
    host.innerHTML=`<div class="converter-page"><header><span class="eyebrow">LOCAL TOOLS</span><h1>File Converter</h1><p>Convert supported files on this device. Select multiple output formats for each file.</p></header>
      <section class="card converter-panel"><div class="converter-drop" id="converterDrop"><strong>Drop files here</strong><span>Up to 20 files · 30 MB each</span><button class="button button-primary" id="converterChoose">Choose files</button><input id="converterFiles" type="file" multiple hidden></div><div id="converterQueue"></div>
      <details class="converter-settings"><summary>Conversion options</summary><div><label>Image quality (%) <input id="converterQuality" type="number" min="10" max="100" value="90"></label><label><input id="converterOriginalSize" type="checkbox" checked> Keep original image size</label><label>Maximum image side when resizing (px) <input id="converterMaxSide" type="number" min="64" max="8192" value="4096"></label><label><input id="converterHeaders" type="checkbox" checked> First row contains column names for JSON</label></div></details>
      <div class="converter-actions"><button class="button button-primary" id="converterRun">Convert selected</button><button class="button" id="converterCancel" disabled>Cancel</button><button class="button" id="converterClear">Clear queue</button></div><p id="converterStatus" role="status" aria-live="polite"></p></section>
      <section class="card converter-panel"><div class="converter-file-head"><h2>Results</h2><button class="button button-small" id="converterZip" disabled>Download ZIP</button></div><div id="converterResults"></div></section>
      <section class="card converter-panel"><h2>Format notes</h2><p>Document conversion extracts text and creates basic documents. PDF output is rendered as images. Spreadsheet conversion may omit formatting, macros and unsupported features. CSV, TSV and JSON use the first sheet. Media encoding depends on browser support and may run in real time. PDF input and arbitrary file conversion are unavailable.</p>
      <h2>Optional online services</h2><p>These links open external sites. NEXUS never sends your files to them. Uploading a file there shares it with that provider under its own terms.</p><div class="converter-actions"><a class="button button-small" href="https://cloudconvert.com/" target="_blank" rel="noopener noreferrer">CloudConvert ↗</a><a class="button button-small" href="https://convertio.co/" target="_blank" rel="noopener noreferrer">Convertio ↗</a></div></section></div>`;
    host.onclick=async event=>{
      const b=event.target.closest('button');if(!b)return;
      if(b.id==='converterChoose')el('#converterFiles').click();
      else if(b.id==='converterRun')void run();
      else if(b.id==='converterCancel')controller?.abort();
      else if(b.id==='converterClear'&&!busy){queue.length=0;results.length=0;renderQueue();renderResults();status('Queue cleared.');}
      else if(b.dataset.converterAll&&!busy){const item=queue.find(x=>x.id===Number(b.dataset.converterAll));if(item){item.selected=item.selected.size===item.targets.length?new Set():new Set(item.targets);renderQueue();}}
      else if(b.dataset.converterRemove&&!busy){const i=queue.findIndex(x=>x.id===Number(b.dataset.converterRemove));if(i>=0)queue.splice(i,1);renderQueue();}
      else if(b.dataset.converterDownload!==undefined){const r=results[Number(b.dataset.converterDownload)];if(r?.blob)download(r.blob,r.name);}
      else if(b.id==='converterZip'){try{const used=new Set(),entries=results.filter(r=>r.blob).map(r=>{let name=r.name,n=2;while(used.has(name))name=n+++'-'+r.name;used.add(name);return {name,blob:r.blob};});download(await core.zipStore(entries),'nexus-converted.zip');}catch(error){status(error.message,true);}}
    };
    host.onchange=event=>{const t=event.target;if(t.id==='converterFiles'){addFiles([...t.files]);t.value='';}else if(t.dataset.converterTarget&&!busy){const item=queue.find(x=>x.id===Number(t.dataset.converterTarget));if(item)t.checked?item.selected.add(t.value):item.selected.delete(t.value);}};
    host.ondragover=event=>{if(event.dataTransfer?.types.includes('Files')){event.preventDefault();el('#converterDrop')?.classList.add('dragging');}};
    host.ondragleave=event=>{if(!host.contains(event.relatedTarget))el('#converterDrop')?.classList.remove('dragging');};
    host.ondrop=event=>{if(event.dataTransfer?.files.length){event.preventDefault();el('#converterDrop')?.classList.remove('dragging');addFiles([...event.dataTransfer.files]);}};
    renderQueue();renderResults();
  };
  const unmount=()=>{if(controller)controller.abort();if(host){host.onclick=host.onchange=host.ondragover=host.ondragleave=host.ondrop=null;host=null;}};
  window.NEXUSFileConverter={mount,unmount,convert};
})();
