(function () {
  'use strict';

  var root = null;
  var bridge = null;
  var angleMode = 'deg';
  var lastAnswer = 0;
  var memoryValue = null;
  var currentExpression = '';
  var currentResult = null;
  var answerVisible = false;
  var lastRepeatOperation = null;
  var currentError = '';
  var calculationHistory = [];
  var historySelection = new Set();
  var historySelectMode = false;
  var activePanel = 'basic';
  var notesText = '';
  var converter = { type: 'length', from: 'meter', to: 'foot', input: '1', output: '', source: 'from', manualRate: '' };
  var ISO_CURRENCY_DATA = Array.isArray(window.NEXUS_ISO_CURRENCIES) ? window.NEXUS_ISO_CURRENCIES : [['USD','US Dollar'],['EUR','Euro']];
  var CURRENCY_CODE_SET = new Set(ISO_CURRENCY_DATA.map(function (entry) { return entry[0]; }));
  var currencyNames = Object.create(null);
  var currencySymbols = Object.create(null);
  ISO_CURRENCY_DATA.forEach(function (entry) { currencyNames[entry[0]] = entry[1]; currencySymbols[entry[0]] = currencySymbol(entry[0]); });
  var currencyRates = Object.create(null);
  var currencySnapshot = null;
  var currencyLastAttemptAt = 0;
  var currencyRequest = null;
  var currencyAbortController = null;
  var currencyRefreshTimer = 0;
  var currencySearches = { from: '', to: '' };
  var CURRENCY_MIN_REQUEST_GAP_MS = 60 * 60 * 1000;
  var saveTimer = 0;
  var saveSequence = 0;
  var saveStatus = 'Workspace ready';
  var converterSequence = 0;
  var loadedWorkspaceId = null;
  var baseInputValue = '';
  var settings = {
    language: 'en', precision: 12, scientificThreshold: 12, grouping: true,
    europeanSeparator: false, leadingZero: true, fractionMode: false,
    improperFractions: false, numberWords: false, pemdas: true, autoMemory: true,
    appendAfterAnswer: true, trimAnswerBackspace: true, repeatEquals: false,
    autoCloseParentheses: true, iteratedFactorials: false, notesEnabled: true, practiceMode: false,
    historyLimit: 1000
  };

  var FUNCTION_NAMES = new Set([
    'SIN','COS','TAN','ASIN','ACOS','ATAN','ATAN2','SINH','COSH','TANH','ASINH','ACOSH','ATANH',
    'SQRT','CBRT','ROOT','LN','LOG','LOG2','LOG10','EXP','ABS','ROUND','FLOOR','CEIL','SIGN',
    'MIN','MAX','SUM','MEAN','AVERAGE','MEDIAN','VARIANCE','STDEV','STDDEV','HYPOT','GCD','LCM',
    'COMB','PERM','MOD','CLAMP'
  ]);
  var CONSTANT_NAMES = new Set(['PI','E','ANS','TAU','PHI','SQRT2','C','G','H','NA']);
  function currencySymbol(code) {
    try {
      var part = new Intl.NumberFormat('en-US', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(1).find(function (item) { return item.type === 'currency'; });
      return part && part.value !== code && !/^[A-Z]{3}$/.test(part.value) ? part.value : '';
    } catch (error) { return ''; }
  }
  function currencyUnitLabel(code, name) {
    var symbol = currencySymbol(code);
    return name + ' (' + code + (symbol ? ' · ' + symbol : '') + ')';
  }
  var UNIT_GROUPS = {
    length:{label:'Length',units:[['millimeter','Millimeter',.001],['centimeter','Centimeter',.01],['meter','Meter',1],['kilometer','Kilometer',1000],['inch','Inch',.0254],['foot','Foot',.3048],['feet_inches','Feet and inches',.3048],['yard','Yard',.9144],['mile','Mile',1609.344],['nautical_mile','Nautical mile',1852]]},
    weight:{label:'Mass',units:[['milligram','Milligram',.000001],['gram','Gram',.001],['kilogram','Kilogram',1],['metric_ton','Metric ton',1000],['ounce','Ounce',.028349523125],['pound','Pound',.45359237],['stone','Stone',6.35029318],['ton_us','US short ton',907.18474]]},
    temperature:{label:'Temperature',units:[['celsius','Celsius'],['fahrenheit','Fahrenheit'],['kelvin','Kelvin']]},
    time:{label:'Time',units:[['millisecond','Millisecond',.001],['second','Second',1],['minute','Minute',60],['hour','Hour',3600],['day','Day',86400],['week','Week',604800],['year','Year',31557600]]},
    speed:{label:'Speed',units:[['meter_per_second','Meter / second',1],['kilometer_per_hour','Kilometer / hour',1/3.6],['mile_per_hour','Mile / hour',.44704],['foot_per_second','Foot / second',.3048],['knot','Knot',.5144444444444445]]},
    pressure:{label:'Pressure',units:[['pascal','Pascal',1],['kilopascal','Kilopascal',1000],['bar','Bar',100000],['atmosphere','Atmosphere',101325],['psi','Pounds / sq. inch',6894.757293168],['torr','Torr',133.3223684211]]},
    area:{label:'Area',units:[['square_millimeter','Square millimeter',.000001],['square_centimeter','Square centimeter',.0001],['square_meter','Square meter',1],['square_kilometer','Square kilometer',1000000],['square_inch','Square inch',.00064516],['square_foot','Square foot',.09290304],['acre','Acre',4046.8564224],['hectare','Hectare',10000]]},
    volume:{label:'Volume',units:[['milliliter','Milliliter',.001],['liter','Liter',1],['cubic_meter','Cubic meter',1000],['teaspoon_us','US teaspoon',.00492892159375],['tablespoon_us','US tablespoon',.01478676478125],['fluid_ounce_us','US fluid ounce',.0295735295625],['cup_us','US cup',.2365882365],['pint_us','US pint',.473176473],['quart_us','US quart',.946352946],['gallon_us','US gallon',3.785411784]]},
    energy:{label:'Energy',units:[['joule','Joule',1],['kilojoule','Kilojoule',1000],['calorie','Calorie',4.184],['kilocalorie','Kilocalorie',4184],['watt_hour','Watt hour',3600],['kilowatt_hour','Kilowatt hour',3600000],['btu','BTU',1055.05585262]]},
    power:{label:'Power',units:[['watt','Watt',1],['kilowatt','Kilowatt',1000],['megawatt','Megawatt',1000000],['horsepower','Horsepower',745.699871582],['btu_per_hour','BTU / hour',.293071070172]]},
    data:{label:'Digital storage',units:[['bit','Bit',.125],['byte','Byte',1],['kilobyte','Kilobyte (1000 B)',1000],['megabyte','Megabyte (1000 B)',1000000],['gigabyte','Gigabyte (1000 B)',1000000000],['terabyte','Terabyte (1000 B)',1e12],['kibibyte','Kibibyte (1024 B)',1024],['mebibyte','Mebibyte (1024 B)',1048576],['gibibyte','Gibibyte (1024 B)',1073741824],['tebibyte','Tebibyte (1024 B)',1099511627776]]},
    angle:{label:'Angle',units:[['radian','Radian',1],['degree','Degree',Math.PI/180],['gradian','Gradian',Math.PI/200],['arcminute','Arcminute',Math.PI/10800],['arcsecond','Arcsecond',Math.PI/648000],['turn','Full turn',Math.PI*2]]},
    frequency:{label:'Frequency',units:[['hertz','Hertz',1],['kilohertz','Kilohertz',1000],['megahertz','Megahertz',1e6],['gigahertz','Gigahertz',1e9],['rpm','Revolutions / minute',1/60]]},
    force:{label:'Force',units:[['newton','Newton',1],['kilonewton','Kilonewton',1000],['dyne','Dyne',.00001],['pound_force','Pound-force',4.4482216152605],['kilogram_force','Kilogram-force',9.80665]]},
    acceleration:{label:'Acceleration',units:[['meter_second2','Meter / second²',1],['foot_second2','Foot / second²',.3048],['standard_gravity','Standard gravity',9.80665]]},
    dataRate:{label:'Data rate',units:[['bit_second','Bit / second',1],['kilobit_second','Kilobit / second',1000],['megabit_second','Megabit / second',1e6],['gigabit_second','Gigabit / second',1e9],['byte_second','Byte / second',8],['megabyte_second','Megabyte / second',8e6]]},
    money:{label:'Currency',units:ISO_CURRENCY_DATA.map(function(entry){return [entry[0],currencyUnitLabel(entry[0],entry[1])];})}
  };
  var UNIT_DEFAULTS={length:['meter','foot'],weight:['kilogram','pound'],temperature:['celsius','fahrenheit'],time:['minute','second'],speed:['kilometer_per_hour','mile_per_hour'],pressure:['pascal','psi'],area:['square_meter','square_foot'],volume:['liter','gallon_us'],energy:['joule','kilocalorie'],power:['watt','horsepower'],data:['megabyte','byte'],angle:['degree','radian'],frequency:['hertz','kilohertz'],force:['newton','pound_force'],acceleration:['meter_second2','standard_gravity'],dataRate:['megabit_second','megabyte_second'],money:['USD','EUR']};
  var LANGUAGES={
    en:{title:'Scientific Calculator',description:'Evaluate expressions locally with a safe mathematical parser.',basic:'Basic',scientific:'Scientific',convert:'Convert',base:'Base tools',history:'History',notes:'Notes',settings:'Settings',expression:'Expression',result:'Result',ready:'Ready',copy:'Copy result',appearance:'NEXUS appearance',updateRates:'Update rates',clear:'Clear',calculate:'Calculate',saved:'Saved in this workspace'},
    es:{title:'Calculadora científica',description:'Evalúa expresiones localmente con un analizador matemático seguro.',basic:'Básica',scientific:'Científica',convert:'Convertir',base:'Bases',history:'Historial',notes:'Notas',settings:'Ajustes',expression:'Expresión',result:'Resultado',ready:'Lista',copy:'Copiar resultado',appearance:'Apariencia NEXUS',updateRates:'Actualizar tasas',clear:'Borrar',calculate:'Calcular',saved:'Guardado en este espacio'},
    fr:{title:'Calculatrice scientifique',description:'Évaluez les expressions localement avec un analyseur mathématique sûr.',basic:'Simple',scientific:'Scientifique',convert:'Convertir',base:'Bases',history:'Historique',notes:'Notes',settings:'Réglages',expression:'Expression',result:'Résultat',ready:'Prêt',copy:'Copier le résultat',appearance:'Apparence NEXUS',updateRates:'Actualiser les taux',clear:'Effacer',calculate:'Calculer',saved:'Enregistré dans cet espace'},
    de:{title:'Wissenschaftlicher Rechner',description:'Berechnet Ausdrücke lokal mit einem sicheren mathematischen Parser.',basic:'Einfach',scientific:'Wissenschaftlich',convert:'Umrechnen',base:'Zahlensysteme',history:'Verlauf',notes:'Notizen',settings:'Einstellungen',expression:'Ausdruck',result:'Ergebnis',ready:'Bereit',copy:'Ergebnis kopieren',appearance:'NEXUS-Erscheinungsbild',updateRates:'Kurse aktualisieren',clear:'Löschen',calculate:'Berechnen',saved:'In diesem Arbeitsbereich gespeichert'},
    pt:{title:'Calculadora científica',description:'Avalie expressões localmente com um analisador matemático seguro.',basic:'Básica',scientific:'Científica',convert:'Converter',base:'Bases',history:'Histórico',notes:'Notas',settings:'Configurações',expression:'Expressão',result:'Resultado',ready:'Pronta',copy:'Copiar resultado',appearance:'Aparência NEXUS',updateRates:'Atualizar taxas',clear:'Limpar',calculate:'Calcular',saved:'Salvo neste espaço'},
    it:{title:'Calcolatrice scientifica',description:'Calcola espressioni in locale con un parser matematico sicuro.',basic:'Base',scientific:'Scientifica',convert:'Converti',base:'Basi',history:'Cronologia',notes:'Note',settings:'Impostazioni',expression:'Espressione',result:'Risultato',ready:'Pronta',copy:'Copia risultato',appearance:'Aspetto NEXUS',updateRates:'Aggiorna tassi',clear:'Cancella',calculate:'Calcola',saved:'Salvato in questo spazio'}
  };
  function tr(key){return (LANGUAGES[settings.language]||LANGUAGES.en)[key]||LANGUAGES.en[key]||key;}

  function tokenize(source) {
    source = String(source == null ? '' : source).replace(/[×]/g, '*').replace(/[÷]/g, '/').replace(/[−–]/g, '-').replace(/[π]/g, 'pi').trim();
    if (!source) throw new Error('Enter an expression first.');
    if (source.length > 512) throw new Error('Keep expressions to 512 characters or fewer.');
    var tokens = [];
    var index = 0;
    var parenDepth = 0;
    while (index < source.length) {
      var rest = source.slice(index);
      if (/^\s+/.test(rest)) { index += rest.match(/^\s+/)[0].length; continue; }
      var number = rest.match(/^(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))(?:[eE][+-]?\d+)?/);
      if (number) {
        var numericValue = Number(number[0]);
        if (!Number.isFinite(numericValue)) throw new Error('That number is outside the supported range.');
        tokens.push({ type: 'number', value: numericValue, raw: number[0] });
        index += number[0].length;
        continue;
      }
      var identifier = rest.match(/^[A-Za-z][A-Za-z0-9_]*/);
      if (identifier) {
        tokens.push({ type: 'id', value: identifier[0].toUpperCase(), raw: identifier[0] });
        index += identifier[0].length;
        continue;
      }
      var character = source[index];
      if ('+-*/%^'.indexOf(character) >= 0) tokens.push({ type: 'operator', value: character });
      else if (character === '(') {
        if (++parenDepth > 64) throw new Error('Parentheses may be nested up to 64 levels.');
        tokens.push({ type: 'lparen', value: character });
      }
      else if (character === ')') {
        if (--parenDepth < 0) throw new Error('Unexpected closing parenthesis.');
        tokens.push({ type: 'rparen', value: character });
      }
      else if (character === ',') tokens.push({ type: 'comma', value: character });
      else if (character === '!') tokens.push({ type: 'factorial', value: character });
      else throw new Error('Unsupported character “' + character + '”.');
      if (tokens.length > 512) throw new Error('That expression contains too many parts.');
      index++;
    }
    if (parenDepth) throw new Error('Missing closing parenthesis.');
    for (var i = 0; i < tokens.length - 1; i++) {
      var left = tokens[i], right = tokens[i + 1];
      var leftEndsValue = left.type === 'number' || left.type === 'rparen' || left.type === 'factorial' || (left.type === 'id' && CONSTANT_NAMES.has(left.value));
      var rightStartsValue = right.type === 'number' || right.type === 'lparen' || right.type === 'id';
      var functionCall = left.type === 'id' && FUNCTION_NAMES.has(left.value) && right.type === 'lparen';
      if (leftEndsValue && rightStartsValue && !functionCall) tokens.splice(i + 1, 0, { type: 'operator', value: '*', implicit: true });
    }
    tokens.push({ type: 'eof', value: '' });
    return tokens;
  }

  function factorial(value) {
    if (!Number.isInteger(value) || value < 0) throw new Error('Factorial requires a non-negative whole number.');
    if (value > 170) throw new Error('Factorials above 170 exceed the supported number range.');
    var result = 1;
    for (var i = 2; i <= value; i++) result *= i;
    return result;
  }

  function gcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { var next = a % b; a = b; b = next; }
    return a;
  }

  function requireWholeNumbers(args, name) {
    if (!args.length || args.some(function (value) { return !Number.isInteger(value); })) throw new Error(name.toLowerCase() + '() needs whole-number arguments.');
  }

  function callFunction(name, args, mode) {
    var one = args[0];
    var radians = mode === 'deg' ? one * Math.PI / 180 : (mode === 'grad' ? one * Math.PI / 200 : one);
    var output;
    if (['SIN','COS','TAN'].indexOf(name) >= 0 && args.length !== 1) throw new Error(name.toLowerCase() + '() takes one argument.');
    if (['ASIN','ACOS','ATAN','SINH','COSH','TANH','ASINH','ACOSH','ATANH','SQRT','CBRT','ABS','FLOOR','CEIL','EXP','LN','LOG2','LOG10','SIGN'].indexOf(name) >= 0 && args.length !== 1) throw new Error(name.toLowerCase() + '() takes one argument.');
    switch (name) {
      case 'SIN': output = Math.sin(radians); break;
      case 'COS': output = Math.cos(radians); break;
      case 'TAN':
        if (Math.abs(Math.cos(radians)) < 1e-14) throw new Error('Tangent is undefined at this angle.');
        output = Math.tan(radians); break;
      case 'ASIN': if (one < -1 || one > 1) throw new Error('asin() accepts values from −1 to 1.'); output = Math.asin(one); if (mode === 'deg') output *= 180 / Math.PI; else if (mode === 'grad') output *= 200 / Math.PI; break;
      case 'ACOS': if (one < -1 || one > 1) throw new Error('acos() accepts values from −1 to 1.'); output = Math.acos(one); if (mode === 'deg') output *= 180 / Math.PI; else if (mode === 'grad') output *= 200 / Math.PI; break;
      case 'ATAN': output = Math.atan(one); if (mode === 'deg') output *= 180 / Math.PI; else if (mode === 'grad') output *= 200 / Math.PI; break;
      case 'ATAN2':
        if (args.length !== 2) throw new Error('atan2(y, x) takes two arguments.');
        output = Math.atan2(one, args[1]); if (mode === 'deg') output *= 180 / Math.PI; else if (mode === 'grad') output *= 200 / Math.PI; break;
      case 'SINH': output = Math.sinh(one); break;
      case 'COSH': output = Math.cosh(one); break;
      case 'TANH': output = Math.tanh(one); break;
      case 'ASINH': output = Math.asinh(one); break;
      case 'ACOSH': if (one < 1) throw new Error('acosh() accepts values greater than or equal to 1.'); output = Math.acosh(one); break;
      case 'ATANH': if (Math.abs(one) >= 1) throw new Error('atanh() accepts values between −1 and 1.'); output = Math.atanh(one); break;
      case 'SQRT': if (one < 0) throw new Error('Square roots of negative values are not real.'); output = Math.sqrt(one); break;
      case 'CBRT': output = Math.cbrt(one); break;
      case 'ROOT':
        if (args.length !== 2) throw new Error('root(value, degree) needs two arguments.');
        if (args[1] === 0) throw new Error('A zeroth root is undefined.');
        if (one < 0) {
          if (!Number.isInteger(args[1]) || Math.abs(args[1] % 2) !== 1) throw new Error('This root does not have a real result.');
          output = -Math.pow(-one, 1 / args[1]);
        } else output = Math.pow(one, 1 / args[1]);
        break;
      case 'LN': if (one <= 0) throw new Error('ln() requires a value greater than zero.'); output = Math.log(one); break;
      case 'LOG2': if (one <= 0) throw new Error('log2() requires a value greater than zero.'); output = Math.log2(one); break;
      case 'LOG10': if (one <= 0) throw new Error('log10() requires a value greater than zero.'); output = Math.log10(one); break;
      case 'LOG':
        if (args.length === 1) { if (one <= 0) throw new Error('log() requires a value greater than zero.'); output = Math.log10(one); }
        else if (args.length === 2) {
          if (one <= 0 || args[1] <= 0 || args[1] === 1) throw new Error('log(value, base) needs a positive value and a positive base other than 1.');
          output = Math.log(one) / Math.log(args[1]);
        } else throw new Error('log() takes one argument, or value and base.');
        break;
      case 'EXP': output = Math.exp(one); break;
      case 'ABS': output = Math.abs(one); break;
      case 'SIGN': output = Math.sign(one); break;
      case 'ROUND':
        if (args.length < 1 || args.length > 2) throw new Error('round() takes a value and optional decimal places.');
        var places = args.length === 2 ? args[1] : 0;
        if (!Number.isInteger(places) || Math.abs(places) > 12) throw new Error('round() decimal places must be a whole number from −12 to 12.');
        var scale = Math.pow(10, places); output = Math.round(one * scale) / scale; break;
      case 'FLOOR': output = Math.floor(one); break;
      case 'CEIL': output = Math.ceil(one); break;
      case 'MIN': if (!args.length) throw new Error('min() needs at least one value.'); output = Math.min.apply(Math, args); break;
      case 'MAX': if (!args.length) throw new Error('max() needs at least one value.'); output = Math.max.apply(Math, args); break;
      case 'SUM': if (!args.length) throw new Error('sum() needs at least one value.'); output = args.reduce(function (sum, value) { return sum + value; }, 0); break;
      case 'MEAN':
      case 'AVERAGE': if (!args.length) throw new Error('mean() needs at least one value.'); output = args.reduce(function (sum, value) { return sum + value; }, 0) / args.length; break;
      case 'MEDIAN':
        if (!args.length) throw new Error('median() needs at least one value.');
        var ordered = args.slice().sort(function (a, b) { return a - b; });
        output = ordered.length % 2 ? ordered[(ordered.length - 1) / 2] : (ordered[ordered.length / 2 - 1] + ordered[ordered.length / 2]) / 2; break;
      case 'VARIANCE':
      case 'STDEV':
      case 'STDDEV':
        if (!args.length) throw new Error(name.toLowerCase() + '() needs at least one value.');
        var average = args.reduce(function (sum, value) { return sum + value; }, 0) / args.length;
        var variance = args.reduce(function (sum, value) { return sum + Math.pow(value - average, 2); }, 0) / args.length;
        output = name === 'VARIANCE' ? variance : Math.sqrt(variance); break;
      case 'HYPOT': if (!args.length) throw new Error('hypot() needs at least one value.'); output = Math.hypot.apply(Math, args); break;
      case 'GCD':
        requireWholeNumbers(args, name); output = args.reduce(function (result, value) { return gcd(result, value); }); break;
      case 'LCM':
        requireWholeNumbers(args, name); output = args.reduce(function (result, value) { return result === 0 || value === 0 ? 0 : Math.abs(result / gcd(result, value) * value); }); break;
      case 'COMB':
      case 'PERM':
        if (args.length !== 2) throw new Error(name.toLowerCase() + '(n, r) takes two arguments.');
        requireWholeNumbers(args, name);
        if (one < 0 || args[1] < 0 || args[1] > one || one > 170) throw new Error(name.toLowerCase() + '() needs 0 ≤ r ≤ n ≤ 170.');
        output = 1;
        for (var index = 0; index < args[1]; index++) output *= name === 'COMB' ? (one - index) / (index + 1) : (one - index);
        break;
      case 'MOD':
        if (args.length !== 2) throw new Error('mod(a, b) takes two arguments.');
        if (args[1] === 0) throw new Error('Remainder by zero is undefined.');
        output = one % args[1]; break;
      case 'CLAMP':
        if (args.length !== 3 || args[1] > args[2]) throw new Error('clamp(value, min, max) needs three values with min ≤ max.');
        output = Math.min(args[2], Math.max(args[1], one)); break;
      default: throw new Error('Unknown function “' + name.toLowerCase() + '”.');
    }
    if (!Number.isFinite(output)) throw new Error('That operation is outside the supported number range.');
    return output;
  }

  function evaluateExpression(source, mode, ans, pemdas, options) {
    var tokens = tokenize(source);
    var position = 0;
    mode = mode === 'rad' || mode === 'grad' ? mode : 'deg';
    pemdas = pemdas !== false;
    options = options || {};
    function peek() { return tokens[position]; }
    function match(type, value) { if (peek().type === type && (value === undefined || peek().value === value)) { position++; return true; } return false; }
    function expect(type, value, message) { if (!match(type, value)) throw new Error(message); return tokens[position - 1]; }
    function parsePrimary() {
      if (match('number')) return tokens[position - 1].value;
      if (match('id')) {
        var name = tokens[position - 1].value;
        if (name === 'PI') return Math.PI;
        if (name === 'E') return Math.E;
        if (name === 'ANS') return Number.isFinite(ans) ? ans : 0;
        if (name === 'TAU') return Math.PI * 2;
        if (name === 'PHI') return (1 + Math.sqrt(5)) / 2;
        if (name === 'SQRT2') return Math.SQRT2;
        if (name === 'C') return 299792458;
        if (name === 'G') return 9.80665;
        if (name === 'H') return 6.62607015e-34;
        if (name === 'NA') return 6.02214076e23;
        if (!FUNCTION_NAMES.has(name)) throw new Error('Unknown name “' + tokens[position - 1].raw + '”.');
        expect('lparen', undefined, name.toLowerCase() + '() needs parentheses.');
        var args = [];
        if (!match('rparen')) {
          do { args.push(parseExpression()); } while (match('comma'));
          expect('rparen', undefined, 'Missing “)” after ' + name.toLowerCase() + '().');
        }
        return callFunction(name, args, mode);
      }
      if (match('lparen')) {
        var nested = parseExpression();
        expect('rparen', undefined, 'Missing closing parenthesis.');
        return nested;
      }
      throw new Error('Expected a number, constant, function, or “(”.');
    }
    function parsePostfix() {
      var value = parsePrimary();
      var factorialCount=0;
      while (match('factorial')) {
        factorialCount++;
        if(factorialCount>1&&!options.iteratedFactorials)throw new Error('Repeated factorials are off. Enable Iterated factorials in Settings to use !!.');
        value = factorial(value);
      }
      return value;
    }
    function parsePower() {
      var left = parsePostfix();
      if (match('operator', '^')) left = Math.pow(left, parseUnary());
      if (!Number.isFinite(left)) throw new Error('That power is outside the supported number range.');
      return left;
    }
    function parseUnary() {
      if (match('operator', '+')) return parseUnary();
      if (match('operator', '-')) return -parseUnary();
      return parsePower();
    }
    function parseMultiplicative() {
      var left = parseUnary();
      while (true) {
        var token = peek();
        if (token.type === 'operator' && ['*','/','%'].indexOf(token.value) >= 0) {
          position++;
          var right = parseUnary();
          if ((token.value === '/' || token.value === '%') && right === 0) throw new Error(token.value === '/' ? 'Division by zero is undefined.' : 'Remainder by zero is undefined.');
          if (token.value === '*') left *= right;
          else if (token.value === '/') left /= right;
          else left %= right;
        } else if (token.type === 'number' || token.type === 'lparen' || token.type === 'id') {
          left *= parseUnary();
        } else break;
        if (!Number.isFinite(left)) throw new Error('That result is outside the supported number range.');
      }
      return left;
    }
    function parseAdditive() {
      var left = parseMultiplicative();
      while (peek().type === 'operator' && (peek().value === '+' || peek().value === '-')) {
        var operator = tokens[position++].value;
        var right = parseMultiplicative();
        left = operator === '+' ? left + right : left - right;
        if (!Number.isFinite(left)) throw new Error('That result is outside the supported number range.');
      }
      return left;
    }
    function parseLeftToRight() {
      var left = parseUnary();
      while (peek().type === 'operator' && ['+','-','*','/','%','^'].indexOf(peek().value) >= 0) {
        var operator = tokens[position++].value;
        var right = parseUnary();
        if ((operator === '/' || operator === '%') && right === 0) throw new Error(operator === '/' ? 'Division by zero is undefined.' : 'Remainder by zero is undefined.');
        if (operator === '+') left += right;
        else if (operator === '-') left -= right;
        else if (operator === '*') left *= right;
        else if (operator === '/') left /= right;
        else if (operator === '%') left %= right;
        else left = Math.pow(left, right);
        if (!Number.isFinite(left)) throw new Error('That result is outside the supported number range.');
      }
      return left;
    }
    function parseExpression() { return pemdas ? parseAdditive() : parseLeftToRight(); }
    var result = parseExpression();
    if (peek().type !== 'eof') {
      if (peek().type === 'rparen') throw new Error('Unexpected closing parenthesis.');
      if (peek().type === 'comma') throw new Error('Comma is only valid between function arguments.');
      throw new Error('Unexpected input near “' + (peek().raw || peek().value) + '”.');
    }
    if (!Number.isFinite(result)) throw new Error('The result is outside the supported number range.');
    return Object.is(result, -0) ? 0 : result;
  }

  function formatNumber(value) {
    if (!Number.isFinite(value)) return '—';
    if (Object.is(value, -0)) value = 0;
    var precision = Math.max(0, Math.min(15, Number(settings.precision) || 0));
    var absolute = Math.abs(value);
    var scientificLimit = Math.pow(10, Math.max(1, Math.min(20, Number(settings.scientificThreshold) || 12)));
    var output;
    if (absolute >= scientificLimit || (absolute > 0 && absolute < Math.pow(10, -Math.max(precision, 1)))) {
      output = value.toExponential(precision).replace(/\.?0+e/, 'e').replace('e+', 'e');
      if (settings.europeanSeparator) output = output.replace('.', ',');
    } else {
      output = new Intl.NumberFormat(settings.europeanSeparator ? 'de-DE' : 'en-US', {
        maximumFractionDigits: precision,
        useGrouping: settings.grouping !== false
      }).format(value);
    }
    if (!settings.leadingZero) {
      var decimal = settings.europeanSeparator ? ',' : '.';
      if (output.startsWith('0' + decimal)) output = output.slice(1);
      if (output.startsWith('-0' + decimal)) output = '-' + output.slice(2);
    }
    return output;
  }

  function approximateFraction(value, maxDenominator) {
    if (!Number.isFinite(value)) return null;
    var target = Math.abs(value);
    if (target > 1e9) return null;
    var whole = Math.floor(target), remainder = target - whole;
    if (remainder < 1e-12) return [whole, 1];
    var h0 = 0, h1 = 1, k0 = 1, k1 = 0, x = remainder;
    for (var count = 0; count < 40; count++) {
      var a = Math.floor(x), h2 = a * h1 + h0, k2 = a * k1 + k0;
      if (k2 > maxDenominator) break;
      h0 = h1; h1 = h2; k0 = k1; k1 = k2;
      var fraction = x - a;
      if (fraction < 1e-12) break;
      x = 1 / fraction;
    }
    if (!k1) return null;
    var numerator = whole * k1 + h1;
    var divisor = gcd(numerator, k1);
    return [numerator / divisor, k1 / divisor];
  }

  function formatFraction(value) {
    var result = approximateFraction(value, 10000);
    if (!result) return formatNumber(value);
    var numerator = result[0], denominator = result[1], sign = value < 0 ? '−' : '';
    if (denominator === 1) return sign + formatNumber(numerator);
    if (settings.improperFractions || numerator < denominator) return sign + numerator + '/' + denominator;
    var whole = Math.floor(numerator / denominator), remainder = numerator % denominator;
    return remainder ? sign + whole + ' ' + remainder + '/' + denominator : sign + whole;
  }

  var SMALL_NUMBER_WORDS = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  var TENS_NUMBER_WORDS = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  function integerToWords(number) {
    if (number < 20) return SMALL_NUMBER_WORDS[number];
    if (number < 100) return TENS_NUMBER_WORDS[Math.floor(number / 10)] + (number % 10 ? '-' + SMALL_NUMBER_WORDS[number % 10] : '');
    if (number < 1000) return SMALL_NUMBER_WORDS[Math.floor(number / 100)] + ' hundred' + (number % 100 ? ' ' + integerToWords(number % 100) : '');
    var scales = [['trillion',1e12],['billion',1e9],['million',1e6],['thousand',1e3]];
    for (var index = 0; index < scales.length; index++) {
      var scale = scales[index][1];
      if (number >= scale) return integerToWords(Math.floor(number / scale)) + ' ' + scales[index][0] + (number % scale ? ' ' + integerToWords(number % scale) : '');
    }
    return String(number);
  }

  function formatNumberWords(value) {
    if (!Number.isFinite(value) || Math.abs(value) >= 1e15) return formatNumber(value);
    var sign = value < 0 ? 'negative ' : '';
    var raw = String(Math.abs(value));
    if (/[eE]/.test(raw)) return formatNumber(value);
    var pieces = raw.split('.'), whole = integerToWords(Number(pieces[0]));
    if (!pieces[1]) return sign + whole;
    var decimals = pieces[1].replace(/0+$/, '').split('').map(function (digit) { return SMALL_NUMBER_WORDS[Number(digit)]; }).join(' ');
    return sign + whole + ' point ' + (decimals || 'zero');
  }

  function formatAnswer(value) {
    if (settings.numberWords) return formatNumberWords(value);
    if (settings.fractionMode) return formatFraction(value);
    return formatNumber(value);
  }

  function htmlEscape(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character];
    });
  }

  function button(label, action, className, aria) {
    return '<button type="button" class="calc-key ' + (className || '') + '" data-calc-action="' + action + '"' + (aria ? ' aria-label="' + htmlEscape(aria) + '"' : '') + '>' + label + '</button>';
  }

  function insertButton(label, value, className, aria) {
    return '<button type="button" class="calc-key ' + (className || '') + '" data-calc-insert="' + htmlEscape(value) + '"' + (aria ? ' aria-label="' + htmlEscape(aria) + '"' : '') + '>' + label + '</button>';
  }

  function settingToggle(key, title, description) {
    return '<label class="calc-setting-row"><span><strong>' + htmlEscape(title) + '</strong><small>' + htmlEscape(description) + '</small></span><input type="checkbox" data-calc-setting="' + key + '" ' + (settings[key] ? 'checked' : '') + '></label>';
  }

  function unitOptions(type, selected, query) {
    var group = UNIT_GROUPS[type] || UNIT_GROUPS.length;
    var units=group.units.slice();if(type==='money'&&selected&&!units.some(function(unit){return unit[0]===selected;}))units.unshift([selected,currencyUnitLabel(selected,currencyNames[selected]||selected)]);
    if(type==='money'&&query){var needle=String(query).trim().toLocaleLowerCase();if(needle){var matches=units.filter(function(unit){return unit[0].toLocaleLowerCase().includes(needle)||String(currencyNames[unit[0]]||unit[1]).toLocaleLowerCase().includes(needle)||String(currencySymbols[unit[0]]||'').toLocaleLowerCase().includes(needle);});if(selected&&!matches.some(function(unit){return unit[0]===selected;})){var current=units.find(function(unit){return unit[0]===selected;});if(current)matches.unshift(current);}units=matches;}}
    return units.map(function (unit) { return '<option value="' + htmlEscape(unit[0]) + '" ' + (selected === unit[0] ? 'selected' : '') + '>' + htmlEscape(unit[1]) + '</option>'; }).join('');
  }

  function buildMarkup() {
    var memoryButtons = [button('MC','memory-clear','','Clear memory'),button('MR','memory-recall','','Recall memory'),button('M+','memory-add','','Add to memory'),button('M−','memory-subtract','','Subtract from memory'),button('MS','memory-store','','Store result'),insertButton('Ans','Ans','','Insert previous answer')].join('');
    var basic = [
      button('AC','clear','calc-key-utility','Clear expression'),button('⌫','backspace','calc-key-utility','Delete last character'),insertButton('(', '('),insertButton(')', ')'),button('%','percent','calc-key-operator','Percent'),
      insertButton('7','7'),insertButton('8','8'),insertButton('9','9'),insertButton('÷','/','calc-key-operator','Divide'),insertButton('√','sqrt(','calc-key-science','Square root'),
      insertButton('4','4'),insertButton('5','5'),insertButton('6','6'),insertButton('×','*','calc-key-operator','Multiply'),insertButton('x²','^2','calc-key-science','Square'),
      insertButton('1','1'),insertButton('2','2'),insertButton('3','3'),insertButton('−','-','calc-key-operator','Subtract'),insertButton('xʸ','^','calc-key-science','Power'),
      button('±','sign','calc-key-utility','Change sign'),insertButton('0','0','calc-key-zero'),insertButton('.','.'),insertButton('+','+','calc-key-operator','Add'),button('=','calculate','calc-key-equals','Calculate')
    ].join('');
    var scientific = [
      insertButton('sin','sin(','','Sine'),insertButton('cos','cos(','','Cosine'),insertButton('tan','tan(','','Tangent'),insertButton('asin','asin(','','Inverse sine'),insertButton('acos','acos(','','Inverse cosine'),insertButton('atan','atan(','','Inverse tangent'),
      insertButton('sinh','sinh(','','Hyperbolic sine'),insertButton('cosh','cosh(','','Hyperbolic cosine'),insertButton('tanh','tanh(','','Hyperbolic tangent'),insertButton('asinh','asinh(','','Inverse hyperbolic sine'),insertButton('acosh','acosh(','','Inverse hyperbolic cosine'),insertButton('atanh','atanh(','','Inverse hyperbolic tangent'),
      insertButton('π','pi','','Pi'),insertButton('τ','tau','','Tau'),insertButton('φ','phi','','Golden ratio'),insertButton('e','e','','Euler constant'),insertButton('ln','ln(','','Natural logarithm'),insertButton('log₂','log2(','','Base two logarithm'),insertButton('log₁₀','log10(','','Base ten logarithm'),insertButton('log','log(','','Logarithm'),insertButton('exp','exp(','','Exponential'),
      insertButton('∛','cbrt(','','Cube root'),insertButton('ⁿ√','root(','','Nth root'),insertButton('x³','^3','','Cube'),insertButton('1/x','^(-1)','','Reciprocal'),insertButton('!','!','','Factorial'),insertButton('mod','mod(','','Remainder'),insertButton('|x|','abs(','','Absolute value'),insertButton('±','sign(','','Sign'),
      insertButton('min','min(','','Minimum'),insertButton('max','max(','','Maximum'),insertButton('sum','sum(','','Sum'),insertButton('mean','mean(','','Mean'),insertButton('median','median(','','Median'),insertButton('stdev','stdev(','','Population standard deviation'),insertButton('variance','variance(','','Population variance'),insertButton('hypot','hypot(','','Hypotenuse'),
      insertButton('gcd','gcd(','','Greatest common divisor'),insertButton('lcm','lcm(','','Least common multiple'),insertButton('nCr','comb(','','Combinations'),insertButton('nPr','perm(','','Permutations'),insertButton('atan2','atan2(','','Two-argument arctangent'),insertButton('clamp','clamp(','','Clamp between a minimum and maximum'),insertButton('round','round(','','Round'),insertButton('floor','floor(','','Floor'),insertButton('ceil','ceil(','','Ceiling')
    ].join('');
    var converterTypes = Object.keys(UNIT_GROUPS).map(function(type){return '<option value="'+type+'" '+(converter.type===type?'selected':'')+'>'+htmlEscape(UNIT_GROUPS[type].label)+'</option>';}).join('');
    var languageOptions = [['en','English'],['es','Español'],['fr','Français'],['de','Deutsch'],['pt','Português'],['it','Italiano']].map(function(pair){return '<option value="'+pair[0]+'" '+(settings.language===pair[0]?'selected':'')+'>'+pair[1]+'</option>';}).join('');
    var precisionOptions = [4,6,8,10,12,15].map(function(value){return '<option value="'+value+'" '+(Number(settings.precision)===value?'selected':'')+'>'+value+' digits</option>';}).join('');
    var historyOptions = [50,200,500,1000,2500,5000].map(function(value){return '<option value="'+value+'" '+(Number(settings.historyLimit)===value?'selected':'')+'>'+value.toLocaleString()+' entries</option>';}).join('');
    return `<header class="calc-heading"><div><span class="eyebrow">NEXUS TOOLS</span><h1 data-i18n="title">${tr('title')}</h1><p data-i18n="description">${tr('description')}</p></div><div class="calc-heading-actions"><span class="calc-theme-chip" data-calc-theme aria-label="Follows NEXUS workspace appearance"><i></i><span>NEXUS theme</span></span><button type="button" class="button button-small" data-calc-action="copy-result" aria-label="Copy result"><svg class="calc-ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"></path></svg><span data-i18n="copy">${tr('copy')}</span></button></div></header>
      <nav class="calc-tabs" role="tablist" aria-label="Calculator tools">${[['basic','Basic'],['scientific','Scientific'],['convert','Convert'],['base','Base tools'],['history','History'],['notes','Notes'],['settings','Settings']].map(function(pair){return '<button type="button" class="calc-tab '+(activePanel===pair[0]?'active':'')+'" role="tab" aria-selected="'+(activePanel===pair[0])+'" data-calc-tab="'+pair[0]+'" data-i18n="'+pair[0]+'">'+tr(pair[0])+'</button>';}).join('')}</nav>
      <section class="card calc-display-card" aria-label="Calculator display"><div class="calc-display-top"><label for="calcExpressionInput" data-i18n="expression">${tr('expression')}</label><span class="calc-memory-indicator" data-calc-memory hidden>MEMORY</span><span class="calc-save-status" data-calc-save-status>${htmlEscape(saveStatus)}</span></div><input id="calcExpressionInput" class="calc-expression" data-calc-expression aria-label="Current expression" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="decimal" value="${htmlEscape(currentExpression)}"><div class="calc-result-line"><span class="calc-status" data-calc-status aria-live="polite">${tr('ready')}</span><strong class="calc-result" data-calc-result aria-live="polite">0</strong></div><div class="calc-display-controls"><div class="calc-angle-segments" role="group" aria-label="Angle mode">${[['deg','DEG'],['rad','RAD'],['grad','GRAD']].map(function(pair){return '<button type="button" class="button button-small '+(angleMode===pair[0]?'active':'')+'" data-calc-angle="'+pair[0]+'">'+pair[1]+'</button>';}).join('')}</div><span class="calc-angle-help">Trigonometry uses the selected angle mode.</span><span class="toolbar-spacer"></span><button type="button" class="text-button" data-calc-action="clear-history">Clear history</button></div></section>
      <section class="calc-view ${activePanel==='basic'?'active':''}" data-calc-panel="basic"><div class="card calc-keypad-card"><div class="calc-memory-row" aria-label="Memory controls">${memoryButtons}</div><div class="calc-basic-grid" aria-label="Basic calculator keys">${basic}</div><div class="calc-keypad-foot"><span>Type with your keyboard or use the keys.</span><button type="button" class="text-button" data-calc-action="random">Insert secure random</button></div></div></section>
      <section class="calc-view ${activePanel==='scientific'?'active':''}" data-calc-panel="scientific"><div class="card calc-science-pad"><div class="calc-panel-heading"><div><span class="eyebrow">FUNCTIONS &amp; STATISTICS</span><h2>Scientific</h2></div><span class="calc-panel-note">Use parentheses and commas for arguments</span></div><div class="calc-scientific-grid" aria-label="Scientific function keys">${scientific}</div><div class="calc-constants-row"><span>Constants</span>${[['π','pi'],['τ','tau'],['φ','phi'],['√2','sqrt2'],['c','c'],['g','g'],['h','h'],['Nₐ','na']].map(function(pair){return insertButton(pair[0],pair[1],'calc-key-constant',pair[1]);}).join('')}</div><p class="footer-note">Examples: <code>sin(30)</code>, <code>log(8, 2)</code>, <code>root(32, 5)</code>, <code>mean(2, 4, 9)</code>, <code>comb(8, 3)</code>.</p></div></section>
      <section class="calc-view ${activePanel==='convert'?'active':''}" data-calc-panel="convert"><div class="card calc-converter-card"><div class="calc-panel-heading"><div><span class="eyebrow">UNITS &amp; CURRENCY</span><h2>Unit converter</h2></div><button type="button" class="button button-small" data-calc-action="refresh-currency" ${currencyRequest?"disabled":""}>Refresh rates</button></div><div class="calc-converter-type"><label>Category<select class="select-control" data-converter-type>${converterTypes}</select></label></div><div class="calc-converter-grid"><label>From<input class="calc-currency-search" data-currency-search="from" type="search" placeholder="Search currency code or name" aria-label="Search source currencies" value="${htmlEscape(currencySearches.from)}" ${converter.type==='money'?'':'hidden'}><select class="select-control" data-converter-from>${unitOptions(converter.type,converter.from,currencySearches.from)}</select><input class="calc-converter-value" data-converter-input inputmode="decimal" value="${htmlEscape(converter.input)}" aria-label="Value to convert"></label><button type="button" class="calc-swap-button" data-calc-action="swap-units" aria-label="Swap units"><svg class="calc-ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4 4-4-4 4-4"></path></svg></button><label>To<input class="calc-currency-search" data-currency-search="to" type="search" placeholder="Search currency code or name" aria-label="Search destination currencies" value="${htmlEscape(currencySearches.to)}" ${converter.type==='money'?'':'hidden'}><select class="select-control" data-converter-to>${unitOptions(converter.type,converter.to,currencySearches.to)}</select><input class="calc-converter-value" data-converter-output inputmode="decimal" value="${htmlEscape(converter.output)}" aria-label="Converted value"></label></div><label class="calc-manual-rate" data-currency-manual-rate hidden>Manual rate (from currency to currency)<input class="input-control" data-manual-rate inputmode="decimal" value="${htmlEscape(converter.manualRate)}" aria-label="Manual exchange rate"><small>Used locally when no saved reference rate is available.</small></label><p class="calc-converter-status" data-converter-status aria-live="polite">Choose a category and units to convert.</p><p class="calc-converter-privacy">Rates are indicative reference quotes updated once daily by the provider, not transaction prices. NEXUS requests one public USD rate table from ExchangeRate-API when needed, limits requests to once per hour, and sends no amount or workspace data. Cached rates stay on this device, show their provider update time, and may become outdated. <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Rates by ExchangeRate-API</a>.</p></div></section>
      <section class="calc-view ${activePanel==='base'?'active':''}" data-calc-panel="base"><div class="card calc-base-card"><div class="calc-panel-heading"><div><span class="eyebrow">NUMBER SYSTEMS</span><h2>Base converter</h2></div></div><label class="calc-base-input-label">Integer or prefixed value<input class="input-control" data-base-input inputmode="text" placeholder="Decimal, 0b…, 0o…, or 0x…" value="${htmlEscape(baseInputValue)}"></label><div class="calc-base-results" data-base-results><div class="calc-base-result-grid">${[['Binary','2'],['Octal','8'],['Decimal','10'],['Hexadecimal','16']].map(function(pair){return '<div class="calc-base-result"><span>'+pair[0]+'</span><strong data-base-output="'+pair[1]+'">—</strong><button type="button" class="text-button" data-base-copy="'+pair[1]+'" aria-label="Copy '+pair[0]+' value">Copy</button></div>';}).join('')}</div></div><p class="footer-note" data-base-hint>Supports signed safe integers. Prefixes such as <code>0b</code>, <code>0o</code>, and <code>0x</code> can also be pasted into the input.</p></div></section>
      <section class="calc-view ${activePanel==='history'?'active':''}" data-calc-panel="history"><div class="card calc-history-card"><div class="calc-panel-heading"><div><span class="eyebrow">LOCAL WORKSPACE</span><h2>Calculation history</h2><span class="muted" data-calc-history-count></span></div><div class="calc-history-actions"><button type="button" class="button button-small" data-calc-action="select-history">Select</button><button type="button" class="button button-small" data-calc-action="select-all-history" hidden>Select all</button><button type="button" class="button button-small button-danger" data-calc-action="delete-selected-history" hidden>Delete selected</button><button type="button" class="button button-small" data-calc-action="clear-history">Clear</button></div></div><div class="calc-history-list" data-calc-history><p class="calc-history-empty">Your calculations will appear here.</p></div></div></section>
      <section class="calc-view ${activePanel==='notes'?'active':''}" data-calc-panel="notes"><div class="card calc-notes-card"><div class="calc-panel-heading"><div><span class="eyebrow">PRIVATE WORKSPACE NOTES</span><h2>Calculator notes</h2></div></div><textarea class="calc-notes-input" data-calc-notes rows="10" placeholder="Keep formulas, working, and reminders with this workspace.">${htmlEscape(notesText)}</textarea><p class="footer-note">Notes stay in this NEXUS workspace and are included with its settings backup.</p></div></section>
      <section class="calc-view ${activePanel==='settings'?'active':''}" data-calc-panel="settings"><div class="card calc-settings-card"><div class="calc-panel-heading"><div><span class="eyebrow">CALCULATOR PREFERENCES</span><h2>Formatting, behavior, and language</h2></div><button type="button" class="button button-small" data-calc-action="appearance" data-i18n="appearance">${tr('appearance')}</button></div><div class="calc-settings-grid"><label>Language<select class="select-control" data-calc-setting="language">${languageOptions}</select></label><label>Decimal places<select class="select-control" data-calc-setting="precision">${precisionOptions}</select></label><label>Scientific notation at<select class="select-control" data-calc-setting="scientificThreshold">${[6,8,10,12,15,18,20].map(function(value){return '<option value="'+value+'" '+(Number(settings.scientificThreshold)===value?'selected':'')+'>'+value+' digits</option>';}).join('')}</select></label><label>History limit<select class="select-control" data-calc-setting="historyLimit">${historyOptions}</select></label></div><div class="calc-settings-toggles">${settingToggle('grouping','Digit grouping','Group large results with thousands separators.')}${settingToggle('europeanSeparator','European separators','Use a comma decimal mark and period grouping.')}${settingToggle('leadingZero','Leading zero','Show 0.5 instead of .5.')}${settingToggle('fractionMode','Fraction results','Show a simplified mixed or improper fraction when practical.')}${settingToggle('improperFractions','Improper fractions','Prefer 7/4 instead of 1 3/4.')}${settingToggle('numberWords','Number words','Read the answer as English words.')}${settingToggle('pemdas','Order of operations','Apply powers, multiplication, then addition.')}${settingToggle('autoMemory','Automatic memory','Store each calculated answer in memory.')}${settingToggle('appendAfterAnswer','Append after answer','Continue the expression when an operator is entered.')}${settingToggle('trimAnswerBackspace','Edit an answer','Backspace returns to the answer before deleting a digit.')}${settingToggle('repeatEquals','Repeat equals','Apply the last operation to the previous result.')}${settingToggle('autoCloseParentheses','Close parentheses','Close open parentheses when calculating.')}${settingToggle('iteratedFactorials','Iterated factorials','Allow repeated factorial operators such as 4!!.')}${settingToggle('practiceMode','Practice mode','Hide the previous answer while you work on a new expression.')}${settingToggle('notesEnabled','Calculator notes','Enable local workspace notes.')}</div><button type="button" class="button button-quiet" data-calc-action="reset-settings">Restore calculator defaults</button><p class="footer-note">Calculator display, preferences, memory, notes, conversion choices, and history are saved with this workspace. Color and theme follow NEXUS Appearance.</p></div></section>
      <p class="calc-keyboard-hint">Keyboard: numbers and operators · Enter to calculate · Backspace to edit · Escape to clear.</p>`;
  }

  function formatExpressionValue(value) {
    if (!Number.isFinite(value)) return '0';
    return String(value);
  }

  function applyLanguage() {
    if (!root) return;
    root.querySelectorAll('[data-i18n]').forEach(function(node){node.textContent=tr(node.dataset.i18n);});
    var status=root.querySelector('[data-calc-status]');
    if(status&&!currentError)status.textContent=currentResult===null?tr('ready'):tr('result');
  }

  function updateBaseOutputs() {
    if (!root) return;
    var field=root.querySelector('[data-base-input]');
    if(!field)return;
    var value=String(field.value||'').trim(),number;
    var hint=root.querySelector('[data-base-hint]');
    if(!value){['2','8','10','16'].forEach(function(base){var out=root.querySelector('[data-base-output="'+base+'"]');if(out)out.textContent='—';});if(hint)hint.innerHTML='Supports signed safe integers. Prefixes such as <code>0b</code>, <code>0o</code>, and <code>0x</code> can also be pasted into the input.';return;}
    try {
      if(/^[-+]?0[bBoOxX]/.test(value)){var sign=value[0]==='-'?-1:1,body=/^[+-]/.test(value)?value.slice(1):value,prefix=body.slice(0,2).toLowerCase(),base=prefix==='0b'?2:prefix==='0o'?8:16;number=sign*parseInt(body.slice(2),base);}
      else if(/^[-+]?\d+$/.test(value))number=Number(value);
      else throw new Error('Enter a whole number in decimal or with 0b, 0o, or 0x prefix.');
      if(!Number.isSafeInteger(number))throw new Error('The converter supports safe integers up to 9,007,199,254,740,991.');
      [['2',2],['8',8],['10',10],['16',16]].forEach(function(pair){var out=root.querySelector('[data-base-output="'+pair[0]+'"]');if(out)out.textContent=number.toString(pair[1]).toUpperCase();});
    } catch(error) {
      [['2',2],['8',8],['10',10],['16',16]].forEach(function(pair){var out=root.querySelector('[data-base-output="'+pair[0]+'"]');if(out)out.textContent='—';});
      if(hint)hint.textContent=error.message;
    }
  }

  function renderHistory() {
    if(!root)return;
    var history=root.querySelector('[data-calc-history]'),count=root.querySelector('[data-calc-history-count]');
    if(!history)return;
    if(count)count.textContent=calculationHistory.length+' saved calculation'+(calculationHistory.length===1?'':'s');
    history.replaceChildren();
    if(!calculationHistory.length){var empty=document.createElement('p');empty.className='calc-history-empty';empty.textContent='Your calculations will appear here.';history.appendChild(empty);}
    else calculationHistory.forEach(function(item,index){
      var row=document.createElement('div');row.className='calc-history-row'+(historySelectMode?' select-mode':'')+(historySelection.has(item.id)?' selected':'');row.setAttribute('data-calc-history-index',String(index));row.setAttribute('data-calc-history-id',item.id);
      if(historySelectMode){var check=document.createElement('input');check.type='checkbox';check.className='calc-history-check';check.checked=historySelection.has(item.id);check.setAttribute('aria-label','Select calculation '+(index+1));check.setAttribute('data-calc-history-select',item.id);row.appendChild(check);}
      var open=document.createElement('button');open.type='button';open.className='calc-history-entry';open.setAttribute('data-calc-history-open',String(index));
      var expression=document.createElement('span');expression.textContent=item.expression;
      var result=document.createElement('strong');result.textContent=formatAnswer(item.result);
      var meta=document.createElement('small');meta.textContent=(item.angleMode||'deg').toUpperCase()+' · '+new Date(item.at||Date.now()).toLocaleString();
      open.appendChild(expression);open.appendChild(result);open.appendChild(meta);row.appendChild(open);history.appendChild(row);
    });
    var selectAll=root.querySelector('[data-calc-action="select-all-history"]'),del=root.querySelector('[data-calc-action="delete-selected-history"]'),select=root.querySelector('[data-calc-action="select-history"]');
    if(selectAll)selectAll.hidden=!historySelectMode;
    if(del){del.hidden=!historySelectMode;del.disabled=!historySelection.size;}
    if(select)select.textContent=historySelectMode?'Done':'Select';
  }

  function render() {
    if (!root) return;
    var expressionNode = root.querySelector('[data-calc-expression]');
    var resultNode = root.querySelector('[data-calc-result]');
    var statusNode = root.querySelector('[data-calc-status]');
    if (expressionNode && expressionNode.value !== currentExpression) expressionNode.value = currentExpression;
    if (statusNode) { statusNode.textContent = currentError || (currentResult === null ? tr('ready') : tr('result')); statusNode.classList.toggle('is-error', !!currentError); }
    root.querySelectorAll('[data-calc-angle]').forEach(function(button){var selected=button.dataset.calcAngle===angleMode;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));});
    var memory = root.querySelector('[data-calc-memory]');
    if (memory) { memory.hidden = memoryValue === null; memory.textContent=memoryValue===null?'MEMORY':'MEM '+formatNumber(memoryValue); }
    root.querySelectorAll('[data-calc-tab]').forEach(function(tab){var selected=tab.dataset.calcTab===activePanel;tab.classList.toggle('active',selected);tab.setAttribute('aria-selected',String(selected));});
    root.querySelectorAll('[data-calc-panel]').forEach(function(panel){panel.classList.toggle('active',panel.dataset.calcPanel===activePanel);});
    var input=root.querySelector('[data-calc-expression]');if(input&&input.value!==currentExpression)input.value=currentExpression;
    var shownAnswer=settings.practiceMode&&currentExpression&&!answerVisible&&currentResult===null?'Enter to reveal':formatAnswer(currentResult===null?lastAnswer:currentResult);
    if (resultNode) resultNode.textContent = shownAnswer;
    var saveLabel=root.querySelector('[data-calc-save-status]');if(saveLabel)saveLabel.textContent=saveStatus;
    var notesTab=root.querySelector('[data-calc-tab="notes"]'),notesPanel=root.querySelector('[data-calc-panel="notes"]');
    if(notesTab)notesTab.hidden=!settings.notesEnabled;
    if(notesPanel)notesPanel.hidden=!settings.notesEnabled;
    root.querySelectorAll('[data-calc-setting]').forEach(function(control){var value=settings[control.dataset.calcSetting];if(control.type==='checkbox')control.checked=!!value;else if(value!==undefined)control.value=String(value);});
    var baseField=root.querySelector('[data-base-input]');if(baseField&&baseField.value!==baseInputValue)baseField.value=baseInputValue;
    updateBaseOutputs();updateConverterUnits();applyLanguage();
    var themeChip=root.querySelector('[data-calc-theme]');
    if(themeChip){var style=getComputedStyle(document.documentElement);themeChip.style.setProperty('--theme-surface',style.getPropertyValue('--surface').trim()||'#202226');themeChip.style.setProperty('--theme-accent',style.getPropertyValue('--accent').trim()||'#a4b2ff');}
    renderHistory();
  }

  function snapshot() {
    return {settings:Object.assign({},settings),angleMode:angleMode,lastAnswer:lastAnswer,memoryValue:memoryValue,currentExpression:currentExpression,currentResult:currentResult,answerVisible:answerVisible,lastRepeatOperation:lastRepeatOperation,history:calculationHistory.slice(0,Number(settings.historyLimit)||1000),notes:notesText,activePanel:activePanel,converter:Object.assign({},converter),currencyRates:Object.assign({},currencyRates),currencySnapshot:currencySnapshot?{base:currencySnapshot.base,rates:Object.assign({},currencySnapshot.rates),updatedAt:currencySnapshot.updatedAt,nextUpdateAt:currencySnapshot.nextUpdateAt}:null,currencyLastAttemptAt:currencyLastAttemptAt,baseInput:baseInputValue};
  }

  async function persistSnapshot() {
    var writer=bridge&&bridge.savePreferences;
    if(typeof writer!=='function'){saveStatus='Workspace storage unavailable';render();return false;}
    var sequence=++saveSequence,payload=snapshot();
    try{await writer(payload);if(sequence!==saveSequence)return true;saveStatus=tr('saved');if(root)render();return true;}
    catch(error){if(sequence!==saveSequence)return false;saveStatus='Could not save';if(root)render();if(bridge&&typeof bridge.onStorageError==='function')bridge.onStorageError(error);return false;}
  }

  function scheduleSave() {
    if(!bridge||typeof bridge.savePreferences!=='function'){saveStatus='Workspace storage unavailable';return;}
    window.clearTimeout(saveTimer);saveStatus='Saving…';var saveLabel=root&&root.querySelector('[data-calc-save-status]');if(saveLabel)saveLabel.textContent=saveStatus;
    saveTimer=window.setTimeout(function(){saveTimer=0;void persistSnapshot();},320);
  }

  function normalizeCurrencySnapshot(savedSnapshot) {
    if (!savedSnapshot || savedSnapshot.base !== 'USD' || !savedSnapshot.rates || typeof savedSnapshot.rates !== 'object') return null;
    var rates = Object.create(null);
    Object.keys(savedSnapshot.rates).slice(0, 200).forEach(function (code) {
      var rate = Number(savedSnapshot.rates[code]);
      if (CURRENCY_CODE_SET.has(code) && Number.isFinite(rate) && rate > 0) rates[code] = rate;
    });
    if (!rates.USD) rates.USD = 1;
    var updatedAt = Number(savedSnapshot.updatedAt), nextUpdateAt = Number(savedSnapshot.nextUpdateAt);
    if (!Number.isFinite(updatedAt) || updatedAt <= 0 || updatedAt > Date.now() + 24 * 60 * 60 * 1000) return null;
    if (!Number.isFinite(nextUpdateAt) || nextUpdateAt <= updatedAt || nextUpdateAt > updatedAt + 7 * 24 * 60 * 60 * 1000) nextUpdateAt = updatedAt + 24 * 60 * 60 * 1000;
    return { base: 'USD', rates: rates, updatedAt: updatedAt, nextUpdateAt: nextUpdateAt };
  }

  function restorePreferences(saved) {
    settings={language:'en',precision:12,scientificThreshold:12,grouping:true,europeanSeparator:false,leadingZero:true,fractionMode:false,improperFractions:false,numberWords:false,pemdas:true,autoMemory:true,appendAfterAnswer:true,trimAnswerBackspace:true,repeatEquals:false,autoCloseParentheses:true,iteratedFactorials:false,notesEnabled:true,practiceMode:false,historyLimit:1000};
    angleMode='deg';lastAnswer=0;memoryValue=null;currentExpression='';currentResult=null;answerVisible=false;lastRepeatOperation=null;currentError='';calculationHistory=[];historySelection.clear();historySelectMode=false;notesText='';converter={type:'length',from:'meter',to:'foot',input:'1',output:'',source:'from',manualRate:''};currencyRates=Object.create(null);currencySnapshot=null;currencyLastAttemptAt=0;currencyRequest=null;baseInputValue='';
    if(!saved||typeof saved!=='object'){saveStatus='Workspace ready';return;}
    var restored=saved.settings&&typeof saved.settings==='object'?saved.settings:{};
    Object.keys(settings).forEach(function(key){if(Object.prototype.hasOwnProperty.call(restored,key)){var expected=typeof settings[key],candidate=restored[key];if(typeof candidate===expected)settings[key]=candidate;}});
    if(!LANGUAGES[settings.language])settings.language='en';
    settings.precision=Math.max(0,Math.min(15,Number(settings.precision)||0));
    settings.scientificThreshold=Math.max(1,Math.min(20,Number(settings.scientificThreshold)||12));
    settings.historyLimit=Math.max(1,Math.min(5000,Number(settings.historyLimit)||1000));
    angleMode=['deg','rad','grad'].includes(saved.angleMode)?saved.angleMode:'deg';
    lastAnswer=Number.isFinite(saved.lastAnswer)?saved.lastAnswer:0;
    memoryValue=Number.isFinite(saved.memoryValue)?saved.memoryValue:null;
    currentExpression=typeof saved.currentExpression==='string'?saved.currentExpression.slice(0,512):'';
    try{currentResult=Number.isFinite(saved.currentResult)?saved.currentResult:null;}catch{currentResult=null;}
    answerVisible=saved.answerVisible===true;
    lastRepeatOperation=saved.lastRepeatOperation&&['+','-','*','/','%','^'].includes(saved.lastRepeatOperation.operator)&&typeof saved.lastRepeatOperation.operand==='string'?saved.lastRepeatOperation:null;
    calculationHistory=Array.isArray(saved.history)?saved.history.slice(0,settings.historyLimit).filter(function(item){return item&&typeof item.expression==='string'&&item.expression.length<=512&&Number.isFinite(item.result);}).map(function(item,index){return{id:String(item.id||('calc-'+index+'-'+item.at)),expression:item.expression,result:item.result,angleMode:['deg','rad','grad'].includes(item.angleMode)?item.angleMode:'deg',at:Number(item.at)||Date.now()};}):[];
    notesText=typeof saved.notes==='string'?saved.notes.slice(0,300000):'';
    activePanel=['basic','scientific','convert','base','history','notes','settings'].includes(saved.activePanel)?saved.activePanel:'basic';
    if(saved.converter&&typeof saved.converter==='object'&&UNIT_GROUPS[saved.converter.type]){var group=UNIT_GROUPS[saved.converter.type],valid=new Set(group.units.map(function(unit){return unit[0];}));converter={type:saved.converter.type,from:valid.has(saved.converter.from)?saved.converter.from:UNIT_DEFAULTS[saved.converter.type][0],to:valid.has(saved.converter.to)?saved.converter.to:UNIT_DEFAULTS[saved.converter.type][1],input:typeof saved.converter.input==='string'?saved.converter.input.slice(0,64):'1',output:typeof saved.converter.output==='string'?saved.converter.output.slice(0,64):'',source:saved.converter.source==='to'?'to':'from',manualRate:typeof saved.converter.manualRate==='string'?saved.converter.manualRate.slice(0,32):''};}
    if(saved.currencyRates&&typeof saved.currencyRates==='object')Object.keys(saved.currencyRates).slice(0,200).forEach(function(key){var entry=saved.currencyRates[key],codes=key.split('-');if(entry&&Number.isFinite(entry.rate)&&entry.rate>0&&codes.length===2&&CURRENCY_CODE_SET.has(codes[0])&&CURRENCY_CODE_SET.has(codes[1]))currencyRates[key]={rate:entry.rate,date:String(entry.date||'')};});
    currencySnapshot=normalizeCurrencySnapshot(saved.currencySnapshot);currencyLastAttemptAt=Number.isFinite(saved.currencyLastAttemptAt)&&saved.currencyLastAttemptAt>0&&saved.currencyLastAttemptAt<Date.now()+60000?saved.currencyLastAttemptAt:0;
    baseInputValue=typeof saved.baseInput==='string'?saved.baseInput.slice(0,128):'';
    saveStatus='Loaded from workspace';
  }

  function converterNumber(text, inputUnit) {
    text=String(text||'').trim().replace(/[\u00a0\s]/g,'');
    if(converter.type==='length'&&inputUnit==='feet_inches'){
      var parts=text.match(/^(-?\d+(?:[.,]\d+)?)\s*(?:'|ft|feet)?\s*(?:(\d+(?:[.,]\d+)?)\s*(?:"|in|inch(?:es)?)?)?$/i);
      if(parts){var feet=Number(parts[1].replace(',','.')),inches=Number(String(parts[2]||'0').replace(',','.'));if(Number.isFinite(feet)&&Number.isFinite(inches)&&inches<12)return (feet+(feet<0?-1:1)*inches/12)*.3048;}
    }
    if(settings.europeanSeparator)text=text.replace(/\./g,'').replace(',','.');
    else text=text.replace(/,/g,'');
    var number=Number(text);
    return Number.isFinite(number)?number:NaN;
  }

  function currencyKey(from,to){return from+'-'+to;}
  function rateFromCachedSnapshot(from,to){
    if(!currencySnapshot||currencySnapshot.base!=='USD')return null;
    var fromRate=Number(currencySnapshot.rates[from]),toRate=Number(currencySnapshot.rates[to]);
    if(!Number.isFinite(fromRate)||fromRate<=0||!Number.isFinite(toRate)||toRate<=0)return null;
    return{rate:toRate/fromRate,date:new Date(currencySnapshot.updatedAt).toISOString().slice(0,10),updatedAt:currencySnapshot.updatedAt,nextUpdateAt:currencySnapshot.nextUpdateAt,stale:Date.now()>=currencySnapshot.nextUpdateAt,source:'public'};
  }
  function conversionRate(from,to){
    if(from===to)return{rate:1,date:'',source:'same',stale:false};
    var snapshotRate=rateFromCachedSnapshot(from,to);if(snapshotRate)return snapshotRate;
    var direct=currencyRates[currencyKey(from,to)];if(direct&&Number.isFinite(direct.rate))return{rate:direct.rate,date:String(direct.date||''),source:'legacy',stale:true};
    var inverse=currencyRates[currencyKey(to,from)];if(inverse&&Number.isFinite(inverse.rate)&&inverse.rate!==0)return{rate:1/inverse.rate,date:String(inverse.date||''),source:'legacy',stale:true};
    var manual=Number(String(converter.manualRate||'').replace(',','.'));
    if(Number.isFinite(manual)&&manual>0){if(from===converter.to&&to===converter.from)manual=1/manual;return{rate:manual,date:'Manual',source:'manual'};}
    return null;
  }
  function formatCurrencyTimestamp(timestamp){
    var date=new Date(Number(timestamp));
    if(!Number.isFinite(date.getTime()))return 'unknown time';
    try{return new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(date);}catch(error){return date.toLocaleString();}
  }
  function currencyNextRefreshLabel(){
    if(!currencySnapshot)return '';
    return formatCurrencyTimestamp(currencySnapshot.nextUpdateAt);
  }
  function convertCanonical(value,type,from,to){
    if(type==='temperature'){
      var celsius=from==='fahrenheit'?(value-32)*5/9:from==='kelvin'?value-273.15:value;
      return to==='fahrenheit'?celsius*9/5+32:to==='kelvin'?celsius+273.15:celsius;
    }
    var group=UNIT_GROUPS[type];if(!group)throw new Error('Choose a supported conversion category.');
    if(type==='money'){
      var rate=conversionRate(from,to);if(!rate){var missing=currencySnapshot?[from,to].filter(function(code){return !Number.isFinite(Number(currencySnapshot.rates[code]));}):[];if(missing.length)throw new Error('The last successful public rate table has no quote for '+missing.join(', ')+'. Enter a manual rate to convert this ISO currency code locally.');throw new Error('No public exchange quote is available for this pair. Refresh rates or enter a manual rate to convert it locally.');}
      return{value:value*rate.rate,rate:rate};
    }
    var fromUnit=group.units.find(function(unit){return unit[0]===from;}),toUnit=group.units.find(function(unit){return unit[0]===to;});
    if(!fromUnit||!toUnit)throw new Error('Choose valid units for this category.');
    return value*fromUnit[2]/toUnit[2];
  }

  function formatFeetInches(meters){
    var totalInches=Math.abs(meters)/.0254,feet=Math.floor(totalInches/12),inches=totalInches-feet*12;
    return (meters<0?'−':'')+feet+'′ '+Number(inches.toFixed(3))+'″';
  }

  function updateConversion(source) {
    if(!root)return;
    converter.source=source||'from';
    var sequence=++converterSequence,fromInput=root.querySelector('[data-converter-input]'),toInput=root.querySelector('[data-converter-output]'),status=root.querySelector('[data-converter-status]');
    if(!fromInput||!toInput)return;
    converter.input=fromInput.value;converter.output=toInput.value;
    var sourceText=source==='to'?toInput.value:fromInput.value,inputUnit=source==='to'?converter.to:converter.from,value=converterNumber(sourceText,inputUnit);
    if(!Number.isFinite(value)){if(status)status.textContent='Enter a valid number to convert.';return;}
    var rateFrom=source==='to'?converter.to:converter.from,rateTo=source==='to'?converter.from:converter.to;
    try{
      var result=convertCanonical(value,converter.type,rateFrom,rateTo);
      var output=typeof result==='object'?result.value:result;
      if(!Number.isFinite(output))throw new Error('That conversion is outside the supported range.');
      var text=converter.type==='length'&&(source==='to'?converter.from:converter.to)==='feet_inches'?formatFeetInches(output):new Intl.NumberFormat(settings.europeanSeparator?'de-DE':'en-US',{maximumFractionDigits:12,useGrouping:settings.grouping!==false}).format(output);
      if(sequence!==converterSequence)return;
      if(source==='to'){toInput.value=sourceText;fromInput.value=text;}else{fromInput.value=sourceText;toInput.value=text;}
      converter.input=fromInput.value;converter.output=toInput.value;
      if(status){
        if(converter.type==='money'){
          if(rateFrom===rateTo)status.textContent='Same currency · no exchange quote needed.';
          else if(result.rate.source==='manual')status.textContent='Manual rate · local only · 1 '+rateFrom+' = '+result.rate.rate.toPrecision(7)+' '+rateTo+'.';
          else {
            var updated=result.rate.updatedAt?formatCurrencyTimestamp(result.rate.updatedAt):(result.rate.date||'saved quote');
            var sourceLabel=result.rate.source==='public'?'indicative rate':'saved cached rate';
            var freshness=result.rate.stale?' · outdated':' (not a transaction quote)';
            status.textContent='1 '+rateFrom+' = '+result.rate.rate.toPrecision(7)+' '+rateTo+' · '+sourceLabel+' updated '+updated+freshness+'.';
          }
        } else status.textContent='Converted locally with '+UNIT_GROUPS[converter.type].label.toLowerCase()+' factors.';
      }
      scheduleSave();
    }catch(error){if(sequence===converterSequence&&status)status.textContent=error.message||'Could not convert those units.';}
  }
  function updateConverterUnits(){
    if(!root)return;
    var from=root.querySelector('[data-converter-from]'),to=root.querySelector('[data-converter-to]'),typeSelect=root.querySelector('[data-converter-type]');
    if(typeSelect)typeSelect.value=converter.type;
    if(from)from.innerHTML=unitOptions(converter.type,converter.from,currencySearches.from);
    if(to)to.innerHTML=unitOptions(converter.type,converter.to,currencySearches.to);
    var fromSearch=root.querySelector('[data-currency-search="from"]'),toSearch=root.querySelector('[data-currency-search="to"]');
    if(fromSearch)fromSearch.hidden=converter.type!=='money';
    if(toSearch)toSearch.hidden=converter.type!=='money';
    var manual=root.querySelector('[data-currency-manual-rate]');if(manual){manual.hidden=converter.type!=='money';var manualInput=manual.querySelector('input');if(manualInput&&manualInput.value!==converter.manualRate)manualInput.value=converter.manualRate||'';}
    var refresh=root.querySelector('[data-calc-action="refresh-currency"]');if(refresh)refresh.hidden=converter.type!=='money';
    var input=root.querySelector('[data-converter-input]'),output=root.querySelector('[data-converter-output]');if(input)input.value=converter.input||'1';if(output)output.value=converter.output||'';
  }

  function scheduleCurrencyRefresh(delay){
    if(currencyRefreshTimer)window.clearTimeout(currencyRefreshTimer);
    currencyRefreshTimer=0;
    if(!root||converter.type!=='money'||!currencySnapshot)return;
    var wait=Math.max(1000,Number.isFinite(delay)?delay:currencySnapshot.nextUpdateAt-Date.now()+5000);
    currencyRefreshTimer=window.setTimeout(function(){currencyRefreshTimer=0;if(root&&converter.type==='money')void refreshCurrencyRate(false);},wait);
  }

  async function refreshCurrencyRate(force){
    if(converter.type!=='money'||!root)return false;
    if(converter.from===converter.to){updateConversion('from');return true;}
    if(currencyRequest)return currencyRequest;
    var now=Date.now(),status=root.querySelector('[data-converter-status]'),button=root.querySelector('[data-calc-action="refresh-currency"]');
    if(!force&&currencySnapshot&&now<currencySnapshot.nextUpdateAt){updateConversion('from');scheduleCurrencyRefresh();return true;}
    var nextAllowed=currencyLastAttemptAt+CURRENCY_MIN_REQUEST_GAP_MS;
    if(currencyLastAttemptAt&&now<nextAllowed){
      if(status)status.textContent=currencySnapshot?'NEXUS limits rate requests to once per hour; showing the saved quote. Next request after '+formatCurrencyTimestamp(nextAllowed)+'.':'A rate request was tried recently. Try again after '+formatCurrencyTimestamp(nextAllowed)+'.';
      if(currencySnapshot)scheduleCurrencyRefresh(nextAllowed-now+1000);
      return false;
    }
    if(status)status.textContent='Refreshing public indicative rates…';
    if(button)button.disabled=true;
    var requestRoot=root,requestWorkspaceId=loadedWorkspaceId;
    var request=(async function(){
      var controller=null;
      try{
        controller=new AbortController();currencyAbortController=controller;var timeout=window.setTimeout(function(){controller.abort();},12000),response;
        try{response=await fetch('https://open.er-api.com/v6/latest/USD',{cache:'no-store',credentials:'omit',mode:'cors',referrerPolicy:'no-referrer',signal:controller.signal});}
        finally{window.clearTimeout(timeout);}
        if(root!==requestRoot||loadedWorkspaceId!==requestWorkspaceId)return false;
        if(!response.ok)throw new Error(response.status===429?'The rate provider asked NEXUS to wait before refreshing.':'The public rate provider is temporarily unavailable.');
        var payload=await response.json();
        if(!payload||payload.result!=='success'||payload.base_code!=='USD'||!payload.rates||typeof payload.rates!=='object')throw new Error('The provider returned an invalid rate table.');
        var rates=Object.create(null);
        Object.keys(payload.rates).forEach(function(code){var rate=Number(payload.rates[code]);if(CURRENCY_CODE_SET.has(code)&&Number.isFinite(rate)&&rate>0)rates[code]=rate;});
        rates.USD=1;
        if(Object.keys(rates).length<100)throw new Error('The provider returned too few supported currencies; the previous cache was kept.');
        var updatedAt=Number(payload.time_last_update_unix)*1000;
        if(!Number.isFinite(updatedAt)||updatedAt<=0)updatedAt=Date.parse(payload.time_last_update_utc);
        if(!Number.isFinite(updatedAt)||updatedAt<=0)throw new Error('The provider did not include a valid update time.');
        var nextUpdateAt=Number(payload.time_next_update_unix)*1000;
        if(!Number.isFinite(nextUpdateAt)||nextUpdateAt<=updatedAt)nextUpdateAt=updatedAt+24*60*60*1000;
        currencySnapshot={base:'USD',rates:rates,updatedAt:updatedAt,nextUpdateAt:nextUpdateAt};
        currencyLastAttemptAt=Date.now();
        if(status)status.textContent='';
        updateConverterUnits();
        updateConversion('from');
        scheduleCurrencyRefresh();
        scheduleSave();
        return true;
      }catch(error){
        if(root!==requestRoot||loadedWorkspaceId!==requestWorkspaceId)return false;
        currencyLastAttemptAt=Date.now();
        if(currencySnapshot){
          updateConversion('from');
          if(status)status.textContent='Refresh failed · showing '+(Date.now()>=currencySnapshot.nextUpdateAt?'outdated cached':'cached')+' rates from '+formatCurrencyTimestamp(currencySnapshot.updatedAt)+'. '+(error&&error.message?error.message:'Network unavailable.');
          scheduleCurrencyRefresh(Math.max(60000,currencyLastAttemptAt+CURRENCY_MIN_REQUEST_GAP_MS-Date.now()));
        }else if(status)status.textContent=(error&&error.message?error.message:'Public rates are unavailable.')+' Enter a manual rate for an offline conversion.';
        scheduleSave();
        return false;
      }finally{
        if(requestRoot===root&&root){var currentButton=root.querySelector('[data-calc-action="refresh-currency"]');if(currentButton)currentButton.disabled=false;}
        if(currencyAbortController===controller)currencyAbortController=null;
      }
    }());
    currencyRequest=request;
    try{return await request;}finally{if(currencyRequest===request)currencyRequest=null;}
  }
  function swapUnits(){
    var oldFrom=converter.from;converter.from=converter.to;converter.to=oldFrom;
    var oldInput=converter.input;converter.input=converter.output;converter.output=oldInput;
    if(converter.manualRate){var rate=Number(String(converter.manualRate).replace(',','.'));if(Number.isFinite(rate)&&rate)converter.manualRate=String(1/rate);}
    var oldSearch=currencySearches.from;currencySearches.from=currencySearches.to;currencySearches.to=oldSearch;
    updateConverterUnits();updateConversion('from');scheduleSave();
  }


  function insert(value) {
    value=String(value);
    if(answerVisible){
      var operator=/^[+*/%^-]$/.test(value);
      currentExpression=operator&&settings.appendAfterAnswer?formatExpressionValue(lastAnswer):'';
    }
    currentExpression+=value;answerVisible=false;currentResult=null;currentError='';render();scheduleSave();
    var field=root&&root.querySelector('[data-calc-expression]');if(field&&document.activeElement===field)field.setSelectionRange(field.value.length,field.value.length);
  }

  function evaluateCurrent(source){return evaluateExpression(source,angleMode,lastAnswer,settings.pemdas,{iteratedFactorials:settings.iteratedFactorials});}
  function currentValue() {
    if (currentExpression.trim()) return evaluateCurrent(currentExpression);
    if (currentResult !== null && Number.isFinite(currentResult)) return currentResult;
    return lastAnswer;
  }

  function closeOpenParentheses(source){var depth=0;for(var i=0;i<source.length;i++){if(source[i]==='(')depth++;else if(source[i]===')')depth--;}if(depth<0)throw new Error('There are more closing than opening parentheses.');return source+')'.repeat(Math.min(depth,64));}

  function repeatOperation(source){var depth=0,last=-1;for(var i=0;i<source.length;i++){var c=source[i];if(c==='('){depth++;continue;}if(c===')'){depth--;continue;}if(depth!==0||'+-*/%^'.indexOf(c)<0)continue;if(i===0||'+-*/%^('.indexOf(source[i-1])>=0)continue;if((c==='+'||c==='-')&&/[eE]$/.test(source.slice(0,i)))continue;last=i;}if(last<0)return null;var operator=source[last],operand=source.slice(last+1).trim();return operand?{operator:operator,operand:operand}:null;}

  function applyBinary(left,operator,right){if((operator==='/'||operator==='%')&&right===0)throw new Error(operator==='/'?'Division by zero is undefined.':'Remainder by zero is undefined.');var value=operator==='+'?left+right:operator==='-'?left-right:operator==='*'?left*right:operator==='/'?left/right:operator==='%'?left%right:Math.pow(left,right);if(!Number.isFinite(value))throw new Error('That result is outside the supported number range.');return value;}

  function calculate() {
    try {
      var expression=currentExpression.trim(),repeat=false,result;
      if(answerVisible&&settings.repeatEquals&&lastRepeatOperation){repeat=true;expression=formatExpressionValue(lastAnswer)+lastRepeatOperation.operator+lastRepeatOperation.operand;result=applyBinary(lastAnswer,lastRepeatOperation.operator,evaluateCurrent(lastRepeatOperation.operand));}
      else{
        if(!expression){currentError='Enter an expression first.';currentResult=null;render();return null;}
        if(settings.autoCloseParentheses){expression=closeOpenParentheses(expression);currentExpression=expression;}
        result=evaluateCurrent(expression);
      }
      currentResult=result;lastAnswer=result;answerVisible=true;currentError='';
      if(!repeat)lastRepeatOperation=repeatOperation(expression);
      calculationHistory.unshift({id:'calc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),expression:expression,result:result,angleMode:angleMode,at:Date.now()});
      calculationHistory=calculationHistory.slice(0,settings.historyLimit);
      if(settings.autoMemory)memoryValue=result;
      render();scheduleSave();return result;
    } catch (error) {currentResult=null;currentError=error&&error.message?error.message:'That expression could not be evaluated.';render();return null;}
  }

  function clear() { currentExpression='';currentResult=null;answerVisible=false;currentError='';lastRepeatOperation=null;render();scheduleSave(); }
  function backspace() {if(answerVisible&&settings.trimAnswerBackspace)currentExpression=formatExpressionValue(lastAnswer);currentExpression=Array.from(currentExpression).slice(0,-1).join('');currentResult=null;answerVisible=false;currentError='';render();scheduleSave();}
  function toggleSign() {currentError='';currentResult=null;if(answerVisible&&settings.trimAnswerBackspace)currentExpression=formatExpressionValue(lastAnswer);answerVisible=false;if(!currentExpression)currentExpression='-';else if(/^\-\([\s\S]*\)$/.test(currentExpression))currentExpression=currentExpression.slice(2,-1);else currentExpression='-('+currentExpression+')';render();scheduleSave();}

  function applyPercent(){if(!currentExpression.trim()&&currentResult!==null)currentExpression=formatExpressionValue(currentResult);if(!currentExpression.trim())return;currentExpression='('+currentExpression+')/100';currentResult=null;answerVisible=false;render();scheduleSave();}

  function insertRandom(){if(!window.crypto||typeof window.crypto.getRandomValues!=='function'){currentError='Secure random values are unavailable in this browser.';render();return;}var bytes=new Uint32Array(2);window.crypto.getRandomValues(bytes);var value=(bytes[0]*2097152+(bytes[1]>>>11))/9007199254740992;insert(String(value));}

  function memoryAction(action) {
    try {
      if (action === 'memory-clear') memoryValue = null;
      else if (action === 'memory-recall') {
        if (memoryValue === null) { currentError = 'Memory is empty.'; render(); return; }
        insert(formatExpressionValue(memoryValue)); return;
      } else {
        var value = currentValue();
        if (action === 'memory-store') memoryValue = value;
        else if (action === 'memory-add') memoryValue = (memoryValue === null ? 0 : memoryValue) + value;
        else if (action === 'memory-subtract') memoryValue = (memoryValue === null ? 0 : memoryValue) - value;
        if (!Number.isFinite(memoryValue)) throw new Error('Memory result is outside the supported number range.');
      }
      currentError = '';
    } catch (error) { currentError = error.message || 'Memory operation failed.'; }
    render();scheduleSave();
  }

  function copyText(text) {
    if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(text);
    var field=document.createElement('textarea');field.value=text;field.setAttribute('readonly','');field.style.position='fixed';field.style.opacity='0';document.body.appendChild(field);field.select();var copied=false;try{copied=document.execCommand('copy');}catch{}field.remove();return copied?Promise.resolve():Promise.reject(new Error('Clipboard access is unavailable.'));
  }

  function copyResult() {
    var result=currentResult!==null?currentResult:(answerVisible?lastAnswer:null);
    if (result === null || !Number.isFinite(result)) { currentError = 'Calculate a result before copying.'; render(); return; }
    copyText(String(result)).then(function () { currentError = 'Result copied.'; render(); }, function () { currentError = 'Clipboard access is unavailable.'; render(); });
  }

  function handleClick(event) {
    if(!root)return;
    var historyCheck=event.target.closest('[data-calc-history-select]');if(historyCheck)return;
    var historyEntry=event.target.closest('[data-calc-history-open]');
    if(historyEntry&&root.contains(historyEntry)){
      var item=calculationHistory[Number(historyEntry.getAttribute('data-calc-history-open'))];
      if(item){currentExpression=item.expression;angleMode=item.angleMode;currentResult=item.result;lastAnswer=item.result;answerVisible=true;currentError='';activePanel='basic';render();scheduleSave();}
      return;
    }
    var tab=event.target.closest('[data-calc-tab]');if(tab&&root.contains(tab)){if(tab.dataset.calcTab==='notes'&&!settings.notesEnabled)return;activePanel=tab.dataset.calcTab;currentError='';render();scheduleSave();return;}
    var angle=event.target.closest('[data-calc-angle]');if(angle&&root.contains(angle)){angleMode=angle.dataset.calcAngle;currentError='';render();scheduleSave();return;}
    var baseCopy=event.target.closest('[data-base-copy]');if(baseCopy&&root.contains(baseCopy)){var baseOutput=root.querySelector('[data-base-output="'+baseCopy.dataset.baseCopy+'"]');if(baseOutput&&baseOutput.textContent!=='—')copyText(baseOutput.textContent).catch(function(){currentError='Clipboard access is unavailable.';render();});return;}
    var target = event.target.closest('[data-calc-action],[data-calc-insert]');
    if (!target || !root.contains(target)) return;
    if (target.hasAttribute('data-calc-insert')) { insert(target.getAttribute('data-calc-insert')); return; }
    var action = target.getAttribute('data-calc-action');
    if (action === 'clear') clear();
    else if (action === 'backspace') backspace();
    else if (action === 'sign') toggleSign();
    else if (action === 'calculate') calculate();
    else if (action.indexOf('memory-') === 0) memoryAction(action);
    else if (action === 'copy-result') copyResult();
    else if (action === 'percent') applyPercent();
    else if (action === 'random') insertRandom();
    else if (action === 'clear-history') { calculationHistory = [];historySelection.clear();historySelectMode=false;render();scheduleSave(); }
    else if (action === 'select-history') {historySelectMode=!historySelectMode;if(!historySelectMode)historySelection.clear();render();}
    else if (action === 'select-all-history') {calculationHistory.forEach(function(item){historySelection.add(item.id);});render();}
    else if (action === 'delete-selected-history') {calculationHistory=calculationHistory.filter(function(item){return !historySelection.has(item.id);});historySelection.clear();render();scheduleSave();}
    else if (action === 'swap-units') swapUnits();
    else if (action === 'refresh-currency') void refreshCurrencyRate(true);
    else if (action === 'appearance'&&bridge&&typeof bridge.openAppearance==='function') bridge.openAppearance();
    else if (action === 'reset-settings') {settings={language:'en',precision:12,scientificThreshold:12,grouping:true,europeanSeparator:false,leadingZero:true,fractionMode:false,improperFractions:false,numberWords:false,pemdas:true,autoMemory:true,appendAfterAnswer:true,trimAnswerBackspace:true,repeatEquals:false,autoCloseParentheses:true,iteratedFactorials:false,notesEnabled:true,practiceMode:false,historyLimit:1000};currentError='';render();scheduleSave();}
  }

  function handleInput(event){
    if(!root)return;var target=event.target;
    if(target.matches('[data-calc-expression]')){currentExpression=target.value.slice(0,512);currentResult=null;answerVisible=false;currentError='';render();scheduleSave();return;}
    if(target.matches('[data-calc-notes]')){notesText=target.value.slice(0,300000);scheduleSave();return;}
    if(target.matches('[data-base-input]')){baseInputValue=target.value.slice(0,128);updateBaseOutputs();scheduleSave();return;}
    if(target.matches('[data-converter-input]')){converter.input=target.value;updateConversion('from');return;}
    if(target.matches('[data-converter-output]')){converter.output=target.value;updateConversion('to');return;}
    if(target.matches('[data-manual-rate]')){converter.manualRate=target.value.slice(0,32);updateConversion('from');return;}
    if(target.matches('[data-currency-search]')){var side=target.dataset.currencySearch==='to'?'to':'from';currencySearches[side]=target.value.slice(0,80);updateConverterUnits();var select=root.querySelector('[data-converter-'+side+']');if(select)select.value=converter[side];return;}
  }

  function handleChange(event){
    if(!root)return;var target=event.target;
    if(target.matches('[data-calc-history-select]')){var id=target.dataset.calcHistorySelect;if(target.checked)historySelection.add(id);else historySelection.delete(id);renderHistory();return;}
    if(target.matches('[data-calc-setting]')){var key=target.dataset.calcSetting,value=target.type==='checkbox'?target.checked:target.value;if(key==='precision'||key==='scientificThreshold'||key==='historyLimit')value=Number(value);settings[key]=value;if(key==='language'&&!LANGUAGES[value])settings.language='en';if(key==='historyLimit'){settings.historyLimit=Math.max(1,Math.min(5000,settings.historyLimit));calculationHistory=calculationHistory.slice(0,settings.historyLimit);}if(key==='notesEnabled'&&!settings.notesEnabled&&activePanel==='notes')activePanel='basic';currentError='';render();scheduleSave();return;}
    if(target.matches('[data-converter-type]')){converter.type=UNIT_GROUPS[target.value]?target.value:'length';var defaults=UNIT_DEFAULTS[converter.type];converter.from=defaults[0];converter.to=defaults[1];converter.input='1';converter.output='';converter.manualRate='';currencySearches={from:'',to:''};updateConverterUnits();updateConversion('from');scheduleSave();if(converter.type==='money')void refreshCurrencyRate(false);return;}
    if(target.matches('[data-converter-from]')){converter.from=target.value;converter.manualRate='';currencySearches.from='';var searchFrom=root.querySelector('[data-currency-search="from"]');if(searchFrom)searchFrom.value='';updateConversion('from');scheduleSave();return;}
    if(target.matches('[data-converter-to]')){converter.to=target.value;converter.manualRate='';currencySearches.to='';var searchTo=root.querySelector('[data-currency-search="to"]');if(searchTo)searchTo.value='';updateConversion('from');scheduleSave();return;}
  }

  function isEditable(target) {
    return !!(target && target.closest && target.closest('input,textarea,select,button,a,[contenteditable="true"],[role="textbox"],[role="button"]'));
  }

  function handleKeydown(event) {
    if (!root || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    var active=document.activeElement,expressionField=root.querySelector('[data-calc-expression]');
    var typing=active&&active.matches&&active.matches('input,textarea,select,[contenteditable="true"]');
    if(typing&&active!==expressionField)return;
    if(active&&active!==document.body&&!root.contains(active)&&active.id!=='content')return;
    if(typing&&active===expressionField){if(event.key==='Enter'||event.key==='='){event.preventDefault();calculate();}else if(event.key==='Escape'){event.preventDefault();clear();}return;}
    if (event.key === 'Enter' || event.key === '=') { event.preventDefault(); calculate(); return; }
    if (event.key === 'Escape') { event.preventDefault(); clear(); return; }
    if (event.key === 'Backspace') { event.preventDefault(); backspace(); return; }
    if (/^[0-9.+\-*/%^(),!]$/.test(event.key)) { event.preventDefault(); insert(event.key); return; }
    if (/^[A-Za-z]$/.test(event.key)) { event.preventDefault(); insert(event.key); }
  }

  function mount(host, services) {
    unmount();
    if (!host) throw new Error('Scientific Calculator mount point is missing.');
    bridge=services||null;
    var workspaceId=bridge&&bridge.workspaceId!=null?String(bridge.workspaceId):'default';
    if(workspaceId!==loadedWorkspaceId){restorePreferences(bridge&&typeof bridge.readPreferences==='function'?bridge.readPreferences():{});loadedWorkspaceId=workspaceId;}
    currencySearches={from:'',to:''};
    var container = document.createElement('div');
    container.className = 'scientific-calculator';
    container.innerHTML = buildMarkup();
    host.replaceChildren(container);
    root = container;
    root.addEventListener('click', handleClick);
    root.addEventListener('input',handleInput);
    root.addEventListener('change',handleChange);
    render();
    if(converter.type==='money')void refreshCurrencyRate(false);
    return root;
  }

  function unmount() {
    if (!root) return;
    if(currencyRefreshTimer){window.clearTimeout(currencyRefreshTimer);currencyRefreshTimer=0;}
    if(currencyAbortController){currencyAbortController.abort();currencyAbortController=null;currencyRequest=null;}
    if(saveTimer){window.clearTimeout(saveTimer);saveTimer=0;void persistSnapshot();}
    root.replaceChildren();
    root = null;
  }

  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('pagehide', unmount);
  window.NEXUSScientificCalculator = { mount: mount, unmount: unmount, evaluateExpression: evaluateExpression };
}());
