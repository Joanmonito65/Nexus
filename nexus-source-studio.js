/* Local source and subtitle editing helpers. No code execution or remote resources. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./vendor/acorn.js'):root.acorn);if(typeof module==='object'&&module.exports)module.exports=api;else root.NEXUSSourceStudio=api;})(typeof globalThis!=='undefined'?globalThis:this,function(acorn){
  'use strict';
  const languages=[
    ['html','HTML','html','<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <title>New page</title>\n</head>\n<body>\n  <h1>Hello</h1>\n</body>\n</html>\n'],
    ['javascript','JavaScript','js',''],['typescript','TypeScript','ts',''],['jsx','JSX','jsx',''],['tsx','TSX','tsx',''],
    ['python','Python','py',''],['java','Java','java',''],['c','C','c',''],['cpp','C++','cpp',''],['csharp','C#','cs',''],
    ['go','Go','go',''],['rust','Rust','rs',''],['ruby','Ruby','rb',''],['php','PHP','php','<?php\n'],
    ['swift','Swift','swift',''],['kotlin','Kotlin','kt',''],['css','CSS','css',''],['json','JSON','json','{}\n'],
    ['xml','XML','xml','<?xml version="1.0" encoding="UTF-8"?>\n'],['yaml','YAML','yaml',''],['sql','SQL','sql',''],
    ['shell','Shell','sh',''],['powershell','PowerShell','ps1',''],['markdown','Markdown','md',''],['text','Plain text','txt',''],
    ['lua','Lua','lua',''],['dart','Dart','dart',''],['r','R','r',''],['scala','Scala','scala',''],['perl','Perl','pl',''],
    ['elixir','Elixir','ex',''],['clojure','Clojure','clj',''],['haskell','Haskell','hs',''],['julia','Julia','jl',''],
    ['groovy','Groovy','groovy',''],['vue','Vue','vue','<template>\n  <div>Hello</div>\n</template>\n'],
    ['toml','TOML','toml',''],['ini','INI','ini',''],['scss','SCSS','scss',''],['less','Less','less',''],
    ['svelte','Svelte','svelte','<script>\n  let name = "NEXUS";\n</script>\n'],['astro','Astro','astro',''],['zig','Zig','zig',''],
    ['nim','Nim','nim',''],['ocaml','OCaml','ml',''],['fsharp','F#','fs',''],['vb','Visual Basic','vb',''],
    ['objc','Objective-C','m',''],['objcpp','Objective-C++','mm',''],['asm','Assembly','asm',''],['gdscript','GDScript','gd',''],
    ['graphql','GraphQL','graphql',''],['dockerfile','Dockerfile','dockerfile',''],['makefile','Makefile','mk',''],
    ['srt','SubRip subtitles','srt','1\n00:00:00,000 --> 00:00:02,000\nNew subtitle\n'],['vtt','WebVTT subtitles','vtt','WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nNew subtitle\n']
  ];
  const aliases={htm:'html',mjs:'javascript',cjs:'javascript',pyw:'python',h:'c',hpp:'cpp',cc:'cpp',cxx:'cpp',kts:'kotlin',yml:'yaml',bash:'shell',zsh:'shell',psm1:'powershell',markdown:'markdown',sass:'scss',svg:'xml',exs:'elixir',pm:'perl',cljc:'clojure',hh:'cpp',gql:'graphql',s:'asm',fsx:'fsharp',vbs:'vb',hxx:'cpp',jsx:'jsx'};
  const byId=new Map(languages.map(x=>[x[0],x])),byExt=new Map(languages.map(x=>[x[2],x[0]]));
  const extension=name=>String(name||'').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]||'';
  const languageFor=name=>{const base=String(name||'').split(/[\\/]/).at(-1).toLowerCase();return base==='dockerfile'?'dockerfile':base==='makefile'?'makefile':byExt.get(extension(name))||aliases[extension(name)]||null;};
  const isSubtitle=name=>['srt','vtt'].includes(languageFor(name));
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const keyword=new Set(('as async await break case catch class const continue def default del do else enum except export extends false finally fn for from func function if import in interface let new nil null package pass private public raise return self static struct super switch this throw true try type var void while with yield int float double char bool string string fn impl use pub mut match move lambda None True False SELECT FROM WHERE JOIN INSERT UPDATE DELETE CREATE TABLE AND OR NOT AS').split(/\s+/));
  const languageWords={
    python:'and as assert async await break class continue def del elif except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield True False None',
    javascript:'async await const let var function class import export from extends new return if else for while switch case break continue try catch finally throw typeof instanceof this true false null undefined',
    typescript:'interface type enum implements extends keyof readonly declare namespace abstract as satisfies unknown never any number string boolean',
    java:'abstract assert boolean byte char double enum final implements instanceof int long package protected synchronized throws transient volatile',
    c:'auto const double enum extern float inline int long register restrict short signed sizeof static struct typedef union unsigned volatile',
    cpp:'auto constexpr decltype explicit friend inline namespace noexcept nullptr operator template typename using virtual volatile',
    csharp:'abstract async await base decimal delegate event internal namespace override partial sealed using virtual',
    go:'chan defer fallthrough go map range select type var func package import interface struct',
    rust:'async await crate dyn enum impl let match mod move mut pub ref self trait unsafe use where',
    ruby:'begin case class def do end ensure module rescue unless until when yield',
    php:'echo endforeach endif extends foreach function namespace public require use',
    sql:'SELECT FROM WHERE JOIN INNER LEFT RIGHT ON INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP GROUP BY ORDER HAVING DISTINCT NULL',
    shell:'if then else elif fi for do done case esac function export local in',
    powershell:'param function foreach in if else elseif switch try catch finally return begin process end',
    swift:'actor associatedtype extension fileprivate guard inout protocol repeat some throws typealias var',
    kotlin:'data fun val var when object companion suspend internal override',
    lua:'local function end elseif then repeat until and or not',
    dart:'class import final var dynamic factory mixin late async await',
    r:'function if else for in while repeat next break TRUE FALSE NULL',
    graphql:'query mutation subscription fragment on schema type input enum interface',
    zig:'const var fn pub comptime defer errdefer error union struct enum switch try catch',
    nim:'proc func let var type object import from when template macro iterator',
    ocaml:'let rec match with function fun module struct sig end type open in',
    fsharp:'let rec match with function fun module type open mutable member namespace',
    vb:'Public Private Function Sub End Dim As If Then Else For Each Next Return Class',
    objc:'interface implementation end property synthesize nonatomic id void',
    objcpp:'interface implementation end property synthesize namespace template class',
    asm:'section global mov add sub call ret push pop jmp cmp',
    gdscript:'extends class_name func var const signal await match pass elif',
    dockerfile:'FROM RUN COPY ADD WORKDIR ENV ARG CMD ENTRYPOINT EXPOSE USER',
    makefile:'include define endef ifdef ifndef endif',
    scala:'val var def object trait case match extends with import implicit',
    haskell:'data type newtype class instance where let in case of do module import',
    julia:'function end struct mutable using import export macro begin let',
    groovy:'def class import package trait extends implements in',
    perl:'my our sub use package strict foreach unless elsif',
    elixir:'def defp defmodule do end fn case cond with use alias',
    clojure:'def defn fn let loop recur ns require if when',
    yaml:'true false null yes no',
    toml:'true false',
    ini:'true false',
    typescript:'interface type enum implements extends keyof readonly declare namespace abstract as satisfies unknown never any number string boolean',
    jsx:'const let function return if else import export from',
    tsx:'const let function return if else import export from interface type',
    csharp:'abstract async await base decimal delegate event internal namespace override partial sealed using virtual'

  };
  const wordsFor=language=>new Set(((languageWords[language]||'')+' '+(language==='typescript'?languageWords.javascript:'')).trim().split(/\s+/).filter(Boolean));
  const hashComment=new Set(['python','ruby','shell','powershell','yaml','perl','r','julia','elixir','toml','ini']);
  const markup=new Set(['html','xml','jsx','tsx']);
  const jsTokens=(text)=>{
    if(!acorn)return null;
    const tokens=[];let previous='';
    try{
      const stream=acorn.tokenizer(text,{ecmaVersion:'latest',sourceType:'module'});
      for(;;){
        const t=stream.getToken(),label=t.type.label;if(label==='eof')break;
        let kind=t.type.keyword?'keyword':label==='num'||label==='bigint'?'number':['string','template','regexp'].includes(label)?'string':label==='name'?(previous==='.'?'property':/^\s*\(/.test(text.slice(t.end,t.end+40))?'function':'identifier'):'punctuation';
        tokens.push({start:t.start,end:t.end,kind});previous=label;
      }
      return tokens;
    }catch{return null;}
  };
  const tagTokens=(tag,offset)=>{
    const out=[],re=/(<\/?)([A-Za-z][\w:.-]*)|([A-Za-z_:][\w:.-]*)(?=\s*=)|("[^"]*"|'[^']*')|([<>/=])/g;let m;
    while((m=re.exec(tag))){
      if(m[1]){out.push({start:offset+m.index,end:offset+m.index+m[1].length,kind:'punctuation'});out.push({start:offset+m.index+m[1].length,end:offset+re.lastIndex,kind:'tag'});}
      else out.push({start:offset+m.index,end:offset+re.lastIndex,kind:m[3]?'attribute':m[4]?'string':'punctuation'});
    }
    return out;
  };
  const scan=(source,language)=>{

    const text=String(source),tokens=[],errors=[],stack=[],words=wordsFor(language);let i=0;
    const issue=(at,message)=>{if(errors.length<30)errors.push({at,message});};
    if(text.length>250000)return {tokens:[],errors:[],limited:true};
    if(language==='text')return {tokens,errors,limited:false};
    if(['markdown','srt','vtt'].includes(language)){
      let at=0;for(const line of text.split('\n')){
        if(language==='markdown'&&/^\s{0,3}#{1,6}\s/.test(line))tokens.push({start:at,end:at+line.length,kind:'tag'});
        else if(language!=='markdown'&&(/-->|^WEBVTT/.test(line)))tokens.push({start:at,end:at+line.length,kind:'number'});
        else if(language==='markdown'){for(const m of line.matchAll(/`[^`]+`|\*\*[^*]+\*\*/g))tokens.push({start:at+m.index,end:at+m.index+m[0].length,kind:'string'});}
        at+=line.length+1;
      }return {tokens,errors,limited:false};
    }
    if(['html','xml','vue','svelte','astro'].includes(language)){
      while(i<text.length){
        const start=text.indexOf('<',i);if(start<0)break;
        if(text.slice(start,start+4)==='<!--'){
          const end=text.indexOf('-->',start+4);i=end<0?text.length:end+3;
          tokens.push({start,end:i,kind:'comment'});if(end<0)issue(start,'Unclosed markup comment.');continue;
        }
        if(!/^<(?:\/?[A-Za-z]|[!?])/.test(text.slice(start,start+4))){i=start+1;continue;}
        let quote='',end=start+1;
        for(;end<text.length;end++){const c=text[end];if(quote){if(c===quote)quote='';}else if(c==='"'||c==="'")quote=c;else if(c==='>')break;}
        if(end===text.length){issue(start,'Unclosed markup tag.');break;}
        const tag=text.slice(start,end+1);tokens.push(...tagTokens(tag,start));i=end+1;
        const embedded=tag.match(/^<(script|style)\b/i);
        if(embedded&&language!=='xml'){
          const close=new RegExp('</'+embedded[1]+'\\s*>','ig');close.lastIndex=i;const match=close.exec(text);
          if(!match){issue(start,'Unclosed '+embedded[1]+' element.');break;}
          const type=embedded[1].toLowerCase()==='style'?'css':/\btype\s*=\s*["']application\/(?:ld\+)?json["']/i.test(tag)?'json':/\btype\s*=\s*["'](?!module["']|(?:text|application)\/javascript["'])/i.test(tag)?null:'javascript';
          if(type){const inner=scan(text.slice(i,match.index),type);for(const t of inner.tokens)tokens.push({...t,start:t.start+i,end:t.end+i});for(const e of inner.errors)issue(e.at+i,e.message);}
          i=match.index;
        }
      }
      return {tokens,errors,limited:false};
    }
    while(i<text.length){
      const start=i,c=text[i],next=text[i+1];let kind='';
      if((c==='/'&&next==='/'&&!['css','scss','less'].includes(language)&&!hashComment.has(language)&&!markup.has(language))||(c==='#'&&hashComment.has(language))||(c==='-'&&next==='-'&&['sql','lua','haskell'].includes(language))||(c===';'&&['ini','asm','clojure'].includes(language))){
        i=text.indexOf('\n',i);if(i<0)i=text.length;kind='comment';
      }else if(c==='/'&&next==='*'&&!hashComment.has(language)){
        const end=text.indexOf('*/',i+2);i=end<0?text.length:end+2;kind='comment';if(end<0)issue(start,'Unclosed block comment.');
      }else if(c==='<'&&text.slice(i,i+4)==='<!--'){
        const end=text.indexOf('-->',i+4);i=end<0?text.length:end+3;kind='comment';if(end<0)issue(start,'Unclosed markup comment.');
      }else if(c==='"'||c==="'"||c==='`'){
        const triple=language==='python'&&text.slice(i,i+3)===c.repeat(3),quote=triple?c.repeat(3):c;
        i+=quote.length;let closed=false;
        while(i<text.length){if(text[i]==='\\'){i+=2;continue;}if(text.slice(i,i+quote.length)===quote){i+=quote.length;closed=true;break;}if(text[i]==='\n'&&!triple&&c!=='`')break;i++;}
        if(!closed)issue(start,'Unclosed string.');kind='string';
      }else if(/[A-Za-z_$]/.test(c)){
        i++;while(i<text.length&&/[\w$]/.test(text[i]))i++;
        const word=text.slice(start,i);
        if(words.has(word)||words.has(word.toUpperCase())&&['sql','dockerfile','vb'].includes(language)||keyword.has(word))kind='keyword';
        else if(/^\s*\(/.test(text.slice(i,i+40)))kind='function';
        else if(text[start-1]==='.')kind='property';
        else kind='identifier';
      }else if(/[0-9]/.test(c)){
        i++;while(i<text.length&&/[\w.]/.test(text[i]))i++;kind='number';
      }else{
        if(!markup.has(language)&&!['markdown','text','yaml','srt','vtt'].includes(language)){
          if('([{'.includes(c))stack.push({c,at:i});
          else if(')]}'.includes(c)){const expected={')':'(',']':'[','}':'{'}[c],open=stack.pop();if(!open||open.c!==expected)issue(i,'Unexpected closing '+c+'.');}
        }
        i++;
      }
      if(kind)tokens.push({start,end:Math.min(i,text.length),kind});
    }
    if(['javascript','typescript','jsx','tsx'].includes(language)){
      const masked=text.split('');
      for(const token of tokens)if(token.kind==='string'||token.kind==='comment')for(let j=token.start;j<token.end;j++)if(masked[j]!=='\n')masked[j]=' ';
      const pattern=/\b(?:const|let|var)\s*(?==)/g;let match;
      while((match=pattern.exec(masked.join(''))))issue(match.index,'Expected a variable name before =.');
    }
    for(const open of stack.reverse())issue(open.at,'Unclosed '+open.c+'.');
    if(['css','scss','less'].includes(language)){
      const re=/(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(#[\da-fA-F]{3,8}\b)|([A-Za-z_-][\w-]*)(\s*:)?|(\d+(?:\.\d+)?(?:%|[A-Za-z]+)?)|([{}:;(),>+~])/g;let m;tokens.length=0;
      while((m=re.exec(text)))tokens.push({start:m.index,end:re.lastIndex,kind:m[1]?'comment':m[2]?'string':m[3]||m[6]?'number':m[4]?(m[5]?'property':'identifier'):'punctuation'});
    }
    if(language==='json'){
      try{JSON.parse(text);}catch(error){
        const pos=Number(error.message.match(/position\s+(\d+)/i)?.[1]??text.length);
        errors.unshift({at:Math.min(pos,text.length),message:'Invalid JSON: '+error.message.slice(0,160)});
      }
    }
    let checked=false;
    if(language==='javascript'&&acorn){
      const parsedTokens=jsTokens(text);if(parsedTokens){tokens.length=0;for(const token of parsedTokens)tokens.push(token);}
      checked=true;errors.length=0;
      const options={ecmaVersion:'latest',sourceType:'module',allowReturnOutsideFunction:true};
      try{acorn.parse(text,options);}catch(moduleError){
        try{acorn.parse(text,{...options,sourceType:'script'});}catch{
          issue(Number.isInteger(moduleError.pos)?moduleError.pos:0,'JavaScript: '+String(moduleError.message).replace(/ \(\d+:\d+\)$/,''));
        }
      }
    }
    return {tokens,errors,limited:false,checked};
  };
  const highlight=(text,tokens)=>{
    let result='',pos=0;for(const t of tokens){result+=escape(text.slice(pos,t.start))+'<span class="source-token-'+t.kind+'">'+escape(text.slice(t.start,t.end))+'</span>';pos=t.end;}
    return result+escape(text.slice(pos))+'\n';
  };
  const position=(text,at)=>{const before=text.slice(0,at),lines=before.split('\n');return {line:lines.length,column:lines[lines.length-1].length+1};};
  const normalize=text=>String(text).replace(/\r\n?/g,'\n');
  const parseCues=(source,format)=>{
    const text=normalize(source).replace(/^\uFEFF/,'').replace(/\n$/,'');let blocks=text.split(/\n[ \t]*\n/),header='';
    if(format==='vtt'){
      if(!/^WEBVTT(?:[ \t]|\n|$)/.test(blocks[0]||''))throw new Error('WebVTT needs a WEBVTT header.');
      header=blocks.shift()||'WEBVTT';
    }
    const entries=[];
    const time=s=>{const m=s.match(/^(?:(\d{2,}):)?(\d{2}):(\d{2})[.,](\d{3})$/);if(!m||+m[2]>59||+m[3]>59)throw new Error('Invalid timestamp: '+s);const n=((+m[1]||0)*3600+(+m[2])*60+(+m[3]))*1000+(+m[4]);if(!Number.isSafeInteger(n))throw new Error('Timestamp is too large.');return n;};
    for(const block of blocks){
      if(!block.trim()){if(block)entries.push({kind:'raw',text:block});continue;}
      const lines=block.split('\n'),index=lines.findIndex(l=>l.includes('-->'));
      if(index<0||index>1){entries.push({kind:'raw',text:block});continue;}
      const m=lines[index].match(/^\s*(\S+)\s+-->\s+(\S+)(.*)$/);
      if(!m)throw new Error('Invalid subtitle timing line.');
      const start=time(m[1]),end=time(m[2]);if(end<=start)throw new Error('Subtitle end must follow start.');
      entries.push({kind:'cue',id:index?lines[0]:'',start,end,settings:m[3]||'',text:lines.slice(index+1).join('\n')});
    }
    return {format,header,entries};
  };
  const formatTime=(ms,format='srt')=>{
    if(!Number.isSafeInteger(ms)||ms<0)throw new Error('Time must be a non-negative whole millisecond.');
    const pad=(n,w=2)=>String(n).padStart(w,'0');
    return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>pad(n)).join(':')+(format==='vtt'?'.':',')+pad(ms%1000,3);
  };
  const parseTime=s=>{const m=String(s).trim().match(/^(\d{2,}):(\d{2}):(\d{2})[.,](\d{3})$/);if(!m||+m[2]>59||+m[3]>59)throw new Error('Use HH:MM:SS,mmm or HH:MM:SS.mmm.');const n=((+m[1]*60+(+m[2]))*60+(+m[3]))*1000+(+m[4]);if(!Number.isSafeInteger(n))throw new Error('Timestamp is too large.');return n;};
  const buildCues=doc=>{
    let index=0;const blocks=doc.entries.map(e=>{
      if(e.kind==='raw')return e.text;
      if(e.end<=e.start)throw new Error('Subtitle end must follow start.');
      const id=doc.format==='srt'?String(++index):e.id;
      return (id?id+'\n':'')+formatTime(e.start,doc.format)+' --> '+formatTime(e.end,doc.format)+(doc.format==='vtt'?e.settings||'':'')+'\n'+e.text;
    });
    if(doc.format==='vtt')blocks.unshift(doc.header||'WEBVTT');
    return blocks.join('\n\n')+'\n';
  };
  return {languages,languageFor,isSubtitle,extension,escape,scan,highlight,position,normalize,parseCues,buildCues,formatTime,parseTime,template:id=>byId.get(id)?.[3]||''};
});
