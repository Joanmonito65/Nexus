/* Local workspace paths and HTML preview asset assembly. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./vendor/acorn.js'):root.acorn);if(typeof module==='object'&&module.exports)module.exports=api;else root.NEXUSCodeProject=api;})(typeof globalThis!=='undefined'?globalThis:this,function(acorn){
  'use strict';
  const normalize=path=>{
    const parts=[];for(const part of String(path||'').replace(/\\/g,'/').split('/')){
      if(!part||part==='.')continue;if(part==='..'){if(!parts.length)return null;parts.pop();}else parts.push(part);
    }return '/'+parts.join('/');
  };
  const resolve=(base,reference)=>{
    const ref=String(reference||'').trim().split(/[?#]/)[0];
    if(!ref||/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(ref))return null;
    let decoded;try{decoded=decodeURIComponent(ref);}catch{return null;}
    const dir=String(base||'/').replace(/[^/]*$/,'');
    return normalize(decoded.startsWith('/')?decoded:dir+decoded);
  };
  const attr=(tag,name)=>{
    const m=tag.match(new RegExp('(?:\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s>]+))','i'));
    return m?(m[1]??m[2]??m[3]):null;
  };
  const replaceAsync=async(text,regex,fn)=>{
    let result='',last=0;for(const m of text.matchAll(regex)){result+=text.slice(last,m.index)+await fn(m);last=m.index+m[0].length;}return result+text.slice(last);
  };
  const dataUrl=async blob=>{
    const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return 'data:'+(blob.type||'application/octet-stream')+';base64,'+btoa(binary);
  };
  const buildPreview=async(source,base,entries,read,{scripts=false}={})=>{
    const byPath=new Map(entries.filter(e=>e.type==='file').map(e=>[normalize(e.path),e]));let total=0;
    const load=async(path)=>{
      const entry=byPath.get(path);if(!entry)return null;
      let blob;try{blob=await read(entry.id);}catch{return null;}if(!blob||blob.size>5000000||(total+=blob.size)>12000000)return null;return blob;
    };
    const cssUrls=async(css,path)=>replaceAsync(css,/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi,async m=>{
      const target=resolve(path,m[2]);if(!target)return m[0];const blob=await load(target);return blob?'url("'+await dataUrl(blob)+'")':m[0];
    });
    const cssBundle=async(css,path,seen=new Set(),depth=0)=>{
      if(depth<4)css=await replaceAsync(css,/@import\s+(?:url\(\s*)?(['"])([^'"]+)\1\s*\)?\s*;/gi,async m=>{
        const target=resolve(path,m[2]);if(!target||seen.has(target))return m[0];
        const blob=await load(target);if(!blob)return m[0];const next=new Set(seen);next.add(target);
        return await cssBundle(await blob.text(),target,next,depth+1);
      });
      return cssUrls(css,path);
    };
    const moduleSource=async(js,path,seen=new Set(),depth=0)=>{
      if(!acorn||depth>=6)return js;
      let ast;try{ast=acorn.parse(js,{ecmaVersion:'latest',sourceType:'module'});}catch{return js;}
      const refs=[],stack=[ast];
      while(stack.length){
        const node=stack.pop();if(!node||typeof node!=='object')continue;
        if(['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration','ImportExpression'].includes(node.type)&&node.source?.type==='Literal'&&typeof node.source.value==='string')refs.push(node.source);
        for(const value of Object.values(node)){if(Array.isArray(value))for(const child of value)if(child&&typeof child.type==='string')stack.push(child);else {}else if(value&&typeof value.type==='string')stack.push(value);}
      }
      let out=js;
      for(const ref of refs.sort((a,b)=>b.start-a.start)){
        const target=resolve(path,ref.value);if(!target||seen.has(target))continue;
        const blob=await load(target);if(!blob)continue;const next=new Set(seen);next.add(target);
        const source=await moduleSource(await blob.text(),target,next,depth+1);
        const url=await dataUrl(new Blob([source],{type:'text/javascript'}));out=out.slice(0,ref.start)+JSON.stringify(url)+out.slice(ref.end);
      }
      return out;
    };
    let html=await replaceAsync(String(source),/<link\b[^>]*>/gi,async m=>{
      const tag=m[0];if(!/(?:^|\s)stylesheet(?:\s|$)/i.test(attr(tag,'rel')||''))return tag;
      const path=resolve(base,attr(tag,'href'));if(!path)return tag;const blob=await load(path);if(!blob)return tag;
      const css=await cssBundle(await blob.text(),path,new Set([path]));return '<style>'+css.replace(/<\/style/gi,'\\3C /style')+'</style>';
    });
    if(scripts)html=await replaceAsync(html,/<script\b[^>]*\bsrc\s*=[^>]*>[\s\S]*?<\/script\s*>/gi,async m=>{
      const tag=m[0].slice(0,m[0].indexOf('>')+1),path=resolve(base,attr(tag,'src'));if(!path)return m[0];
      const blob=await load(path);if(!blob)return m[0];let js=await blob.text();
      if(attr(tag,'type')==='module')js=await moduleSource(js,path,new Set([path]));
      js=js.replace(/<\/script/gi,'<\\/script');
      return (attr(tag,'type')==='module'?'<script type="module">':'<script>')+js+'</script>';
    });
    if(scripts)html=await replaceAsync(html,/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,async m=>{
      if(attr(m[1],'type')!=='module'||attr(m[1],'src'))return m[0];
      const js=(await moduleSource(m[2],base)).replace(/<\/script/gi,'<\\/script');
      return '<script'+m[1]+'>'+js+'</script>';
    });
    html=await replaceAsync(html,/<(?:img|source|audio|video)\b[^>]*>/gi,async m=>{
      const tag=m[0],src=attr(tag,'src'),path=resolve(base,src);if(!path)return tag;
      const blob=await load(path);if(!blob)return tag;
      const url=await dataUrl(blob);return tag.replace(/(\s)src\s*=\s*(?:"[^"]*"|\x27[^\x27]*\x27|[^\s>]+)/i,(_,space)=>space+'src="'+url+'"');
    });
    return html;
  };
  return {normalize,resolve,buildPreview};
});
