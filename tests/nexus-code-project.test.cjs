const test=require('node:test');
const assert=require('node:assert/strict');
const project=require('../nexus-code-project.js');
const studio=require('../nexus-source-studio.js');
test('relative workspace paths resolve without leaving the workspace',()=>{
  assert.equal(project.resolve('/site/pages/index.html','../style.css?v=1'),' /site/style.css'.trim());
  assert.equal(project.resolve('/index.html','../../outside'),null);
  assert.equal(project.resolve('/site/index.html','https://example.com/a'),null);
  assert.equal(project.resolve('/site/index.html','images/my%20file.png'),'/site/images/my file.png');
});
test('preview links local styles, images and optional scripts and modules',async()=>{
  const files={
    '/site/main.css':['text/css','@import "theme.css"; .hero{background:url(img.png)}'],
    '/site/theme.css':['text/css','body{color:green}'],
    '/site/img.png':['image/png','abc'],
    '/site/main.js':['text/javascript','import {x} from "./dep.js"; console.log(x);'],
    '/site/dep.js':['text/javascript','export const x=42;']
  };
  const entries=Object.keys(files).map(path=>({id:path,path,type:'file'}));
  const read=async id=>new Blob([files[id][1]],{type:files[id][0]});
  const html='<link rel="stylesheet" href="main.css"><img src="img.png"><script type="module" src="main.js"></script>';
  const quiet=await project.buildPreview(html,'/site/index.html',entries,read);
  assert.match(quiet,/<style>body\{color:green\}/);assert.match(quiet,/data:image\/png;base64,/);assert.match(quiet,/src="main.js"/);
  const run=await project.buildPreview(html,'/site/index.html',entries,read,{scripts:true});
  assert.match(run,/data:text\/javascript;base64,/);assert.doesNotMatch(run,/src="main.js"/);
  const inline=await project.buildPreview('<script type="module">import {x} from "./dep.js";</script>','/site/index.html',entries,read,{scripts:true});
  assert.match(inline,/data:text\/javascript;base64,/);
});
test('HTML highlights embedded JavaScript, CSS and attributes with correct offsets',()=>{
  const html='<div class="hero"></div><style>.hero{color:red}</style><script>const x = 42;</script>';
  const result=studio.scan(html,'html');
  const byKind=kind=>result.tokens.filter(t=>t.kind===kind).map(t=>html.slice(t.start,t.end));
  assert.ok(byKind('tag').includes('div'));assert.ok(byKind('attribute').includes('class'));
  assert.ok(byKind('property').some(s=>s.startsWith('color')));
  assert.ok(byKind('keyword').includes('const'));assert.ok(byKind('number').includes('42'));
  assert.ok(studio.scan('<script>const x = ;</script>','html').errors.length);
  assert.equal(studio.languageFor('Dockerfile'),'dockerfile');
  assert.equal(studio.languageFor('test.zig'),'zig');
});
