/* NEXUS local file converter. Files and results live only in this tab. */
(() => {
  'use strict';
  const core=window.NEXUSConverterCore;
  const games=window.NEXUSGameFormats;
  const meshes=window.NEXUSMeshFormats;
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
  const textBlob=(value,type,options)=>{
    if(options.compactJson&&type==='application/json')value=JSON.stringify(JSON.parse(value));
    return asBlob(core.encodeText(value,options),type);
  };
  const canvasBlob=(canvas,type,quality)=>new Promise((resolve,reject)=>canvas.toBlob(blob=>!blob?reject(new Error('Image encoding failed.')):blob.type!==type?reject(new Error('This browser cannot encode '+type+'.')):resolve(blob),type,quality));
  const imageCanvas=async (file,options={},white=false)=>{
    let bitmap,url;
    try{
      if(core.extension(file.name)==='tiff'){
        const decoded=core.tiffDecode(await file.arrayBuffer()),source=document.createElement('canvas');source.width=decoded.width;source.height=decoded.height;
        const ctx=source.getContext('2d'),image=ctx.createImageData(decoded.width,decoded.height);image.data.set(decoded.rgba);ctx.putImageData(image,0,0);bitmap=source;
      }else if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(file);
      else{url=URL.createObjectURL(file);bitmap=new Image();bitmap.src=url;await bitmap.decode();}
      const w=bitmap.width,h=bitmap.height,rotation=Number(options.rotation)||0;
      if(![0,90,180,270].includes(rotation))throw new Error('Choose a valid rotation.');
      const ow=rotation%180?h:w,oh=rotation%180?w:h,layout=core.imageLayout(ow,oh,options);
      let source=bitmap;
      if(rotation||options.flipX||options.flipY){
        source=document.createElement('canvas');source.width=ow;source.height=oh;
        const transform=source.getContext('2d');if(!transform)throw new Error('Canvas is unavailable.');
        transform.translate(ow/2,oh/2);transform.scale(options.flipX?-1:1,options.flipY?-1:1);transform.rotate(rotation*Math.PI/180);transform.drawImage(bitmap,-w/2,-h/2);
      }
      const canvas=document.createElement('canvas');canvas.width=layout.width;canvas.height=layout.height;
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas is unavailable.');
      const background=options.background||'transparent';
      if(white||background!=='transparent'){ctx.fillStyle=background==='transparent'?'#ffffff':background;ctx.fillRect(0,0,canvas.width,canvas.height);}
      ctx.imageSmoothingEnabled=options.smoothing!=='nearest';ctx.imageSmoothingQuality='high';
      ctx.drawImage(source,layout.x,layout.y,layout.drawWidth,layout.drawHeight);return canvas;
    }finally{bitmap?.close?.();if(url)URL.revokeObjectURL(url);}
  };
  const textPdf=async (text,options={})=>{
    if(text.length>120000)throw new Error('PDF text is limited to 120,000 characters.');
    const sizes={a4:[595.28,841.89],letter:[612,792],a5:[419.53,595.28]},size=sizes[options.paper]||sizes.a4;
    const [pageWidth,pageHeight]=options.landscape?[size[1],size[0]]:size;
    const font=Number(options.fontSize||11),margin=Number(options.margin||12)*72/25.4,scale=150/72;
    if(!Number.isFinite(font)||font<8||font>24||!Number.isFinite(margin)||margin<5*72/25.4||margin>40*72/25.4)throw new Error('Choose a font size of 8–24 pt and margins of 5–40 mm.');
    const pages=[];let canvas,ctx,y;
    const inset=Math.round(margin*scale),lineHeight=Math.ceil(font*scale*1.4);
    const fresh=()=>{canvas=document.createElement('canvas');canvas.width=Math.round(pageWidth*scale);canvas.height=Math.round(pageHeight*scale);ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas is unavailable.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#111';ctx.font=(font*scale)+'px sans-serif';y=inset+Math.ceil(font*scale);};
    const save=async()=>{if(pages.length>=100)throw new Error('PDF exceeds 100 pages.');pages.push({bytes:await (await canvasBlob(canvas,'image/jpeg',Math.max(.1,Math.min(1,Number(options.quality)||.9)))).arrayBuffer(),width:canvas.width,height:canvas.height,pageWidth,pageHeight});};
    fresh();
    for(const line of text.replace(/\r\n?/g,'\n').split('\n')){
      let row='';
      const flush=async()=>{if(y>canvas.height-inset){await save();fresh();}ctx.fillText(row,inset,y);y+=lineHeight;row='';};
      for(const ch of line.replace(/\t/g,'    ')){if(row&&ctx.measureText(row+ch).width>canvas.width-2*inset)await flush();row+=ch;}await flush();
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
  const audioConvert=async (file,target,signal,options)=>{
    const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio is unavailable.');
    const context=new Audio();
    try{
      const data=await file.arrayBuffer(),ext=core.extension(file.name);let decoded;
      if(ext==='aiff'||ext==='au'){
        decoded=core.pcmDecode(data,ext);
      }else{
        const buffer=await context.decodeAudioData(data);
        decoded={channels:Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),sampleRate:buffer.sampleRate};
      }
      if(signal.aborted)throw new Error('Conversion cancelled.');
      const processed=core.processAudio(decoded.channels,decoded.sampleRate,options);
      if(target==='wav')return asBlob(core.wavEncode(processed.channels,processed.sampleRate),'audio/wav');
      if(['wav24','aiff','au'].includes(target))return asBlob(core.pcmEncode(processed.channels,processed.sampleRate,target),core.formats[target][1]);
      const buffer=context.createBuffer(processed.channels.length,processed.channels[0].length,processed.sampleRate);
      processed.channels.forEach((channel,i)=>buffer.copyToChannel(channel,i));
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
    if(kind==='source'){
      const source=core.decodeText(await file.arrayBuffer());
      return textBlob(target==='source-json'?JSON.stringify({format:'nexus-source-v1',extension:ext,text:source},null,2):source,type,options);
    }
    if(Object.hasOwn(core.sourceFormats,target)){
      const source=core.decodeText(await file.arrayBuffer());
      if(ext==='txt')return textBlob(source,type,options);
      if(ext==='json'){
        const doc=JSON.parse(source);
        if(doc?.format!=='nexus-source-v1'||doc.extension!==target||typeof doc.text!=='string')throw new Error('Choose a matching NEXUS source JSON file, or use plain text.');
        return textBlob(doc.text,type,options);
      }
      throw new Error('Source files are not translated between programming languages.');
    }
    if(kind==='mesh'){
      const mesh=meshes.meshRead(await file.arrayBuffer(),ext),value=meshes.meshWrite(mesh,target);
      return typeof value==='string'?textBlob(value,type,options):asBlob(value,type);
    }
    if(kind==='gamepack'){
      const value=await games.convertPack(await file.arrayBuffer(),ext,target,file.name,core.zipStore);
      return asBlob(value,type);
    }
    if(kind==='nbt'){
      const doc=await games.nbtRead(await file.arrayBuffer(),ext);
      return textBlob(JSON.stringify(doc,null,2),type,options);
    }
    if(kind==='subtitle'){
      const doc=games.subtitleRead(core.decodeText(await file.arrayBuffer()),ext);
      return textBlob(target==='subtitle-json'?JSON.stringify(doc,null,2):games.subtitleWrite(doc,target),type,options);
    }
    if(kind==='language'){
      const source=core.decodeText(await file.arrayBuffer());
      return textBlob(target==='lang-json'?JSON.stringify(games.languageRead(source),null,2):source,type,options);
    }
    if(ext==='json'&&['nbt','nbt-raw','mcstructure','srt','vtt','lang','mcmeta'].includes(target)){
      const doc=JSON.parse(core.decodeText(await file.arrayBuffer()));
      if(['nbt','nbt-raw','mcstructure'].includes(target))return asBlob(await games.nbtWrite(doc,target),type);
      if(target==='srt'||target==='vtt')return textBlob(games.subtitleWrite(doc,target),type,options);
      if(target==='lang')return textBlob(games.languageWrite(doc),type,options);
      return textBlob(JSON.stringify(games.metadata(doc),null,2),type,options);
    }
    if(ext==='mcmeta'&&target==='json')return textBlob(JSON.stringify(games.metadata(JSON.parse(core.decodeText(await file.arrayBuffer()))),null,2),type,options);
    if(ext==='txt'&&target==='mcfunction')return textBlob(core.decodeText(await file.arrayBuffer()),type,options);
    if(kind==='sheet'||kind==='text'&&ext==='json'&&['csv','tsv','xlsx','ods'].includes(target)){
      const value=core.sheetConvert(await file.arrayBuffer(),ext,target,window.XLSX,options.headers!==false,options);return typeof value==='string'?textBlob(value,type,options):asBlob(value,type);
    }
    if(kind==='text'||kind==='document'){
      let text=kind==='document'?core.documentRead(await file.arrayBuffer(),ext,window.XLSX,DOMParser):core.decodeText(await file.arrayBuffer());
      if(target==='pdf'){if(kind==='text'&&['html','htm','xml'].includes(ext))text=core.markupText(text);return textPdf(text,options);}
      if(target==='docx'||target==='odt'){if(kind==='text')text=core.textConvert(text,ext,'txt');return asBlob(await core.documentWrite(text,target),type);}
      return textBlob(core.textConvert(text,kind==='document'?'txt':ext,target),type,options);
    }
    if(kind==='image'){
      const canvas=await imageCanvas(file,options,['jpg','bmp','pdf'].includes(target));
      if(['bmp','tiff','gif'].includes(target)){const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height),encode=target==='bmp'?core.bmpEncode:target==='tiff'?core.tiffEncode:core.gifEncode;return asBlob(encode(data.data,canvas.width,canvas.height),type);}
      if(target==='svg')return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="'+canvas.width+'" height="'+canvas.height+'" viewBox="0 0 '+canvas.width+' '+canvas.height+'"><image width="'+canvas.width+'" height="'+canvas.height+'" href="'+canvas.toDataURL('image/png')+'"/></svg>'],{type});
      if(target==='pdf'){const jpeg=await canvasBlob(canvas,'image/jpeg',Math.max(.1,Math.min(1,Number(options.quality)||.9)));return core.jpegPdf([{bytes:await jpeg.arrayBuffer(),width:canvas.width,height:canvas.height}]);}
      return canvasBlob(canvas,type,Math.max(.1,Math.min(1,Number(options.quality)||.9)));
    }
    if(kind==='audio'||kind==='video'){
      if(target==='webm'||target==='mp4')return videoConvert(file,target,signal);
      return audioConvert(file,target,signal,options);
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
  const defaults={quality:90,originalSize:true,maxSide:4096,width:0,height:0,fit:'contain',rotation:0,flipX:false,flipY:false,background:'#ffffff',transparent:true,smoothing:'smooth',sampleRate:0,channels:'original',gain:0,start:'',end:'',headers:true,sheetNumber:1,singleSheet:false,inputSeparator:'auto',outputSeparator:',',compactJson:false,lineEnding:'preserve',utf8Bom:false,paper:'a4',landscape:false,fontSize:11,margin:12,prefix:'',suffix:''};
  const builtins={
    balanced:{label:'Default',values:{}},
    web:{label:'Web images',values:{quality:80,originalSize:false,maxSide:1920,transparent:true,suffix:'-web'}},
    print:{label:'Large images',values:{quality:98,originalSize:true,transparent:false,suffix:'-print'}},
    audio:{label:'Mono audio',values:{sampleRate:44100,channels:'mono',suffix:'-mono'}},
    data:{label:'Spreadsheet exchange',values:{headers:true,outputSeparator:',',lineEnding:'crlf',suffix:'-export'}}
  };
  const presetKey='nexus-converter-presets-v1';
  let customPresets=[];
  try{const saved=JSON.parse(localStorage.getItem(presetKey)||'[]');if(Array.isArray(saved))customPresets=saved.filter(p=>p&&typeof p.name==='string'&&p.values&&typeof p.values==='object').slice(0,12);}catch{}
  const presetOptions=()=>Object.entries(builtins).map(([id,p])=>`<option value="${id}">${escape(p.label)}</option>`).join('')+
    customPresets.map((p,i)=>`<option value="custom-${i}">${escape(p.name)}</option>`).join('');
  const field=(key,label,type='number',attrs='')=>`<label class="converter-field"><span>${label}</span><input data-converter-opt="${key}" type="${type}" ${attrs}></label>`;
  const check=(key,label)=>`<label class="converter-check"><input data-converter-opt="${key}" type="checkbox"> ${label}</label>`;
  const select=(key,label,choices)=>`<label class="converter-field"><span>${label}</span><select class="select-control" data-converter-opt="${key}">${choices.map(([v,t])=>`<option value="${escape(v)}">${escape(t)}</option>`).join('')}</select></label>`;
  const optionsMarkup=()=>`<details class="converter-settings"><summary>Conversion options</summary>
    <fieldset id="converterOptions"><div class="converter-presets"><label class="converter-field"><span>Preset</span><select class="select-control" id="converterPreset"><option value="custom">Custom settings</option>${presetOptions()}</select></label>
    <label class="converter-field"><span>Preset name</span><input class="input-control" id="converterPresetName" maxlength="40" placeholder="My preset"></label>
    <button class="button button-small" id="converterSavePreset">Save preset</button><button class="button button-small" id="converterDeletePreset">Delete preset</button><button class="button button-small" id="converterResetOptions">Reset options</button></div>
    <details class="converter-option-group" open><summary>Images</summary><div class="converter-option-grid">
      ${field('quality','Lossy quality (%)','number','min="10" max="100" step="1"')}
      ${check('originalSize','Keep original size')}
      ${field('maxSide','Maximum side (px)','number','min="64" max="8192" step="1"')}
      ${field('width','Output width (0 = auto)','number','min="0" max="8192" step="1"')}
      ${field('height','Output height (0 = auto)','number','min="0" max="8192" step="1"')}
      ${select('fit','Fit to dimensions',[['contain','Contain / pad'],['cover','Cover / crop'],['stretch','Stretch']])}
      ${select('rotation','Rotate',[['0','0°'],['90','90° clockwise'],['180','180°'],['270','270° clockwise']])}
      ${select('smoothing','Resampling',[['smooth','Smooth'],['nearest','Nearest neighbor']])}
      ${check('flipX','Flip horizontally')}${check('flipY','Flip vertically')}
      ${check('transparent','Transparent background')}${field('background','Solid background HEX','text','maxlength="7" pattern="#[0-9a-fA-F]{6}" required')}
      <div class="converter-colors" aria-label="Background color presets">${['#ffffff','#000000','#808080','#f3e8d3','#dbeafe','#dcfce7','#fee2e2','#ede9fe'].map(color=>`<button type="button" data-converter-color="${color}" aria-label="Use ${color} background" style="--swatch:${color}"></button>`).join('')}</div>
    </div><p>Explicit dimensions override original size and can upscale. JPEG, BMP and PDF use a solid background.</p></details>
    <details class="converter-option-group"><summary>Audio</summary><div class="converter-option-grid">
      ${select('sampleRate','Sample rate',[['0','Original'],['22050','22,050 Hz'],['44100','44,100 Hz'],['48000','48,000 Hz'],['96000','96,000 Hz']])}
      ${select('channels','Channels',[['original','Original'],['mono','Mono mix']])}
      ${field('gain','Gain (dB)','number','min="-24" max="12" step="0.1"')}
      ${field('start','Trim start (seconds)','number','min="0" step="any" placeholder="0"')}
      ${field('end','Trim end (seconds)','number','min="0" step="any" placeholder="End of file"')}
    </div><p>Resampling uses linear interpolation. Gain is clipped to the PCM range.</p></details>
    <details class="converter-option-group"><summary>Spreadsheets and text</summary><div class="converter-option-grid">
      ${check('headers','First row contains column names for JSON')}
      ${field('sheetNumber','Sheet number (starts at 1)','number','min="1" max="10000" step="1"')}
      ${check('singleSheet','Export only selected sheet to workbooks')}
      ${select('inputSeparator','CSV input delimiter',[['auto','Detect'],[',','Comma'],[';','Semicolon'],['tab','Tab'],['|','Pipe']])}
      ${select('outputSeparator','CSV output delimiter',[[',','Comma'],[';','Semicolon'],['tab','Tab'],['|','Pipe']])}
      ${select('lineEnding','Text line endings',[['preserve','Preserve / format default'],['lf','LF'],['crlf','CRLF']])}
      ${check('compactJson','Compact JSON')}${check('utf8Bom','Add UTF-8 BOM to text outputs')}
    </div></details>
    <details class="converter-option-group"><summary>Text to PDF</summary><div class="converter-option-grid">
      ${select('paper','Paper size',[['a4','A4'],['letter','US Letter'],['a5','A5']])}
      ${check('landscape','Landscape orientation')}
      ${field('fontSize','Font size (pt)','number','min="8" max="24" step="1" required')}
      ${field('margin','Margins (mm)','number','min="5" max="40" step="1" required')}
    </div><p>Text PDFs are rendered as pages of images.</p></details>
    <details class="converter-option-group"><summary>Output names</summary><div class="converter-option-grid">
      ${field('prefix','Filename prefix','text','maxlength="60" placeholder="Optional"')}
      ${field('suffix','Filename suffix','text','maxlength="60" placeholder="Optional"')}
    </div></details></fieldset></details>`;
  const writeOptions=values=>{
    host.querySelectorAll('[data-converter-opt]').forEach(node=>{const value=values[node.dataset.converterOpt]??defaults[node.dataset.converterOpt];if(node.type==='checkbox')node.checked=!!value;else node.value=String(value);});
    updateColorPreview();
  };
  const updateColorPreview=()=>{
    const color=el('[data-converter-opt="background"]')?.value;
    host?.querySelectorAll('[data-converter-color]').forEach(button=>button.classList.toggle('selected',button.dataset.converterColor.toLowerCase()===String(color).toLowerCase()));
  };
  const readRaw=()=>{
    const values={...defaults};
    host.querySelectorAll('[data-converter-opt]').forEach(node=>{values[node.dataset.converterOpt]=node.type==='checkbox'?node.checked:node.value;});
    return values;
  };
  const readOptions=()=>{
    const values=readRaw();
    for(const key of ['quality','maxSide','width','height','rotation','sampleRate','gain','sheetNumber'])values[key]=Number(values[key]);
    values.quality/=100;values.sheetIndex=values.sheetNumber-1;
    values.background=values.transparent?'transparent':values.background;
    values.inputSeparator=values.inputSeparator==='auto'?undefined:values.inputSeparator==='tab'?'\t':values.inputSeparator;
    values.outputSeparator=values.outputSeparator==='tab'?'\t':values.outputSeparator;
    return values;
  };
  const storePresets=()=>{try{localStorage.setItem(presetKey,JSON.stringify(customPresets));return true;}catch{return false;}};
  const applyPreset=id=>{
    const preset=builtins[id]||customPresets[Number(id.replace('custom-',''))];
    if(preset)writeOptions({...defaults,...preset.values});
    const remove=el('#converterDeletePreset');if(remove)remove.disabled=!id.startsWith('custom-');
  };
  const run=async ()=>{
    if(busy)return;const jobs=queue.flatMap(item=>[...item.selected].map(target=>({item,target})));
    if(!jobs.length){status('Select at least one output format.',true);return;}
    const invalid=[...host.querySelectorAll('[data-converter-opt]')].find(node=>!node.checkValidity());
    if(invalid){for(let p=invalid.parentElement;p&&p!==host;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;invalid.reportValidity();status('Check the highlighted conversion option.',true);return;}
    busy=true;controller=new AbortController();results.length=0;renderQueue();renderResults();el('#converterCancel').disabled=false;el('#converterRun').disabled=true;
    el('#converterOptions').disabled=true;
    const options=readOptions();
    try{
      for(let i=0;i<jobs.length;i++){
        if(controller.signal.aborted)break;
        const {item,target}=jobs[i];status('Converting '+(i+1)+' of '+jobs.length+' · '+item.file.name);
        await new Promise(resolve=>setTimeout(resolve,0));
        const name=core.namedOutput(item.file.name,target,options);
        try{const blob=await convert(item.file,target,options,controller.signal);if(!controller.signal.aborted)results.push({name,blob});}
        catch(error){if(!controller.signal.aborted)results.push({name,error:error.message||'Conversion failed.'});}
        renderResults();
      }
      status(controller.signal.aborted?'Conversion cancelled.':'Finished. '+results.filter(r=>r.blob).length+' output(s) ready; '+results.filter(r=>r.error).length+' failed.');
    }finally{busy=false;controller=null;renderQueue();renderResults();if(el('#converterRun'))el('#converterRun').disabled=false;if(el('#converterCancel'))el('#converterCancel').disabled=true;if(el('#converterOptions'))el('#converterOptions').disabled=false;}
  };
  const mount=target=>{
    if(!target)return;host=target;
    host.innerHTML=`<div class="converter-page"><header><span class="eyebrow">LOCAL TOOLS</span><h1>File Converter</h1><p>Convert supported files on this device. Select multiple output formats for each file.</p></header>
      <section class="card converter-panel"><div class="converter-drop" id="converterDrop"><strong>Drop files here</strong><span>Up to 20 files · 30 MB each</span><button class="button button-primary" id="converterChoose">Choose files</button><input id="converterFiles" type="file" multiple hidden></div><div id="converterQueue"></div>
      ${optionsMarkup()}
      <div class="converter-actions"><button class="button button-primary" id="converterRun">Convert selected</button><button class="button" id="converterCancel" disabled>Cancel</button><button class="button" id="converterClear">Clear queue</button></div><p id="converterStatus" role="status" aria-live="polite"></p></section>
      <section class="card converter-panel"><div class="converter-file-head"><h2>Results</h2><button class="button button-small" id="converterZip" disabled>Download ZIP</button></div><div id="converterResults"></div></section>
      <section class="card converter-panel"><h2>Format notes</h2><p>Minecraft pack and world conversions validate the container structure. NBT JSON preserves tag types and byte order. Subtitle conversion preserves cue text and timing; VTT styling and notes may be lost. Mesh conversion preserves geometry only, using ASCII PLY and binary STL. OBJ materials, textures and normals are omitted.</p><p>Document conversion extracts text and creates basic documents. PDF output is rendered as images. Spreadsheet conversion may omit formatting, macros and unsupported features. CSV, TSV and JSON use the selected sheet. Media encoding depends on browser support and may run in real time. PDF input and arbitrary file conversion are unavailable.</p>
      <h2>Optional online services</h2><p>These links open external sites. NEXUS never sends your files to them. Uploading a file there shares it with that provider under its own terms.</p><div class="converter-actions"><a class="button button-small" href="https://cloudconvert.com/" target="_blank" rel="noopener noreferrer">CloudConvert ↗</a><a class="button button-small" href="https://convertio.co/" target="_blank" rel="noopener noreferrer">Convertio ↗</a></div></section></div>`;
    host.onclick=async event=>{
      const b=event.target.closest('button');if(!b)return;
      if(b.dataset.converterColor&&!busy){
        el('[data-converter-opt="background"]').value=b.dataset.converterColor;
        el('[data-converter-opt="transparent"]').checked=false;
        el('#converterPreset').value='custom';applyPreset('custom');updateColorPreview();
      }
      else if(b.id==='converterChoose')el('#converterFiles').click();
      else if(b.id==='converterResetOptions'&&!busy){writeOptions(defaults);el('#converterPreset').value='balanced';applyPreset('balanced');status('Conversion options reset.');}
      else if(b.id==='converterSavePreset'&&!busy){
        const name=el('#converterPresetName').value.trim();
        if(!name){status('Enter a preset name first.',true);return;}
        const previous=customPresets.slice(),index=customPresets.findIndex(p=>p.name===name);
        if(index<0&&customPresets.length>=12){status('Delete a preset before saving another.',true);return;}
        const preset={name,values:readRaw()};if(index<0)customPresets.push(preset);else customPresets[index]=preset;
        if(!storePresets()){customPresets=previous;status('Browser storage is unavailable. Preset was not saved.',true);return;}
        const select=el('#converterPreset');select.innerHTML='<option value="custom">Custom settings</option>'+presetOptions();
        select.value='custom-'+(index<0?customPresets.length-1:index);applyPreset(select.value);status('Preset saved on this device.');
      }
      else if(b.id==='converterDeletePreset'&&!busy){
        const select=el('#converterPreset'),index=Number(select.value.replace('custom-',''));
        if(!select.value.startsWith('custom-')||!customPresets[index])return;
        const previous=customPresets.slice();customPresets.splice(index,1);
        if(!storePresets()){customPresets=previous;status('Browser storage is unavailable. Preset was not deleted.',true);return;}
        select.innerHTML='<option value="custom">Custom settings</option>'+presetOptions();select.value='custom';applyPreset('custom');status('Preset deleted.');
      }
      else if(b.id==='converterRun')void run();
      else if(b.id==='converterCancel')controller?.abort();
      else if(b.id==='converterClear'&&!busy){queue.length=0;results.length=0;renderQueue();renderResults();status('Queue cleared.');}
      else if(b.dataset.converterAll&&!busy){const item=queue.find(x=>x.id===Number(b.dataset.converterAll));if(item){item.selected=item.selected.size===item.targets.length?new Set():new Set(item.targets);renderQueue();}}
      else if(b.dataset.converterRemove&&!busy){const i=queue.findIndex(x=>x.id===Number(b.dataset.converterRemove));if(i>=0)queue.splice(i,1);renderQueue();}
      else if(b.dataset.converterDownload!==undefined){const r=results[Number(b.dataset.converterDownload)];if(r?.blob)download(r.blob,r.name);}
      else if(b.id==='converterZip'){try{const used=new Set(),entries=results.filter(r=>r.blob).map(r=>{let name=r.name,n=2;while(used.has(name))name=n+++'-'+r.name;used.add(name);return {name,blob:r.blob};});download(await core.zipStore(entries),'nexus-converted.zip');}catch(error){status(error.message,true);}}
    };
    host.onchange=event=>{const t=event.target;if(t.id==='converterPreset'){applyPreset(t.value);if(t.value.startsWith('custom-'))el('#converterPresetName').value=customPresets[Number(t.value.slice(7))]?.name||'';}
      else if(t.dataset.converterOpt){el('#converterPreset').value='custom';applyPreset('custom');}
      else if(t.id==='converterFiles'){addFiles([...t.files]);t.value='';}else if(t.dataset.converterTarget&&!busy){const item=queue.find(x=>x.id===Number(t.dataset.converterTarget));if(item)t.checked?item.selected.add(t.value):item.selected.delete(t.value);}};
    host.oninput=event=>{if(event.target.dataset.converterOpt){el('#converterPreset').value='custom';applyPreset('custom');if(event.target.dataset.converterOpt==='background')updateColorPreview();}};
    host.ondragover=event=>{if(event.dataTransfer?.types.includes('Files')){event.preventDefault();el('#converterDrop')?.classList.add('dragging');}};
    host.ondragleave=event=>{if(!host.contains(event.relatedTarget))el('#converterDrop')?.classList.remove('dragging');};
    host.ondrop=event=>{if(event.dataTransfer?.files.length){event.preventDefault();el('#converterDrop')?.classList.remove('dragging');addFiles([...event.dataTransfer.files]);}};
    writeOptions(defaults);applyPreset('balanced');el('#converterPreset').value='balanced';renderQueue();renderResults();
  };
  const unmount=()=>{if(controller)controller.abort();if(host){host.onclick=host.onchange=host.oninput=host.ondragover=host.ondragleave=host.ondrop=null;host=null;}};
  window.NEXUSFileConverter={mount,unmount,convert};
})();
