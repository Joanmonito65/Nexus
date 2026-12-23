const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../nexus-converter-core.js');
const XLSX=require('../vendor/xlsx.full.min.js');
const bytes=s=>new TextEncoder().encode(s).buffer;

test('file types expose compatible outputs and normalize extensions',()=>{
  assert.equal(core.kind('report.DOCX'),'document');
  assert.equal(core.kind('photo.jpeg'),'image');
  assert.equal(core.kind('unknown.exe'),'unknown');
  assert.ok(core.targets('book.xlsx').includes('json'));
  assert.ok(!core.targets('photo.png').includes('png'));
  assert.equal(core.outputName('a.b.jpeg','jpg'),'a.b.jpg');
});
test('text conversions escape markup and preserve Unicode',()=>{
  const html=core.textConvert('Hello <world> & café','txt','html');
  assert.match(html,/&lt;world&gt; &amp; café/);
  assert.equal(core.textConvert(html,'html','txt'),'Hello <world> & café');
  assert.equal(core.textConvert('{"text":"Hi 🌍"}','json','txt'),'Hi 🌍');
  assert.throws(()=>core.textConvert('bad\u0000text','txt','xml'));
});
test('spreadsheet formats can be written and read locally',()=>{
  const csv=bytes('Name,Value\r\nAda,42');
  for(const format of ['xlsx','xls','xlsb','ods','fods','dif','sylk','dbf','wk1','wk3']){
    const output=core.sheetConvert(csv,'csv',format,XLSX);
    const data=typeof output==='string'?bytes(output):output;
    const rows=JSON.parse(core.sheetConvert(data,format,'json',XLSX));
    assert.equal(rows[0].Name,'Ada',format);
    assert.equal(String(rows[0].Value),'42',format);
  }
  assert.match(core.sheetConvert(bytes('[{"Name":"Ada","Value":42}]'),'json','csv',XLSX),/Ada,42/);
});
test('document exports contain editable document XML and valid ZIP paths',async()=>{
  for(const format of ['docx','odt']){
    const blob=await core.documentWrite('Hello 🌍\nA & B',format);
    const archive=XLSX.CFB.read(new Uint8Array(await blob.arrayBuffer()),{type:'array'});
    const entry=XLSX.CFB.find(archive,format==='docx'?'/word/document.xml':'/content.xml');
    assert.ok(entry,format);
    const xml=new TextDecoder().decode(entry.content);
    assert.match(xml,/Hello 🌍/);assert.match(xml,/A &amp; B/);
  }
});
test('WAV and BMP headers and ZIP records are well formed',async()=>{
  const wav=new DataView(core.wavEncode([new Float32Array([0,1,-1])],48000));
  assert.equal(wav.getUint32(24,true),48000);assert.equal(wav.getInt16(46,true),32767);assert.equal(wav.getInt16(48,true),-32768);
  const bmp=new DataView(core.bmpEncode(new Uint8Array([255,0,0,255]),1,1));
  assert.equal(bmp.getUint16(0,true),0x4d42);assert.equal(bmp.getUint8(56),255);
  const zip=await core.zipStore([{name:'a.txt',blob:new Blob(['hello'])}]);
  const archive=XLSX.CFB.read(new Uint8Array(await zip.arrayBuffer()),{type:'array'});
  assert.equal(new TextDecoder().decode(XLSX.CFB.find(archive,'a.txt').content),'hello');
});
test('uncompressed TIFF round-trips RGB pixels and GIF has a complete frame',()=>{
  const rgba=new Uint8ClampedArray([255,0,0,255,0,255,0,255]);
  const decoded=core.tiffDecode(core.tiffEncode(rgba,2,1));
  assert.equal(decoded.width,2);assert.equal(decoded.height,1);
  assert.deepEqual([...decoded.rgba],[...rgba]);
  const gif=new Uint8Array(core.gifEncode(rgba,2,1));
  assert.equal(new TextDecoder().decode(gif.slice(0,6)),'GIF89a');
  assert.equal(gif.at(-1),0x3b);
});
test('local text decoding handles BOMs and rejects invalid UTF-8',()=>{
  assert.equal(core.decodeText(new Uint8Array([0xff,0xfe,0x41,0,0x42,0])),'AB');
  assert.equal(core.decodeText(new Uint8Array([0xfe,0xff,0,0x41])),'A');
  assert.throws(()=>core.decodeText(new Uint8Array([0xff,0xff,0xff])),/UTF-8/);
});
test('AIFF and AU PCM exports decode with their original sample rate',()=>{
  const channels=[new Float32Array([0,.5,-.5])];
  for(const format of ['aiff','au']){
    const decoded=core.pcmDecode(core.pcmEncode(channels,44100,format),format);
    assert.equal(decoded.sampleRate,44100);
    assert.ok(Math.abs(decoded.channels[0][1]-.5)<.0001);
  }
  const wav=new DataView(core.pcmEncode(channels,44100,'wav24'));
  assert.equal(wav.getUint16(34,true),24);
  assert.equal(wav.getUint32(4,true)+8,wav.byteLength);
});
test('browser conversion entry point produces local blobs',async()=>{
  global.window={NEXUSConverterCore:core,XLSX};
  require('../nexus-converter.js');
  const file=new File(['Hello, café'], 'example.txt');
  const json=await window.NEXUSFileConverter.convert(file,'json');
  assert.deepEqual(JSON.parse(await json.text()),{text:'Hello, café'});
  const doc=await window.NEXUSFileConverter.convert(file,'docx');
  assert.equal(doc.type,core.formats.docx[1]);
  const sheet=await window.NEXUSFileConverter.convert(new File(['Name,Value\nAda,42'],'data.csv'),'xlsx');
  assert.ok(sheet.size>0);
  delete global.window;
});

test('image sizing supports contain, cover, stretch and bounded dimensions',()=>{
  assert.deepEqual(core.imageLayout(400,200,{width:100,height:100,fit:'contain'}),
    {width:100,height:100,drawWidth:100,drawHeight:50,x:0,y:25});
  assert.deepEqual(core.imageLayout(400,200,{width:100,height:100,fit:'cover'}),
    {width:100,height:100,drawWidth:200,drawHeight:100,x:-50,y:0});
  assert.deepEqual(core.imageLayout(400,200,{width:100,height:100,fit:'stretch'}),
    {width:100,height:100,drawWidth:100,drawHeight:100,x:0,y:0});
  assert.equal(core.imageLayout(400,200,{height:50}).width,100);
  assert.equal(core.imageLayout(400,200,{maxSide:100}).height,50);
  assert.throws(()=>core.imageLayout(400,200,{width:9000}));
});

test('audio processing trims, mixes, changes rate and applies gain',()=>{
  const left=Float32Array.from([0,1,0,-1]),right=Float32Array.from([0,0,0,0]);
  const mixed=core.processAudio([left,right],8000,{channels:'mono',sampleRate:16000});
  assert.equal(mixed.sampleRate,16000);
  assert.deepEqual([...mixed.channels[0]],[0,.25,.5,.25,0,-.25,-.5,-.5]);
  const trimmed=core.processAudio([left],8000,{start:1/8000,end:3/8000,gain:-6});
  assert.equal(trimmed.channels[0].length,2);
  assert.ok(Math.abs(trimmed.channels[0][0]-10**(-6/20))<1e-6);
  assert.throws(()=>core.processAudio([left],8000,{start:1,end:2}),/Trim/);
  assert.throws(()=>core.processAudio([left],8000,{gain:50}),/Gain/);
});

test('sheet selection, delimiters and compact JSON use selected options',()=>{
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['a','b'],[1,2]]),'First');
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['x','y'],[3,4]]),'Second');
  const data=XLSX.write(book,{type:'array',bookType:'xlsx'});
  assert.equal(core.sheetConvert(data,'xlsx','csv',XLSX,true,{sheetIndex:1,outputSeparator:';',lineEnding:'lf'}),'x;y\n3;4');
  assert.equal(core.sheetConvert(data,'xlsx','json',XLSX,true,{sheetIndex:1,compactJson:true}),'[{"x":3,"y":4}]');
  const single=core.sheetConvert(data,'xlsx','xlsx',XLSX,true,{sheetIndex:1,singleSheet:true});
  assert.deepEqual(XLSX.read(single,{type:'array'}).SheetNames,['Second']);
  assert.throws(()=>core.sheetConvert(data,'xlsx','csv',XLSX,true,{sheetIndex:2}),/sheet number/);
  assert.deepEqual(JSON.parse(core.sheetConvert(bytes('a;b\n1;2'),'csv','json',XLSX,true,{inputSeparator:';'})),[{a:'1',b:'2'}]);
});

test('text encoding and output naming are explicit',()=>{
  const encoded=core.encodeText('Hi 🌍\nnext',{utf8Bom:true,lineEnding:'crlf'});
  assert.deepEqual([...encoded.slice(0,3)],[0xef,0xbb,0xbf]);
  assert.equal(new TextDecoder().decode(encoded),'Hi 🌍\r\nnext');
  assert.equal(core.namedOutput('a.b.png','jpg',{prefix:'web-',suffix:'-small'}),'web-a.b-small.jpg');
  assert.equal(core.namedOutput('a.png','png',{prefix:'../'}),'.._a.png');
});

test('PDF page dimensions can be supplied independently of raster dimensions',async()=>{
  const pdf=await core.jpegPdf([{bytes:new Uint8Array([0xff,0xd8,0xff,0xd9]).buffer,width:100,height:200,pageWidth:612,pageHeight:792}]).text();
  assert.match(pdf,/\/MediaBox \[0 0 612 792\]/);
});

test('converter options mount, apply presets and save/delete a custom preset',async()=>{
  const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
  const storage=new Map(),nodes=new Map(),opts=new Map();
  const makeNode=(id='',dataset={})=>({id,dataset,value:'',checked:false,innerHTML:'',classList:{toggle(){},add(){},remove(){}}});
  const host={
    set innerHTML(value){
      this.markup=value;
      for(const match of value.matchAll(/<(input|select)\b[^>]*data-converter-opt="([^"]+)"[^>]*>/g)){
        const node=makeNode('',{converterOpt:match[2]});
        node.type=match[0].includes('type="checkbox"')?'checkbox':match[1];opts.set(match[2],node);
      }
    },
    querySelector(selector){
      const opt=selector.match(/^\[data-converter-opt="([^"]+)"\]$/);
      if(opt)return opts.get(opt[1]);
      if(!nodes.has(selector))nodes.set(selector,makeNode(selector.slice(1)));
      return nodes.get(selector);
    },
    querySelectorAll(selector){return selector==='[data-converter-opt]'?[...opts.values()]:[];}
  };
  const window={NEXUSConverterCore:core};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','nexus-converter.js'),'utf8'),{
    window,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},Blob,AbortController,console
  });
  window.NEXUSFileConverter.mount(host);
  assert.match(host.markup,/Text to PDF/);
  assert.equal(opts.get('quality').value,'90');
  const preset=host.querySelector('#converterPreset');preset.value='web';
  host.onchange({target:preset});
  assert.equal(opts.get('quality').value,'80');
  assert.equal(opts.get('originalSize').checked,false);
  opts.get('quality').value='75';host.oninput({target:opts.get('quality')});
  host.querySelector('#converterPresetName').value='My images';
  await host.onclick({target:{closest:()=>makeNode('converterSavePreset')}});
  assert.equal(preset.value,'custom-0');
  assert.equal(JSON.parse(storage.values().next().value)[0].values.quality,'75');
  await host.onclick({target:{closest:()=>makeNode('converterDeletePreset')}});
  assert.deepEqual(JSON.parse(storage.values().next().value),[]);
  window.NEXUSFileConverter.unmount();
});
