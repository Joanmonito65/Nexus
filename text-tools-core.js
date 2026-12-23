/* NEXUS Text tools: standards-aware, local-only text operations. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NEXUSTextCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const b32Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const b58Alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const b62Alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const z85Alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.-:+=^!/*?&<>()[]{}@%$#';
  const xxAlphabet = '+-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const originalModes = [
    ['base64','Base64','Standard','UTF-8 bytes; standard Base64 alphabet and padding.'],
    ['hex','Hexadecimal','Standard','UTF-8 bytes in hexadecimal, separated by spaces.'],
    ['url','URL Encoding','Standard','Percent-encoding using encodeURIComponent.'],
    ['html','HTML Entities','Standard','Escapes HTML-sensitive characters; decoding supports common named and numeric entities.'],
    ['unicode','Unicode Escapes','Standard','Readable \\uXXXX and \\u{...} code-point escapes.'],
    ['ascii','ASCII','Standard','Strict 7-bit ASCII character codes; non-ASCII text is rejected.'],
    ['morse','Morse Code','Classical','International Morse; words use / and unsupported characters are reported.'],
    ['binary','Binary','Standard','UTF-8 bytes shown as eight-bit groups.'],
    ['octal','Octal','Standard','UTF-8 bytes shown as three-digit octal groups.'],
    ['base32','Base32','Standard','RFC 4648 Base32 with canonical padding.'],
    ['base58','Base58','Standard','Bitcoin Base58 alphabet over UTF-8 bytes, preserving leading zero bytes.'],
    ['base64url','Base64URL','Standard','RFC 4648 URL-safe Base64; also covers the original “URL-Safe Base64” alias.'],
    ['urlbase64','URL-Safe Base64 (alias)','Aliases','Same RFC 4648 URL-safe Base64 format as Base64URL; retained as a compatibility choice from the uploaded tool.'],
    ['ascii85','ASCII85 (Adobe)','Standard','Adobe ASCII85 with <~ ~> framing and z shorthand.'],
    ['z85','Z85','Standard','ZeroMQ Z85. UTF-8 byte length must be divisible by four.'],
    ['base36','Base36 bytes','Representation','UTF-8 bytes interpreted as a base-36 integer, with leading zero bytes preserved.'],
    ['base62','Base62 bytes','Representation','UTF-8 bytes interpreted as a base-62 integer, with leading zero bytes preserved.'],
    ['base58check','Base58Check','Standard','Bitcoin-style double-SHA-256 checksum; a one-byte version prefix is configurable.'],
    ['hexlegacy','Hex bytes (legacy “BinHex”)','Aliases','The uploaded tool called this BinHex, but it is plain hex—not the Macintosh BinHex 4.0 container format.'],
    ['utf8','UTF-8 Bytes','Standard','Decimal UTF-8 byte values separated by spaces.'],
    ['binary16','UTF-16 Code Units (16-bit)','Representation','Each UTF-16 code unit as 16 bits; this is not IEEE 754 Binary16 floating point.'],
    ['rot13','ROT13','Classical','Reversible letter rotation; educational transformation, not encryption.'],
    ['rot47','ROT47','Classical','Reversible printable-ASCII rotation; educational transformation, not encryption.'],
    ['rot5','ROT5','Classical','Reversible digit rotation; educational transformation, not encryption.'],
    ['rot18','ROT18','Classical','ROT13 letters plus ROT5 digits; educational transformation, not encryption.'],
    ['atbash','Atbash','Classical','Reverses the Latin alphabet; educational transformation, not encryption.'],
    ['caesar','Caesar Cipher','Classical','Configurable letter shift; educational cipher, not secure encryption.'],
    ['vigenere','Vigenère Cipher','Classical','Configurable alphabetic key; educational cipher, not secure encryption.'],
    ['reverse','Reverse Text','Transform','Reverses Unicode grapheme clusters.'],
    ['substitution','Substitution Cipher','Classical','Configurable 26-letter substitution alphabet; educational cipher, not secure encryption.'],
    ['baconian','Baconian Cipher','Classical','Five-bit A/B representation of A–Z; spaces are represented as /.'],
    ['railfence','Rail Fence Cipher','Classical','Configurable rail count; preserves all Unicode characters.'],
    ['polybius','Polybius Square','Classical','5×5 Latin square with I/J combined; coordinates are separated clearly.'],
    ['studly','Studly Caps','Transform','Alternates upper/lower case across letters; decode normalizes to lowercase and is lossy.'],
    ['studlylower','Studly Lower','Transform','Alternates lower/upper case across letters; decode normalizes to lowercase and is lossy.'],
    ['uuencode','UUencode','Standard','Classic framed UUencode with 45-byte lines and strict validation.'],
    ['xxencode','XXencode','Standard','Classic framed XXencode with its own alphabet and strict validation.']
  ].map(([id,label,category,description]) => ({id,label,category,description}));

  const fail = message => { throw new Error(message); };
  const bytesToText = bytes => {
    try { return decoder.decode(bytes); }
    catch { return fail('The decoded bytes are not valid UTF-8 text.'); }
  };
  const toBase64 = bytes => {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  };
  const fromBase64 = value => {
    const s = String(value).replace(/\s+/g, '');
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s)) fail('Malformed Base64: check the alphabet, padding, and length.');
    if (typeof Buffer !== 'undefined') return Uint8Array.from(Buffer.from(s, 'base64'));
    const bin = atob(s);
    return Uint8Array.from(bin, c => c.charCodeAt(0));
  };
  const toBase64Url = bytes => toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const fromBase64Url = value => {
    const s = String(value).trim();
    if (!/^[A-Za-z0-9_-]*={0,2}$/.test(s) || s.includes('=') && s.indexOf('=') < s.length - 2) fail('Malformed Base64URL input.');
    const raw = s.replace(/=+$/, '');
    if (raw.length % 4 === 1) fail('Base64URL length cannot be one more than a multiple of four.');
    return fromBase64(raw.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - raw.length % 4) % 4));
  };
  const hexEncode = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ');
  const hexDecode = value => {
    let s = String(value).trim().replace(/^0x/i, '').replace(/0x/gi, '').replace(/[\s,:_-]/g, '');
    if (!s) return new Uint8Array();
    if (!/^[a-f\d]+$/i.test(s) || s.length % 2) fail('Malformed hexadecimal: provide complete pairs of hex digits.');
    return Uint8Array.from(s.match(/../g), pair => parseInt(pair, 16));
  };
  const encodeBase32 = bytes => {
    let out = '', buffer = 0, bits = 0;
    for (const byte of bytes) {
      buffer = (buffer << 8) | byte; bits += 8;
      while (bits >= 5) { bits -= 5; out += b32Alphabet[(buffer >>> bits) & 31]; }
    }
    if (bits) out += b32Alphabet[(buffer << (5 - bits)) & 31];
    return out.padEnd(Math.ceil(out.length / 8) * 8, '=');
  };
  const decodeBase32 = value => {
    const s = String(value).toUpperCase().replace(/\s+/g, '');
    if (!s) return new Uint8Array();
    if (!/^[A-Z2-7]+=*$/.test(s)) fail('Malformed Base32: use letters A–Z, digits 2–7, and optional trailing padding.');
    const raw = s.replace(/=+$/, '');
    const pad = s.length - raw.length;
    if (pad && (s.length % 8 !== 0 || ![1,3,4,6].includes(pad))) fail('Invalid Base32 padding.');
    if (![0,2,4,5,7].includes(raw.length % 8)) fail('Invalid Base32 length.');
    let buffer = 0, bits = 0; const out = [];
    for (const c of raw) {
      buffer = (buffer << 5) | b32Alphabet.indexOf(c); bits += 5;
      if (bits >= 8) { bits -= 8; out.push((buffer >>> bits) & 255); }
    }
    if (bits && (buffer & ((1 << bits) - 1))) fail('Non-zero unused bits make this Base32 input non-canonical.');
    return Uint8Array.from(out);
  };
  const bytesToBigInt = bytes => bytes.reduce((n, b) => (n << 8n) | BigInt(b), 0n);
  const bigIntToBytes = (num, leadingZeros = 0) => {
    const tail = [];
    while (num > 0n) { tail.push(Number(num & 255n)); num >>= 8n; }
    tail.reverse();
    return Uint8Array.from([...Array(leadingZeros).fill(0), ...tail]);
  };
  const encodeRadix = (bytes, alphabet) => {
    if (!bytes.length) return '';
    let zeros = 0; while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
    let n = bytesToBigInt(bytes); let out = '';
    while (n > 0n) { const r = Number(n % BigInt(alphabet.length)); out = alphabet[r] + out; n /= BigInt(alphabet.length); }
    return alphabet[0].repeat(zeros) + out;
  };
  const decodeRadix = (value, alphabet) => {
    const s = String(value).trim(); if (!s) return new Uint8Array();
    const index = new Map(Array.from(alphabet, (c, i) => [c, BigInt(i)]));
    let n = 0n;
    for (const c of s) { if (!index.has(c)) fail(`Invalid character “${c}” for this base.`); n = n * BigInt(alphabet.length) + index.get(c); }
    let zeros = 0; while (zeros < s.length && s[zeros] === alphabet[0]) zeros++;
    const out = bigIntToBytes(n);
    return Uint8Array.from([...Array(zeros).fill(0), ...(n === 0n ? [] : out)]);
  };

  // Small synchronous SHA-256 implementation keeps Base58Check usable offline and from file://.
  const sha256 = input => {
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const rotr = (x,n) => (x >>> n) | (x << (32-n));
    const bitLen = BigInt(input.length) * 8n;
    const padded = Array.from(input); padded.push(0x80); while (padded.length % 64 !== 56) padded.push(0);
    for (let i=7;i>=0;i--) padded.push(Number((bitLen >> BigInt(i*8)) & 255n));
    let H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    for(let off=0;off<padded.length;off+=64){
      const w=new Uint32Array(64);
      for(let i=0;i<16;i++){const p=off+i*4;w[i]=((padded[p]<<24)|(padded[p+1]<<16)|(padded[p+2]<<8)|padded[p+3])>>>0;}
      for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2],s0=rotr(a,7)^rotr(a,18)^(a>>>3),s1=rotr(b,17)^rotr(b,19)^(b>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}
      let [a,b,c,d,e,f,g,h]=H;
      for(let i=0;i<64;i++){const S1=rotr(e,6)^rotr(e,11)^rotr(e,25),ch=(e&f)^(~e&g),t1=(h+S1+ch+K[i]+w[i])>>>0,S0=rotr(a,2)^rotr(a,13)^rotr(a,22),maj=(a&b)^(a&c)^(b&c),t2=(S0+maj)>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
      H=H.map((v,i)=>(v+[a,b,c,d,e,f,g,h][i])>>>0);
    }
    const result=new Uint8Array(32);H.forEach((n,i)=>{result[i*4]=n>>>24;result[i*4+1]=n>>>16;result[i*4+2]=n>>>8;result[i*4+3]=n;});return result;
  };
  const doubleSha256 = bytes => sha256(sha256(bytes));
  const encodeBase58Check = (bytes, version=0) => {
    if (!Number.isInteger(version)||version<0||version>255) fail('Base58Check version must be a whole byte from 0 to 255.');
    const body=Uint8Array.from([version,...bytes]); const checksum=doubleSha256(body).slice(0,4);
    return encodeRadix(Uint8Array.from([...body,...checksum]),b58Alphabet);
  };
  const decodeBase58Check = value => {
    const all=decodeRadix(value,b58Alphabet);if(all.length<5)fail('Base58Check payload is too short to contain a version and checksum.');
    const body=all.slice(0,-4),sum=all.slice(-4),expected=doubleSha256(body).slice(0,4);
    if(sum.some((b,i)=>b!==expected[i]))fail('Base58Check checksum does not match; the input may be damaged or not Base58Check.');
    return {version:body[0],payload:bytesToText(body.slice(1))};
  };

  const morse = {
    A:'.-',B:'-...',C:'-.-.',D:'-..',E:'.',F:'..-.',G:'--.',H:'....',I:'..',J:'.---',K:'-.-',L:'.-..',M:'--',N:'-.',O:'---',P:'.--.',Q:'--.-',R:'.-.',S:'...',T:'-',U:'..-',V:'...-',W:'.--',X:'-..-',Y:'-.--',Z:'--..',
    0:'-----',1:'.----',2:'..---',3:'...--',4:'....-',5:'.....',6:'-....',7:'--...',8:'---..',9:'----.',
    '.':'.-.-.-',',':'--..--','?':'..--..',"'":'.----.','!':'-.-.--','/':'-..-.','(':'-.--.',')':'-.--.-','&':'.-...',':':'---...',';':'-.-.-.','=':'-...-','+':'.-.-.','-':'-....-','_':'..--.-','"':'.-..-.','$':'...-..-','@':'.--.-.'
  };
  const encodeMorse = text => Array.from(text.toUpperCase(), c => {
    if (c === ' ') return '/'; if (!morse[c]) fail(`Morse Code does not support “${c}”.`); return morse[c];
  }).join(' ').replace(/\s+\/\s+/g,' / ');
  const decodeMorse = text => {
    const reverse=Object.fromEntries(Object.entries(morse).map(([c,code])=>[code,c]));
    return String(text).trim().split(/\s*\/\s*/).map(word=>word.trim()?word.trim().split(/\s+/).map(code=>{if(!reverse[code])fail(`Unknown Morse sequence “${code}”.`);return reverse[code];}).join(''):'').join(' ');
  };
  const rotate = (text, shift, regex=/[A-Za-z]/g, modulus=26) => String(text).replace(regex,c=>{
    const upper=c===c.toUpperCase(),base=upper?65:97;return String.fromCharCode(base+((c.charCodeAt(0)-base+shift)%modulus+modulus)%modulus);
  });
  const mapCase = (text, mode) => {
    let upper=mode==='studly';
    return Array.from(text, c=>{if(!/\p{L}/u.test(c))return c;const out=upper?c.toLocaleUpperCase():c.toLocaleLowerCase();upper=!upper;return out;}).join('');
  };
  const caesar = (text, shift) => rotate(text, ((Number(shift)||0)%26+26)%26);
  const vigenere = (text,key,reverse=false) => {
    const shifts=Array.from(String(key||'').toUpperCase()).filter(c=>/[A-Z]/.test(c)).map(c=>c.charCodeAt(0)-65);
    if(!shifts.length)fail('Enter a Vigenère key containing at least one A–Z letter.');
    let i=0;return String(text).replace(/[A-Za-z]/g,c=>{const k=shifts[i++%shifts.length]*(reverse?-1:1),base=c<='Z'?65:97;return String.fromCharCode(base+((c.charCodeAt(0)-base+k)%26+26)%26);});
  };
  const substitution = (text,key,reverse=false) => {
    const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ',cipher=String(key||'').toUpperCase();
    if(cipher.length!==26||new Set(cipher).size!==26||!/^[A-Z]+$/.test(cipher))fail('The substitution alphabet must contain each A–Z letter exactly once.');
    const from=reverse?cipher:alphabet,to=reverse?alphabet:cipher;
    return String(text).replace(/[A-Za-z]/g,c=>{const i=from.indexOf(c.toUpperCase()),mapped=to[i];return c===c.toUpperCase()?mapped:mapped.toLowerCase();});
  };
  const rails = (text,count,reverse=false) => {
    const chars=Array.from(text),n=Number(count||3);if(!Number.isInteger(n)||n<2||n>100)fail('Rail Fence needs a whole number of rails from 2 to 100.');if(n>=chars.length)return chars.join('');
    const path=[];let rail=0,dir=1;for(let i=0;i<chars.length;i++){path.push(rail);rail+=dir;if(rail===0||rail===n-1)dir*=-1;}
    if(!reverse){const rows=Array.from({length:n},()=>[]);chars.forEach((c,i)=>rows[path[i]].push(c));return rows.flat().join('');}
    const counts=Array(n).fill(0);path.forEach(r=>counts[r]++);const rows=[];let at=0;for(const size of counts){rows.push(chars.slice(at,at+size));at+=size;}const positions=Array(n).fill(0);return path.map(r=>rows[r][positions[r]++]).join('');
  };
  const encodePolybius = text => {
    const alphabet='ABCDEFGHIKLMNOPQRSTUVWXYZ';return Array.from(text.toUpperCase(),c=>{if(c===' ')return '/';if(c==='J')c='I';const i=alphabet.indexOf(c);if(i<0)fail(`Polybius Square does not support “${c}”.`);return `${Math.floor(i/5)+1}${i%5+1}`;}).join(' ');
  };
  const decodePolybius = text => {
    const alphabet='ABCDEFGHIKLMNOPQRSTUVWXYZ';return String(text).trim().split(/\s+/).map(token=>{if(token==='/')return ' ';if(!/^[1-5][1-5]$/.test(token))fail(`Invalid Polybius coordinate “${token}”. Use row/column pairs from 11 to 55.`);return alphabet[(Number(token[0])-1)*5+Number(token[1])-1];}).join('');
  };
  const encodeBacon = text => Array.from(text.toUpperCase(),c=>{if(c===' ')return '/';if(!/[A-Z]/.test(c))fail('Baconian mode accepts letters and spaces only.');return (c.charCodeAt(0)-65).toString(2).padStart(5,'0').replace(/0/g,'A').replace(/1/g,'B');}).join(' ');
  const decodeBacon = text => String(text).trim().split(/\s+/).map(token=>{if(token==='/')return ' ';if(!/^[AB]{5}$/i.test(token))fail(`Invalid Baconian group “${token}”; each letter must have five A/B symbols.`);const n=parseInt(token.replace(/A/gi,'0').replace(/B/gi,'1'),2);if(n>25)fail(`Baconian group “${token}” is outside A–Z.`);return String.fromCharCode(65+n);}).join('');

  const encodeAscii85 = bytes => {
    let out='<~';
    for(let i=0;i<bytes.length;i+=4){const chunk=bytes.slice(i,i+4),len=chunk.length;let n=0n;for(let j=0;j<4;j++)n=(n<<8n)|BigInt(chunk[j]||0);if(len===4&&n===0n){out+='z';continue;}const digits=Array(5);for(let j=4;j>=0;j--){digits[j]=Number(n%85n)+33;n/=85n;}out+=String.fromCharCode(...digits.slice(0,len+1));}
    return out+'~>';
  };
  const decodeAscii85 = value => {
    let s=String(value).trim();if(s.startsWith('<~'))s=s.slice(2);if(s.endsWith('~>'))s=s.slice(0,-2);s=s.replace(/\s+/g,'');const out=[];let chunk=[];
    const flush=last=>{if(!chunk.length)return;if(chunk.length===1)fail('ASCII85 final group cannot contain a single digit.');const original=chunk.length;while(chunk.length<5)chunk.push(84);let n=0n;for(const x of chunk)n=n*85n+BigInt(x);if(n>0xffffffffn)fail('ASCII85 group exceeds 32 bits.');const bytes=[Number(n>>24n&255n),Number(n>>16n&255n),Number(n>>8n&255n),Number(n&255n)];out.push(...bytes.slice(0,last?original-1:4));chunk=[];};
    for(const c of s){if(c==='z'){if(chunk.length)fail('ASCII85 z shorthand is only valid between complete groups.');out.push(0,0,0,0);continue;}const code=c.charCodeAt(0);if(code<33||code>117)fail(`Invalid ASCII85 character “${c}”.`);chunk.push(code-33);if(chunk.length===5)flush(false);}
    if(chunk.length)flush(true);return bytesToText(Uint8Array.from(out));
  };
  const encodeZ85 = bytes => {
    if(bytes.length%4)fail(`Z85 requires UTF-8 input length divisible by four; this text is ${bytes.length} bytes. Add/remove text or use another byte encoding.`);
    let out='';for(let i=0;i<bytes.length;i+=4){let n=BigInt(bytes[i])*16777216n+BigInt(bytes[i+1])*65536n+BigInt(bytes[i+2])*256n+BigInt(bytes[i+3]);const block=Array(5);for(let j=4;j>=0;j--){block[j]=z85Alphabet[Number(n%85n)];n/=85n;}out+=block.join('');}return out;
  };
  const decodeZ85 = value => {const s=String(value).trim();if(s.length%5)fail('Z85 input length must be divisible by five.');const out=[];for(let i=0;i<s.length;i+=5){let n=0n;for(const c of s.slice(i,i+5)){const x=z85Alphabet.indexOf(c);if(x<0)fail(`Invalid Z85 character “${c}”.`);n=n*85n+BigInt(x);}if(n>0xffffffffn)fail('Z85 block exceeds 32 bits.');out.push(Number(n>>24n&255n),Number(n>>16n&255n),Number(n>>8n&255n),Number(n&255n));}return bytesToText(Uint8Array.from(out));};

  const uuValue = b => b===0?96:b+32;
  const uuEncode = bytes => {
    const lines=['begin 644 nexus.txt'];
    for(let i=0;i<bytes.length;i+=45){
      const chunk=bytes.slice(i,i+45);let line=String.fromCharCode(uuValue(chunk.length));
      for(let j=0;j<chunk.length;j+=3){const a=chunk[j],b=chunk[j+1]||0,c=chunk[j+2]||0,vals=[a>>2,((a&3)<<4)|(b>>4),((b&15)<<2)|(c>>6),c&63];line+=vals.map(uuValue).map(x=>String.fromCharCode(x)).join('');}
      lines.push(line);
    }
    lines.push('`','end');return lines.join('\n');
  };
  const xxValue = n => xxAlphabet[n&63];
  const xxEncode = bytes => {
    const lines=['begin 644 nexus.txt'];
    for(let i=0;i<bytes.length;i+=45){
      const chunk=bytes.slice(i,i+45);let line=xxValue(chunk.length);
      for(let j=0;j<chunk.length;j+=3){const a=chunk[j],b=chunk[j+1]||0,c=chunk[j+2]||0;line+=xxValue(a>>2)+xxValue(((a&3)<<4)|(b>>4))+xxValue(((b&15)<<2)|(c>>6))+xxValue(c&63);}
      lines.push(line);
    }
    lines.push(xxValue(0),'end');return lines.join('\n');
  };
  const decodeFramed = (value,kind) => {
    const lines=String(value).replace(/\r/g,'').split('\n').map(x=>x.trimEnd());
    if(!/^begin\s+[0-7]{3}\s+/.test(lines[0]||'')||lines.at(-1)!=='end')fail(`${kind} needs a “begin 644 filename” header and an end line.`);
    const decodeVal=c=>kind==='UUencode'?(c==='`'||c===' '?0:c.charCodeAt(0)-32):xxAlphabet.indexOf(c),bytes=[];let ended=false;
    for(const line of lines.slice(1,-1)){
      if(!line)continue;const count=decodeVal(line[0]);
      if(count===0){if(line.length>1)fail(`${kind} terminator must not contain data.`);ended=true;continue;}
      if(ended)fail(`${kind} contains data after its zero-length terminator.`);
      if(count<0||count>45)fail(`Invalid ${kind} line length.`);
      const encoded=line.slice(1);if(encoded.length!==Math.ceil(count/3)*4)fail(`Invalid ${kind} line: expected ${Math.ceil(count/3)*4} encoded characters.`);
      const vals=Array.from(encoded,decodeVal);if(vals.some((x,i)=>x<0||x>63||(kind==='UUencode'&&(encoded.charCodeAt(i)<32||encoded.charCodeAt(i)>96))))fail(`Invalid ${kind} data character.`);
      const row=[];for(let i=0;i<vals.length;i+=4){const [a,b,c,d]=vals.slice(i,i+4);row.push((a<<2)|(b>>4),((b&15)<<4)|(c>>2),((c&3)<<6)|d);}bytes.push(...row.slice(0,count));
    }
    if(!ended)fail(`${kind} is missing its zero-length terminator.`);
    return bytesToText(Uint8Array.from(bytes));
  };
  const htmlEsc = text => String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const htmlEntities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0',copy:'©',reg:'®',trade:'™',mdash:'—',ndash:'–',hellip:'…',euro:'€',pound:'£',yen:'¥',cent:'¢',laquo:'«',raquo:'»',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',bull:'•',times:'×',divide:'÷',plusmn:'±'};
  const htmlUnesc = text => String(text).replace(/&(#(?:x[\da-f]+|\d+)|[a-z][a-z\d]+);/gi,(all,entity)=>{
    if(entity[0]==='#'){const hex=entity[1]?.toLowerCase()==='x',n=parseInt(entity.slice(hex?2:1),hex?16:10);if(!Number.isFinite(n)||n<0||n>0x10ffff||n>=0xd800&&n<=0xdfff)fail(`Invalid HTML character reference “${all}”.`);return String.fromCodePoint(n);}
    if(!Object.prototype.hasOwnProperty.call(htmlEntities,entity.toLowerCase()))fail(`Unsupported named HTML entity “${all}”. Use a numeric entity or a common named entity.`);return htmlEntities[entity.toLowerCase()];
  });
  const xmlEsc = text => String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const xmlUnesc = text => {
    const s=String(text);let out='',i=0;
    while(i<s.length){if(s[i]!=='&'){out+=s[i++];continue;}const end=s.indexOf(';',i+1);if(end<0)fail('Malformed XML entity: every ampersand must begin a complete named or numeric entity.');const entity=s.slice(i+1,end);let value;
      if(entity==='amp')value='&';else if(entity==='lt')value='<';else if(entity==='gt')value='>';else if(entity==='quot')value='"';else if(entity==='apos')value="'";
      else if(/^#(?:x[\da-f]+|\d+)$/i.test(entity)){const n=parseInt(entity[1]?.toLowerCase()==='x'?entity.slice(2):entity.slice(1),entity[1]?.toLowerCase()==='x'?16:10);if(!Number.isFinite(n)||!(n===9||n===10||n===13||n>=0x20&&n<=0xd7ff||n>=0xe000&&n<=0xfffd||n>=0x10000&&n<=0x10ffff))fail(`Invalid XML character reference “&${entity};”.`);value=String.fromCodePoint(n);}
      else fail(`Unsupported XML entity “&${entity};”. Only the five predefined names and valid numeric references are supported.`);
      out+=value;i=end+1;
    }
    return out;
  };
  const markupConvert = (mode,text) => {
    if(mode==='html-escape')return htmlEsc(text);if(mode==='html-unescape')return htmlUnesc(text);
    if(mode==='xml-escape')return xmlEsc(text);if(mode==='xml-unescape')return xmlUnesc(text);
    fail(`Unknown markup operation “${mode}”.`);
  };
  const formatMarkdown = text => {
    const source=String(text);if(source.length>2000000)fail('Markdown formatting is limited to 2,000,000 characters.');const lines=source.replace(/\r\n?/g,'\n').split('\n'),out=[];let fence=null,pendingBlank=0;
    for(const line of lines){
      const marker=/^ {0,3}(`{3,}|~{3,})/.exec(line);
      if(marker){while(pendingBlank-- >0)out.push('');pendingBlank=0;if(!fence)fence={char:marker[1][0],length:marker[1].length};else if(marker[1][0]===fence.char&&marker[1].length>=fence.length)fence=null;out.push(line);continue;}
      if(fence){out.push(line);continue;}
      const clean=line.replace(/[\t ]+$/g,'');if(!clean.trim()){pendingBlank=Math.min(2,pendingBlank+1);continue;}
      while(pendingBlank-- >0)out.push('');pendingBlank=0;const heading=/^( {0,3}#{1,6})[ \t]*(.*?)[ \t]*#*[ \t]*$/.exec(clean);out.push(heading?`${heading[1]} ${heading[2].trim()}`:clean);
    }
    return out.join('\n').replace(/^\n+|\n+$/g,'');
  };
  const markdownInline = source => {
    const original=String(source);let nonce='NEXUSCODETOKEN';while(original.includes(nonce))nonce+='X';const tokens=[];
    const token=(kind,value)=>{const key=`\uE000${nonce}${kind}${tokens.length}\uE001`;tokens.push({kind,value});return key;};
    let line=original.replace(/`([^`\n]+)`/g,(_,value)=>token('C',value));
    line=line.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/gi,(all,label,rawUrl)=>{
      try{const parsed=new URL(rawUrl);if(!['http:','https:','mailto:'].includes(parsed.protocol))return all;const href=htmlEsc(parsed.href);return token('L',`<a href="${href}" target="_blank" rel="noopener noreferrer">${htmlEsc(label)}</a>`);}catch{return all;}
    });
    line=htmlEsc(line);
    line=line.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/__(.+?)__/g,'<strong>$1</strong>').replace(/~~(.+?)~~/g,'<del>$1</del>').replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g,'<em>$1</em>').replace(/(?<!_)_([^_\n]+)_(?!_)/g,'<em>$1</em>');
    const pattern=new RegExp(`\\uE000${nonce}([CL])(\\d+)\\uE001`,'g');for(let pass=0;pass<=tokens.length;pass++){const next=line.replace(pattern,(_,kind,i)=>{const entry=tokens[Number(i)];return kind==='C'?`<code>${htmlEsc(entry?.value??'')}</code>`:entry?.value??'';});if(next===line)break;line=next;}return line;
  };
  const markdownToHTML = text => {
    const source=String(text);if(source.length>250000)fail('Markdown preview is limited to 250,000 characters. Shorten the document to render a preview.');
    const lines=source.replace(/\r\n?/g,'\n').split('\n'),html=[];let paragraph=[],listTag='',quote=[];
    const flushParagraph=()=>{if(paragraph.length){html.push(`<p>${paragraph.map(markdownInline).join('<br>')}</p>`);paragraph=[];}};
    const closeList=()=>{if(listTag){html.push(`</${listTag}>`);listTag='';}};
    const flushQuote=()=>{if(quote.length){html.push(`<blockquote>${quote.map(row=>`<p>${markdownInline(row)}</p>`).join('')}</blockquote>`);quote=[];}};
    for(let i=0;i<lines.length;i++){
      const line=lines[i],fence=/^ {0,3}(`{3,}|~{3,})/.exec(line);
      if(fence){flushParagraph();closeList();flushQuote();const marker=fence[1],code=[];i++;while(i<lines.length&&!new RegExp(`^ {0,3}${marker[0]}{${marker.length},}\\s*$`).test(lines[i]))code.push(lines[i++]);html.push(`<pre><code>${htmlEsc(code.join('\n'))}</code></pre>`);continue;}
      if(!line.trim()){flushParagraph();closeList();flushQuote();continue;}
      const heading=/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
      if(heading){flushParagraph();closeList();flushQuote();const level=heading[1].length;html.push(`<h${level}>${markdownInline(heading[2])}</h${level}>`);continue;}
      if(/^ {0,3}(?:---+|___+|\*\*\*+)\s*$/.test(line)){flushParagraph();closeList();flushQuote();html.push('<hr>');continue;}
      const item=/^\s{0,3}(?:[-+*]\s+|\d+[.)]\s+)(.*)$/.exec(line);
      if(item){flushParagraph();flushQuote();const tag=/^\s{0,3}\d+[.)]\s+/.test(line)?'ol':'ul';if(listTag!==tag){closeList();listTag=tag;html.push(`<${tag}>`);}html.push(`<li>${markdownInline(item[1])}</li>`);continue;}
      const quoted=/^\s{0,3}>\s?(.*)$/.exec(line);
      if(quoted){flushParagraph();closeList();quote.push(quoted[1]);continue;}
      flushQuote();closeList();paragraph.push(line);
    }
    flushParagraph();closeList();flushQuote();
    return html.join('\n');
  };
  const encodeUnicode = text => Array.from(text,c=>{const n=c.codePointAt(0);return n<=0xffff?'\\u'+n.toString(16).padStart(4,'0'):'\\u{'+n.toString(16)+'}';}).join('');
  const decodeUnicode = text => {
    const s=String(text);let out='',i=0;while(i<s.length){if(s[i]!=='\\'){out+=s[i++];continue;}const m=/^\\u(?:\{([\da-fA-F]{1,6})\}|([\da-fA-F]{4}))|^\\x([\da-fA-F]{2})/.exec(s.slice(i));if(!m)fail(`Invalid Unicode escape near “${s.slice(i,i+12)}”.`);const hex=m[1]||m[2]||m[3],n=parseInt(hex,16);if(n>0x10ffff||n>=0xd800&&n<=0xdfff&&m[1])fail('Unicode code-point escape is outside the valid scalar range.');out+=m[3]?String.fromCharCode(n):m[1]?String.fromCodePoint(n):String.fromCharCode(n);i+=m[0].length;}return out;
  };
  const parseByteList = (text,radix,width,label) => {
    const parts=String(text).trim().split(/[\s,;]+/).filter(Boolean);if(!parts.length)return new Uint8Array();const max=radix===2?255:radix===8?255:255;return Uint8Array.from(parts.map(p=>{if(!(radix===2?/^[01]+$/:radix===8?/^[0-7]+$/:/^\d+$/).test(p))fail(`Invalid ${label} byte “${p}”.`);const n=parseInt(p,radix);if(n<0||n>max||(width&&p.length>width))fail(`${label} values must fit in one byte.`);return n;}));
  };
  const encodeFormat = (format,text,options={}) => {
    const id=({urlbase64:'base64url',binhex:'hexlegacy','hex-legacy':'hexlegacy'})[format]||format,s=String(text??''),bytes=encoder.encode(s);
    switch(id){
      case 'base64':return toBase64(bytes);
      case 'base64url':return toBase64Url(bytes);
      case 'hex':return hexEncode(bytes);
      case 'hexlegacy':return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
      case 'utf8':return Array.from(bytes).join(' ');
      case 'binary':return Array.from(bytes,b=>b.toString(2).padStart(8,'0')).join(' ');
      case 'octal':return Array.from(bytes,b=>b.toString(8).padStart(3,'0')).join(' ');
      case 'url':return encodeURIComponent(s);
      case 'html':return htmlEsc(s);
      case 'unicode':return encodeUnicode(s);
      case 'ascii':{const cps=Array.from(s,c=>c.codePointAt(0));if(cps.some(n=>n>127))fail('ASCII only supports code points 0–127. Use UTF-8 Bytes or another encoding for Unicode text.');return cps.join(' ');}
      case 'morse':return encodeMorse(s);
      case 'base32':return encodeBase32(bytes);
      case 'base58':return encodeRadix(bytes,b58Alphabet);
      case 'base36':return encodeRadix(bytes,'0123456789abcdefghijklmnopqrstuvwxyz');
      case 'base62':return encodeRadix(bytes,b62Alphabet);
      case 'base58check':return encodeBase58Check(bytes,Number(options.version??0));
      case 'ascii85':return encodeAscii85(bytes);
      case 'z85':return encodeZ85(bytes);
      case 'binary16':{let out=[];for(let i=0;i<s.length;i++)out.push(s.charCodeAt(i).toString(2).padStart(16,'0'));return out.join(' ');}
      case 'rot13':return rotate(s,13);
      case 'rot47':return s.replace(/[!-~]/g,c=>String.fromCharCode(33+((c.charCodeAt(0)-33+47)%94)));
      case 'rot5':return s.replace(/[0-9]/g,c=>String.fromCharCode(48+((c.charCodeAt(0)-48+5)%10)));
      case 'rot18':return rotate(s,13).replace(/[0-9]/g,c=>String.fromCharCode(48+((c.charCodeAt(0)-48+5)%10)));
      case 'atbash':return s.replace(/[A-Z]/g,c=>String.fromCharCode(90-(c.charCodeAt(0)-65))).replace(/[a-z]/g,c=>String.fromCharCode(122-(c.charCodeAt(0)-97)));
      case 'caesar':return caesar(s,Number(options.shift??3));
      case 'vigenere':return vigenere(s,options.key,false);
      case 'reverse':return reverseGraphemes(s);
      case 'substitution':return substitution(s,options.alphabet||'QWERTYUIOPASDFGHJKLZXCVBNM');
      case 'baconian':return encodeBacon(s);
      case 'railfence':return rails(s,options.rails??3,false);
      case 'polybius':return encodePolybius(s);
      case 'studly':return mapCase(s,'studly');
      case 'studlylower':return mapCase(s,'studlylower');
      case 'uuencode':return uuEncode(bytes);
      case 'xxencode':return xxEncode(bytes);
      default:fail(`Unsupported text format “${format}”.`);
    }
  };
  const decodeFormat = (format,value,options={}) => {
    const id=({urlbase64:'base64url',binhex:'hexlegacy','hex-legacy':'hexlegacy'})[format]||format,s=String(value??'');
    switch(id){
      case 'base64':return bytesToText(fromBase64(s));
      case 'base64url':return bytesToText(fromBase64Url(s));
      case 'hex':case 'hexlegacy':return bytesToText(hexDecode(s));
      case 'utf8':return bytesToText(parseByteList(s,10,null,'UTF-8 decimal'));
      case 'binary':return bytesToText(parseByteList(s,2,8,'Binary'));
      case 'octal':return bytesToText(parseByteList(s,8,3,'Octal'));
      case 'url':try{return decodeURIComponent(s);}catch{ return fail('Malformed URL encoding: check each percent escape and UTF-8 sequence.'); }
      case 'html':return htmlUnesc(s);
      case 'unicode':return decodeUnicode(s);
      case 'ascii':{const parts=s.trim()?s.trim().split(/[\s,;]+/):[];return parts.map(p=>{if(!/^\d{1,3}$/.test(p)||Number(p)>127)fail(`Invalid ASCII value “${p}”; values must be 0–127.`);return String.fromCharCode(Number(p));}).join('');}
      case 'morse':return decodeMorse(s);
      case 'base32':return bytesToText(decodeBase32(s));
      case 'base58':return bytesToText(decodeRadix(s,b58Alphabet));
      case 'base36':return bytesToText(decodeRadix(s,'0123456789abcdefghijklmnopqrstuvwxyz'));
      case 'base62':return bytesToText(decodeRadix(s,b62Alphabet));
      case 'base58check':{const d=decodeBase58Check(s);return d.payload;}
      case 'ascii85':return decodeAscii85(s);
      case 'z85':return decodeZ85(s);
      case 'binary16':{const parts=s.trim()?s.trim().split(/[\s,;]+/):[];return parts.map(p=>{if(!/^[01]{16}$/.test(p))fail(`Invalid 16-bit code unit “${p}”.`);return String.fromCharCode(parseInt(p,2));}).join('');}
      case 'rot13':return rotate(s,13);
      case 'rot47':return s.replace(/[!-~]/g,c=>String.fromCharCode(33+((c.charCodeAt(0)-33+47)%94)));
      case 'rot5':return s.replace(/[0-9]/g,c=>String.fromCharCode(48+((c.charCodeAt(0)-48+5)%10)));
      case 'rot18':return rotate(s,13).replace(/[0-9]/g,c=>String.fromCharCode(48+((c.charCodeAt(0)-48+5)%10)));
      case 'atbash':return encodeFormat('atbash',s,options);
      case 'caesar':return caesar(s,-Number(options.shift??3));
      case 'vigenere':return vigenere(s,options.key,true);
      case 'reverse':return reverseGraphemes(s);
      case 'substitution':return substitution(s,options.alphabet||'QWERTYUIOPASDFGHJKLZXCVBNM',true);
      case 'baconian':return decodeBacon(s);
      case 'railfence':return rails(s,options.rails??3,true);
      case 'polybius':return decodePolybius(s);
      case 'studly':case 'studlylower':return s.toLocaleLowerCase();
      case 'uuencode':return decodeFramed(s,'UUencode');
      case 'xxencode':return decodeFramed(s,'XXencode');
      default:fail(`Unsupported text format “${format}”.`);
    }
  };
  const reverseGraphemes = text => {
    if (typeof Intl!=='undefined'&&Intl.Segmenter){const seg=new Intl.Segmenter(undefined,{granularity:'grapheme'});return Array.from(seg.segment(String(text)),x=>x.segment).reverse().join('');}
    return Array.from(String(text)).reverse().join('');
  };
  const convertFormat = (from,to,value,options={}) => {
    if(!from||!to)fail('Choose both a source format and a target format.');
    const decoded=decodeFormat(from,value,options);
    return encodeFormat(to,decoded,options);
  };

  const wordsOf = text => String(text).match(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu)||[];
  const findDuplicates = (text,{mode='line',caseSensitive=false,trimWhitespace=true,limit=500}={}) => {
    const source=String(text);if(source.length>2000000)fail('Duplicate checking is limited to 2,000,000 characters. Shorten the input and try again.');
    if(!['line','paragraph','word'].includes(mode))fail('Choose lines, paragraphs, or words for duplicate checking.');
    if(!source)return {mode,units:0,unique:0,duplicateGroups:0,extraOccurrences:0,duplicates:[],truncated:false};
    const groups=new Map(),maxUnits=250000;let units=0;
    const add=(value,position)=>{units++;if(units>maxUnits)fail('Duplicate checking is limited to 250,000 lines, paragraphs, or words per operation.');const display=mode==='word'?value:(trimWhitespace?value.replace(/\s+/gu,' ').trim():value),key=caseSensitive?display:display.toLocaleLowerCase();if(!key)return;const group=groups.get(key)||{text:display,count:0,positions:[]};group.count++;group.positions.push(position);groups.set(key,group);};
    if(mode==='word'){const re=/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu;let match;while((match=re.exec(source)))add(match[0],units+1);}
    else if(mode==='line'){let start=0,position=1;for(let i=0;i<=source.length;i++){if(i===source.length||source[i]==='\r'||source[i]==='\n'){add(source.slice(start,i),position++);if(source[i]==='\r'&&source[i+1]==='\n')i++;start=i+1;}}}
    else {const normalized=source.replace(/\r\n?/g,'\n');let breaks=0;for(const ch of normalized)if(ch==='\n'&&++breaks>maxUnits*2)fail('Paragraph duplicate checking is limited to 500,000 line breaks.');let position=0;for(const value of normalized.split(/\n[\t ]*\n+/)){if(value.trim())add(value,++position);}}
    const duplicates=[...groups.values()].filter(group=>group.count>1).sort((a,b)=>b.count-a.count||a.positions[0]-b.positions[0]);
    const maxGroups=Math.max(1,Math.min(1000,Number(limit)||500));
    return {mode,units,unique:groups.size,duplicateGroups:duplicates.length,extraOccurrences:duplicates.reduce((sum,row)=>sum+row.count-1,0),duplicates:duplicates.slice(0,maxGroups),truncated:duplicates.length>maxGroups};
  };
  const renderTemplate = (template,values={},options={}) => {
    const input=String(template);if(input.length>2000000)fail('Template input is limited to 2,000,000 characters.');
    const now=options.now instanceof Date?options.now:new Date(options.now??Date.now()),pad=n=>String(n).padStart(2,'0');
    const builtins={date:`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`,time:`${pad(now.getHours())}:${pad(now.getMinutes())}`,datetime:`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`,year:String(now.getFullYear()),month:pad(now.getMonth()+1),day:pad(now.getDate())};
    const missing=new Set(),used=new Set();let replacements=0,outputLength=input.length;
    const output=input.replace(/\{\{\s*([\p{L}\p{N}_.-]{1,80})\s*\}\}/gu,(whole,rawKey)=>{
      const key=rawKey.trim();used.add(key);if(Object.prototype.hasOwnProperty.call(builtins,key)){replacements++;return builtins[key];}
      let value;if(Object.prototype.hasOwnProperty.call(values,key)){replacements++;value=String(values[key]??'');}else{missing.add(key);value=options.missing==='blank'?'':whole;}
      outputLength+=value.length-whole.length;if(outputLength>10000000)fail('Rendered template output is limited to 10 million characters.');return value;
    });
    return {text:output,variables:[...used],missing:[...missing],replacements};
  };
  const randomText = (kind,count=20,random=Math.random) => {
    const n=Math.max(1,Math.min(500,Math.trunc(Number(count)||20))),pick=max=>Math.min(max-1,Math.floor(Math.max(0,Math.min(.999999999999,Number(random())||0))*max));
    if(kind==='numbers')return Array.from({length:n},()=>String(pick(1000000))).join('\n');
    if(kind==='ids'){const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',token=()=>Array.from({length:12},()=>alphabet[pick(alphabet.length)]).join('');return Array.from({length:n},token).join('\n');}
    if(kind==='words'){
      const bank='amber anchor apple archive artist atlas autumn balance bamboo beacon berry blossom blue breeze bridge bright brook canvas careful cedar center change circle clear cloud cobalt compass coral craft create crystal curious daily dawn deep detail dream drift earth echo ember energy explore field figure fire forest fresh garden gentle glimmer green harbor harmony hidden hill honey horizon idea island ivory journey keen kernel kind lantern leaf lemon letter light linden listen little local lunar maple meadow memory mindful minute moment moss mountain music narrow nature nectar nexus north ocean olive orange orbit paper patient pebble people pepper pine planet poetry quiet radiant river robust route safe sail season seed shadow silver simple sky smooth solar solace sound space spark spring stable story stream summer sun symbol table tender thrive timber tool travel tree true useful valley velvet vivid wander water way west wheat willow window wonder word yellow';
      const words=bank.split(' ');return Array.from({length:n},()=>words[pick(words.length)]).join(' ');
    }
    fail(`Unknown random text mode “${kind}”.`);
  };
  const countText = (text,{readingWpm=225,speakingWpm=130}={}) => {
    const s=String(text);let characters=0,withoutSpaces=0,withoutWhitespace=0,letters=0,uppercase=0,lowercase=0,numbers=0,punctuation=0,symbols=0,whitespace=0,spaces=0,tabs=0;
    for(const c of s){characters++;if(c!==' ')withoutSpaces++;if(!/^\s$/u.test(c))withoutWhitespace++;if(/\p{L}/u.test(c))letters++;if(/\p{Lu}/u.test(c))uppercase++;if(/\p{Ll}/u.test(c))lowercase++;if(/\p{N}/u.test(c))numbers++;if(/\p{P}/u.test(c))punctuation++;if(/\p{S}/u.test(c))symbols++;if(/\s/u.test(c))whitespace++;if(c===' ')spaces++;if(c==='\t')tabs++;}
    let graphemes=characters;if(typeof Intl!=='undefined'&&Intl.Segmenter){graphemes=0;for(const _ of new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s))graphemes++;}
    let words=0,totalWordChars=0;const frequency=new Map(),wordPattern=/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu;let match;
    while((match=wordPattern.exec(s))){words++;const word=match[0],length=Array.from(word).length;totalWordChars+=length;const key=word.toLocaleLowerCase();frequency.set(key,(frequency.get(key)||0)+1);}
    let sentences=0;for(const part of s.matchAll(/[^.!?]+(?:[.!?]+[”’"')\]]*)?/gu))if(/[\p{L}\p{N}]/u.test(part[0]))sentences++;
    let lineBreaks=0,paragraphs=0,inParagraph=false,lineHasText=false;
    for(let i=0;i<s.length;i++){const c=s[i];if(c==='\r'||c==='\n'){lineBreaks++;if(c==='\r'&&s[i+1]==='\n')i++;if(lineHasText){if(!inParagraph)paragraphs++;inParagraph=true;}else inParagraph=false;lineHasText=false;}else if(!/^\s$/u.test(c))lineHasText=true;}
    if(lineHasText&&!inParagraph)paragraphs++;
    const lines=s.length?lineBreaks+1:0,sorted=[...frequency].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,50),totalWords=words;
    const readSpeed=Math.max(1,Math.min(1000,Number(readingWpm)||225)),speakSpeed=Math.max(1,Math.min(1000,Number(speakingWpm)||130));
    return {characters,graphemes,utf8Bytes:encoder.encode(s).length,withoutSpaces,withoutWhitespace,letters,uppercase,lowercase,numbers,punctuation,symbols,whitespace,spaces,tabs,lineBreaks,lines,words:totalWords,uniqueWords:frequency.size,sentences,paragraphs,averageWordLength:totalWords?totalWordChars/totalWords:0,averageSentenceLength:sentences?totalWords/sentences:0,readingMinutes:totalWords/readSpeed,speakingMinutes:totalWords/speakSpeed,readingWpm:readSpeed,speakingWpm:speakSpeed,frequency:sorted};
  };
  const countSpecific = (text,target,{caseSensitive=true,lettersOnly=false,overlapping=false}={}) => {
    const source=String(text),needle=String(target);if(!needle)return {count:0,message:'Enter a character or text to count.'};
    const split=s=>typeof Intl!=='undefined'&&Intl.Segmenter?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s),x=>x.segment):Array.from(s);
    const validLetter=s=>split(s).every(c=>/\p{L}/u.test(c));if(lettersOnly&&!validLetter(needle))return {count:0,message:'Letters-only mode requires a search made only of letters.'};
    const hay=split(source),find=split(needle),fold=s=>caseSensitive?s:s.toLocaleLowerCase();let count=0;
    for(let i=0;i<=hay.length-find.length;){let match=true;for(let j=0;j<find.length;j++)if(fold(hay[i+j])!==fold(find[j])){match=false;break;}if(match){const part=hay.slice(i,i+find.length).join('');if(!lettersOnly||validLetter(part))count++;i+=overlapping?1:find.length;}else i++;}
    return {count,message:find.length>1?`${overlapping?'Overlapping':'Non-overlapping'} matches for ${JSON.stringify(needle)} (matched by grapheme cluster).`:`Occurrences of ${JSON.stringify(needle)}.`};
  };
  const parseDelimited = (text,delimiter=',',{maxCharacters=5000000,maxRows=100000,maxColumns=500}={}) => {
    const source=String(text);if(source.length>maxCharacters)fail(`Delimited text is limited to ${maxCharacters.toLocaleString()} characters.`);
    if(![',',';','\t','|'].includes(delimiter))fail('Choose comma, semicolon, tab, or pipe as the delimiter.');
    if(!source)return [];
    const rows=[];let row=[],field='',quoted=false,afterQuote=false,atFieldStart=true,endedWithNewline=false;
    const pushField=()=>{row.push(field);field='';atFieldStart=true;afterQuote=false;if(row.length>maxColumns)fail(`Delimited data is limited to ${maxColumns} columns per row.`);};
    const pushRow=()=>{pushField();rows.push(row);row=[];if(rows.length>maxRows)fail(`Delimited data is limited to ${maxRows.toLocaleString()} rows.`);};
    for(let i=0;i<source.length;i++){
      const ch=source[i];
      if(quoted){if(ch==='"'){if(source[i+1]==='"'){field+='"';i++;}else{quoted=false;afterQuote=true;}}else field+=ch;continue;}
      if(afterQuote&&ch!==delimiter&&ch!=='\r'&&ch!=='\n')fail(`Unexpected character after a closing quote at position ${i+1}.`);
      if(ch===delimiter){pushField();endedWithNewline=false;continue;}
      if(ch==='\r'||ch==='\n'){pushRow();if(ch==='\r'&&source[i+1]==='\n')i++;endedWithNewline=true;continue;}
      if(ch==='"'){if(!atFieldStart)fail(`Quote inside an unquoted field at position ${i+1}.`);quoted=true;atFieldStart=false;endedWithNewline=false;continue;}
      field+=ch;atFieldStart=false;endedWithNewline=false;
    }
    if(quoted)fail('Delimited data has an unclosed quoted field.');
    if(!endedWithNewline&&(row.length||field!==''||afterQuote||!atFieldStart))pushRow();
    return rows;
  };
  const encodeDelimited = (rows,delimiter=',') => {
    if(![',',';','\t','|'].includes(delimiter))fail('Choose comma, semicolon, tab, or pipe as the delimiter.');
    return rows.map(row=>row.map(value=>{const text=String(value??'');return /["\r\n]/.test(text)||text.includes(delimiter)||/^\s|\s$/u.test(text)?`"${text.replace(/"/g,'""')}"`:text;}).join(delimiter)).join('\r\n');
  };
  const sortJsonKeys = value => {
    if(Array.isArray(value))return value.map(sortJsonKeys);
    if(value&&typeof value==='object'){const sorted=Object.create(null);for(const key of Object.keys(value).sort((a,b)=>a<b?-1:a>b?1:0))sorted[key]=sortJsonKeys(value[key]);return sorted;}
    return value;
  };
  const transform = (text,action,opts={}) => {
    const s=String(text),lines=s.split(/\r\n|\n|\r/),words=wordsOf(s),width=Math.max(1,Math.min(16,Number(opts.tabWidth)||4));
    const result=(()=>{switch(action){
      case 'upper':return s.toLocaleUpperCase();
      case 'lower':return s.toLocaleLowerCase();
      case 'title':return s.replace(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu,w=>w.charAt(0).toLocaleUpperCase()+w.slice(1).toLocaleLowerCase());
      case 'sentence':return s.toLocaleLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu,(m,a,b)=>a+b.toLocaleUpperCase());
      case 'toggle':return Array.from(s,c=>c===c.toLocaleUpperCase()?c.toLocaleLowerCase():c.toLocaleUpperCase()).join('');
      case 'alternate':return mapCase(s,'studly');case 'inverse':return mapCase(s,'studlylower');
      case 'trim':return s.trim();case 'collapse-spaces':return s.replace(/[ \t]{2,}/g,' ');case 'collapse-whitespace':return s.replace(/\s+/g,' ');case 'remove-whitespace':return s.replace(/\s+/g,'');
      case 'remove-blank-lines':return lines.filter(x=>x.trim()).join('\n');case 'unique-lines':return [...new Set(lines)].join('\n');case 'normalize-eol':return s.replace(/\r\n|\r/g,'\n');
      case 'tabs-spaces':return s.replace(/\t/g,' '.repeat(width));case 'spaces-tabs':return s.replace(/ {2,}/g,m=>'\t'.repeat(Math.floor(m.length/width))+' '.repeat(m.length%width));
      case 'remove-punctuation':return s.replace(/\p{P}/gu,'');case 'remove-numbers':return s.replace(/\p{N}/gu,'');case 'alphanumeric':return s.replace(/[^\p{L}\p{N}]/gu,'');
      case 'reverse-text':return reverseGraphemes(s);case 'reverse-words':return words.reverse().join(' ');
      case 'sort-lines':return lines.slice().sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'})).join('\n');case 'sort-lines-reverse':return lines.slice().sort((a,b)=>b.localeCompare(a,undefined,{sensitivity:'base'})).join('\n');
      case 'reverse-lines':return lines.reverse().join('\n');case 'number-lines':return lines.map((line,i)=>`${i+1}. ${line}`).join('\n');case 'prefix-lines':return lines.map(line=>String(opts.prefix||'')+line).join('\n');case 'suffix-lines':return lines.map(line=>line+String(opts.suffix||'')).join('\n');
      case 'remove-line-numbers':return s.replace(/^\s*\d+[.)]\s?/gm,'');case 'extract-lines':{const start=Math.max(1,Number(opts.start)||1),end=Math.max(start,Number(opts.end)||lines.length);return lines.slice(start-1,end).join('\n');}
      case 'filter-lines':return lines.filter(line=>opts.filter&&line.includes(opts.filter)).join('\n');case 'dedupe-words':{const seen=new Set();return s.replace(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu,w=>{const k=w.toLocaleLowerCase();if(seen.has(k))return '';seen.add(k);return w;}).replace(/\s{2,}/g,' ');}
      case 'slug':return s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'');
      case 'quote':return `“${s}”`;case 'unquote':return s.replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g,'');case 'repeat':{const count=Math.max(1,Math.min(1000,Math.trunc(Number(opts.count)||1)));if(s.length*count>10000000)fail('Generated text is limited to 10 million characters. Reduce the repeat count or input length.');return s.repeat(count);}
      case 'add-prefix':return String(opts.prefix||'')+s;case 'add-suffix':return s+String(opts.suffix||'');case 'remove-prefix':return opts.prefix&&s.startsWith(opts.prefix)?s.slice(String(opts.prefix).length):s;case 'remove-suffix':return opts.suffix&&s.endsWith(opts.suffix)?s.slice(0,-String(opts.suffix).length):s;
      case 'join-lines':return lines.join(String(opts.separator??', '));case 'split-lines':return s.split(String(opts.separator||',')).join('\n');

      case 'extract-between':{const start=String(opts.startDelimiter||''),end=String(opts.endDelimiter||'');if(!start||!end)fail('Enter both delimiters to extract text between.');const a=s.indexOf(start);if(a<0)fail('The starting delimiter was not found.');const b=s.indexOf(end,a+start.length);if(b<0)fail('The ending delimiter was not found after the starting delimiter.');return s.slice(a+start.length,b);}
      case 'normalize-nfc':return s.normalize('NFC');case 'normalize-nfd':return s.normalize('NFD');case 'normalize-nfkc':return s.normalize('NFKC');case 'normalize-nfkd':return s.normalize('NFKD');
      case 'remove-chars':{const chars=Array.from(String(opts.remove||''));return Array.from(s).filter(c=>!chars.includes(c)).join('');}
      default:fail(`Unknown transformation “${action}”.`);
    }})();
    if(result.length>10000000)fail('Transformed text is limited to 10 million characters. Reduce the input or options.');
    return result;
  };
  const safeRegex = (pattern,flags='g') => {
    const p=String(pattern);if(p.length>200)fail('Regex patterns are limited to 200 characters.');
    if(/\(\?[=!<]|\\[1-9]|\(\?\(/.test(p))fail('Lookaround, backreferences, and conditional groups are disabled to keep matching predictable.');
    if(/\([^)]*(?:[*+?]|\{\d)[^)]*\)(?:[*+?]|\{\d)/.test(p)||/\([^)]*\|[^)]*\)(?:[*+?]|\{\d)/.test(p))fail('Nested or ambiguous repeated groups are disabled to prevent runaway matching.');
    let inClass=false,escaped=false,unbounded=0,repeats=0;
    for(let i=0;i<p.length;i++){const c=p[i];if(escaped){escaped=false;continue;}if(c==='\\'){escaped=true;continue;}if(c==='['){inClass=true;continue;}if(c===']'){inClass=false;continue;}if(inClass)continue;if(c==='*'||c==='+'){unbounded++;repeats++;}else if(c==='{'){const m=/^\{(\d+)(?:,(\d*)?)?\}/.exec(p.slice(i));if(m){repeats++;const maximum=m[2];if(m[0].includes(',')&&!maximum)unbounded++;else if(maximum&&Number(maximum)>1000||!m[0].includes(',')&&Number(m[1])>1000)fail('Repetition bounds are limited to 1,000.');i+=m[0].length-1;}}}
    if(unbounded>1)fail('Only one unbounded repetition is allowed per expression to prevent slow backtracking.');if(repeats>16)fail('This expression has too many repetition operators.');
    try{return new RegExp(p,flags);}catch(e){fail(`Invalid regular expression: ${e.message}`);}
  };
  const findReplace = (text,search,replacement,opts={}) => {
    const s=String(text),needle=String(search);if(s.length>(opts.regex?100000:500000))fail(opts.regex?'Regex Find and Replace is limited to 100,000 characters for safety.':'Find and Replace is limited to 500,000 characters for safety.');if(!needle)fail('Enter text to find.');
    if(opts.regex&&opts.wholeWord)fail('For regex searches, include word boundaries in the pattern and turn off the Whole words option.');
    let re;if(opts.regex){re=safeRegex(needle,(opts.caseSensitive?'':'i')+(opts.replaceAll===false?'':'g'));}
    else {const escaped=needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),whole=opts.wholeWord?`(^|[^\\p{L}\\p{N}_])(${escaped})(?=$|[^\\p{L}\\p{N}_])`:escaped;re=new RegExp(whole,(opts.caseSensitive?'':'iu')+(opts.replaceAll===false?'':'g'));}
    const globalRe=new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g');let count=0;for(const _match of s.matchAll(globalRe))count++;
    if(opts.replaceAll===false)count=Math.min(count,1);
    const replace=String(replacement??''),result=opts.wholeWord?s.replace(re,(match,prefix)=>prefix+replace):s.replace(re,replace);
    return {text:result,count};
  };
  const detect = text => {
    const s=String(text).trim();if(!s)return [];
    const rows=[],add=(id,confidence,why)=>{try{const decoded=decodeFormat(id,s);if(decoded!==s)rows.push({id,label:originalModes.find(x=>x.id===id)?.label||id,confidence,why,preview:decoded.slice(0,180),decoded});}catch{}};
    if(/^(?:[A-Fa-f\d]{2})(?:[\s,:_-]*[A-Fa-f\d]{2})*$/.test(s))add('hex',94,'Only complete hexadecimal byte pairs are present.');
    if(/^(?:[01]{8})(?:[\s,;]+[01]{8})*$/.test(s))add('binary',98,'Groups are exactly eight binary digits.');
    if(/^(?:[0-7]{3})(?:[\s,;]+[0-7]{3})*$/.test(s))add('octal',91,'Groups match three-digit byte octal.');
    if(/%(?:[\da-f]{2})/i.test(s))add('url',95,'Percent escapes are present.');
    if(/&(?:#(?:x[\da-f]+|\d+)|[a-z][a-z\d]+);/i.test(s))add('html',94,'HTML character references are present.');
    if(/\\(?:u(?:\{[\da-f]{1,6}\}|[\da-f]{4})|x[\da-f]{2})/i.test(s))add('unicode',96,'Unicode or byte escape sequences are present.');
    if(/^(?:[A-Z2-7]{8}|[A-Z2-7]{2,7}={0,6})$/i.test(s))add('base32',70,'The alphabet and length are compatible with Base32; it can overlap with plain text.');
    if(/^(?:[01]{16})(?:[\s,;]+[01]{16})*$/.test(s))add('binary16',84,'Groups match 16-bit UTF-16 code units.');
    if(/^[A-Za-z0-9+/_-]+={0,2}$/.test(s)&&s.length>=8&&s.length%4!==1){if(/[-_]/.test(s))add('base64url',91,'URL-safe Base64 characters are present.');else if(s.length%4===0)add('base64',72,'Valid Base64 alphabet and length; plain text may also match.');else add('base64url',64,'Unpadded Base64URL is plausible; its alphabet overlaps with ordinary Base64 and plain text.');}
    if(/^(?:\d{1,3})(?:[\s,;]+\d{1,3})+$/.test(s))add('utf8',74,'Decimal values are compatible with UTF-8 byte groups; this can be ambiguous with ASCII codes.');
    if(/^<~[!-u\s]*~>$/.test(s))add('ascii85',98,'Adobe ASCII85 framing is present.');
    if(/^[0-9A-Za-z.\-:+=^!/*?&<>()\[\]{}@%$#]+$/.test(s)&&s.length%5===0&&s.length>=5)add('z85',55,'Characters and length match Z85, but many strings also match its alphabet.');
    if(/^(?:[.-]+|\/)(?:\s+(?:[.-]+|\/))*$/.test(s))add('morse',82,'Dots, dashes, and word separators match Morse notation.');
    if(/^begin\s+[0-7]{3}\s+.+\n[\s\S]*\nend$/i.test(s)){if(s.includes('`'))add('uuencode',98,'UUencode framing is present.');else {add('uuencode',72,'Classic uuencode framing appears to be present.');add('xxencode',66,'Classic xxencode framing appears to be present.');}}
    if(/^[1-9A-HJ-NP-Za-km-z]+$/.test(s)&&s.length>=12){add('base58',45,'Base58 alphabet is plausible; there is no marker that proves this format.');add('base58check',96,'Base58Check checksum verified; version prefix is omitted from the displayed decoded payload.');}
    return rows.sort((a,b)=>b.confidence-a.confidence);
  };
  const unicodeRows = (text,limit=1000) => {
    const rows=[];let offset=0,position=0;
    for(const ch of String(text)){
      if(rows.length>=limit)break;position++;const cp=ch.codePointAt(0),bytes=Array.from(encoder.encode(ch)).map(x=>x.toString(16).padStart(2,'0').toUpperCase()).join(' ');
      let category='Other';if(/\p{L}/u.test(ch))category='Letter';else if(/\p{N}/u.test(ch))category='Number';else if(/\p{M}/u.test(ch))category='Combining mark';else if(/\p{P}/u.test(ch))category='Punctuation';else if(/\p{S}/u.test(ch))category='Symbol';else if(/\s/u.test(ch))category='Whitespace';else if(cp<32||cp>=0x7f&&cp<=0x9f||[0x200b,0x200c,0x200d,0x2060,0xfeff].includes(cp))category='Format / control';
      const display=cp===32?'SPACE':cp===9?'TAB ↹':cp===10?'LF ↵':cp===13?'CR ↵':cp===160?'NBSP':cp===0?'NUL':cp===0x200b?'ZERO WIDTH SPACE':cp===0x200c?'ZERO WIDTH NON-JOINER':cp===0x200d?'ZERO WIDTH JOINER':cp===0x2060?'WORD JOINER':cp===0xfeff?'ZERO WIDTH NO-BREAK SPACE':cp<32||cp>=0x7f&&cp<=0x9f?`CONTROL U+${cp.toString(16).toUpperCase().padStart(4,'0')}`:ch;
      if(rows.length<limit)rows.push({position,codeUnitOffset:offset+1,character:ch,display,codepoint:`U+${cp.toString(16).toUpperCase().padStart(4,'0')}`,escape:cp<=0xffff?`\\u${cp.toString(16).toUpperCase().padStart(4,'0')}`:`\\u{${cp.toString(16).toUpperCase()}}`,utf8:bytes,category});offset+=ch.length;
    }
    return rows;
  };
  const compareText = (a,b,mode='line') => {
    if(String(a).length>500000||String(b).length>500000)return {limited:true,truncated:true,left:String(a).slice(0,100000).split(/\r\n|\n|\r/).slice(0,1000),right:String(b).slice(0,100000).split(/\r\n|\n|\r/).slice(0,1000),identical:String(a)===String(b),mode};
    const tokenize=text=>mode==='word'?(String(text).match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]+/gu)||[]):mode==='character'?(typeof Intl!=='undefined'&&Intl.Segmenter?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(String(text)),x=>x.segment):Array.from(String(text))):String(text).split(/\r\n|\n|\r/);
    const A=tokenize(a),B=tokenize(b);if(A.length*B.length>500000)return {limited:true,left:A,right:B,identical:String(a)===String(b),mode};
    const dp=Array.from({length:A.length+1},()=>new Uint32Array(B.length+1));
    for(let i=A.length-1;i>=0;i--)for(let j=B.length-1;j>=0;j--)dp[i][j]=A[i]===B[j]?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);
    const left=[],right=[];let i=0,j=0;
    while(i<A.length||j<B.length){if(i<A.length&&j<B.length&&A[i]===B[j]){left.push({kind:'same',text:A[i]});right.push({kind:'same',text:B[j]});i++;j++;}else if(j<B.length&&(i===A.length||dp[i][j+1]>=dp[i+1][j]))right.push({kind:'added',text:B[j++]});else left.push({kind:'removed',text:A[i++]});}
    const identical=String(a)===String(b),lineEndingsOnly=!identical&&mode==='line'&&String(a).replace(/\r\n|\r/g,'\n')===String(b).replace(/\r\n|\r/g,'\n');
    return {limited:false,left,right,identical,lineEndingsOnly,added:right.filter(x=>x.kind==='added').length,removed:left.filter(x=>x.kind==='removed').length,mode};
  };
  const compareLines = (a,b) => compareText(a,b,'line');
  const inspectURL = value => {
    let url;try{url=new URL(String(value).trim());}catch{fail('Enter a valid absolute URL, including its scheme (for example, https://example.com).');}
    return {parts:{Protocol:url.protocol,Host:url.host,Port:url.port,Path:url.pathname,Query:url.search,Fragment:url.hash,Origin:url.origin,Credentials:url.username||url.password?'Present (redacted)':'None'},params:[...url.searchParams.entries()]};
  };

  return {modes:originalModes,encode:encodeFormat,decode:decodeFormat,convert:convertFormat,decodeBase58Check,countText,countSpecific,parseDelimited,encodeDelimited,sortJsonKeys,transform,findReplace,findDuplicates,renderTemplate,randomText,markupConvert,formatMarkdown,markdownToHTML,detect,unicodeRows,compare:compareText,compareLines,inspectURL,reverseGraphemes,bytesToText,encodeBase32,decodeBase32,encodeRadix,decodeRadix,sha256};
});
