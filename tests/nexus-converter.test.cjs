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
