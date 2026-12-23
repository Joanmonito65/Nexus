/* Local file conversion primitives. No network or workspace storage. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NEXUSConverterCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const formats={
    txt:['Text','text/plain'],md:['Markdown','text/markdown'],html:['HTML','text/html'],xml:['XML','application/xml'],json:['JSON','application/json'],docx:['Word document','application/vnd.openxmlformats-officedocument.wordprocessingml.document'],odt:['OpenDocument text','application/vnd.oasis.opendocument.text'],
    csv:['CSV','text/csv'],tsv:['TSV','text/tab-separated-values'],xlsx:['Excel workbook','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],xls:['Excel 97–2003','application/vnd.ms-excel'],xlsb:['Excel binary','application/vnd.ms-excel.sheet.binary.macroEnabled.12'],ods:['OpenDocument spreadsheet','application/vnd.oasis.opendocument.spreadsheet'],fods:['Flat OpenDocument spreadsheet','application/vnd.oasis.opendocument.spreadsheet-flat-xml'],dif:['DIF','application/octet-stream'],sylk:['SYLK','application/octet-stream'],dbf:['dBASE','application/octet-stream'],wk1:['Lotus WK1','application/octet-stream'],wk3:['Lotus WK3','application/octet-stream'],
    png:['PNG','image/png'],jpg:['JPEG','image/jpeg'],webp:['WebP','image/webp'],bmp:['Bitmap','image/bmp'],gif:['GIF (still image)','image/gif'],tiff:['TIFF (RGB)','image/tiff'],svg:['SVG (embedded image)','image/svg+xml'],avif:['AVIF','image/avif'],pdf:['PDF','application/pdf'],
    wav:['WAV (16-bit)','audio/wav'],wav24:['WAV (24-bit)','audio/wav'],aiff:['AIFF (16-bit)','audio/aiff'],au:['AU (16-bit)','audio/basic'], 'audio-webm':['WebM audio','audio/webm'], 'audio-ogg':['Ogg audio','audio/ogg'], 'audio-mp4':['MP4 audio','audio/mp4'],webm:['WebM video','video/webm'],mp4:['MP4 video','video/mp4'],
    zip:['ZIP archive','application/zip'],mcpack:['Minecraft Bedrock pack','application/octet-stream'],mcaddon:['Minecraft Bedrock add-on','application/octet-stream'],mcworld:['Minecraft Bedrock world','application/octet-stream'],
    'nbt-json':['Typed NBT JSON','application/json'],nbt:['Java NBT (gzip)','application/octet-stream'],'nbt-raw':['Java NBT (raw)','application/octet-stream'],mcstructure:['Bedrock structure','application/octet-stream'],
    srt:['SubRip subtitles','application/x-subrip'],vtt:['WebVTT subtitles','text/vtt'],'subtitle-json':['Subtitle cue JSON','application/json'],
    mcfunction:['Minecraft function text','text/plain'],mcmeta:['Minecraft metadata','application/json'],lang:['Minecraft language file','text/plain'],'lang-json':['Language entries JSON','application/json'],
    obj:['Wavefront OBJ (geometry)','text/plain'],ply:['ASCII PLY (geometry)','application/octet-stream'],stl:['Binary STL (geometry)','model/stl']
  };
  const sourceFormats={
    js:'JavaScript',ts:'TypeScript',jsx:'JSX',tsx:'TSX',py:'Python',java:'Java',c:'C',cpp:'C++',cs:'C#',
    go:'Go',rs:'Rust',rb:'Ruby',php:'PHP',swift:'Swift',kt:'Kotlin',sql:'SQL',sh:'Shell',ps1:'PowerShell',
    lua:'Lua',dart:'Dart',r:'R',scala:'Scala',pl:'Perl',ex:'Elixir',clj:'Clojure',hs:'Haskell',jl:'Julia',
    groovy:'Groovy',vue:'Vue',toml:'TOML',ini:'INI',scss:'SCSS',less:'Less'
  };
  for(const [ext,label] of Object.entries(sourceFormats))formats[ext]=[label+' source','text/plain'];
  formats['source-json']=['NEXUS source JSON','application/json'];
  const aliases={mjs:'js',cjs:'js',pyw:'py',h:'c',hpp:'cpp',cc:'cpp',cxx:'cpp',kts:'kt',bash:'sh',zsh:'sh',psm1:'ps1',exs:'ex',pm:'pl',cljc:'clj',sass:'scss',jpeg:'jpg',jpe:'jpg',markdown:'md',htm:'html',slk:'sylk',tif:'tiff',aif:'aiff'};
  const sheets=['csv','tsv','xlsx','xls','xlsb','ods','fods','dif','sylk','dbf','wk1','wk3'];
  const texts=['txt','md','html','xml','json','log','yaml','yml','css','mcfunction','mcmeta'];
  const images=['png','jpg','webp','bmp','gif','avif','ico','tiff'];
  const audio=['wav','mp3','ogg','oga','m4a','aac','flac','opus','aiff','au'];
  const video=['mp4','webm','mov','m4v','mkv','ogv'];
  const extension=name=>{const match=String(name).toLowerCase().match(/\.([a-z0-9]+)$/);return match?(aliases[match[1]]||match[1]):'';};
  const kind=name=>{const ext=extension(name);return ['obj','ply','stl'].includes(ext)?'mesh':['zip','mcpack','mcaddon','mcworld'].includes(ext)?'gamepack':['nbt','mcstructure'].includes(ext)?'nbt':['srt','vtt'].includes(ext)?'subtitle':ext==='lang'?'language':Object.hasOwn(sourceFormats,ext)?'source':sheets.includes(ext)?'sheet':['docx','odt'].includes(ext)?'document':texts.includes(ext)?'text':images.includes(ext)?'image':video.includes(ext)?'video':audio.includes(ext)?'audio':'unknown';};
  const targets=(name,media=[] )=>{
    const k=kind(name);
    if(k==='source')return ['txt','md','source-json'];
    if(k==='mesh')return ['obj','ply','stl'].filter(x=>x!==extension(name));
    if(k==='gamepack'){const ext=extension(name);return (ext==='zip'?['mcpack','mcaddon','mcworld']:ext==='mcpack'?['zip','mcaddon']:ext==='mcaddon'?['zip','mcpack']:['zip']);}
    if(k==='nbt')return ['nbt-json'];
    if(k==='subtitle')return [extension(name)==='srt'?'vtt':'srt','subtitle-json'];
    if(k==='language')return ['lang-json','txt'];
    if(k==='sheet')return [...sheets,'json'].filter(x=>x!==extension(name));
    if(k==='text'||k==='document')return ['txt','md','html','xml','json','docx','odt','pdf',...(extension(name)==='json'?['csv','tsv','xlsx','ods','nbt','nbt-raw','mcstructure','srt','vtt','lang','mcmeta']:[]),...(extension(name)==='txt'?['mcfunction',...Object.keys(sourceFormats)]:[]),...(extension(name)==='json'?Object.keys(sourceFormats):[])].filter(x=>x!==extension(name));
    if(k==='image')return ['png','jpg','webp','bmp','gif','tiff','svg','pdf',...(media.includes('avif')?['avif']:[])].filter(x=>x!==extension(name));
    if(k==='audio')return ['wav','wav24','aiff','au',...media.filter(x=>x.startsWith('audio-'))].filter(x=>x!==extension(name));
    if(k==='video')return ['wav','wav24','aiff','au',...media.filter(x=>x.startsWith('audio-')||x==='webm'||x==='mp4')].filter(x=>x!==extension(name));
    return [];
  };
  const outputExtension=id=>id.startsWith('audio-')?id.slice(6):['nbt-json','subtitle-json','lang-json','source-json'].includes(id)?'json':id==='nbt-raw'?'nbt':id==='sylk'?'slk':id==='wav24'?'wav':id;
  const outputName=(name,id)=>String(name).replace(/\.[^.]*$/,'')+({wav24:'-24bit','nbt-raw':'-raw','nbt-json':'-nbt','subtitle-json':'-cues','lang-json':'-language','source-json':'-source'}[id]||'')+'.'+outputExtension(id);
  const escapeXML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const xmlText=s=>{const text=String(s);if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(text))throw new Error('Text contains characters that XML formats cannot represent.');return escapeXML(text);};
  const unescapeXML=s=>String(s).replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(all,v)=>{
    const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};if(v[0]!=='#')return named[v.toLowerCase()]??all;
    const n=v[1].toLowerCase()==='x'?parseInt(v.slice(2),16):parseInt(v.slice(1),10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):all;
  });
  const markupText=s=>unescapeXML(String(s).replace(/<!--[\s\S]*?-->/g,'').replace(/<(head|script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').replace(/<\/(?:p|div|li|h[1-6]|tr|section)\s*>|<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'')).replace(/\n{3,}/g,'\n\n').trim();
  const decodeText=data=>{
    const bytes=new Uint8Array(data);let encoding='utf-8';
    if(bytes[0]===0xff&&bytes[1]===0xfe)encoding='utf-16le';
    else if(bytes[0]===0xfe&&bytes[1]===0xff)encoding='utf-16be';
    try{return new TextDecoder(encoding,{fatal:true}).decode(bytes);}catch{throw new Error('Text must be valid UTF-8 or BOM-marked UTF-16.');}
  };
  const textConvert=(source,from,to)=>{
    let text=String(source).replace(/^\uFEFF/,'');
    if(from==='html'||from==='htm'||from==='xml')text=markupText(text);
    if(from==='json'){const value=JSON.parse(text);text=value&&typeof value==='object'&&typeof value.text==='string'?value.text:JSON.stringify(value,null,2);}
    if(to==='txt'||to==='md')return text;
    if(to==='html')return '<!doctype html>\n<html><head><meta charset="utf-8"><title>Converted text</title></head><body><pre>'+escapeXML(text)+'</pre></body></html>';
    if(to==='xml')return '<?xml version="1.0" encoding="UTF-8"?>\n<text>'+xmlText(text)+'</text>';
    if(to==='json')return JSON.stringify({text},null,2);
    throw new Error('Unsupported text output.');
  };
  const sheetTypes={csv:'csv',tsv:'txt',xlsx:'xlsx',xls:'biff8',xlsb:'xlsb',ods:'ods',fods:'fods',dif:'dif',sylk:'sylk',dbf:'dbf',wk1:'wk1',wk3:'wk3'};
  const imageLayout=(width,height,options={})=>{
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>40000000)throw new Error('Image exceeds the 40 megapixel limit.');
    const dimension=v=>{if(v==null||v==='')return 0;const n=Number(v);if(!Number.isInteger(n)||n<0||n>8192)throw new Error('Image dimensions must be whole pixels from 0 to 8192.');return n;};
    const w=dimension(options.width),h=dimension(options.height);
    let outW=width,outH=height,drawW=width,drawH=height;
    if(w||h){
      outW=w||Math.max(1,Math.round(width*h/height));outH=h||Math.max(1,Math.round(height*w/width));
      const fit=options.fit||'contain';
      if(!['contain','cover','stretch'].includes(fit))throw new Error('Choose a valid resize mode.');
      if(fit==='stretch'){drawW=outW;drawH=outH;}
      else{const scale=(fit==='cover'?Math.max:Math.min)(outW/width,outH/height);drawW=width*scale;drawH=height*scale;}
    }else if(!options.originalSize){
      const max=dimension(options.maxSide||4096)||4096,scale=Math.min(1,max/Math.max(width,height));
      outW=drawW=Math.max(1,Math.round(width*scale));outH=drawH=Math.max(1,Math.round(height*scale));
    }
    if(outW>8192||outH>8192||outW*outH>40000000)throw new Error('Output exceeds the 8192-pixel side or 40 megapixel limit.');
    return {width:outW,height:outH,drawWidth:drawW,drawHeight:drawH,x:(outW-drawW)/2,y:(outH-drawH)/2};
  };
  const processAudio=(channels,rate,options={})=>{
    if(!channels.length||!Number.isInteger(rate)||rate<1||channels.some(c=>c.length!==channels[0].length))throw new Error('Invalid audio data.');
    const targetRate=options.sampleRate?Number(options.sampleRate):rate;
    if(!Number.isInteger(targetRate)||targetRate<8000||targetRate>192000)throw new Error('Sample rate must be between 8,000 and 192,000 Hz.');
    const duration=channels[0].length/rate,start=options.start===''||options.start==null?0:Number(options.start),end=options.end===''||options.end==null?duration:Number(options.end);
    const gain=options.gain==null?0:Number(options.gain);
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>duration+1/rate)throw new Error('Trim times must be within the audio duration, with end after start.');
    if(!Number.isFinite(gain)||gain< -24||gain>12)throw new Error('Gain must be between −24 and +12 dB.');
    const first=Math.round(start*rate),last=Math.min(channels[0].length,Math.round(end*rate)),length=Math.max(1,Math.round((last-first)*targetRate/rate));
    if(last<=first)throw new Error('Trim selection must contain at least one audio frame.');
    const mono=options.channels==='mono',count=mono?1:channels.length;
    if(length*count*4>256*1024*1024)throw new Error('Processed audio exceeds 256 MB.');
    if(!mono&&gain===0&&targetRate===rate&&first===0&&last===channels[0].length)return {channels,sampleRate:rate};
    const output=Array.from({length:count},()=>new Float32Array(length)),factor=Math.pow(10,gain/20);
    for(let i=0;i<length;i++){
      const pos=first+i*rate/targetRate,a=Math.min(last-1,Math.floor(pos)),b=Math.min(last-1,a+1),fraction=pos-Math.floor(pos);
      for(let c=0;c<count;c++){
        let sample=0;
        if(mono){for(const source of channels)sample+=source[a]+(source[b]-source[a])*fraction;sample/=channels.length;}
        else{const source=channels[c];sample=source[a]+(source[b]-source[a])*fraction;}
        output[c][i]=Math.max(-1,Math.min(1,sample*factor));
      }
    }
    return {channels:output,sampleRate:targetRate};
  };
  const encodeText=(text,options={})=>{
    let value=String(text);
    if(options.lineEnding==='lf'||options.lineEnding==='crlf')value=value.replace(/\r\n|\r|\n/g,options.lineEnding==='lf'?'\n':'\r\n');
    const bytes=new TextEncoder().encode(value);
    if(!options.utf8Bom)return bytes;
    const result=new Uint8Array(bytes.length+3);result.set([0xef,0xbb,0xbf]);result.set(bytes,3);return result;
  };
  const namedOutput=(name,format,options={})=>{
    const clean=s=>String(s||'').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').slice(0,60);
    const original=outputName(name,format),dot=original.lastIndexOf('.');
    return (clean(options.prefix)+original.slice(0,dot)+clean(options.suffix)+original.slice(dot)).replace(/[. ]+$/,'');
  };
  const checkArchiveSize=data=>{
    const b=new Uint8Array(data);if(b.length<4||b[0]!==0x50||b[1]!==0x4b)return;
    const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let end=-1;
    for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break;}
    if(end<0)throw new Error('Incomplete archive.');
    const count=v.getUint16(end+10,true);let p=v.getUint32(end+16,true),total=0;
    if(count>10000)throw new Error('Archive contains too many entries.');
    for(let i=0;i<count;i++){
      if(p+46>b.length||v.getUint32(p,true)!==0x02014b50)throw new Error('Invalid archive directory.');
      total+=v.getUint32(p+24,true);if(total>128*1024*1024)throw new Error('Expanded archive exceeds 128 MB.');
      p+=46+v.getUint16(p+28,true)+v.getUint16(p+30,true)+v.getUint16(p+32,true);
    }
  };
  const sheetConvert=(data,from,to,XLSX,firstRowHeaders=true,options={})=>{
    if(!XLSX)throw new Error('Spreadsheet engine is unavailable. Reload NEXUS.');
    checkArchiveSize(data);
    let book;
    if(from==='json'){
      const rows=JSON.parse(decodeText(data));
      if(!Array.isArray(rows)||!rows.length||!rows.every(x=>Array.isArray(x)||x&&typeof x==='object'&&!Array.isArray(x)))throw new Error('JSON must be a nonempty array of rows or objects.');
      const sheet=Array.isArray(rows[0])?XLSX.utils.aoa_to_sheet(rows):XLSX.utils.json_to_sheet(rows);
      book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'Sheet1');
    }else{
      const input=from==='tsv'?new TextDecoder().decode(data):data;
      const separator=from==='tsv'?'\t':from==='csv'&&[',',';','\t','|'].includes(options.inputSeparator)?options.inputSeparator:undefined;
      book=XLSX.read(input,{type:from==='tsv'?'string':'array',raw:from==='csv'||from==='tsv',FS:separator,cellDates:true});
    }
    if(!book.SheetNames.length)throw new Error('No worksheets were found.');
    const index=options.sheetIndex==null?0:Number(options.sheetIndex);
    if(!Number.isInteger(index)||index<0||index>=book.SheetNames.length)throw new Error('The selected sheet number does not exist.');
    const sheetName=book.SheetNames[index],sheet=book.Sheets[sheetName];
    if(to==='json')return JSON.stringify(XLSX.utils.sheet_to_json(sheet,{header:firstRowHeaders?undefined:1,defval:'',raw:true}),null,options.compactJson?0:2);
    if(to==='csv'||to==='tsv')return XLSX.utils.sheet_to_csv(sheet,{FS:to==='tsv'?'\t':[',',';','\t','|'].includes(options.outputSeparator)?options.outputSeparator:',',RS:options.lineEnding==='lf'?'\n':'\r\n'});
    if(!sheetTypes[to])throw new Error('Unsupported spreadsheet output.');
    if(options.singleSheet){const single=XLSX.utils.book_new();XLSX.utils.book_append_sheet(single,sheet,sheetName);book=single;}
    return XLSX.write(book,{type:'array',bookType:sheetTypes[to],bookSST:false});
  };
  const wavEncode=(channels,sampleRate)=>{
    if(!channels.length||!Number.isInteger(sampleRate)||sampleRate<1)throw new Error('Invalid audio.');
    const length=channels[0].length,n=channels.length,bytes=length*n*2;if(bytes>256*1024*1024)throw new Error('Decoded audio is too large.');
    const out=new ArrayBuffer(44+bytes),v=new DataView(out),str=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i));};
    str(0,'RIFF');v.setUint32(4,36+bytes,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,n,true);v.setUint32(24,sampleRate,true);v.setUint32(28,sampleRate*n*2,true);v.setUint16(32,n*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,bytes,true);
    let p=44;for(let i=0;i<length;i++)for(let c=0;c<n;c++){const x=Math.max(-1,Math.min(1,channels[c][i]||0));v.setInt16(p,Math.round(x<0?x*32768:x*32767),true);p+=2;}return out;
  };
  const pcmEncode=(channels,rate,format)=>{
    if(!channels.length||channels.length>8||!Number.isInteger(rate)||rate<1||channels.some(c=>c.length!==channels[0].length))throw new Error('Invalid PCM audio.');
    const n=channels.length,frames=channels[0].length,bits=format==='wav24'?24:16,bytes=frames*n*(bits/8),header=format==='au'?24:format==='aiff'?54:44;
    if(bytes>256*1024*1024)throw new Error('Decoded audio is too large.');
    const padding=format==='wav24'&&bytes%2?1:0,out=new ArrayBuffer(header+bytes+padding),v=new DataView(out),str=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i));};
    if(format==='wav24'){
      str(0,'RIFF');v.setUint32(4,36+bytes+padding,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,n,true);v.setUint32(24,rate,true);v.setUint32(28,rate*n*3,true);v.setUint16(32,n*3,true);v.setUint16(34,24,true);str(36,'data');v.setUint32(40,bytes,true);
    }else if(format==='aiff'){
      str(0,'FORM');v.setUint32(4,46+bytes);str(8,'AIFFCOMM');v.setUint32(16,18);v.setUint16(20,n);v.setUint32(22,frames);v.setUint16(26,16);
      const exponent=Math.floor(Math.log2(rate));v.setUint16(28,16383+exponent);v.setUint32(30,Math.floor(rate/Math.pow(2,exponent)*2147483648));v.setUint32(34,0);
      str(38,'SSND');v.setUint32(42,8+bytes);v.setUint32(46,0);v.setUint32(50,0);
    }else if(format==='au'){
      str(0,'.snd');v.setUint32(4,24);v.setUint32(8,bytes);v.setUint32(12,3);v.setUint32(16,rate);v.setUint32(20,n);
    }else throw new Error('Unsupported PCM format.');
    let p=header;
    for(let i=0;i<frames;i++)for(let c=0;c<n;c++){
      const x=Math.max(-1,Math.min(1,channels[c][i]||0)),sample=Math.round(x*(x<0?Math.pow(2,bits-1):Math.pow(2,bits-1)-1));
      if(bits===24){v.setUint8(p++,sample&255);v.setUint8(p++,(sample>>8)&255);v.setUint8(p++,(sample>>16)&255);}
      else{v.setInt16(p,sample,false);p+=2;}
    }
    return out;
  };
  const pcmDecode=(data,format)=>{
    const v=new DataView(data),size=v.byteLength,str=(p,n)=>String.fromCharCode(...new Uint8Array(data,p,n));let channels,rate,frames,start;
    if(format==='au'){
      if(size<24||str(0,4)!=='.snd'||v.getUint32(12)!==3)throw new Error('Only 16-bit PCM AU is supported.');
      start=v.getUint32(4);const len=Math.min(v.getUint32(8),size-start);rate=v.getUint32(16);channels=v.getUint32(20);frames=Math.floor(len/(channels*2));
    }else{
      if(size<12||str(0,4)!=='FORM'||str(8,4)!=='AIFF')throw new Error('Only uncompressed AIFF is supported.');
      for(let p=12;p+8<=size;){
        const id=str(p,4),len=v.getUint32(p+4),q=p+8;if(q+len>size)throw new Error('Incomplete AIFF chunk.');
        if(id==='COMM'&&len>=18){channels=v.getUint16(q);frames=v.getUint32(q+2);if(v.getUint16(q+6)!==16)throw new Error('Only 16-bit PCM AIFF is supported.');const exponent=v.getUint16(q+8)-16383;rate=Math.round(v.getUint32(q+10)/2147483648*Math.pow(2,exponent));}
        if(id==='SSND'&&len>=8)start=q+8+v.getUint32(q);p=q+len+(len%2);
      }
    }
    if(!channels||channels>8||!rate||!Number.isFinite(rate)||!Number.isInteger(frames)||frames<0||frames*channels*4>256*1024*1024||start==null||start+frames*channels*2>size)throw new Error('Invalid or oversized PCM audio.');
    const out=Array.from({length:channels},()=>new Float32Array(frames));let p=start;
    for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){out[c][i]=v.getInt16(p,false)/32768;p+=2;}
    return {channels:out,sampleRate:rate};
  };
  const bmpEncode=(rgba,width,height)=>{
    const stride=(width*3+3)&~3,size=54+stride*height,out=new ArrayBuffer(size),v=new DataView(out);
    v.setUint16(0,0x4d42,true);v.setUint32(2,size,true);v.setUint32(10,54,true);v.setUint32(14,40,true);v.setInt32(18,width,true);v.setInt32(22,height,true);v.setUint16(26,1,true);v.setUint16(28,24,true);v.setUint32(34,stride*height,true);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){const s=(y*width+x)*4,d=54+(height-1-y)*stride+x*3,a=rgba[s+3]/255;for(let c=0;c<3;c++)v.setUint8(d+c,Math.round(rgba[s+2-c]*a+255*(1-a)));}return out;
  };
  const tiffEncode=(rgba,width,height)=>{
    const entries=10,ifd=8,bits=ifd+2+entries*12+4,pixels=bits+6,out=new ArrayBuffer(pixels+width*height*3),v=new DataView(out);
    v.setUint16(0,0x4949,true);v.setUint16(2,42,true);v.setUint32(4,ifd,true);v.setUint16(ifd,entries,true);
    const tags=[[256,4,1,width],[257,4,1,height],[258,3,3,bits],[259,3,1,1],[262,3,1,2],[273,4,1,pixels],[277,3,1,3],[278,4,1,height],[279,4,1,width*height*3],[284,3,1,1]];
    tags.forEach(([tag,type,count,value],i)=>{const p=ifd+2+i*12;v.setUint16(p,tag,true);v.setUint16(p+2,type,true);v.setUint32(p+4,count,true);if(type===3&&count===1)v.setUint16(p+8,value,true);else v.setUint32(p+8,value,true);});
    for(let i=0;i<3;i++)v.setUint16(bits+i*2,8,true);
    for(let i=0,p=pixels;i<width*height;i++){const a=rgba[i*4+3]/255;for(let c=0;c<3;c++)v.setUint8(p++,Math.round(rgba[i*4+c]*a+255*(1-a)));}
    return out;
  };
  const gifEncode=(rgba,width,height)=>{
    if(width>65535||height>65535)throw new Error('GIF dimensions exceed 65535 pixels.');
    if(width*height>16000000)throw new Error('GIF export is limited to 16 megapixels.');
    const out=[71,73,70,56,57,97,width&255,width>>8,height&255,height>>8,0xf7,0,0];
    for(let i=0;i<256;i++)out.push(Math.round((i>>5)*255/7),Math.round(((i>>2)&7)*255/7),Math.round((i&3)*255/3));
    out.push(0x2c,0,0,0,0,width&255,width>>8,height&255,height>>8,0,8);
    let bits=0,acc=0,block=[];
    const byte=b=>{block.push(b);if(block.length===255){out.push(255,...block);block=[];}};
    const code=n=>{acc|=n<<bits;bits+=9;while(bits>=8){byte(acc&255);acc>>>=8;bits-=8;}};
    code(256);
    for(let i=0;i<width*height;i++){
      if(i&&i%200===0)code(256);
      const a=rgba[i*4+3]/255,r=Math.round(rgba[i*4]*a+255*(1-a)),g=Math.round(rgba[i*4+1]*a+255*(1-a)),b=Math.round(rgba[i*4+2]*a+255*(1-a));
      code((r&0xe0)|((g&0xe0)>>3)|(b>>6));
    }
    code(257);if(bits)byte(acc&255);if(block.length)out.push(block.length,...block);out.push(0,0x3b);return new Uint8Array(out).buffer;
  };
  const tiffDecode=data=>{
    const v=new DataView(data),size=v.byteLength;if(size<8)throw new Error('Invalid TIFF.');
    const order=v.getUint16(0),little=order===0x4949;if(!little&&order!==0x4d4d||v.getUint16(2,little)!==42)throw new Error('Invalid TIFF header.');
    const ifd=v.getUint32(4,little);if(ifd+2>size)throw new Error('Invalid TIFF directory.');
    const count=v.getUint16(ifd,little),tags={};
    for(let i=0;i<count;i++){
      const p=ifd+2+i*12;if(p+12>size)throw new Error('Incomplete TIFF directory.');
      const tag=v.getUint16(p,little),type=v.getUint16(p+2,little),n=v.getUint32(p+4,little),step=type===3?2:type===4?4:0;
      if(!step||n>100000)continue;const start=n*step<=4?p+8:v.getUint32(p+8,little);
      if(start+n*step>size)throw new Error('Invalid TIFF field.');
      tags[tag]=Array.from({length:n},(_,j)=>step===2?v.getUint16(start+j*step,little):v.getUint32(start+j*step,little));
    }
    const width=tags[256]?.[0],height=tags[257]?.[0],samples=tags[277]?.[0]||1,bits=tags[258]||[1],photo=tags[262]?.[0];
    if(!width||!height||width*height>40000000||(tags[259]?.[0]||1)!==1||(tags[284]?.[0]||1)!==1||bits.some(x=>x!==8)||!((samples===3&&photo===2)||(samples===1&&(photo===0||photo===1))))throw new Error('Only uncompressed 8-bit RGB or grayscale TIFF is supported.');
    const offsets=tags[273]||[],lengths=tags[279]||[],rgba=new Uint8ClampedArray(width*height*4);let pixel=0;
    for(let i=0;i<offsets.length&&pixel<width*height;i++){
      const start=offsets[i],len=lengths[i]||0;if(start+len>size)throw new Error('Invalid TIFF strip.');
      for(let p=start;p+samples<=start+len&&pixel<width*height;p+=samples,pixel++){
        const d=pixel*4,gray=samples===1?(photo===0?255-v.getUint8(p):v.getUint8(p)):0;
        for(let c=0;c<3;c++)rgba[d+c]=samples===3?v.getUint8(p+c):gray;rgba[d+3]=255;
      }
    }
    if(pixel!==width*height)throw new Error('TIFF pixel data is incomplete.');
    return {width,height,rgba};
  };
  const jpegPdf=pages=>{
    if(!pages.length)throw new Error('No pages to export.');
    const enc=new TextEncoder(),chunks=[],offsets=[0];let length=0;
    const put=x=>{const b=typeof x==='string'?enc.encode(x):new Uint8Array(x);chunks.push(b);length+=b.length;};
    const obj=(id,write)=>{offsets[id]=length;put(id+' 0 obj\n');write();put('\nendobj\n');};
    put('%PDF-1.4\n');obj(1,()=>put('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2,()=>put('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>'));
    pages.forEach(({bytes,width,height,pageWidth,pageHeight},i)=>{
      const id=3+i*3,custom=Number.isFinite(pageWidth)&&Number.isFinite(pageHeight)&&pageWidth>0&&pageHeight>0&&pageWidth<=14400&&pageHeight<=14400;
      const w=custom?pageWidth:Math.min(842,width*.75,14400*width/height),h=custom?pageHeight:w*height/width;
      obj(id,()=>put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im0 '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>'));
      obj(id+1,()=>{put('<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.byteLength+' >>\nstream\n');put(bytes);put('\nendstream');});
      const content='q '+w+' 0 0 '+h+' 0 0 cm /Im0 Do Q';obj(id+2,()=>put('<< /Length '+enc.encode(content).length+' >>\nstream\n'+content+'\nendstream'));
    });
    const xref=length;put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(let i=1;i<offsets.length;i++)put(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
    put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');return new Blob(chunks,{type:'application/pdf'});
  };
  const zipStore=async entries=>{
    const enc=new TextEncoder(),parts=[],central=[];let offset=0,centralSize=0,total=0;
    const crc32=bytes=>{let crc=0xffffffff;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;};
    if(entries.length>65535)throw new Error('Too many ZIP entries.');
    for(const entry of entries){
      const path=String(entry.name).replace(/\\/g,'/');if(path.startsWith('/')||path.split('/').some(p=>!p||p==='.'||p==='..'))throw new Error('Invalid ZIP entry name.');
      const name=enc.encode(path),data=new Uint8Array(await entry.blob.arrayBuffer());
      total+=data.length;if(total>256*1024*1024||name.length>65535)throw new Error('ZIP exceeds the local size limit.');
      const crc=crc32(data),local=new Uint8Array(30+name.length),l=new DataView(local.buffer);
      l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);local.set(name,30);
      const c=new Uint8Array(46+name.length),v=new DataView(c.buffer);
      v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,name.length,true);v.setUint32(42,offset,true);c.set(name,46);
      parts.push(local,data);central.push(c);offset+=local.length+data.length;centralSize+=c.length;
    }
    const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
    return new Blob([...parts,...central,end],{type:'application/zip'});
  };
  const documentWrite=async (text,format)=>{
    const xml=s=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s;
    const blob=s=>new Blob([s],{type:'application/xml'});
    const lines=String(text).split(/\r\n|\r|\n/);
    if(format==='docx'){
      const document=xml('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+lines.map(line=>'<w:p><w:r><w:t xml:space="preserve">'+xmlText(line)+'</w:t></w:r></w:p>').join('')+'<w:sectPr/></w:body></w:document>');
      return zipStore([{name:'[Content_Types].xml',blob:blob(xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'))},{name:'_rels/.rels',blob:blob(xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'))},{name:'word/document.xml',blob:blob(document)}]);
    }
    if(format==='odt'){
      const content=xml('<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2"><office:body><office:text>'+lines.map(line=>'<text:p>'+xmlText(line)+'</text:p>').join('')+'</office:text></office:body></office:document-content>');
      const manifest=xml('<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>');
      return zipStore([{name:'mimetype',blob:new Blob(['application/vnd.oasis.opendocument.text'])},{name:'content.xml',blob:blob(content)},{name:'META-INF/manifest.xml',blob:blob(manifest)}]);
    }
    throw new Error('Unsupported document format.');
  };
  const documentRead=(data,format,XLSX,Parser)=>{
    if(!XLSX?.CFB||!Parser)throw new Error('Document reader is unavailable.');
    checkArchiveSize(data);
    const archive=XLSX.CFB.read(new Uint8Array(data),{type:'array'}),entry=XLSX.CFB.find(archive,format==='docx'?'/word/document.xml':'/content.xml');
    if(!entry?.content)throw new Error('The expected document content was not found.');
    const source=new TextDecoder().decode(entry.content);
    if(source.length>20000000||/<!DOCTYPE/i.test(source))throw new Error('Document XML is too large or contains a document type declaration.');
    const doc=new Parser().parseFromString(source,'application/xml');
    if(doc.getElementsByTagName('parsererror').length)throw new Error('Document XML could not be read.');
    const ns=format==='docx'?'http://schemas.openxmlformats.org/wordprocessingml/2006/main':'urn:oasis:names:tc:opendocument:xmlns:text:1.0';
    const paragraphs=format==='odt'?Array.from(doc.getElementsByTagNameNS(ns,'*')).filter(n=>n.localName==='p'||n.localName==='h'):Array.from(doc.getElementsByTagNameNS(ns,'p'));
    return paragraphs.map(p=>{
      if(format==='odt')return p.textContent||'';
      const walk=node=>node.nodeType===1&&node.namespaceURI===ns&&node.localName==='t'?node.textContent||'':node.nodeType===1&&node.namespaceURI===ns&&node.localName==='tab'?'\t':node.nodeType===1&&node.namespaceURI===ns&&['br','cr'].includes(node.localName)?'\n':Array.from(node.childNodes||[]).map(walk).join('');
      return walk(p);
    }).join('\n');
  };
  return {formats,sourceFormats,extension,kind,targets,outputName,outputExtension,namedOutput,textConvert,markupText,decodeText,encodeText,sheetConvert,imageLayout,processAudio,wavEncode,pcmEncode,pcmDecode,bmpEncode,tiffEncode,tiffDecode,gifEncode,jpegPdf,zipStore,documentWrite,documentRead};
});
