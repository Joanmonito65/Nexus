const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'scientific-calculator.js'), 'utf8');

function makeApp(services = {}) {
  const listeners = {};
  const nodes = new Map();
  const node = selector => {
    if (!nodes.has(selector)) nodes.set(selector, {
      value: '', textContent: '', innerHTML: '', hidden: false,
      classList: { toggle() {} }, focus() {}, setSelectionRange() {}
    });
    return nodes.get(selector);
  };
  const known = new Set([
    '[data-calc-expression]', '[data-calc-result]', '[data-calc-status]',
    '[data-calc-preview]', '[data-calc-preview-value]', '[data-calc-save-status]',
    '[data-calc-function-results]', '[data-base-input]', '[data-base-hint]',
    '[data-converter-input]', '[data-converter-output]', '[data-converter-status]',
    '[data-base-custom-output]', '[data-solver-result]', ...['2','8','10','16'].map(x => '[data-base-output="' + x + '"]')
  ]);
  const root = {
    innerHTML: '', className: '',
    querySelector: selector => known.has(selector) ? node(selector) : null,
    querySelectorAll: () => [],
    addEventListener: (type, fn) => { listeners[type] = fn; },
    contains: () => true,
    replaceChildren() {}
  };
  const document = {
    body: {}, activeElement: null,
    createElement: () => root,
    addEventListener: (type, fn) => { listeners['document-' + type] = fn; }
  };
  document.activeElement = document.body;
  const timers = new Map();
  let timerId=0;
  const window = {
    addEventListener() {},
    setTimeout: fn => { const id=++timerId;timers.set(id,fn);return id; },
    clearTimeout: id => timers.delete(id)
  };
  vm.runInNewContext(source, { window, document, Intl, Date, Math, Number, BigInt, Set, Map, Uint32Array });
  const api = window.NEXUSScientificCalculator;
  const host = { replaceChildren() {} };
  api.mount(host, { workspaceId: 'test', readPreferences: () => ({}), ...services });
  function input(selector, value) {
    if (known.has(selector)) node(selector).value = value;
    const target = { value, matches: x => x === selector };
    listeners.input({ target });
  }
  function click(selector, attrs) {
    const target = {
      dataset: attrs || {},
      closest: x => x === selector ? target : null,
      getAttribute: x => (attrs || {})[x] || null,
      hasAttribute: x => Object.prototype.hasOwnProperty.call(attrs || {}, x)
    };
    listeners.click({ target });
  }
  function change(selector, value) {
    listeners.change({ target: { value, matches: x => x === selector } });
  }
  function flushTimers(){const callbacks=Array.from(timers.values());timers.clear();callbacks.forEach(fn=>fn());}
  return { api, node, input, click, change, root, listeners, document, flushTimers };
}

function near(actual, expected, tolerance = 1e-12) {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), actual + ' != ' + expected);
}

test('precedence, signs, powers, factorials and implicit multiplication', () => {
  const { api } = makeApp();
  const calc = x => api.evaluateExpression(x, 'deg', 0, true);
  for (const [expression, expected] of [
    ['2+3*4',14], ['(2+3)*4',20], ['-2^2',-4], ['2^3^2',512],
    ['2^-3',0.125], ['5!',120], ['0!',1], ['2(3+4)',14], ['3pi',3*Math.PI],
    ['root(-27,3)',-3], ['log(8,2)',3], ['comb(8,3)',56], ['perm(5,2)',20],
    ['50%',0.5], ['sum(50%,25%)',0.75], ['5%2',1], ['gcd(-7)',7], ['lcm(-7)',7]
  ]) near(calc(expression), expected);
  assert.equal(api.evaluateExpression('2+3*4','deg',0,false),20);
});

test('trigonometric modes, reciprocals and stable functions', () => {
  const { api } = makeApp();
  const calc = (x, mode = 'deg') => api.evaluateExpression(x, mode, 0, true);
  assert.equal(calc('sin(180)'), 0);
  assert.equal(calc('cos(90)'), 0);
  near(calc('sec(60)'), 2);
  near(calc('csc(30)'), 2);
  near(calc('cot(45)'), 1);
  near(calc('acot(1)'), 45);
  near(calc('sin(pi/2)', 'rad'), 1);
  near(calc('sin(100)', 'grad'), 1);
  near(calc('atan2(1,1)', 'grad'), 50);
  near(calc('rad(180)'), Math.PI);
  near(calc('deg(pi)'), 180);
  near(calc('log1p(1e-10)'), Math.log1p(1e-10));
  near(calc('expm1(1e-10)'), Math.expm1(1e-10));
  near(calc('sech(0)'), 1);
});

test('statistics and numeric tools use documented conventions', () => {
  const { api } = makeApp();
  const calc = x => api.evaluateExpression(x, 'deg', 0, true);
  for (const [expression, expected] of [
    ['variance(2,4,6)',8/3], ['samplevar(2,4,6)',4], ['samplesd(2,4,6)',2],
    ['median(1,2,3,4)',2.5], ['quantile(0.25,1,2,3,4)',1.75],
    ['rms(3,4)',Math.sqrt(12.5)], ['geomean(2,8)',4], ['harmonic(2,6)',3],
    ['range(4,-1,2)',5], ['count(4,-1,2)',3], ['trunc(-2.8)',-2],
    ['frac(-2.75)',-0.75], ['clamp(12,0,10)',10], ['gcd(24,36)',12], ['lcm(4,6)',12]
  ]) near(calc(expression), expected);
});

test('invalid and singular mathematical inputs produce errors', () => {
  const { api } = makeApp();
  for (const expression of [
    '', '1/0', 'sqrt(-1)', 'tan(90)', 'csc(0)', 'log1p(-1)',
    'samplevar(1)', 'quantile(2,1)', 'geomean(-1,2)', '5.5!', '171!',
    'sin()', 'sin(1,2)', '2+', '(2+3', '1e999', 'unknown(2)'
  ]) assert.throws(() => api.evaluateExpression(expression,'deg',0,true), expression);
  near(api.evaluateExpression('csc(1e-20)','rad',0,true), 1e20);
});

test('integer bases are exact and reject partial or invalid digits', () => {
  const { api } = makeApp();
  assert.equal(api.parseIntegerValue('0xFFFFFFFFFFFFFFFF','auto').toString(), '18446744073709551615');
  assert.equal(api.parseIntegerValue('-0b101','auto').toString(), '-5');
  assert.equal(api.parseIntegerValue('Z','36').toString(), '35');
  assert.equal(api.parseIntegerValue('101','2').toString(), '5');
  for (const [value, base] of [['0b102','auto'],['12z','10'],['0x','auto'],['1_0','2'],['-','auto']])
    assert.throws(() => api.parseIntegerValue(value,base));
});

test('equation solver handles real, complex, degenerate and simultaneous equations', () => {
  const { api } = makeApp();
  const solve = (mode, inputs) => api.solveEquation(mode, inputs);
  const real=solve('quadratic',{a:'1',b:'-3',c:'2'}).values;
  near(real[0],1); near(real[1],2);
  const complex = solve('quadratic',{a:'1',b:'0',c:'1'});
  assert.equal(complex.kind,'complex'); near(complex.real,0); near(complex.imaginary,1);
  assert.equal(solve('quadratic',{a:'0',b:'0',c:'0'}).kind,'infinite');
  assert.equal(solve('quadratic',{a:'0',b:'0',c:'1'}).kind,'none');
  near(solve('quadratic',{a:'0',b:'2',c:'-6'}).values[0],3);
  const roots=solve('quadratic',{a:'1',b:'100000000',c:'1'}).values;
  near(roots[0],-1e8); assert.ok(Math.abs(roots[1]+1e-8)<1e-22);
  const system=solve('system',{p:'2',q:'3',r:'8',s:'1',t:'-1',u:'1'});
  near(system.values[0],2.2); near(system.values[1],1.2);
  assert.equal(solve('system',{p:'1',q:'2',r:'3',s:'2',t:'4',u:'6'}).kind,'infinite');
  assert.equal(solve('system',{p:'1',q:'2',r:'3',s:'2',t:'4',u:'7'}).kind,'none');
  assert.throws(() => solve('quadratic',{a:'',b:'1',c:'2'}));
});

test('mounted controls generate markup and update preview, results, history examples and bases', () => {
  const app = makeApp();
  assert.match(app.root.innerHTML, /calc-function-guide/);
  assert.match(app.root.innerHTML, /data-calc-history-search/);
  assert.match(app.root.innerHTML, /data-base-source/);
  assert.match(app.root.innerHTML, /data-solver-fields="quadratic"/);
  assert.doesNotMatch(app.root.innerHTML, /\$\{/);
  app.input('[data-calc-expression]', '2+3*4');
  assert.equal(app.node('[data-calc-preview]').hidden, false);
  assert.equal(app.node('[data-calc-preview-value]').textContent, '14');
  app.click('[data-calc-action],[data-calc-insert]', { 'data-calc-action': 'calculate' });
  assert.equal(app.node('[data-calc-result]').textContent, '14');
  assert.equal(app.node('[data-calc-preview]').hidden, true);
  app.input('[data-calc-expression]', '2+');
  assert.equal(app.node('[data-calc-preview]').hidden, true);
  app.input('[data-base-input]', '0b102');
  assert.match(app.node('[data-base-hint]').textContent, /not a digit/);
  app.input('[data-base-input]', '0xFFFFFFFFFFFFFFFF');
  assert.equal(app.node('[data-base-output="10"]').textContent, '18446744073709551615');
  app.input('[data-calc-function-search]', 'samplevar');
  assert.match(app.node('[data-calc-function-results]').innerHTML, /samplevar/);
  app.click('[data-calc-action],[data-calc-insert]', { 'data-calc-action': 'solve-equation' });
  assert.match(app.node('[data-solver-result]').textContent, /x1 = 1/);
  app.api.unmount();
});

test('unit conversion clears stale results and rejects invalid or impossible values', () => {
  const app=makeApp();
  app.change('[data-converter-type]','temperature');
  app.input('[data-converter-input]','0');
  assert.equal(app.node('[data-converter-output]').value, '32');
  app.input('[data-converter-input]','-300');
  assert.equal(app.node('[data-converter-output]').value, '');
  assert.match(app.node('[data-converter-status]').textContent,/absolute zero/);
  app.input('[data-converter-input]','1,2,3');
  assert.equal(app.node('[data-converter-output]').value, '');
  assert.match(app.node('[data-converter-status]').textContent,/valid number/);
  app.input('[data-converter-input]','');
  assert.match(app.node('[data-converter-status]').textContent,/Enter a value/);
  app.api.unmount();
});

test('workspace saves are ordered and never report success before the latest write', async () => {
  const writes=[];
  let release;
  const app=makeApp({savePreferences: snapshot => {
    writes.push(snapshot.currentExpression);
    if(writes.length===1)return new Promise(resolve=>{release=resolve;});
    return Promise.resolve();
  }});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  app.input('[data-calc-expression]','1');app.flushTimers();await tick();
  app.input('[data-calc-expression]','2');app.flushTimers();await tick();
  assert.deepEqual(writes,['1']);
  assert.equal(app.node('[data-calc-save-status]').textContent,'Saving…');
  release();await tick();
  assert.deepEqual(writes,['1','2']);
  app.api.unmount();
});
