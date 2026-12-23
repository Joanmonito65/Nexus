const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../text-tools-core.js');

const project = path.resolve(__dirname, '..');
const loadUI = () => {
  const listeners = new Map();
  const document = {
    addEventListener(type, listener) {
      const entries = listeners.get(type) || [];
      entries.push(listener);
      listeners.set(type, entries);
    },
    querySelector() { return null; }
  };
  const localStorage = {getItem() { return null; }, setItem() {}};
  const dispatched = [];
  const window = {NEXUSTextCore: core, dispatchEvent(event) { dispatched.push(event); }};
  vm.runInNewContext(fs.readFileSync(path.join(project, 'text-tools.js'), 'utf8'), {
    window, document, localStorage, Intl, TextEncoder, TextDecoder, Blob, URL,
    CustomEvent: class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    navigator: {}, setTimeout, clearTimeout, console
  });
  return {window, listeners, document, dispatched};
};

test('Text module attaches one delegated listener per event and exposes its route API', () => {
  const {window, listeners} = loadUI();
  assert.deepEqual([...listeners.keys()].sort(), ['change', 'click', 'dragleave', 'dragover', 'drop', 'input']);
  for (const entries of listeners.values()) assert.equal(entries.length, 1);
  assert.deepEqual({...window.NEXUSTextTools.getState()}, {tool: 'overview', modes: 37, pinned: 0});
  const searchEntries = window.NEXUSTextTools.getSearchEntries();
  assert.equal(searchEntries.length, 16);
  assert.ok(searchEntries.some(entry => entry.id === 'counter' && /character count/.test(entry.keywords)));
});

test('directory and all tool screens render their expected controls', () => {
  const {window, listeners, document} = loadUI();
  const tools = ['master', 'counter', 'specific', 'encoding', 'transform', 'replace', 'unicode', 'compare', 'url', 'json', 'generator', 'markdown', 'markup', 'duplicates', 'template', 'delimited'];
  let html = window.NEXUSTextTools.render();
  assert.equal((html.match(/class="text-tool-card"/g) || []).length, tools.length);
  assert.equal((html.match(/class="icon text-tool-icon"/g) || []).length, tools.length, 'each tool should use its own vector icon');
  assert.doesNotMatch(html, /<span class="text-tool-glyph">(?:Aa|1×|⇄|↔|⌕|U\+|↗|±|\{\}|M↓|&lt;\/&gt;|≋|\{\{\}\}|✳|▦)/);
  for (const id of tools) {
    window.NEXUSTextTools.open(id);
    html = window.NEXUSTextTools.render();
    assert.match(html, /class="text-tool-page"/);
    assert.match(html, /class="text-tool-title"/);
    assert.doesNotMatch(html, /text-tool-breadcrumb/);
    assert.match(html, /id="nexusTextFile"/);
    assert.ok(html.length > 500, `${id} screen should contain a full tool view`);
  }
  window.NEXUSTextTools.open('counter');
  html = window.NEXUSTextTools.render();
  assert.match(html, /id="nexusReadingWpm"/);
  assert.match(html, /id="nexusSpeakingWpm"/);
  window.NEXUSTextTools.open('specific');
  assert.match(window.NEXUSTextTools.render(), /id="nexusSpecificOverlapping"/);
  window.NEXUSTextTools.open('json');
  assert.match(window.NEXUSTextTools.render(), /id="nexusJsonSortKeys"/);
  window.NEXUSTextTools.open('delimited');
  html = window.NEXUSTextTools.render();
  assert.match(html, /CSV &amp; TSV Converter/);
  assert.match(html, /id="nexusDelimitedFrom"/);
  assert.match(html, /id="nexusDelimitedTo"/);
  assert.match(html, /data-text-action="delimited-convert"/);
  window.NEXUSTextTools.open('encoding');
  html = window.NEXUSTextTools.render();
  assert.equal((html.match(/<option value=/g) || []).length, 75);
  assert.match(html, /URL-Safe Base64 \(alias\)/);
  assert.match(html, /legacy “BinHex”/);
  assert.match(html, /id="nexusTextTargetFormat"/);
  assert.match(html, /Base64 → Morse Code/);
  assert.match(html, /data-text-action="convert-format"/);
  window.NEXUSTextTools.open('replace');
  const wholeWord = {checked: true, disabled: false};
  const regexOption = {checked: true};
  const root = {querySelector(selector) { return selector === '#nexusReplaceWhole' ? wholeWord : selector === '#nexusReplaceRegex' ? regexOption : null; }};
  document.querySelector = selector => selector === '#nexusTextSuite' ? root : null;
  listeners.get('change')[0]({target: {id: 'nexusReplaceRegex', checked: true}});
  html = window.NEXUSTextTools.render();
  assert.match(html, /id="nexusReplaceWhole"[^>]*disabled/);
  assert.match(html, /word boundaries/);
});

test('Text Studio applies operations to its shared input', async () => {
  const {window, listeners, document} = loadUI();
  const input = {value:'b\na\nb'};
  const output = {innerHTML:''};
  const status = {textContent:'',classList:{toggle(){}}};
  const elements = {'#nexusTextInput':input,'#masterResults':output,'#nexusTextStatus':status};
  const root = {querySelector(selector){return elements[selector] || null;},querySelectorAll(){return [];}};
  document.querySelector = selector => selector === '#nexusTextSuite' ? root : null;
  window.NEXUSTextTools.open('master');
  const choose = (id,checked) => listeners.get('change')[0]({target:{dataset:{masterChoice:id},checked}});
  choose('unique-lines',true);
  listeners.get('input')[0]({target:{id:'nexusTextInput',value:input.value,dataset:{textInput:'master'},matches:s=>s==='[data-text-input]'}});
  const button = {dataset:{textAction:'master-run',textTool:'master'}};
  listeners.get('click')[0]({target:{closest:s=>s==='[data-text-action]'?button:null},preventDefault(){}});
  assert.match(output.innerHTML,/Remove duplicate lines/);
  assert.match(output.innerHTML,/b\na/);
  choose('json-pretty',true);
  input.value='invalid JSON';
  listeners.get('click')[0]({target:{closest:s=>s==='[data-text-action]'?button:null},preventDefault(){}});
  assert.match(output.innerHTML,/Format JSON/);
  assert.match(output.innerHTML,/JSON|Unexpected|Expected|position|end/i);
});

test('Text Studio offers individually labeled choices and readable result cards', () => {
  const {window} = loadUI();
  window.NEXUSTextTools.open('master');
  const html = window.NEXUSTextTools.render();
  assert.match(html,/data-master-choice="specific"/);
  assert.match(html,/data-master-choice="encoding"/);
  assert.match(html,/data-master-choice="compare"/);
  assert.doesNotMatch(html,/nexusMasterOperation|nexusTextOutput/);
  assert.match(html,/id="masterResults"/);
});

test('Text Studio runs configured tools and restores transferred input', () => {
  const {window, listeners, document} = loadUI();
  const fields = {
    '#nexusTextInput':{value:'One one two'},
    '#masterResults':{innerHTML:''},
    '#masterFind':{value:'one'},
    '#masterCase':{checked:false},
    '#nexusTextStatus':{textContent:'',classList:{toggle(){}}}
  };
  const root = {querySelector(selector){return fields[selector] || null;},querySelectorAll(){return [];}};
  document.querySelector = selector => selector === '#nexusTextSuite' ? root : null;
  const click = dataset => listeners.get('click')[0]({
    target:{closest:s=>s==='[data-text-action]'?{dataset}:null},preventDefault(){}
  });
  window.NEXUSTextTools.open('master');
  listeners.get('change')[0]({target:{dataset:{masterChoice:'specific'},checked:true}});
  listeners.get('input')[0]({target:{value:'One one two',dataset:{textInput:'master'},matches:s=>s==='[data-text-input]'}});
  click({textAction:'master-run',textTool:'master'});
  assert.match(fields['#masterResults'].innerHTML,/Count a phrase/);
  assert.match(fields['#masterResults'].innerHTML,/Count: 2/);
  click({textAction:'master-open',targetTool:'counter'});
  assert.equal(window.NEXUSTextTools.getState().tool,'counter');
  assert.match(window.NEXUSTextTools.render(),/Restore previous input/);
  click({textAction:'restore-transfer',textTool:'counter'});
  assert.doesNotMatch(window.NEXUSTextTools.render(),/Restore previous input/);
});

test('Text Studio updates its result while typing and displays errors', async () => {
  const {window, listeners, document} = loadUI();
  const fields = {
    '#nexusTextInput':{value:'hello'},
    '#masterResults':{innerHTML:''},
    '#masterAuto':{checked:true},
    '#nexusTextStatus':{textContent:'',classList:{toggle(){}}}
  };
  const root = {querySelector(selector){return fields[selector] || null;},querySelectorAll(){return [];}};
  document.querySelector = selector => selector === '#nexusTextSuite' ? root : null;
  window.NEXUSTextTools.open('master');
  listeners.get('change')[0]({target:{dataset:{masterChoice:'upper'},checked:true}});
  listeners.get('input')[0]({target:{value:'hello',dataset:{textInput:'master'},matches:s=>s==='[data-text-input]'}});
  await new Promise(resolve=>setTimeout(resolve,230));
  assert.match(fields['#masterResults'].innerHTML,/HELLO/);
  assert.match(fields['#masterResults'].innerHTML,/Words/);
  listeners.get('change')[0]({target:{dataset:{masterChoice:'json-pretty'},checked:true}});
  fields['#nexusTextInput'].value='{';
  const button={dataset:{textAction:'master-run',textTool:'master'}};
  listeners.get('click')[0]({target:{closest:s=>s==='[data-text-action]'?button:null},preventDefault(){}});
  assert.match(fields['#masterResults'].innerHTML,/Format JSON/);
  assert.match(fields['#masterResults'].innerHTML,/is-error/);
});

test('Base64 to Morse is available through the delegated conversion control', async () => {
  const {window, listeners, document} = loadUI();
  const classes={};
  const input={value:'U09T'},output={value:''},target={value:'morse'},status={textContent:'',classList:{toggle(name,value){classes[name]=value;}}};
  const elements={'#nexusTextInput':input,'#nexusTextOutput':output,'#nexusTextTargetFormat':target,'#nexusTextStatus':status};
  const root={querySelector(selector){return elements[selector]||null;}};
  const content={innerHTML:''};
  document.querySelector=selector=>selector==='#content'?content:selector==='#nexusTextSuite'?root:null;
  window.NEXUSTextTools.open('encoding');
  const button={dataset:{textAction:'convert-format'}};
  const event={target:{closest(selector){return selector==='[data-text-action]'?button:null;}},preventDefault(){}};
  listeners.get('click')[0](event);
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(output.value,'... --- ...');
  assert.equal(input.value,'U09T');
  assert.match(status.textContent,/Decoded as Base64 and encoded as Morse Code/);
  assert.equal(classes['is-error'],false);
});

test('NEXUS route loads the Text module after its dependencies and precaches its assets', () => {
  const index = fs.readFileSync(path.join(project, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(project, 'app.js'), 'utf8');
  const worker = fs.readFileSync(path.join(project, 'sw.js'), 'utf8');
  assert.ok(index.indexOf('text-tools-core.js') < index.indexOf('text-tools.js'));
  assert.ok(index.indexOf('text-tools.js') < index.indexOf('app.js'));
  assert.match(index, /data-nav="text"/);
  assert.match(app, /\['text','Text','document'\]/);
  assert.match(app, /text:\s*\(\)\s*=>\s*window\.NEXUSTextTools\?\.render\(\)/);
  assert.match(app, /window\.NEXUSTextTools\?\.getSearchEntries\?\.\(\)/);
  assert.match(app, /if\(entry\.textTool\)\{window\.NEXUSTextTools\?\.open\(entry\.textTool\);render\(\);\}/);
  assert.match(app, /pageSearchEntries\(\)\.filter\(entry=>entry\.textTool\)/);
  for (const asset of ['text-tools.css', 'text-tools-core.js', 'text-tools.js']) assert.ok(worker.includes(`'./${asset}'`));
});

test('delimited conversion runs through the delegated UI action and reports malformed data', () => {
  const {window, listeners, document} = loadUI();
  const classes = {};
  const elements = {
    '#nexusTextInput': {value:'name,note\r\nAda,"a,b"'},
    '#nexusTextOutput': {value:''},
    '#nexusDelimitedPreview': {innerHTML:''},
    '#nexusTextStatus': {textContent:'',classList:{toggle(name,value){classes[name]=value;}}}
  };
  const root = {querySelector(selector) { return elements[selector] || null; }};
  document.querySelector = selector => selector === '#nexusTextSuite' ? root : null;
  window.NEXUSTextTools.open('delimited');
  const button = {dataset:{textAction:'delimited-convert',textTool:'delimited'}};
  const event = {target:{closest(selector){return selector==='[data-text-action]'?button:null;}},preventDefault(){}};
  listeners.get('click')[0](event);
  assert.equal(elements['#nexusTextOutput'].value,'name\tnote\r\nAda\ta,b');
  assert.match(elements['#nexusDelimitedPreview'].innerHTML,/a,b/);
  assert.match(elements['#nexusTextStatus'].textContent,/Converted 2 rows/);

  elements['#nexusTextInput'].value='name,"unfinished';
  listeners.get('click')[0](event);
  assert.match(elements['#nexusTextStatus'].textContent,/unclosed quoted field/);
  assert.equal(classes['is-error'],true);
});

test('shared import handler loads UTF-8 files into the active tool without executing their contents', async () => {
  const {window, listeners, document} = loadUI();
  const input = {value:''}, status = {textContent:'',classList:{toggle(){}}};
  const root = {querySelector(selector){return selector==='#nexusTextInput'?input:selector==='#nexusTextStatus'?status:null;}};
  document.querySelector = selector => selector === '#nexusTextSuite' ? root : null;
  window.NEXUSTextTools.open('markdown');
  const file = new Blob(['# local ✓\n<script>not-run()</script>'],{type:'text/plain'});
  Object.defineProperty(file,'name',{value:'sample.md'});
  const fileInput = {id:'nexusTextFile',files:[file],value:'C:\\fakepath\\sample.md'};
  listeners.get('change')[0]({target:fileInput});
  await new Promise(resolve=>setTimeout(resolve,15));
  const html = window.NEXUSTextTools.render();
  assert.match(html,/# local ✓/);
  assert.match(html,/&lt;script&gt;not-run\(\)&lt;\/script&gt;/);
  assert.match(status.textContent,/loaded in this tab/);
  assert.equal(fileInput.value,'');
});

test('opening a Text tool updates the global breadcrumb state', () => {
  const {window, dispatched} = loadUI();
  window.NEXUSTextTools.open('encoding');
  assert.equal(dispatched.at(-1)?.type, 'nexus-text-tool-change');
  assert.equal(dispatched.at(-1)?.detail.tool, 'encoding');
  window.NEXUSTextTools.open('overview');
  assert.equal(dispatched.at(-1)?.detail.tool, 'overview');
});

test('the app renders Text tool breadcrumbs in its top navigation', () => {
  const app = fs.readFileSync(path.join(project, 'app.js'), 'utf8');
  const shell = fs.readFileSync(path.join(project, 'index.html'), 'utf8');
  assert.match(app, /activeTool=window\.NEXUSTextTools\?\.getState/);
  assert.match(app, /label:'Text',route:\{section:'text',textTool:'overview'\}/);
  assert.match(app, /data-breadcrumb-text-tool/);
  assert.match(app, /nexus-text-tool-change',updateShell/);
  assert.match(shell, /id="breadcrumbs"[\s\S]*id="globalSearch"/);
});
