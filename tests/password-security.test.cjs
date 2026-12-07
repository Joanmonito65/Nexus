'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');
let analyzer;
function loadAnalyzer() {
  if (analyzer) return analyzer;
  const context = {
    console,
    Intl,
    TextEncoder,
    performance,
    document: { addEventListener() {} },
    addEventListener() {},
    removeEventListener() {}
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(projectRoot, 'vendor/zxcvbn.js'), 'utf8'), context, { filename: 'vendor/zxcvbn.js' });
  vm.runInContext(fs.readFileSync(path.join(projectRoot, 'password-brands.js'), 'utf8'), context, { filename: 'password-brands.js' });
  vm.runInContext(fs.readFileSync(path.join(projectRoot, 'password-strength-model.js'), 'utf8'), context, { filename: 'password-strength-model.js' });
  let source = fs.readFileSync(path.join(projectRoot, 'password-security.js'), 'utf8');
  const anchor = '  function log10(value) {';
  assert.equal(source.split(anchor).length - 1, 1, 'analysis function instrumentation anchor should remain unique');
  source = source.replace(anchor, '  window.__testAnalyzePassword = analyzePassword;\n' + anchor);
  vm.runInContext(source, context, { filename: 'password-security.js' });
  analyzer = context.__testAnalyzePassword;
  assert.equal(typeof analyzer, 'function');
  return analyzer;
}
function randomLookingText(length) {
  let state = 0x6d2b79f5;
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()-_=+[]{}:,.?';
  let result = '';
  for (let i = 0; i < length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    result += alphabet[state % alphabet.length];
  }
  return result;
}

test('common password is identified as highly guessable', () => {
  const result = loadAnalyzer()('password');
  assert.ok(result.score < 20, `expected weak score, got ${result.score}`);
  assert.ok(result.isCommon);
  assert.ok(result.risks.some(item => item.id === 'common'));
});

test('short common fragment does not collapse a long high-variation input', () => {
  const analyze = loadAnalyzer();
  const randomPart = randomLookingText(100);
  const baseline = analyze(randomPart);
  const appended = analyze(randomPart + 'password');
  assert.ok(baseline.score >= 80, `baseline score ${baseline.score}`);
  assert.ok(appended.score >= 80, `appended score ${appended.score}`);
  assert.ok(appended.guessabilityBits > baseline.guessabilityBits - 25,
    `short common suffix collapsed estimate: ${baseline.guessabilityBits} -> ${appended.guessabilityBits}`);
  assert.equal(appended.isCommon, false);
  assert.ok(appended.risks.some(item => item.id === 'incidental-dictionary'));
  assert.ok(!appended.risks.some(item => item.id === 'common'));
  assert.ok(appended.modelMatches.every(match => !Object.hasOwn(match, 'token') && !Object.hasOwn(match, 'matchedText')), 'raw matched text must not be exposed');
});

test('common human variation remains below a random manager-style string', () => {
  const result = loadAnalyzer()('Password1!');
  assert.ok(result.score < 60, 'expected common variation below 60, got ' + result.score);
  assert.ok(result.isCommon || result.risks.some(item => item.id === 'dictionary'));
});

test('well-known brand and product names receive a distinct local warning', () => {
  const analyze = loadAnalyzer();
  for (const sample of ['Apple', 'Google', 'Nike', 'Samsung', 'Amazon']) {
    const result = analyze(sample);
    assert.ok(result.score < 60, `${sample} should not be rated strong: ${result.score}`);
    assert.equal(result.brandWord, true, `${sample} should be recognized as a brand word`);
    assert.ok(result.risks.some(item => item.id === 'brand-word'), `${sample} should have a specific brand warning`);
    assert.ok(!result.risks.some(item => item.id === 'common'), 'brand matching should not be mislabeled as a common-password list hit');
    assert.ok(result.modelMatches.every(match => !Object.hasOwn(match, 'token') && !Object.hasOwn(match, 'matchedText')));
  }
});

test('a brand fragment in a long random-looking input is contextual, not a whole-password penalty', () => {
  const analyze = loadAnalyzer();
  const randomPart = randomLookingText(100);
  const baseline = analyze(randomPart);
  const appended = analyze(randomPart + 'Apple');
  assert.ok(baseline.score >= 80, `baseline score ${baseline.score}`);
  assert.ok(appended.score >= 80, `brand suffix collapsed estimate: ${baseline.score} -> ${appended.score}`);
  assert.equal(appended.isCommon, false);
  assert.ok(appended.risks.some(item => item.id === 'incidental-brand'));
  assert.ok(!appended.risks.some(item => item.id === 'brand-word' || item.id === 'common'));
  assert.ok(!JSON.stringify(appended.modelMatches).toLowerCase().includes('apple'));
});

test('educational challenge pairs rank the patterned sample below the random sample', () => {
  const analyze = loadAnalyzer();
  const rounds = [
    ['Summer2025!', 'n8#Q2vR5!mK'],
    ['qwerty123456', 'R4@kN7!pX2#v'],
    ['abababababab', 'f3$W8mQ1#tL6'],
    ['Welcome2026!', '7x!K3v#Q9mR2']
  ];
  for (const [patterned, randomLike] of rounds) {
    assert.ok(analyze(randomLike).score > analyze(patterned).score, 'random-like challenge sample should score higher');
  }
});

test('new analyzer UI nodes and local script order are present', () => {
  const html = fs.readFileSync(path.join(projectRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(projectRoot, 'password-security.css'), 'utf8');
  const sw = fs.readFileSync(path.join(projectRoot, 'sw.js'), 'utf8');
  for (const id of ['personalTerms', 'personalTermsStatus', 'modelSequence', 'modelSequenceCount']) {
    assert.equal(html.split('id="' + id + '"').length - 1, 1, id + ' should exist exactly once');
  }
  assert.ok(html.indexOf('password-brands.js') < html.indexOf('password-strength-model.js'));
  assert.ok(html.indexOf('vendor/zxcvbn.js') < html.indexOf('password-strength-model.js'));
  assert.ok(html.indexOf('password-strength-model.js') < html.indexOf('password-security.js'));
  assert.match(sw, /vendor\/zxcvbn\.js/);
  assert.match(sw, /password-brands\.js/);
  assert.match(sw, /password-strength-model\.js/);
  assert.ok(fs.existsSync(path.join(projectRoot, 'vendor/zxcvbn-LICENSE.txt')));
  assert.match(css, /\.context-terms/);
  assert.match(css, /\.model-sequence-item/);
  assert.match(css, /max-width: 600px/);
  const modelSources = fs.readFileSync(path.join(projectRoot, 'password-brands.js'), 'utf8') + fs.readFileSync(path.join(projectRoot, 'password-strength-model.js'), 'utf8') + fs.readFileSync(path.join(projectRoot, 'vendor/zxcvbn.js'), 'utf8');
  assert.doesNotMatch(modelSources, /fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket/);
});

test('optional local terms affect estimate without exposing term text', () => {
  const analyze = loadAnalyzer();
  const sample = randomLookingText(50) + 'Bluejay' + randomLookingText(28);
  const withoutContext = analyze(sample);
  const withContext = analyze(sample, null, ['Bluejay']);
  assert.ok(withContext.guessabilityBits < withoutContext.guessabilityBits,
    `expected context to lower modeled guesses: ${withoutContext.guessabilityBits} -> ${withContext.guessabilityBits}`);
  assert.ok(withContext.risks.some(item => item.id === 'personal-context'));
  assert.ok(!JSON.stringify(withContext.modelMatches).toLowerCase().includes('bluejay'));
});

test('long inputs are bounded and disclose partial analysis', () => {
  const result = loadAnalyzer()(randomLookingText(300) + 'password');
  assert.equal(result.modelCoverage, 256);
  assert.equal(result.modelTotal, 308);
  assert.equal(result.modelPartial, true);
  assert.ok(result.score >= 80);
  assert.ok(result.modelCalculationMs < 1500, `analysis took ${result.modelCalculationMs} ms`);
});

test('generated password estimates use the known configured pool', () => {
  const password = 'Aa1!'.repeat(6);
  const result = loadAnalyzer()(password, { origin: 'generated', poolSize: 94 });
  assert.equal(result.guessabilityBits, password.length * Math.log2(94));
  assert.equal(result.modelVersion, 'Web Crypto configured pool');
  assert.equal(result.confidence, 'High for generator settings');
});

test('Unicode statistics count code points, graphemes, and UTF-8 bytes separately', () => {
  const result = loadAnalyzer()('A😀e\u0301');
  assert.equal(result.length, 4);
  assert.equal(result.graphemes, 3);
  assert.equal(result.utf8Bytes, 8);
});

