/* Local, bounded adapter for the bundled Dropbox zxcvbn estimator. */
(function () {
  'use strict';

  var WINDOW_SIZE = 32;
  var MAX_MODELED_CODE_POINTS = 256;
  var LOG2_10 = Math.log2(10);

  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function labelFor(score) {
    if (score < 20) return 'Very Weak';
    if (score < 40) return 'Weak';
    if (score < 60) return 'Fair';
    if (score < 80) return 'Strong';
    return 'Very Strong';
  }
  function scoreForLog10(log10Guesses) {
    var value = Math.max(0, Number(log10Guesses) || 0);
    if (value < 3) return Math.round(value / 3 * 19);
    if (value < 6) return Math.round(20 + (value - 3) / 3 * 19);
    if (value < 8) return Math.round(40 + (value - 6) / 2 * 19);
    if (value < 10) return Math.round(60 + (value - 8) / 2 * 19);
    return Math.round(clamp(80 + (value - 10) * 0.5, 80, 100));
  }
  function safeUserInputs(values) {
    if (!Array.isArray(values)) return [];
    var seen = Object.create(null);
    return values.slice(0, 40).map(function (value) {
      return String(value || '').trim().slice(0, 64);
    }).filter(function (value) {
      var key = value.toLocaleLowerCase();
      if (value.length < 2 || seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }
  function matchLabel(match, brandTerms, token) {
    var brands = Array.isArray(brandTerms) ? brandTerms : [];
    var normalize = window.NEXUSPasswordBrands && window.NEXUSPasswordBrands.normalize;
    var key = normalize ? normalize(token) : String(token || '').toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
    if (brands.some(function (brand) { return (normalize ? normalize(brand) : String(brand).toLocaleLowerCase()) === key; })) return 'Brand or product name';
    if (match.dictionaryName === 'user_inputs') return 'Personal context term';
    return ({
      dictionary: 'Dictionary or common-password pattern',
      spatial: 'Keyboard pattern',
      repeat: 'Repeated pattern',
      sequence: 'Ordered sequence',
      date: 'Date pattern',
      regex: 'Structured pattern',
      bruteforce: 'Unstructured segment'
    })[match.pattern] || 'Recognized pattern';
  }
  function sanitizedMatches(result, source, globalStart, brandTerms) {
    var codePointsBefore = function (offset) { return Array.from(source.slice(0, offset)).length; };
    return (Array.isArray(result.sequence) ? result.sequence : []).map(function (match) {
      var start = codePointsBefore(Math.max(0, Number(match.i) || 0));
      var end = codePointsBefore(Math.max(0, (Number(match.j) || 0) + 1));
      var length = Math.max(1, end - start);
      var token = source.slice(Math.max(0, Number(match.i) || 0), Math.max(0, (Number(match.j) || 0) + 1));
      return {
        pattern: String(match.pattern || 'pattern'),
        label: matchLabel({pattern: String(match.pattern || ''), dictionaryName: String(match.dictionary_name || '')}, brandTerms, token),
        start: globalStart + start,
        end: globalStart + start + length,
        length: length,
        rank: Number.isFinite(Number(match.rank)) ? Number(match.rank) : null,
        dictionaryName: String(match.dictionary_name || ''),
        substitution: Boolean(match.l33t),
        guessesLog10: Number.isFinite(Number(match.guesses_log10)) ? Number(match.guesses_log10) : null
      };
    });
  }
  function rangesFor(length) {
    if (length <= MAX_MODELED_CODE_POINTS) return [{start: 0, end: length}];
    var half = Math.floor(MAX_MODELED_CODE_POINTS / 2);
    return [{start: 0, end: half}, {start: length - half, end: length}];
  }
  function evaluatePartition(codePoints, userInputs, rightAligned, brandTerms) {
    var ranges = rangesFor(codePoints.length);
    var totalLog10 = 0;
    var matches = [];
    var modeledCodePoints = 0;
    var calculationMs = 0;
    var estimate = window.zxcvbn;
    ranges.forEach(function (range) {
      var segmentLength = range.end - range.start;
      var firstLength = rightAligned && segmentLength > WINDOW_SIZE ? segmentLength % WINDOW_SIZE : 0;
      var cursor = range.start;
      if (firstLength > 0) {
        var first = codePoints.slice(cursor, cursor + firstLength).join('');
        var firstStart = performance.now();
        var firstResult = estimate(first, userInputs);
        calculationMs += performance.now() - firstStart;
        totalLog10 += Math.max(0, Number(firstResult.guesses_log10) || 0);
        matches = matches.concat(sanitizedMatches(firstResult, first, cursor, brandTerms));
        modeledCodePoints += firstLength;
        cursor += firstLength;
      }
      while (cursor < range.end) {
        var end = Math.min(range.end, cursor + WINDOW_SIZE);
        var part = codePoints.slice(cursor, end).join('');
        var started = performance.now();
        var result = estimate(part, userInputs);
        calculationMs += performance.now() - started;
        totalLog10 += Math.max(0, Number(result.guesses_log10) || 0);
        matches = matches.concat(sanitizedMatches(result, part, cursor, brandTerms));
        modeledCodePoints += end - cursor;
        cursor = end;
      }
    });
    return {log10Guesses: totalLog10, matches: matches, modeledCodePoints: modeledCodePoints, calculationMs: calculationMs};
  }

  function patternNearChunkBoundary(result, ranges) {
    var boundaries = [];
    ranges.forEach(function (range) {
      var span = range.end - range.start;
      var offset = span % WINDOW_SIZE;
      var boundary = range.start + (offset || WINDOW_SIZE);
      while (boundary < range.end) { boundaries.push(boundary); boundary += WINDOW_SIZE; }
    });
    return (result.matches || []).some(function (match) {
      if (match.pattern === 'bruteforce') return false;
      return boundaries.some(function (boundary) {
        return Math.abs(match.start - boundary) <= 5 || Math.abs(match.end - boundary) <= 5;
      });
    });
  }

  function analyze(password, userInputs) {
    var value = String(password || '');
    var codePoints = Array.from(value);
    if (!codePoints.length) return null;
    if (typeof window.zxcvbn !== 'function') throw new Error('The local password pattern estimator did not load. Reload NEXUS and try again.');
    var personalTerms = safeUserInputs(userInputs).slice(0, 20);
    var brandTerms = window.NEXUSPasswordBrands && typeof window.NEXUSPasswordBrands.findMatches === 'function'
      ? safeUserInputs(window.NEXUSPasswordBrands.findMatches(value)).slice(0, 20)
      : [];
    var terms = safeUserInputs(personalTerms.concat(brandTerms));
    var ranges = rangesFor(codePoints.length);
    var right = evaluatePartition(codePoints, terms, true, brandTerms);
    var needAlternate = codePoints.length <= WINDOW_SIZE * 2 || terms.length > 0 || patternNearChunkBoundary(right, ranges);
    var left = needAlternate ? evaluatePartition(codePoints, terms, false, brandTerms) : right;
    var selected = right.log10Guesses < left.log10Guesses ? right : left;
    var log10Guesses = Math.max(0, selected.log10Guesses);
    var score = scoreForLog10(log10Guesses);
    return {
      version: 'zxcvbn 4.4.2 · local',
      log10Guesses: log10Guesses,
      guessabilityBits: log10Guesses * LOG2_10,
      score: score,
      label: labelFor(score),
      matches: selected.matches,
      modeledCodePoints: selected.modeledCodePoints,
      totalCodePoints: codePoints.length,
      partial: selected.modeledCodePoints < codePoints.length,
      calculationMs: selected.calculationMs
    };
  }

  window.NEXUSPasswordStrengthModel = {analyze: analyze, scoreForLog10: scoreForLog10, version: 'zxcvbn 4.4.2 · local'};
}());
