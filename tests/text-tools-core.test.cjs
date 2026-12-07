const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../text-tools-core.js');

test('the reference retains 37 choices with 35 canonical operations and two aliases', () => {
  assert.equal(T.modes.length, 37);
  assert.equal(new Set(T.modes.map(mode=>({urlbase64:'base64url',hexlegacy:'hex'}[mode.id]||mode.id))).size,35);
  assert.ok(T.modes.some(mode=>mode.id==='urlbase64'&&mode.category==='Aliases'));
  assert.ok(T.modes.some(mode=>mode.id==='hexlegacy'&&mode.category==='Aliases'));
  assert.equal(T.encode('urlbase64', 'hello'), T.encode('base64url', 'hello'));
  assert.equal(T.decode('urlbase64', T.encode('urlbase64', 'hello')), 'hello');
  assert.equal(T.decode('hex', T.encode('hexlegacy', 'hello')), 'hello');
  assert.equal(T.decode('hexlegacy', T.encode('hex', 'hello')), 'hello');
});

test('standards-based known vectors', () => {
  assert.equal(T.encode('base64', 'foobar'), 'Zm9vYmFy');
  assert.equal(T.encode('base32', 'foobar'), 'MZXW6YTBOI======');
  assert.equal(T.encode('base58', 'Hello World'), 'JxF12TrwUP45BMd');
  assert.equal(T.encode('ascii85', 'Man '), '<~9jqo^~>');
  assert.equal(T.encode('uuencode', 'Cat'), 'begin 644 nexus.txt\n#0V%T\n`\nend');
  assert.equal(T.encode('xxencode', 'Cat'), 'begin 644 nexus.txt\n1Eq3o\n+\nend');
  assert.equal(T.encode('base58check', 'hello'), '12L5B5yqsf7vwb');
  assert.deepEqual(T.decodeBase58Check('12L5B5yqsf7vwb'),{version:0,payload:'hello'});
  assert.equal(Buffer.from(T.sha256(Buffer.from('abc'))).toString('hex'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('format conversion decodes the source then encodes the target using known vectors', () => {
  assert.equal(T.convert('base64', 'morse', 'U09T'), '... --- ...');
  assert.equal(T.convert('base64', 'hex', 'SGVsbG8='), '48 65 6c 6c 6f');
  assert.equal(T.convert('hex', 'base64', '48656c6c6f'), 'SGVsbG8=');
  assert.equal(T.convert('base64', 'morse', T.encode('base64', 'Hello')), '.... . .-.. .-.. ---');
  assert.throws(() => T.convert('base64', 'morse', 'not base64!'));
});

test('every distinct reference format has its encode/decode operation', () => {
  const vectors = [
    ['base64','Unicode ✓ 😀'],['hex','Unicode ✓ 😀'],['url','A & B'],['html',`<tag attr="x">&'`],['unicode','A😀é'],
    ['ascii','ASCII 123'],['morse','NEXUS 42?'],['binary','Unicode ✓'],['octal','Unicode ✓'],['base32','NEXUS'],
    ['base58','NEXUS'],['base64url','NEXUS ✓'],['ascii85','NEXUS ✓'],['z85','test'],['base36','\0NEXUS'],
    ['base62','\0NEXUS'],['base58check','NEXUS ✓',{version:42}],['hexlegacy','NEXUS ✓'],['utf8','NEXUS ✓ 😀'],
    ['binary16','A😀'],['rot13','NEXUS 42'],['rot47','NEXUS !'],['rot5','12345'],['rot18','NEXUS 123'],['atbash','NEXUS'],
    ['caesar','NEXUS',{shift:-7}],['vigenere','ATTACKATDAWN',{key:'LEMON'}],['reverse','A😀é'],
    ['substitution','NEXUS',{alphabet:'ZYXWVUTSRQPONMLKJIHGFEDCBA'}],['baconian','AZ BY'],['railfence','NEXUS Unicode ✓',{rails:4}],
    ['polybius','JIG'],['studly','NEXUS'],['studlylower','NEXUS'],['uuencode','NEXUS ✓'],['xxencode','NEXUS ✓']
  ];
  assert.equal(vectors.length,36);
  for (const [mode,input,options={}] of vectors) {
    const encoded=T.encode(mode,input,options),decoded=T.decode(mode,encoded,options);
    const expected=mode==='polybius'?input.toUpperCase().replace(/J/g,'I'):mode==='baconian'?input.toUpperCase():mode==='studly'||mode==='studlylower'?input.toLowerCase():input;
    assert.equal(decoded,expected,`${mode} must be wired to both operations`);
  }
});

test('byte encodings round trip Unicode and retain leading zeros', () => {
  const cases = [
    ['base64','NEXUS ✓ 😀'],['base64url','NEXUS ✓ 😀'],['hex','NEXUS ✓ 😀'],['hexlegacy','NEXUS ✓ 😀'],
    ['url','NEXUS & ✓'],['html','<NEXUS & “text”>'],['unicode','A😀é'],['binary','NEXUS ✓'],
    ['octal','NEXUS ✓'],['base32','NEXUS ✓'],['base58','\0NEXUS'],['base36','\0NEXUS'],['base62','\0NEXUS'],
    ['utf8','NEXUS ✓ 😀'],['binary16','A😀'],['ascii85','NEXUS ✓'],['base58check','NEXUS ✓'],['uuencode','NEXUS ✓'],['xxencode','NEXUS ✓']
  ];
  for (const [mode,input] of cases) assert.equal(T.decode(mode,T.encode(mode,input)),input,`${mode} round trip`);
  assert.equal(T.encode('base58','\0'), '1');
  assert.equal(T.decode('base58','1'), '\0');
  assert.equal(T.decode('binary16',T.encode('binary16','😀')),'😀');
});

test('Z85 matches independent base-85 block arithmetic and rejects non-block lengths', () => {
  const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.-:+=^!/*?&<>()[]{}@%$#';
  const bytes=Buffer.from('test');let n=BigInt('0x'+bytes.toString('hex'));let expected='';for(let i=0;i<5;i++){expected=alphabet[Number(n%85n)]+expected;n/=85n;}
  assert.equal(T.encode('z85','test'),expected);
  assert.equal(T.decode('z85',expected),'test');
  assert.throws(()=>T.encode('z85','abc'),/divisible by four/);
  assert.throws(()=>T.decode('z85','abc'),/divisible by five/);
});

test('classical transformations and configured cipher modes', () => {
  assert.equal(T.encode('rot13','Hello, World!'),'Uryyb, Jbeyq!');
  assert.equal(T.encode('caesar','ABC',{shift:3}),'DEF');
  assert.equal(T.decode('caesar','DEF',{shift:3}),'ABC');
  assert.equal(T.encode('vigenere','ATTACKATDAWN',{key:'LEMON'}),'LXFOPVEFRNHR');
  assert.equal(T.decode('vigenere','LXFOPVEFRNHR',{key:'LEMON'}),'ATTACKATDAWN');
  assert.equal(T.encode('railfence','WEAREDISCOVEREDFLEEATONCE',{rails:3}),'WECRLTEERDSOEEFEAOCAIVDEN');
  assert.equal(T.decode('railfence','WECRLTEERDSOEEFEAOCAIVDEN',{rails:3}),'WEAREDISCOVEREDFLEEATONCE');
  assert.equal(T.decode('polybius',T.encode('polybius','JIG')),'IIG');
  assert.equal(T.decode('baconian',T.encode('baconian','AZ')),'AZ');
  assert.throws(()=>T.encode('substitution','hello',{alphabet:'not-an-alphabet'}),/each A–Z letter exactly once/);
  assert.throws(()=>T.encode('vigenere','hello',{key:'123'}),/Vigenère key/);
});

test('malformed and corrupted inputs fail clearly rather than returning damaged text', () => {
  for (const [mode,bad] of [['base64','not base64!'],['base32','MZXW6=!?'],['hex','0g'],['hex','abc'],['ascii','200'],['binary','00000001 0000000x'],['utf8','256'],['octal','400'],['url','%Q1'],['z85','abcde'],['ascii85','<~x~>']]) assert.throws(()=>T.decode(mode,bad),undefined,`${mode} should reject malformed input`);
  const checked=T.encode('base58check','hello');
  assert.throws(()=>T.decode('base58check',checked.slice(0,-1)+'1'),/checksum/);
  assert.throws(()=>T.decode('uuencode','begin 644 x\n#0V%T\nend'),/terminator|length/);
});

test('analysis separates code points, graphemes, bytes, and whitespace definitions', () => {
  const d=T.countText('A😀é\r\n\t');
  assert.equal(d.characters,7);
  assert.equal(d.graphemes,5);
  assert.equal(d.utf8Bytes,11);
  assert.equal(d.tabs,1);
  assert.equal(d.lineBreaks,1);
  assert.equal(T.countSpecific('A a Aa','A',{caseSensitive:true}).count,2);
  assert.equal(T.countSpecific('A a Aa','A',{caseSensitive:false}).count,4);
  assert.equal(T.countSpecific('aa A1 aa','aa',{lettersOnly:true}).count,2);
  assert.equal(T.countText('Hello\nWorld! 😀').sentences,1);
  assert.equal(T.countText('one two three four',{readingWpm:200,speakingWpm:100}).readingMinutes,.02);
  assert.equal(T.countText('one two three four',{readingWpm:200,speakingWpm:100}).speakingMinutes,.04);
  assert.equal(T.countText('word',{readingWpm:0}).readingWpm,225);
  assert.equal(T.countSpecific('ababa','aba',{caseSensitive:true,overlapping:false}).count,1);
  assert.equal(T.countSpecific('ababa','aba',{caseSensitive:true,overlapping:true}).count,2);
});

test('delimited converter follows quoted CSV field rules and validates malformed input', () => {
  const input='name,note,count\r\nAda,"says ""hello"",\nand leaves",2\r\nLin,,3';
  const rows=[['name','note','count'],['Ada','says "hello",\nand leaves','2'],['Lin','','3']];
  assert.deepEqual(T.parseDelimited(input,','),rows);
  assert.equal(T.encodeDelimited(rows,'\t'),'name\tnote\tcount\r\nAda\t"says ""hello"",\nand leaves"\t2\r\nLin\t\t3');
  assert.deepEqual(T.parseDelimited(T.encodeDelimited(rows,'|'),'|'),rows);
  assert.deepEqual(T.parseDelimited('a;b\r\n1;2',';'),[['a','b'],['1','2']]);
  assert.deepEqual(T.parseDelimited('a\tb\r\n1\t2','\t'),[['a','b'],['1','2']]);
  assert.deepEqual(T.parseDelimited('a,b\n'),[['a','b']]);
  assert.deepEqual(T.parseDelimited('""'),[['']]);
  assert.throws(()=>T.parseDelimited('a,"unterminated'),/unclosed quoted field/);
  assert.throws(()=>T.parseDelimited('a"b,c'),/Quote inside an unquoted field/);
  assert.throws(()=>T.parseDelimited('"a"x,b'),/Unexpected character after a closing quote/);
  assert.throws(()=>T.parseDelimited('a,b',',',{maxColumns:1}),/columns per row/);
});

test('JSON key sorter preserves nested data and special property names', () => {
  const parsed=JSON.parse('{"z":1,"__proto__":{"x":2},"a":[{"y":3,"b":4}]}');
  const sorted=T.sortJsonKeys(parsed);
  assert.equal(JSON.stringify(sorted),' {"__proto__":{"x":2},"a":[{"b":4,"y":3}],"z":1}'.trim());
});

test('Markdown preview keeps user markup inert and safely encodes link URLs', () => {
  const html=T.markdownToHTML('[safe](https://example.com/search?q=a&next=b)\n\n[x](https://example.com/" onmouseover="alert(1))\n\n<script>alert(1)</script>');
  assert.match(html,/href="https:\/\/example\.com\/search\?q=a&amp;next=b"/);
  assert.doesNotMatch(html,/href="[^"]*"\s+onmouseover=/);
  assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(T.formatMarkdown('  # title  \n\n\n\nparagraph\n```txt\nkeep spaces  \n\n\n```\n'), '  # title\n\n\nparagraph\n```txt\nkeep spaces  \n\n\n```');
});

test('text transforms and safe find/replace behavior', () => {
  assert.equal(T.transform('  A   B  ','collapse-spaces'),' A B ');
  assert.equal(T.transform('first\nsecond','number-lines'),'1. first\n2. second');
  assert.equal(T.transform('Café au lait','slug'),'cafe-au-lait');
  assert.equal(T.transform('e\u0301','normalize-nfc'),'é');
  assert.equal(T.findReplace('cat Cat scatter','cat','dog',{replaceAll:true}).text,'dog dog sdogter');
  assert.equal(T.findReplace('cat Cat scatter','cat','dog',{wholeWord:true}).text,'dog dog scatter');
  assert.throws(()=>T.findReplace('cat','cat','dog',{regex:true,wholeWord:true}),/include word boundaries/);
  assert.throws(()=>T.findReplace('aaaa','(a+)+$','x',{regex:true}),/Nested or ambiguous/);
  assert.throws(()=>T.findReplace('a'.repeat(100001),'a+','x',{regex:true}),/100,000/);
  assert.deepEqual(T.findReplace('cat cat cat','cat','dog',{replaceAll:false}),{text:'dog cat cat',count:1});
  assert.equal(T.transform('before [inside] after','extract-between',{startDelimiter:'[',endDelimiter:']'}),'inside');
  assert.throws(()=>T.decode('html','&constructor;'),/Unsupported named HTML entity/);
  assert.equal(T.transform('A B 7!','alphanumeric'),'AB7');
  assert.throws(()=>T.transform('x'.repeat(10001),'repeat',{count:1000}),/10 million characters/);
  assert.throws(()=>T.findReplace('a'.repeat(10000)+'!', '(a?)*$', 'x', {regex:true}),/Nested or ambiguous/);
});

test('every text transformation family has a working operation', () => {
  const checks = [
    ['upper','abc','ABC'],['lower','ABC','abc'],['title','nexus web tools','Nexus Web Tools'],['sentence','hELLO. wORLD!','Hello. World!'],
    ['toggle','Ab','aB'],['alternate','abcde','AbCdE'],['inverse','abcde','aBcDe'],['trim','  a  ','a'],
    ['collapse-spaces','a   b','a b'],['collapse-whitespace','a\t \nb','a b'],['remove-whitespace','a \tb','ab'],
    ['remove-blank-lines','a\n \nb','a\nb'],['unique-lines','a\na\nb','a\nb'],['normalize-eol','a\r\nb\rc','a\nb\nc'],
    ['tabs-spaces','a\tb','a  b',{tabWidth:2}],['spaces-tabs','a    b','a\tb',{tabWidth:4}],['remove-punctuation','Hi, world!','Hi world'],
    ['remove-numbers','NEXUS 42','NEXUS '],['alphanumeric','A B 7!','AB7'],['reverse-text','A😀é','é😀A'],
    ['reverse-words','one two','two one'],['sort-lines','b\na','a\nb'],['sort-lines-reverse','b\na','b\na'],
    ['reverse-lines','a\nb','b\na'],['number-lines','a\nb','1. a\n2. b'],['prefix-lines','a\nb','> a\n> b',{prefix:'> '}],
    ['suffix-lines','a\nb','a!\nb!',{suffix:'!'}],['remove-line-numbers','1. a\n22) b','a\nb'],
    ['extract-lines','a\nb\nc','b',{start:2,end:2}],['filter-lines','keep\nskip\nkeep','keep\nkeep',{filter:'keep'}],
    ['dedupe-words','one one two','one two'],['slug','Café au lait','cafe-au-lait'],['quote','word','“word”'],['unquote','“word”','word'],
    ['repeat','ab','abab',{count:2}],['add-prefix','word','pre-word',{prefix:'pre-'}],['add-suffix','word','word!',{suffix:'!'}],
    ['remove-prefix','pre-word','word',{prefix:'pre-'}],['remove-suffix','word!','word',{suffix:'!'}],['join-lines','a\nb','a, b'],
    ['split-lines','a,b','a\nb',{separator:','}],['extract-between','a[b]c','b',{startDelimiter:'[',endDelimiter:']'}],
    ['normalize-nfc','é','é'],['normalize-nfd','é','é'],['normalize-nfkc','①','1'],['normalize-nfkd','①','1'],['remove-chars','banana','b',{remove:'an'}]
  ];
  for(const [action,input,expected,options={}] of checks) assert.equal(T.transform(input,action,options),expected,action);
});

test('Unicode inspection, diff modes, and non-destructive detection', () => {
  const rows=T.unicodeRows('A😀',10);
  assert.deepEqual(rows.map(x=>x.codepoint),['U+0041','U+1F600']);
  assert.equal(T.unicodeRows('abcdef',2).length,2);
  assert.equal(T.unicodeRows('\u200B\u200D',10)[0].display,'ZERO WIDTH SPACE');
  assert.equal(T.compare('a\nb','a\nc','line').removed,1);
  assert.equal(T.compare('the cat','the dog','word').added,1);
  assert.equal(T.compare('cat','cut','character').removed,1);
  const detected=T.detect('SGVsbG8=');
  assert.ok(detected.some(x=>x.id==='base64'&&x.decoded==='Hello'));
  assert.ok(T.detect('MZXW6===').some(x=>x.id==='base32'&&x.decoded==='foo'));
  assert.ok(T.detect('48656c6c6f').some(x=>x.id==='hex'&&x.decoded==='Hello'));
  assert.ok(T.detect(T.encode('binary16','OK')).some(x=>x.id==='binary16'&&x.decoded==='OK'));
  assert.ok(T.detect(T.encode('base58check','detect me')).some(x=>x.id==='base58check'&&x.decoded==='detect me'));
  assert.equal(T.transform('Iä','lower'),'iä');
});

test('URL inspection parses locally and never returns embedded credentials', () => {
  const result=T.inspectURL('https://user:secret@example.com:8443/a/b?tag=one&tag=two#part');
  assert.equal(result.parts.Host,'example.com:8443');
  assert.equal(result.parts.Credentials,'Present (redacted)');
  assert.deepEqual(result.params,[['tag','one'],['tag','two']]);
  assert.equal(JSON.stringify(result).includes('secret'),false);
  assert.throws(()=>T.inspectURL('/relative/path'),/absolute URL/);
});
