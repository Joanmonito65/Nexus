/* Local converters for Minecraft containers and typed NBT, plus subtitle files. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NEXUSGameFormats=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const tags=['end','byte','short','int','long','float','double','byteArray','string','list','compound','intArray','longArray'];
  const limit=32*1024*1024, maxItems=1000000;
  const fail=message=>{throw new Error(message);};
  const bytesOf=data=>data instanceof Uint8Array?data:new Uint8Array(data);
  const decodeUtf8=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const encodeModified=text=>{
    const out=[];
    for(let i=0;i<text.length;i++){
      const c=text.charCodeAt(i);
      if(c>0&&c<128)out.push(c);
      else if(c<2048)out.push(0xc0|(c>>6),0x80|(c&63));
      else out.push(0xe0|(c>>12),0x80|((c>>6)&63),0x80|(c&63));
    }
    return Uint8Array.from(out);
  };
  const decodeModified=bytes=>{
    let out='';
    for(let i=0;i<bytes.length;){
      const a=bytes[i++];let c;
      if(a>0&&a<128)c=a;
      else if((a&0xe0)===0xc0&&i<bytes.length){const b=bytes[i++];if((b&0xc0)!==0x80)fail('Invalid NBT string.');c=((a&31)<<6)|(b&63);if(c!==0&&c<128)fail('Invalid NBT string.');}
      else if((a&0xf0)===0xe0&&i+1<bytes.length){const b=bytes[i++],d=bytes[i++];if((b&0xc0)!==0x80||(d&0xc0)!==0x80)fail('Invalid NBT string.');c=((a&15)<<12)|((b&63)<<6)|(d&63);if(c<2048)fail('Invalid NBT string.');}
      else fail('Invalid NBT string.');
      out+=String.fromCharCode(c);
    }
    return out;
  };
  const readNbt=(data,endian='big')=>{
    const bytes=bytesOf(data);if(bytes.length>limit)fail('NBT exceeds 32 MB.');
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),little=endian==='little';let pos=0,items=0;
    const need=n=>{if(!Number.isInteger(n)||n<0||pos+n>bytes.length)fail('Truncated or invalid NBT.');};
    const read=(method,n)=>{need(n);const v=view[method](pos,little);pos+=n;return v;};
    const u8=()=>read('getUint8',1), i32=()=>read('getInt32',4);
    const string=()=>{const n=read('getUint16',2);need(n);const b=bytes.subarray(pos,pos+n);pos+=n;return little?decodeUtf8(b):decodeModified(b);};
    const length=()=>{const n=i32();if(n<0||n>maxItems)fail('Invalid or oversized NBT array.');return n;};
    const arrayLength=()=>{const n=length();items+=n;if(items>maxItems)fail('NBT exceeds item limits.');return n;};
    const floating=n=>Number.isNaN(n)?'NaN':n===Infinity?'Infinity':n===-Infinity?'-Infinity':Object.is(n,-0)?'-0':n;
    const payload=(id,depth)=>{
      if(depth>64||++items>maxItems)fail('NBT exceeds nesting or item limits.');
      switch(id){
        case 1:return read('getInt8',1);
        case 2:return read('getInt16',2);
        case 3:return i32();
        case 4:return read('getBigInt64',8).toString();
        case 5:return floating(read('getFloat32',4));
        case 6:return floating(read('getFloat64',8));
        case 7:{const n=arrayLength();need(n);return Array.from({length:n},()=>read('getInt8',1));}
        case 8:return string();
        case 9:{const element=u8(),n=length();if(element>=tags.length||element===0&&n)fail('Invalid NBT list type.');return {elementType:tags[element],items:Array.from({length:n},()=>payload(element,depth+1))};}
        case 10:{const value=[];while(true){const type=u8();if(!type)break;if(type>=tags.length)fail('Unknown NBT tag.');const name=string();value.push({type:tags[type],name,value:payload(type,depth+1)});}return value;}
        case 11:{const n=arrayLength();return Array.from({length:n},()=>i32());}
        case 12:{const n=arrayLength();return Array.from({length:n},()=>read('getBigInt64',8).toString());}
        default:fail('Unknown NBT tag.');
      }
    };
    if(u8()!==10)fail('NBT root must be a compound.');
    const name=string(),value=payload(10,0);if(pos!==bytes.length)fail('Unexpected trailing NBT data.');
    return {format:'nexus-nbt-v1',endian,root:{type:'compound',name,value}};
  };
  const writeNbt=(doc,endian=doc?.endian)=>{
    if(!doc||doc.format!=='nexus-nbt-v1'||!['big','little'].includes(endian)||doc.root?.type!=='compound')fail('Expected a NEXUS typed NBT JSON document.');
    const little=endian==='little';let buffer=new Uint8Array(4096),total=0,items=0;
    const ensure=n=>{if(total+n>limit)fail('NBT exceeds 32 MB.');if(total+n>buffer.length){let size=buffer.length;while(size<total+n)size=Math.min(limit,size*2);const next=new Uint8Array(size);next.set(buffer);buffer=next;}};
    const put=b=>{ensure(b.length);buffer.set(b,total);total+=b.length;};
    const write=(method,n,value)=>{ensure(n);new DataView(buffer.buffer)[method](total,value,little);total+=n;};
    const integer=(v,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)fail('NBT integer is out of range.');return v;};
    const long=v=>{if(typeof v!=='string'||! /^-?\d+$/.test(v))fail('NBT long values must be decimal strings.');const n=BigInt(v);if(n<-(1n<<63n)||n>=(1n<<63n))fail('NBT long is out of range.');return n;};
    const string=v=>{if(typeof v!=='string')fail('NBT string must be text.');const b=little?new TextEncoder().encode(v):encodeModified(v);if(b.length>65535)fail('NBT string exceeds 65535 bytes.');write('setUint16',2,b.length);put(b);};
    const array=v=>{if(!Array.isArray(v)||v.length>maxItems)fail('Invalid or oversized NBT array.');return v;};
    const float=v=>v==='NaN'?NaN:v==='Infinity'?Infinity:v==='-Infinity'?-Infinity:v==='-0'?-0:typeof v==='number'&&Number.isFinite(v)?v:fail('Invalid NBT floating-point value.');
    const payload=(id,v,depth)=>{
      if(depth>64||++items>maxItems)fail('NBT exceeds nesting or item limits.');
      switch(id){
        case 1:write('setInt8',1,integer(v,-128,127));break;
        case 2:write('setInt16',2,integer(v,-32768,32767));break;
        case 3:write('setInt32',4,integer(v,-2147483648,2147483647));break;
        case 4:write('setBigInt64',8,long(v));break;
        case 5:write('setFloat32',4,float(v));break;
        case 6:write('setFloat64',8,float(v));break;
        case 7:case 11:case 12:{const values=array(v);write('setInt32',4,values.length);for(const x of values)payload(id===7?1:id===11?3:4,x,depth+1);break;}
        case 8:string(v);break;
        case 9:{const type=tags.indexOf(v?.elementType),values=array(v?.items);if(type<0||type===0&&values.length)fail('Invalid NBT list type.');write('setUint8',1,type);write('setInt32',4,values.length);for(const x of values)payload(type,x,depth+1);break;}
        case 10:for(const node of array(v)){const type=tags.indexOf(node?.type);if(type<=0)fail('Invalid NBT tag type.');write('setUint8',1,type);string(node.name);payload(type,node.value,depth+1);}write('setUint8',1,0);break;
        default:fail('Unknown NBT tag.');
      }
    };
    write('setUint8',1,10);string(doc.root.name);payload(10,doc.root.value,0);
    return buffer.slice(0,total);
  };
  const streamTransform=async (bytes,compress)=>{
    const Stream=compress?globalThis.CompressionStream:globalThis.DecompressionStream;
    if(!Stream)fail('Gzip processing is unavailable in this browser.');
    const reader=new Blob([bytes]).stream().pipeThrough(new Stream('gzip')).getReader(),parts=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)fail('Expanded NBT exceeds 32 MB.');parts.push(value);}}
    finally{await reader.cancel().catch(()=>{});}
    const result=new Uint8Array(size);let offset=0;for(const p of parts){result.set(p,offset);offset+=p.length;}return result;
  };
  const nbtRead=async (data,format)=>{
    let bytes=bytesOf(data);
    if(format==='mcstructure'){
      if(bytes.length<8)fail('Invalid Bedrock structure header.');
      const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      if(view.getUint32(0,true)!==1||view.getUint32(4,true)!==bytes.length-8)fail('Invalid Bedrock structure header.');
      const doc=readNbt(bytes.subarray(8),'little');doc.variant='mcstructure';return doc;
    }
    if(bytes[0]===0x1f&&bytes[1]===0x8b)bytes=await streamTransform(bytes,false);
    const doc=readNbt(bytes,'big');doc.variant='java';return doc;
  };
  const nbtWrite=async (doc,format)=>{
    if(format==='mcstructure'){
      const names=Array.isArray(doc?.root?.value)?doc.root.value.map(x=>x.name):[];
      if(doc?.endian!=='little'||!['format_version','size','structure'].every(x=>names.includes(x)))fail('Bedrock output requires little-endian structure tags.');
      const bytes=writeNbt(doc,'little'),out=new Uint8Array(bytes.length+8),view=new DataView(out.buffer);
      view.setUint32(0,1,true);view.setUint32(4,bytes.length,true);out.set(bytes,8);return out;
    }
    if(doc?.endian!=='big')fail('Java NBT output requires big-endian typed data.');
    const bytes=writeNbt(doc,'big');return format==='nbt-raw'?bytes:streamTransform(bytes,true);
  };
  const crc32=bytes=>{let crc=0xffffffff;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;};
  const zipEntries=data=>{
    const b=bytesOf(data);if(b.length<22||b.length>limit)fail('ZIP must be between 22 bytes and 32 MB.');
    const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let end=-1;
    for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===b.length){end=i;break;}
    if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))fail('Expected a single-volume ZIP archive.');
    const count=v.getUint16(end+10,true),central=v.getUint32(end+16,true);let p=central,total=0;
    if(count>10000||central>=end)fail('Invalid or oversized ZIP directory.');
    const entries=[],names=new Set();
    for(let i=0;i<count;i++){
      if(p+46>end||v.getUint32(p,true)!==0x02014b50)fail('Invalid ZIP directory.');
      const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),compressed=v.getUint32(p+20,true),size=v.getUint32(p+24,true);
      const nl=v.getUint16(p+28,true),el=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),local=v.getUint32(p+42,true);
      if(p+46+nl+el+cl>end||flags&1||![0,8].includes(method))fail('Encrypted or unsupported ZIP entry.');
      const name=decodeUtf8(b.subarray(p+46,p+46+nl));
      if(!name||name.includes('\\')||name.startsWith('/')||/^[a-z]:/i.test(name)||name.split('/').some(x=>x==='..'||x==='.')||names.has(name))fail('Invalid or duplicate ZIP path.');
      if(local+30>central||v.getUint32(local,true)!==0x04034b50)fail('Invalid ZIP local entry.');
      const offset=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true);
      if(offset+compressed>central)fail('Truncated ZIP entry.');
      total+=size;if(total>limit)fail('Expanded ZIP exceeds 32 MB.');
      names.add(name);entries.push({name,method,crc,size,bytes:b.subarray(offset,offset+compressed)});
      p+=46+nl+el+cl;
    }
    return entries;
  };
  const zipEntryData=async entry=>{
    let data=entry.bytes;
    if(entry.method===8){
      if(!globalThis.DecompressionStream)fail('Deflate decompression is unavailable in this browser.');
      let stream;try{stream=new DecompressionStream('deflate-raw');}catch{fail('Raw deflate decompression is unavailable in this browser.');}
      const reader=new Blob([data]).stream().pipeThrough(stream).getReader(),parts=[];let size=0;
      try{while(true){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>entry.size||size>limit)fail('Expanded ZIP entry exceeds its declared size.');parts.push(x.value);}}
      finally{await reader.cancel().catch(()=>{});}
      data=new Uint8Array(size);let p=0;for(const part of parts){data.set(part,p);p+=part.length;}
    }
    if(data.length!==entry.size||crc32(data)!==entry.crc)fail('ZIP entry checksum or size does not match.');
    return data;
  };
  const validManifest=async entry=>{
    let manifest;try{manifest=JSON.parse(decodeUtf8(await zipEntryData(entry)).replace(/^\uFEFF/,''));}catch(error){fail('Invalid Minecraft manifest: '+error.message);}
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if(!manifest?.header||!uuid.test(manifest.header.uuid)||!Array.isArray(manifest.header.version)||!Array.isArray(manifest.modules)||!manifest.modules.length||manifest.modules.some(m=>!m||typeof m.type!=='string'))fail('Manifest needs a header UUID, version and modules.');
  };
  const convertPack=async (data,from,to,filename,zipStore)=>{
    const bytes=bytesOf(data),entries=zipEntries(bytes),root=entries.find(e=>e.name==='manifest.json');
    const manifests=entries.filter(e=>e.name.endsWith('/manifest.json')),nested=entries.filter(e=>/^[^/]+\.mcpack$/i.test(e.name));
    if(from==='mcpack') {if(!root)fail('A .mcpack needs manifest.json at the ZIP root.');await validManifest(root);}
    if(from==='mcaddon'){
      if(!manifests.length&&!nested.length)fail('An add-on needs pack folders or nested .mcpack files.');
      for(const m of manifests)await validManifest(m);
      for(const n of nested){const inner=zipEntries(await zipEntryData(n)),m=inner.find(e=>e.name==='manifest.json');if(!m)fail('Nested pack has no root manifest.');await validManifest(m);}
    }
    if(from==='mcworld'||to==='mcworld'){
      const level=entries.find(e=>e.name==='level.dat');
      if(!level||!entries.some(e=>e.name.startsWith('db/')))fail('A Bedrock world needs root level.dat and db/ entries.');
      const data=await zipEntryData(level);
      if(data.length<8||new DataView(data.buffer,data.byteOffset,data.byteLength).getUint32(4,true)!==data.length-8)fail('Invalid Bedrock level.dat header.');
    }
    if(to==='mcpack'&&from!=='mcpack'){
      if(from==='mcaddon'){
        if(manifests.length+nested.length!==1)fail('An add-on must contain exactly one pack to export as .mcpack.');
        if(nested.length){const inner=await zipEntryData(nested[0]),manifest=zipEntries(inner).find(e=>e.name==='manifest.json');if(!manifest)fail('Nested pack has no root manifest.');await validManifest(manifest);return inner;}
        const prefix=manifests[0].name.slice(0,-'manifest.json'.length),files=entries.filter(e=>e.name.startsWith(prefix)&&!e.name.endsWith('/'));
        return zipStore(await Promise.all(files.map(async e=>({name:e.name.slice(prefix.length),blob:new Blob([await zipEntryData(e)])}))));
      }
      if(!root)fail('A .mcpack needs manifest.json at the ZIP root.');await validManifest(root);
    }
    if(to==='mcaddon'&&from!=='mcaddon'){
      if(root){
        await validManifest(root);
        const name=String(filename||'pack').replace(/\.[^.]*$/,'').replace(/[^a-z0-9_-]/gi,'_')||'pack';
        return zipStore([{name:name+'.mcpack',blob:new Blob([bytes])}]);
      }
      if(!manifests.length&&!nested.length)fail('No Minecraft packs found in this ZIP.');
      for(const m of manifests)await validManifest(m);
      for(const n of nested){const inner=zipEntries(await zipEntryData(n)),m=inner.find(e=>e.name==='manifest.json');if(!m)fail('Nested pack has no root manifest.');await validManifest(m);}
    }
    return bytes;
  };
  const timestamp=s=>{
    const m=String(s).match(/^(?:(\d{2,}):)?(\d{2}):(\d{2})[.,](\d{3})$/);
    if(!m||Number(m[2])>59||Number(m[3])>59)fail('Invalid subtitle timestamp: '+s);
    const n=((Number(m[1]||0)*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4]);
    if(!Number.isSafeInteger(n))fail('Subtitle timestamp is too large.');return n;
  };
  const subtitleRead=(text,format)=>{
    let source=String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
    if(source.length>limit)fail('Subtitle text exceeds 32 MB.');
    if(format==='vtt'){if(!/^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(source))fail('Missing WEBVTT header.');source=source.replace(/^WEBVTT[^\n]*(?:\n|$)/,'').trim();}
    const cues=[];
    for(const block of source.split(/\n[ \t]*\n+/)){
      if(!block)continue;
      if(format==='vtt'&&/^(NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/.test(block))continue;
      const lines=block.split('\n'),i=lines.findIndex(line=>line.includes('-->'));
      if(i<0||i>1)fail('Invalid subtitle cue.');
      const match=lines[i].match(/^\s*(\S+)\s+-->\s+(\S+)(?:\s+(.*))?\s*$/);
      if(!match)fail('Invalid subtitle timing line.');
      const startMs=timestamp(match[1]),endMs=timestamp(match[2]);if(endMs<=startMs)fail('Subtitle end must follow start.');
      cues.push({startMs,endMs,text:lines.slice(i+1).join('\n'),id:i?lines[0]:'',settings:match[3]||''});
      if(cues.length>100000)fail('Too many subtitle cues.');
    }
    if(!cues.length)fail('No subtitle cues found.');
    return {format:'nexus-subtitles-v1',cues};
  };
  const subtitleWrite=(doc,format)=>{
    if(doc?.format!=='nexus-subtitles-v1'||!Array.isArray(doc.cues)||!doc.cues.length||doc.cues.length>100000)fail('Expected NEXUS subtitle JSON.');
    const time=(n,sep)=>{if(!Number.isSafeInteger(n)||n<0)fail('Invalid subtitle time.');const ms=n%1000,seconds=Math.floor(n/1000)%60,minutes=Math.floor(n/60000)%60,hours=Math.floor(n/3600000);return [hours,minutes,seconds].map(x=>String(x).padStart(2,'0')).join(':')+sep+String(ms).padStart(3,'0');};
    const blocks=doc.cues.map((c,i)=>{
      if(!c||!Number.isSafeInteger(c.startMs)||!Number.isSafeInteger(c.endMs)||c.endMs<=c.startMs||typeof c.text!=='string')fail('Invalid subtitle cue.');
      const sep=format==='srt'?',':'.',id=format==='srt'?String(i+1):String(c.id||'').replace(/[\r\n]/g,'');
      const settings=format==='vtt'&&c.settings?' '+String(c.settings).replace(/[\r\n]/g,''):'';
      return (id?id+'\n':'')+time(c.startMs,sep)+' --> '+time(c.endMs,sep)+settings+'\n'+c.text;
    });
    return (format==='vtt'?'WEBVTT\n\n':'')+blocks.join('\n\n')+'\n';
  };
  const languageRead=text=>{
    const source=String(text),newline=source.includes('\r\n')?'\r\n':source.includes('\r')?'\r':'\n';
    if(source.length>limit)fail('Language file exceeds 32 MB.');
    const lines=source.split(/\r\n|\r|\n/).map(line=>{
      const equals=line.indexOf('=');
      return equals>0&&!/^\s*(?:#|\/\/)/.test(line)?{type:'entry',key:line.slice(0,equals),value:line.slice(equals+1)}:{type:'raw',text:line};
    });
    return {format:'nexus-language-v1',newline,lines};
  };
  const languageWrite=doc=>{
    if(doc?.format!=='nexus-language-v1'||!Array.isArray(doc.lines)||doc.lines.length>maxItems||!['\n','\r\n','\r'].includes(doc.newline))fail('Expected NEXUS language JSON.');
    return doc.lines.map(line=>{
      if(line?.type==='entry'&&typeof line.key==='string'&&line.key&&!/[=\r\n]/.test(line.key)&&typeof line.value==='string'&&!/[\r\n]/.test(line.value))return line.key+'='+line.value;
      if(line?.type==='raw'&&typeof line.text==='string'&&!/[\r\n]/.test(line.text))return line.text;
      return fail('Invalid language entry.');
    }).join(doc.newline);
  };
  const metadata=doc=>{
    if(!doc||typeof doc!=='object'||!doc.pack||typeof doc.pack!=='object'||!('pack_format' in doc.pack||'min_format' in doc.pack))fail('Minecraft metadata needs a pack object with pack_format or min_format.');
    return doc;
  };
  return {readNbt,writeNbt,nbtRead,nbtWrite,zipEntries,convertPack,subtitleRead,subtitleWrite,languageRead,languageWrite,metadata};
});
