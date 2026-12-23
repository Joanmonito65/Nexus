const test=require('node:test');
const assert=require('node:assert/strict');
const games=require('../nexus-game-formats.js');
const meshes=require('../nexus-mesh-formats.js');
const core=require('../nexus-converter-core.js');
const enc=s=>new TextEncoder().encode(s);
const doc=(endian,value)=>({format:'nexus-nbt-v1',endian,root:{type:'compound',name:'',value}});

test('NBT reads an independent Java fixture and preserves typed values',async()=>{
  const fixture=Uint8Array.from([10,0,0,3,0,1,120,0,0,0,42,0]);
  assert.deepEqual(games.readNbt(fixture).root.value,[{type:'int',name:'x',value:42}]);
  const source=doc('big',[
    {type:'string',name:'text',value:'Hi 🌍\0'},
    {type:'long',name:'large',value:'9223372036854775807'},
    {type:'list',name:'list',value:{elementType:'short',items:[-2,7]}},
    {type:'intArray',name:'array',value:[1,-2,3]},
    {type:'double',name:'special',value:'-0'}
  ]);
  const raw=await games.nbtWrite(source,'nbt-raw');
  assert.deepEqual(games.readNbt(raw),source);
  const gzip=await games.nbtWrite(source,'nbt');
  const read=await games.nbtRead(gzip,'nbt');
  assert.deepEqual(read.root,source.root);
  assert.equal(read.variant,'java');
  assert.throws(()=>games.readNbt(fixture.slice(0,-1)),/Truncated/);
  assert.throws(()=>games.writeNbt(doc('big',[{type:'long',name:'x',value:'9223372036854775808'}])),/range/);
});

test('Bedrock structure retains the little-endian header and tags',async()=>{
  const source=doc('little',[
    {type:'int',name:'format_version',value:1},
    {type:'list',name:'size',value:{elementType:'int',items:[1,2,3]}},
    {type:'compound',name:'structure',value:[]}
  ]);
  const bytes=await games.nbtWrite(source,'mcstructure');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  assert.equal(view.getUint32(0,true),1);assert.equal(view.getUint32(4,true),bytes.length-8);
  assert.deepEqual((await games.nbtRead(bytes,'mcstructure')).root,source.root);
  await assert.rejects(()=>games.nbtWrite(doc('big',[]),'mcstructure'),/little-endian/);
});

test('Minecraft packs, add-ons and worlds validate and preserve archive content',async()=>{
  const manifest=JSON.stringify({format_version:2,header:{uuid:'12345678-1234-1234-1234-123456789abc',version:[1,0,0]},modules:[{type:'resources'}]});
  const pack=await core.zipStore([{name:'manifest.json',blob:new Blob([manifest])},{name:'textures/a.txt',blob:new Blob(['data'])}]);
  const original=new Uint8Array(await pack.arrayBuffer());
  const addon=await games.convertPack(original,'mcpack','mcaddon','sample.mcpack',core.zipStore);
  const recovered=await games.convertPack(await addon.arrayBuffer(),'mcaddon','mcpack','sample.mcaddon',core.zipStore);
  assert.deepEqual(recovered,original);
  const folder=await core.zipStore([{name:'resources/manifest.json',blob:new Blob([manifest])},{name:'resources/a.txt',blob:new Blob(['data'])}]);
  const extracted=await games.convertPack(await folder.arrayBuffer(),'mcaddon','mcpack','folder.mcaddon',core.zipStore);
  assert.deepEqual(games.zipEntries(await extracted.arrayBuffer()).map(e=>e.name).sort(),['a.txt','manifest.json']);
  const bad=await core.zipStore([{name:'readme.txt',blob:new Blob(['no pack'])}]);
  await assert.rejects(async()=>games.convertPack(await bad.arrayBuffer(),'zip','mcpack','bad.zip',core.zipStore),/manifest/);
  const level=new Uint8Array(9);new DataView(level.buffer).setUint32(0,10,true);new DataView(level.buffer).setUint32(4,1,true);
  const world=await core.zipStore([{name:'level.dat',blob:new Blob([level])},{name:'db/000001.ldb',blob:new Blob(['data'])}]);
  const converted=await games.convertPack(await world.arrayBuffer(),'zip','mcworld','world.zip',core.zipStore);
  assert.deepEqual(converted,new Uint8Array(await world.arrayBuffer()));
});

test('subtitles and language files round-trip through editable JSON',()=>{
  const srt='1\n00:00:01,200 --> 00:00:03,400\nHello 🌍\n\n2\n00:00:04,000 --> 00:00:05,000\nNext\n';
  const cues=games.subtitleRead(srt,'srt');
  assert.equal(cues.cues[0].startMs,1200);
  assert.equal(games.subtitleRead(games.subtitleWrite(cues,'vtt'),'vtt').cues[0].text,'Hello 🌍');
  assert.match(games.subtitleWrite(cues,'srt'),/00:00:03,400/);
  assert.throws(()=>games.subtitleRead('1\n00:90:00,000 --> 00:91:00,000\nBad','srt'),/timestamp/);
  const lang='## comment\r\nkey=value=more\r\nkey=second\r\n';
  assert.equal(games.languageWrite(games.languageRead(lang)),lang);
});

test('OBJ, ASCII PLY and binary STL preserve triangle geometry',()=>{
  const obj=enc('v 0 0 0\nv 1 0 0\nv 0 1 0\nf -3 -2 -1\n');
  const mesh=meshes.meshRead(obj,'obj');
  const ply=meshes.meshRead(enc(meshes.meshWrite(mesh,'ply')),'ply');
  assert.deepEqual(ply,mesh);
  const stl=meshes.meshWrite(mesh,'stl');
  assert.equal(stl.length,134);
  assert.deepEqual(meshes.meshRead(stl,'stl'),mesh);
  assert.match(meshes.meshWrite(mesh,'obj'),/f 1 2 3/);
  assert.throws(()=>meshes.meshRead(enc('v 0 0 0\nf 1 2 3'),'obj'),/indices/);
});

test('converter lists niche targets without misclassifying unrelated files',()=>{
  assert.deepEqual(core.targets('pack.mcpack'),['zip','mcaddon']);
  assert.ok(core.targets('world.zip').includes('mcworld'));
  assert.deepEqual(core.targets('structure.mcstructure'),['nbt-json']);
  assert.ok(core.targets('data.json').includes('mcstructure'));
  assert.deepEqual(core.targets('model.obj'),['ply','stl']);
  assert.equal(core.outputName('world.mcstructure','nbt-json'),'world-nbt.json');
});

test('deflated Minecraft manifests can be read from ordinary ZIP archives',async()=>{
  const zlib=require('node:zlib');
  const data=Buffer.from(JSON.stringify({header:{uuid:'12345678-1234-1234-1234-123456789abc',version:[1,0,0]},modules:[{type:'data'}]}));
  const stored=Buffer.from(await (await core.zipStore([{name:'manifest.json',blob:new Blob([data])}])).arrayBuffer());
  const end=stored.length-22,central=stored.readUInt32LE(end+16),compressed=zlib.deflateRawSync(data);
  const local=Buffer.from(stored.subarray(0,central-data.length)),directory=Buffer.from(stored.subarray(central,end)),footer=Buffer.from(stored.subarray(end));
  local.writeUInt16LE(8,8);local.writeUInt32LE(compressed.length,18);
  directory.writeUInt16LE(8,10);directory.writeUInt32LE(compressed.length,20);
  footer.writeUInt32LE(local.length+compressed.length,16);
  const zip=Buffer.concat([local,compressed,directory,footer]);
  const converted=await games.convertPack(zip,'zip','mcpack','pack.zip',core.zipStore);
  assert.deepEqual(Buffer.from(converted),zip);
});

test('converter entry point handles niche outputs locally',async()=>{
  global.window={NEXUSConverterCore:core,NEXUSGameFormats:games,NEXUSMeshFormats:meshes};
  require('../nexus-converter.js');
  try{
    const convert=window.NEXUSFileConverter.convert;
    const srt=new File(['1\n00:00:01,000 --> 00:00:02,000\nHello\n'],'sample.srt');
    const vtt=await convert(srt,'vtt');
    assert.match(await vtt.text(),/^WEBVTT/);
    const mesh=await convert(new File(['v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'],'triangle.obj'),'stl');
    assert.equal(mesh.size,134);
    const source=doc('big',[{type:'int',name:'answer',value:42}]);
    const nbt=await convert(new File([JSON.stringify(source)],'typed.json'),'nbt-raw');
    const json=await convert(new File([nbt],'typed.nbt'),'nbt-json');
    assert.deepEqual(JSON.parse(await json.text()).root,source.root);
  }finally{delete global.window;}
});
