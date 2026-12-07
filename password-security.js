(function () {
  'use strict';

  var root = null;
  var bridge = null;
  var $ = function (id) { return root ? root.querySelector('#' + id) : null; };
  var all = function (selector, scope) { return Array.prototype.slice.call((scope || root).querySelectorAll(selector)); };
  var categories = [
    { key: 'lower', label: 'Lowercase', color: 'var(--accent)' },
    { key: 'upper', label: 'Uppercase', color: 'var(--blue)' },
    { key: 'digits', label: 'Numbers', color: 'var(--purple)' },
    { key: 'symbols', label: 'Symbols', color: 'var(--amber)' },
    { key: 'whitespace', label: 'Whitespace', color: 'var(--teal)' }
  ];
  var COMMON = ('password password1 password123 passw0rd admin letmein welcome qwerty qwerty123 123456 12345678 123456789 1234567890 111111 abc123 iloveyou sunshine princess dragon monkey football baseball trustno1 master login secret shadow michael ashley 000000 654321 1q2w3e4r').split(' ');
  var DICTIONARY = ('password welcome monkey sunshine dragon football baseball princess letmein summer winter spring autumn flower garden cookie chocolate coffee secret freedom shadow master hello love angel star sunshine happy family purple silver orange tiger rabbit soccer hockey guitar laptop internet computer access security account admin guest money trust'.split(' '));
  var WORDLIST = ('amber anchor apple apron arcade arrow artist atlas autumn badge bamboo banner basil beacon berry bicycle biscuit blanket blossom bluebird breeze bright brook bubble cactus cabin cable candle canyon captain caraway carpet castle cedar celery chalk charm cherry chestnut circle citadel citrus clover cobalt comet compass coral cosmos cotton coyote cranberry crystal daisy dancer daylight delta desert dinner dolphin dragonfly drift dune eagle earth echo elm ember emerald engine falcon family feather fern festival field fig filter finch firefly fisher flame flight flora forest fossil fountain foxglove galaxy garden garlic gentle glacier golden granite grape grass gravity green harbor hazel heart hedgehog hill honey horizon island ivory jasmine jelly juniper kettle key kingdom kiwi lagoon lantern lavender lemon library lilac lilypad linen lotus lunar maple marble meadow melon memory mercury midnight mint mirror misty mobile monarch mountain museum music mustard narwhal nectar nest nickel nightingale north nutmeg ocean olive opal orchard origami otter oyster panda paper parrot patch pebbles pepper phoenix piano picnic pine planet plum poetry polar popcorn prairie puzzle quartz queen quiet quilt rabbit radar rainbow raven recipe reef ribbon river robin rocket rosemary saffron sailboat salmon sandalwood sapphire satellite scarf seaglass shadow shell sherbet silver skylark skyward snowfall soccer sonata sparrow spice spiral spring spruce squirrel starfish starlight stone story strawberry summit sunflower sunset swan sweater swift tablet tangerine temple thistle thunder ticket timber toast tomato topaz tractor trail tulip tunnel twilight umbrella unicorn valley velvet village violet walnut wander whale willow window winter wizard woodland yarn yellow yoga zephyr zinc zipper').split(' ');
  var palette = ['var(--accent)', 'var(--blue)', 'var(--purple)', 'var(--amber)', 'var(--teal)'];
  var defaults = {
    autoHideReveal: true, sound: false, showEstimates: true, showAdvanced: true,
    historyEnabled: false, defaultSpeed: '10000', customSpeed: '1000', customSpeedUnit: 'sec'
  };
  var settings = Object.assign({}, defaults);
  var currentPage = 'dashboard';
  var currentAnalysis = null;
  var historyItems = [];
  var planItems = [];
  var planFilter = 'open';
  var planIdSequence = 0;
  var planSaveSequence = 0;
  var historyTimer = null;
  var revealTimers = Object.create(null);
  var toastTimer = null;
  var lastGenerated = [];
  var lastPhrases = [];
  var simState = 'idle';
  var simCount = 0;
  var simElapsed = 0;
  var simTimer = null;
  var simTicks = 0;
  var fakeGuesses = ['cobalt_17!', 'piano-sky-4', 'violet.river', 'maple_82!', 'quiet-otter-7', 'citrus@lake', 'emberstone3', 'north-wind_6', 'paper.crane2', 'willow!trail'];
  var fakeCursor = 0;
  var challengeRoundIndex = -1;
  var challengeRound = null;
  var glossary = [
    ['Attack surface', 'The places an attacker could try to access an account, including login pages, leaked databases, and reused credentials.', 'THREATS'],
    ['Brute force', 'Trying candidate passwords from a search space until one works. Online controls and password hashing can slow different forms of this attack.', 'ATTACKS'],
    ['Credential stuffing', 'Automated attempts that reuse username and password pairs exposed in other breaches.', 'ATTACKS'],
    ['Dictionary attack', 'A ranked set of common words, passwords, names, dates, and predictable variations tried before arbitrary combinations.', 'ATTACKS'],
    ['Entropy', 'A mathematical way to describe uncertainty. An estimate depends on how choices were made and whether they were truly unpredictable.', 'MATH'],
    ['Hashing', 'A one-way transformation used to store password verifiers. Slow, salted password hashing makes offline guessing more expensive.', 'STORAGE'],
    ['MFA', 'Multi-factor authentication asks for another proof, such as a security key or authenticator, in addition to a password.', 'HABITS'],
    ['Passkey', 'A public-key credential tied to a device or credential manager. It can resist phishing because the private key is not shared with a website.', 'TOOLS'],
    ['Password manager', 'A tool that creates and remembers a different strong password for each account, protected by a master credential and recovery plan.', 'TOOLS'],
    ['Password reuse', 'Using the same or similar password on multiple accounts. One breach can make other accounts vulnerable to credential stuffing.', 'HABITS'],
    ['Rate limit', 'A service control that slows or blocks repeated login attempts, reducing the pace of online guessing.', 'STORAGE'],
    ['Salt', 'A unique random value added before hashing each password so identical passwords do not have identical stored hashes.', 'STORAGE'],
    ['Search space', 'The set of candidate strings an attacker might try. Length, character choices, and predictable patterns change its practical size.', 'MATH'],
    ['Unique credential', 'A password or passkey used for just one account. Uniqueness limits damage when another service is compromised.', 'HABITS']
  ];

  function normalizeSecurityPlan(items) {
    if(!Array.isArray(items))return [];
    return items.slice(0,250).map(function(item,index){
      if(!item||typeof item!=='object')return null;
      var area=['accounts','recovery','devices','habits','review'].indexOf(item.area)>=0?item.area:'review';
      var priority=['low','normal','high'].indexOf(item.priority)>=0?item.priority:'normal';
      var due=typeof item.due==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(item.due)?item.due:'';
      var title=String(item.title||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,140);
      if(!title)return null;
      return {id:String(item.id||('plan-'+Date.now().toString(36)+'-'+index)).slice(0,100),title:title,area:area,priority:priority,due:due,done:item.done===true,createdAt:Number.isFinite(Number(item.createdAt))?Number(item.createdAt):Date.now(),completedAt:item.completedAt!=null&&Number.isFinite(Number(item.completedAt))?Number(item.completedAt):null};
    }).filter(Boolean);
  }

  function readSettings() {
    var stored = bridge && typeof bridge.readPreferences === 'function' ? bridge.readPreferences() : {};
    stored = stored && typeof stored === 'object' ? stored : {};
    var result = Object.assign({}, defaults);
    planItems=normalizeSecurityPlan(stored.securityPlan);
    Object.keys(defaults).forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(stored, key) && typeof stored[key] === typeof defaults[key]) result[key] = stored[key];
    });
    if (['sec', 'min', 'hour'].indexOf(result.customSpeedUnit) < 0) result.customSpeedUnit = 'sec';
    var validPresets = ['1000','10000','100000','1000000','10000000','100000000','1000000000','10000000000','100000000000','1000000000000','10000000000000','100000000000000','1000000000000000','custom'];
    if (validPresets.indexOf(result.defaultSpeed) < 0) result.defaultSpeed = '10000';
    var rates = Array.isArray(stored.scenarioRates) ? stored.scenarioRates : [];
    var selected = Array.isArray(stored.scenarioSelected) ? stored.scenarioSelected : [];
    if (typeof scenarioState !== 'undefined') scenarioState.forEach(function (scenario, index) {
      var rate = Number(rates[index]);
      if (Number.isFinite(rate) && rate > 0) scenario.rate = clamp(rate, 0.000001, 1e30);
      if (typeof selected[index] === 'boolean') scenario.selected = selected[index];
    });
    if (typeof stored.customScenarioSelected === 'boolean') customScenarioSelected = stored.customScenarioSelected;
    return result;
  }

  function saveSettings() {
    if (!bridge || typeof bridge.savePreferences !== 'function') return Promise.resolve(false);
    var snapshot = Object.assign({}, settings, {
      scenarioRates: scenarioState.map(function (scenario) { return scenario.rate; }),
      scenarioSelected: scenarioState.map(function (scenario) { return scenario.selected; }),
      customScenarioSelected: customScenarioSelected,
      securityPlan: normalizeSecurityPlan(planItems)
    });
    try {
      var pending = bridge.savePreferences(snapshot);
      return Promise.resolve(pending).then(function(){return true;}).catch(function (error) {
        showToast('Analyzer preferences could not be saved: ' + (error && error.message || 'storage error'), true);return false;
      });
    } catch (error) {
      showToast('Analyzer preferences could not be saved: ' + (error && error.message || 'storage error'), true);
      return Promise.resolve(false);
    }
  }

  async function saveSecurityPlan() {
    var sequence=++planSaveSequence,status=$('planSaveStatus');if(status)status.textContent='Saving to this workspace…';
    var saved=await saveSettings();if(sequence===planSaveSequence&&status)status.textContent=saved?'Saved to this workspace':'Could not save — check local storage';
    return saved;
  }

  function renderSecurityPlan() {
    if(!$('securityPlanList'))return;
    var list=$('securityPlanList'),query=($('planSearch')&&$('planSearch').value||'').trim().toLowerCase(),now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
    var open=planItems.filter(function(item){return !item.done;}).length,done=planItems.length-open,overdue=planItems.filter(function(item){return !item.done&&item.due&&item.due<today;}).length;
    setText('planOpenCount',String(open));setText('planDoneCount',String(done));setText('planOverdueCount',String(overdue));
    all('[data-plan-filter]').forEach(function(button){var selected=button.dataset.planFilter===planFilter;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));});
    list.replaceChildren();
    var visible=planItems.filter(function(item){var overdueItem=!item.done&&item.due&&item.due<today;var matchesFilter=planFilter==='all'||(planFilter==='done'?item.done:(planFilter==='overdue'?overdueItem:!item.done));return matchesFilter&&(!query||(item.title+' '+item.area+' '+item.priority).toLowerCase().includes(query));});
    if(!visible.length){var empty=document.createElement('div');empty.className='empty-inline';empty.textContent=planItems.length?'No actions match this filter.':'Add a follow-up to build your security plan.';list.appendChild(empty);return;}
    visible.forEach(function(item){
      var overdueItem=!item.done&&item.due&&item.due<today,row=document.createElement('article');row.className='security-plan-item'+(item.done?' is-done':'')+(overdueItem?' is-overdue':'');
      var checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=item.done;checkbox.dataset.planToggle=item.id;checkbox.setAttribute('aria-label',(item.done?'Mark open: ':'Complete: ')+item.title);
      var copy=document.createElement('div');copy.className='security-plan-item-copy';var title=document.createElement('strong');title.textContent=item.title;var meta=document.createElement('div');meta.className='security-plan-item-meta';
      var area=document.createElement('span');area.className='plan-area-tag';area.textContent=({accounts:'Account access',recovery:'Recovery',devices:'Devices',habits:'Password habits',review:'Review & learning'})[item.area]||'Review & learning';meta.appendChild(area);
      var priority=document.createElement('span');priority.className='plan-priority '+item.priority;textContent=item.priority+' priority';meta.appendChild(priority);
      if(item.due){var due=document.createElement('time');due.dateTime=item.due;due.textContent=(overdueItem?'Overdue · ':'Target · ')+new Date(item.due+'T12:00:00').toLocaleDateString();meta.appendChild(due);}
      copy.appendChild(title);copy.appendChild(meta);
      var remove=document.createElement('button');remove.type='button';remove.className='icon-button';remove.dataset.planDelete=item.id;remove.setAttribute('aria-label','Remove action: '+item.title);remove.title='Remove action';remove.innerHTML=iconMarkup('trash');
      row.appendChild(checkbox);row.appendChild(copy);row.appendChild(remove);list.appendChild(row);
    });
  }

  function rgbFromHex(hex) {
    var value = parseInt(hex.slice(1), 16);
    return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
  }

  function relativeLuminance(rgb) {
    function channel(value) {
      var normalized = value / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
  }

  function applySettings() {
    $('keepRevealedPasswords').checked = !settings.autoHideReveal;
    $('soundToggle').checked = settings.sound;
    $('showEstimates').checked = settings.showEstimates;
    $('showAdvanced').checked = settings.showAdvanced;
    $('historyToggle').checked = settings.historyEnabled;
    $('defaultSpeedPreset').value = settings.defaultSpeed;
    $('defaultCustomSpeedWrap').hidden = settings.defaultSpeed !== 'custom';
    $('defaultCustomSpeed').value = settings.customSpeed;
    $('pacePreset').value = settings.defaultSpeed;
    var custom = settings.defaultSpeed === 'custom';
    $('paceUnit').value = custom ? settings.customSpeedUnit : 'sec';
    $('customSpeed').value = custom ? settings.customSpeed : settings.defaultSpeed;
    $('customSpeedWrap').hidden = false;
    $('paceSlider').value = String(clamp(log10(Math.max(1000, selectedCustomRate())), 3, 15));
    setText('paceSliderValue', formatRate(selectedCustomRate()) + ' / sec');
    $('estimatePanel').hidden = !settings.showEstimates;
    $('advancedPanel').hidden = !settings.showAdvanced;
    $('historyPanel').hidden = !settings.historyEnabled;
    renderHistory();
    updateScenarioTable();
    updateVerificationUI();
    updateLab();
  }

  function setText(id, value) { $(id).textContent = value; }
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function safeCodePoints(value) { return Array.from(value); }
  function countLabel(count, singular, plural) { return count + ' ' + (count === 1 ? singular : (plural || singular + 's')); }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
    });
  }
  function iconMarkup(name) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#icon-' + name + '"></use></svg>';
  }
  function createIcon(name) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use'); use.setAttribute('href', '#icon-' + name); svg.appendChild(use);
    return svg;
  }
  function setIconButtonLabel(button, name, label) {
    button.innerHTML = iconMarkup(name) + '<span>' + escapeHtml(label) + '</span>';
  }
  function appendIconLabel(button, name, label) {
    button.appendChild(createIcon(name));
    button.appendChild(document.createTextNode(' ' + label));
  }
  function formatNumber(value) {
    if (!Number.isFinite(value)) return '—';
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
  }
  function strengthFor(score) {
    if (score < 20) return 'Very Weak';
    if (score < 40) return 'Weak';
    if (score < 60) return 'Fair';
    if (score < 80) return 'Strong';
    return 'Very Strong';
  }
  function normalizeLeet(value) {
    return value.toLowerCase().replace(/[@4]/g, 'a').replace(/[8]/g, 'b').replace(/[3]/g, 'e')
      .replace(/[1!|]/g, 'i').replace(/[0]/g, 'o').replace(/[$5]/g, 's').replace(/[7]/g, 't');
  }
  function longestSequence(value) {
    var best = 1, run = 1, direction = 0;
    for (var i = 1; i < value.length; i++) {
      var previous = value.charCodeAt(i - 1), current = value.charCodeAt(i);
      var isAlpha = previous >= 97 && previous <= 122 && current >= 97 && current <= 122;
      var isDigit = previous >= 48 && previous <= 57 && current >= 48 && current <= 57;
      var difference = current - previous;
      if ((isAlpha || isDigit) && Math.abs(difference) === 1 && (direction === 0 || difference === direction)) {
        run++;
        direction = difference;
        best = Math.max(best, run);
      } else {
        run = 1;
        direction = 0;
      }
    }
    return best;
  }
  function repeatedUnit(value) {
    var limit = Math.min(8, Math.floor(value.length / 2));
    for (var size = 1; size <= limit; size++) {
      var unit = value.slice(0, size);
      if (unit.length && (unit.repeat(Math.ceil(value.length / size)).slice(0, value.length) === value)) return { unit: unit, count: Math.floor(value.length / size) };
    }
    return null;
  }
  function classifyChar(char) {
    if (/\s/u.test(char)) return 'whitespace';
    if (/\p{Ll}/u.test(char)) return 'lower';
    if (/\p{Lu}/u.test(char)) return 'upper';
    if (/\p{N}/u.test(char)) return 'digits';
    return 'symbols';
  }
  function utf8Length(value) {
    if (window.TextEncoder) return new TextEncoder().encode(value).length;
    return unescape(encodeURIComponent(value)).length;
  }
  function graphemeCount(value) {
    if (window.Intl && Intl.Segmenter) return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)).length;
    return safeCodePoints(value).length;
  }
  function analyzePassword(password, origin, personalTerms) {
    if (!password) return null;
    origin = origin || {};
    var chars = safeCodePoints(password);
    var length = chars.length;
    var counts = { lower: 0, upper: 0, digits: 0, symbols: 0, whitespace: 0 };
    var histogram = Object.create(null);
    var asciiCounts = { lower: 0, upper: 0, digits: 0, symbols: 0, whitespace: 0 };
    var nonAsciiChars = Object.create(null);
    var emojiCodePoints = 0;
    var emojiGraphemes = 0;
    var emojiPattern = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u;
    chars.forEach(function (char) {
      var kind = classifyChar(char);
      counts[kind]++;
      if (char.codePointAt(0) <= 127) asciiCounts[kind]++;
      histogram[char] = (histogram[char] || 0) + 1;
      if (char.codePointAt(0) > 127) nonAsciiChars[char] = true;
      if (emojiPattern.test(char)) emojiCodePoints++;
    });
    var unique = Object.keys(histogram).length;
    var unicodeCount = Object.keys(nonAsciiChars).length;
    var usedCategories = ['lower', 'upper', 'digits', 'symbols'].filter(function (key) { return counts[key] > 0; }).length;
    var categoryCount = Object.keys(counts).filter(function (key) { return counts[key] > 0; }).length;
    var emojiSegments = window.Intl && Intl.Segmenter ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(password)) : [];
    emojiGraphemes = emojiSegments.length ? emojiSegments.filter(function (segment) { return emojiPattern.test(segment.segment); }).length : emojiCodePoints;
    var asciiPool = (asciiCounts.lower ? 26 : 0) + (asciiCounts.upper ? 26 : 0) + (asciiCounts.digits ? 10 : 0) + (asciiCounts.symbols ? 32 : 0) + (asciiCounts.whitespace ? 5 : 0);
    var pool = Math.max(1, asciiPool + unicodeCount);
    var knownPool = Number(origin.poolSize);
    var hasKnownPool = (origin.origin === 'generated' || origin.origin === 'assumed-generated') && Number.isFinite(knownPool) && knownPool > 1;
    var rawEntropy = hasKnownPool ? length * Math.log2(knownPool) : length * Math.log2(pool);
    var entropyByCharacter = 0;
    Object.keys(histogram).forEach(function (char) {
      var probability = histogram[char] / Math.max(1, length);
      entropyByCharacter -= probability * Math.log2(probability);
    });
    var distributionRatio = unique > 1 ? clamp(entropyByCharacter / Math.log2(unique), 0, 1) : 0;
    var uniqueRatio = unique / Math.max(length, 1);
    var modelResult = hasKnownPool ? null : window.NEXUSPasswordStrengthModel.analyze(password, personalTerms);
    var modelMatches = modelResult ? (modelResult.matches || []) : [];
    var matchCoverage = function (match) { return match.length / Math.max(1, length); };
    var dictionaryMatches = modelMatches.filter(function (match) { return match.pattern === 'dictionary' && match.length >= 3; });
    var personalMatch = dictionaryMatches.some(function (match) { return match.label === 'Personal context term'; });
    var brandMatches = dictionaryMatches.filter(function (match) { return match.label === 'Brand or product name'; });
    var commonPasswordMatch = dictionaryMatches.some(function (match) {
      return match.dictionaryName === 'passwords' && match.label !== 'Brand or product name' && matchCoverage(match) >= 0.6;
    });
    var normalized = normalizeLeet(password).replace(/[^a-z0-9]/g, '');
    var exactCommon = COMMON.indexOf(normalized) >= 0;
    var isCommon = exactCommon || commonPasswordMatch;
    var significantDictionaryMatches = dictionaryMatches.filter(function (match) {
      return match.label !== 'Personal context term' && (length <= 16 || matchCoverage(match) >= 0.4);
    });
    var significantBrandMatches = brandMatches.filter(function (match) { return length <= 16 || matchCoverage(match) >= 0.4; });
    var brandWord = significantBrandMatches.length > 0;
    var dictionaryWord = significantDictionaryMatches.length > 0;
    var incidentalDictionaryMatch = dictionaryMatches.find(function (match) {
      return match.label === 'Brand or product name' && matchCoverage(match) < 0.4;
    }) || dictionaryMatches.find(function (match) {
      return match.label !== 'Personal context term' && matchCoverage(match) < 0.4;
    }) || null;
    var hasSubstitution = significantDictionaryMatches.some(function (match) { return match.substitution; });
    var spatialMatch = modelMatches.find(function (match) { return match.pattern === 'spatial' && (length <= 16 || matchCoverage(match) >= 0.25); });
    var sequenceMatch = modelMatches.find(function (match) { return match.pattern === 'sequence' && (length <= 16 || matchCoverage(match) >= 0.2); });
    var repeatMatch = modelMatches.find(function (match) { return match.pattern === 'repeat' && match.length >= 3; });
    var dateMatch = modelMatches.find(function (match) { return match.pattern === 'date' && (length <= 16 || matchCoverage(match) >= 0.25); });
    var hasKeyboard = Boolean(spatialMatch);
    var yearMatch = /(?:19|20)\d{2}/.test(password) && length <= 24;
    var dateLike = Boolean(dateMatch || (/^\d{8}$/.test(password) || /^(?:19|20)\d{6}$/.test(password)));
    var monthMatch = Boolean(dateMatch && /[a-z]/i.test(password));
    var email = password.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
    var phone = password.match(/(?:\+?\d[\s().-]?){7,}/);
    var contactLike = Boolean((email && email[0].length / length >= 0.5) || (phone && phone[0].replace(/\D/g, '').length >= 7 && phone[0].length / length >= 0.5));
    var wordNumber = dictionaryWord && length <= 24 && /[0-9]/.test(password) && /[0-9]{1,4}[!@#$%^&*._-]*$/.test(password);
    var suffixPattern = length <= 24 && /[0-9]{1,4}[!@#$%^&*._-]*$/.test(password);
    var commonAffix = length <= 32 && /^(?:pass(?:word)?|admin|welcome|letmein|login|qwerty)|(?:123|1234|202[0-9]|!{1,3}|@{1,3})$/i.test(password);
    var predictableCapitalization = length <= 24 && /^[A-Z][a-z]{3,}/.test(password) && dictionaryWord;
    var whitespaceWords = password.trim().split(/\s+/).filter(Boolean);
    var passphraseLike = whitespaceWords.length >= 2 || (length <= 48 && /[-_.]/.test(password) && (password.match(/[-_.]/g) || []).length >= 2 && dictionaryWord);
    var maxRepeat = 1;
    var currentRun = 1;
    var longestRepeatRun = 1;
    for (var ci = 0; ci < chars.length; ci++) {
      maxRepeat = Math.max(maxRepeat, histogram[chars[ci]]);
      currentRun = ci > 0 && chars[ci] === chars[ci - 1] ? currentRun + 1 : 1;
      longestRepeatRun = Math.max(longestRepeatRun, currentRun);
    }
    var repeated = repeatedUnit(password.toLowerCase());
    var compact = password.toLowerCase().replace(/[^a-z0-9]/g, '');
    var sequenceLength = longestSequence(compact);
    var allDictionaryTokens = whitespaceWords.length >= 2 && whitespaceWords.every(function (token) {
      return modelMatches.some(function (match) { return match.pattern === 'dictionary' && match.dictionaryName !== 'user_inputs' && match.length > 0; });
    });
    var passphraseSearchBits = 0;
    if (allDictionaryTokens) {
      var localWords = DICTIONARY.concat(WORDLIST);
      allDictionaryTokens = whitespaceWords.every(function (token) { return localWords.indexOf(normalizeLeet(token).replace(/[^a-z]/g, '')) >= 0; });
      if (allDictionaryTokens) passphraseSearchBits = whitespaceWords.length * Math.log2(WORDLIST.length);
    }
    var patternFlags = [];
    function addRisk(id, title, detail, severity, recommendation, kind) {
      patternFlags.push({
        id: id, title: title, detail: detail, severity: severity, group: kind || 'pattern',
        scoreLoss: 0, modelLoss: 0, recommendation: recommendation || '',
        guessingImpact: 'The pattern-aware estimate evaluates the full sequence; this finding is context and is not applied as a separate score penalty.', kind: 'risk'
      });
    }
    function addGood(id, title, detail) {
      patternFlags.push({ id: id, title: title, detail: detail, severity: 'low', group: 'strength', scoreLoss: 0, modelLoss: 0, recommendation: '', kind: 'good' });
    }
    if (length < 15) addRisk('short-length', 'Under 15 characters', 'NIST guidance sets a 15-character minimum for passwords used as the only authentication factor. A service may have different rules; length alone cannot make a predictable password strong.', length < 8 ? 'high' : 'moderate', 'Use a longer unique password or passphrase and follow the service’s current requirements.', 'length');
    else addGood('length', 'Length helps', 'Longer strings create more room for unpredictability, but the model still checks how the sequence is structured.');
    if (isCommon) addRisk('common', 'Common-password match', 'The local pattern model recognizes a common-password candidate across most of this short string. This is a local list match, not a breach check.', 'critical', 'Avoid common passwords and simple variations; use a unique password manager generated value.', 'common');
    else if (brandWord) addRisk('brand-word', 'Brand or product name', 'A locally bundled brand vocabulary recognized a brand or product word in a substantial part of this input. This is a pattern warning, not a breach lookup.', 'high', 'Avoid company, product, and service names; choose a unique randomly generated password.', 'dictionary');
    else if (dictionaryWord) addRisk('dictionary', 'Familiar word pattern', 'A dictionary-like sequence occupies a substantial part of the input and is included in the model estimate.', hasSubstitution ? 'high' : 'moderate', 'Prefer a unique generated password or words selected independently at random.', 'dictionary');
    if (incidentalDictionaryMatch && !isCommon && !dictionaryWord) {
      var coveragePercent = Math.round(matchCoverage(incidentalDictionaryMatch) * 100);
      var incidentalBrand = incidentalDictionaryMatch.label === 'Brand or product name';
      addRisk(incidentalBrand ? 'incidental-brand' : 'incidental-dictionary', incidentalBrand ? 'Brand word in a longer string' : 'Short familiar segment', (incidentalBrand ? 'A brand or product word covers about ' : 'A familiar pattern covers about ') + coveragePercent + '% of the input. It is reported for context; it does not cap the estimate for the entire string.', 'low', '', 'incidental');
    }
    if (personalMatch) addRisk('personal-context', 'Personal context term matched', 'A term you supplied locally matched part of the input. The term itself is hidden and is not saved or included in reports.', 'high', 'Avoid names, organizations, and service terms that someone who knows you could guess.', 'personal');
    if (hasKeyboard) addRisk('keyboard', 'Keyboard pattern', 'A keyboard path was found and contributes to the pattern-aware estimate.', 'moderate', 'Avoid keyboard walks; use a password manager generated value.', 'spatial');
    if (sequenceMatch) addRisk('sequence', 'Ordered sequence', 'An ascending or descending sequence was found and contributes to the pattern-aware estimate.', 'moderate', 'Replace ordered sequences with independent random choices.', 'sequence');
    if (repeatMatch || longestRepeatRun >= 4) addRisk('repetition', 'Repeated pattern', 'Repeated characters or a repeated block are easier to model than independently chosen characters.', longestRepeatRun >= 6 ? 'high' : 'moderate', 'Replace repeated blocks and runs with unpredictable characters.', 'repeat');
    if (dateLike || yearMatch || monthMatch) addRisk('date', 'Date-like pattern', 'A date or year pattern can be prioritized in guesses; whether it is personal is unknown.', 'moderate', 'Avoid dates and years connected to you.', 'date');
    if (contactLike) addRisk('personal', 'Contact-like value', 'Most of the input resembles phone or email data. Avoid account identifiers and personal contact values.', 'moderate', 'Do not use phone numbers, email addresses, or account identifiers.', 'personal');
    if (wordNumber) addRisk('word-number', 'Word with numeric suffix', 'A familiar word combined with a short numeric ending is a common construction.', 'moderate', 'Avoid appending a short number to a word; use a randomly generated whole string.', 'word-structure');
    if (suffixPattern && !wordNumber && length <= 24) addRisk('suffix', 'Conventional ending', 'A short numeric or punctuation ending is a common construction, but this warning alone does not reduce the modeled estimate.', 'low', '', 'suffix');
    if (commonAffix) addRisk('common-affix', 'Common opening or ending', 'A familiar prefix or conventional ending was found in this short string.', 'low', 'Avoid common openings and endings.', 'affix');
    if (predictableCapitalization) addRisk('capitalization', 'Predictable capitalization', 'An initial capital before a familiar word is a common human-created pattern.', 'low', 'Do not rely on capitalizing a familiar word.', 'capitalization');
    if (usedCategories >= 3) addGood('variety', 'Several character classes', 'Multiple character types appear; this is descriptive and does not assume they were selected randomly.');
    if (uniqueRatio >= 0.85 && length >= 10) addGood('unique', 'Mostly distinct characters', 'Most code points are distinct, which is descriptive but not proof of randomness.');
    if (passphraseLike) addGood('passphrase', 'Passphrase-like structure', 'Several word-like segments are present; strength depends on how independently and randomly they were chosen.');
    var knownEntropyBits = hasKnownPool ? length * Math.log2(knownPool) : null;
    var guessabilityBits = hasKnownPool ? knownEntropyBits : modelResult.guessabilityBits;
    var score = hasKnownPool
      ? window.NEXUSPasswordStrengthModel.scoreForLog10(guessabilityBits / Math.log2(10))
      : modelResult.score;
    var riskItems = patternFlags.filter(function (item) { return item.kind === 'risk'; });
    var confidence = hasKnownPool ? 'High for generator settings' : 'Low · manual origin unknown';
    var structure = isCommon ? 'Common-password match' :
      (personalMatch ? 'Personal-context match' : (brandWord ? 'Brand or product word' : (hasKeyboard ? 'Keyboard pattern' : (repeatMatch ? 'Repeated pattern' :
      (dateLike || monthMatch ? 'Date-like pattern' : (passphraseLike ? 'Passphrase-like' :
      (dictionaryWord ? 'Dictionary-like sequence' : (uniqueRatio >= 0.8 ? 'Random-looking · origin unknown' : 'Mixed structure'))))))));
    var utf8Bytes = utf8Length(password);
    return {
      length: length, graphemes: graphemeCount(password), utf8Bytes: utf8Bytes,
      counts: counts, unique: unique, uniqueRatio: uniqueRatio, distributionRatio: distributionRatio,
      usedCategories: usedCategories, categoryCount: categoryCount, pool: pool,
      rawEntropy: rawEntropy, theoreticalBits: rawEntropy, guessabilityBits: guessabilityBits,
      effectiveEntropy: guessabilityBits, score: score, label: strengthFor(score),
      hasKnownPool: hasKnownPool,
      modelVersion: hasKnownPool ? 'Web Crypto configured pool' : modelResult.version,
      patternModelVersion: modelResult ? modelResult.version : 'Not run for known generation pool',
      modelMatches: modelMatches, modelCoverage: modelResult ? modelResult.modeledCodePoints : length,
      modelTotal: modelResult ? modelResult.totalCodePoints : length, modelPartial: modelResult ? modelResult.partial : false,
      modelCalculationMs: modelResult ? modelResult.calculationMs : 0, modelAvailable: true,
      weaknesses: patternFlags, risks: riskItems, maxRepeat: maxRepeat, longestRepeatRun: longestRepeatRun,
      repeated: repeated, sequenceLength: sequenceLength, dictionaryWord: dictionaryWord, brandWord: brandWord,
      isCommon: isCommon, hasKeyboard: hasKeyboard, hasSubstitution: hasSubstitution,
      dictionaryTokens: [], wordBasedPassphrase: allDictionaryTokens, passphraseSearchBits: passphraseSearchBits,
      dateLike: Boolean(yearMatch || dateLike || monthMatch), monthMatch: monthMatch,
      contactLike: contactLike, unusualDistribution: length >= 8 && (uniqueRatio < 0.55 || distributionRatio < 0.55),
      emoji: emojiGraphemes, emojiCodePoints: emojiCodePoints, unicodeCount: unicodeCount, structure: structure,
      confidence: confidence, confidenceDetail: hasKnownPool
        ? 'NEXUS knows the configured Web Crypto character pool for this generated value. This estimate describes that generation setup, not whether a service is secure.'
        : 'A local zxcvbn pattern-sequence model ranks recognizable patterns and unstructured segments. A string alone cannot reveal how it was created, whether it was reused, or whether it appeared in a breach.'
    };
  }

  function log10(value) { return Math.log(value) / Math.LN10; }
  function formatRate(rate) {
    if (!Number.isFinite(rate) || rate <= 0) return '—';
    if (rate < 1) return String(Number(rate.toPrecision(3)));
    if (rate < 1000) return formatNumber(rate);
    if (rate < 1e6) return formatNumber(rate / 1000) + 'K';
    if (rate < 1e9) return formatNumber(rate / 1e6) + 'M';
    if (rate < 1e12) return formatNumber(rate / 1e9) + 'B';
    return '10^' + log10(rate).toFixed(1);
  }
  function formatTimeFromLog(logSeconds) {
    if (!Number.isFinite(logSeconds)) return 'Beyond practical scale';
    if (logSeconds < 0) return '< 1 second';
    if (logSeconds < log10(60)) return Math.max(1, Math.round(Math.pow(10, logSeconds))) + ' seconds';
    if (logSeconds < log10(3600)) return (Math.pow(10, logSeconds) / 60).toFixed(1) + ' minutes';
    if (logSeconds < log10(86400)) return (Math.pow(10, logSeconds) / 3600).toFixed(1) + ' hours';
    if (logSeconds < log10(86400 * 30.4375)) return (Math.pow(10, logSeconds) / 86400).toFixed(1) + ' days';
    if (logSeconds < log10(31557600)) return (Math.pow(10, logSeconds) / (86400 * 30.4375)).toFixed(1) + ' months';
    var yearsLog = logSeconds - log10(31557600);
    if (yearsLog < 2) {
      var years = Math.pow(10, yearsLog);
      return years.toFixed(years < 10 ? 1 : 0) + ' years';
    }
    if (yearsLog < 5) {
      var centuries = Math.pow(10, yearsLog - 2);
      return (centuries < 10 ? centuries.toFixed(1) : formatNumber(centuries)) + (centuries < 1.5 ? ' century' : ' centuries');
    }
    if (yearsLog < 6) return formatNumber(Math.pow(10, yearsLog) / 1000) + ' thousand years';
    if (yearsLog < 12) return (Math.pow(10, yearsLog) / 1e6).toFixed(1) + ' million years';
    return '10^' + yearsLog.toFixed(1) + ' years';
  }
  function estimateTimes(analysis, rate) {
    if (!analysis || !Number.isFinite(rate) || rate <= 0) return null;
    var bits = Math.max(1, analysis.guessabilityBits);
    var log10Rate = log10(rate);
    var expectedLogSeconds = Math.max(0, bits - 1) * Math.LN2 / Math.LN10 - log10Rate;
    var worstLogSeconds = bits * Math.LN2 / Math.LN10 - log10Rate;
    return {
      expected: formatTimeFromLog(expectedLogSeconds),
      worst: formatTimeFromLog(worstLogSeconds),
      expectedLogSeconds: expectedLogSeconds,
      worstLogSeconds: worstLogSeconds
    };
  }
  function timeForRate(analysis, rate) {
    var estimate = estimateTimes(analysis, rate);
    return estimate ? estimate.expected : '—';
  }
  function parseRate(value, fallback) {
    var rate = Number(value);
    if (!Number.isFinite(rate) || rate <= 0) return fallback;
    return clamp(rate, 0.000001, 1e30);
  }
  function selectedCustomRate() {
    var preset = $('pacePreset').value;
    if (preset !== 'custom') return parseRate(preset, 10000);
    var multipliers = { sec: 1, min: 1 / 60, hour: 1 / 3600 };
    return parseRate($('customSpeed').value, 1000) * (multipliers[$('paceUnit').value] || 1);
  }
  var customScenarioSelected = true;
  var scenarioState = [
    { id: 'online-limited', name: 'Rate-limited online', rate: 0.1, selected: true, desc: 'Illustrative pace; service throttles and lockouts vary.' },
    { id: 'online-fast', name: 'Faster online guessing', rate: 100, selected: true, desc: 'Illustrative online pace; actual controls may block attempts.' },
    { id: 'offline-fast', name: 'Offline against a fast hash', rate: 1000000000, selected: true, desc: 'User-editable assumption for a fast general-purpose hash.' },
    { id: 'offline-slow', name: 'Offline against a slow password hash', rate: 1000, selected: true, desc: 'Editable assumption; selected method settings and hardware determine actual speed.' }
  ];
  function scenarios() {
    return scenarioState.concat([{
      id: 'user-configured', name: 'User-configured hypothetical', rate: selectedCustomRate(), selected: customScenarioSelected,
      desc: 'Your selected rate, converted to guesses per second.'
    }]);
  }
  function selectedScenarios() {
    return scenarios().filter(function (scenario) { return scenario.selected && Number.isFinite(scenario.rate) && scenario.rate > 0; });
  }
  function updatePrimaryEstimate() {
    var list = selectedScenarios();
    var primary = list.reduce(function (best, scenario) { return !best || scenario.rate > best.rate ? scenario : best; }, null);
    if (!currentAnalysis || !primary) {
      setText('primaryEstimate', currentAnalysis ? 'Select a scenario' : '—');
      setText('primaryRate', '—');
      setText('primaryScenario', primary ? primary.name : 'No active scenarios');
      setText('primaryExpected', '—');
      setText('primaryWorst', '—');
      setText('primaryModelNote', currentAnalysis ? 'Choose at least one valid speed assumption.' : 'Enter a password to calculate an illustrative estimate.');
      $('estimateScaleFill').style.width = '0%';
      return;
    }
    var estimate = estimateTimes(currentAnalysis, primary.rate);
    setText('primaryEstimate', estimate.expected);
    setText('primaryRate', formatNumber(primary.rate) + ' guesses per second');
    setText('primaryScenario', primary.name);
    setText('primaryExpected', estimate.expected);
    setText('primaryWorst', estimate.worst);
    setText('primaryModelNote', 'Uses a ' + currentAnalysis.guessabilityBits.toFixed(1) + '-bit ' + (currentAnalysis.modelVersion || 'local') + ' estimate. It is a model output, not a breach check or guarantee. Confidence: ' + currentAnalysis.confidence.toLowerCase() + '.');
    var scale = (estimate.expectedLogSeconds + 2) / 50 * 100;
    $('estimateScaleFill').style.width = clamp(scale, 2, 100) + '%';
  }
  function updateScenarioTable() {
    var tbody = $('scenarioRows');
    if (!currentAnalysis) {
      tbody.innerHTML = '<tr class="scenario-empty"><td colspan="5">Enter a password to compare editable illustrative assumptions.</td></tr>';
      $('speedComparison').innerHTML = '<span class="empty-inline">Scenario comparisons appear after analysis.</span>';
      updatePrimaryEstimate();
      return;
    }
    tbody.innerHTML = '';
    scenarios().forEach(function (scenario) {
      var row = document.createElement('tr');
      row.setAttribute('data-scenario-row', scenario.id);
      var selectCell = document.createElement('td');
      var toggle = document.createElement('input');
      toggle.type = 'checkbox'; toggle.checked = scenario.selected;
      toggle.setAttribute('data-scenario-toggle', scenario.id);
      toggle.setAttribute('aria-label', 'Include ' + scenario.name + ' in the primary estimate');
      selectCell.appendChild(toggle);
      var nameCell = document.createElement('td');
      var name = document.createElement('strong'); name.textContent = scenario.name;
      var desc = document.createElement('small');
      desc.textContent = scenario.id === 'offline-slow'
        ? scenario.desc + ' Method context: ' + $('hashMethod').selectedOptions[0].textContent + '.'
        : scenario.desc;
      nameCell.appendChild(name); nameCell.appendChild(desc);
      var rateCell = document.createElement('td');
      var rate = document.createElement('input');
      rate.type = 'number'; rate.min = '0.000001'; rate.max = '1e30'; rate.step = 'any';
      rate.className = 'scenario-rate-input';
      rate.value = String(scenario.rate);
      rate.setAttribute('data-scenario-rate', scenario.id);
      rate.setAttribute('aria-label', scenario.name + ' assumed guesses per second');
      var unit = document.createElement('small'); unit.textContent = 'guesses / sec';
      rateCell.appendChild(rate); rateCell.appendChild(unit);
      var times = estimateTimes(currentAnalysis, scenario.rate);
      var expectedCell = document.createElement('td'); expectedCell.className = 'time-cell';
      expectedCell.setAttribute('data-scenario-expected', scenario.id);
      expectedCell.textContent = times ? times.expected : '—';
      var worstCell = document.createElement('td'); worstCell.className = 'time-cell worst-time-cell';
      worstCell.setAttribute('data-scenario-worst', scenario.id);
      worstCell.textContent = times ? times.worst : '—';
      row.appendChild(selectCell); row.appendChild(nameCell); row.appendChild(rateCell); row.appendChild(expectedCell); row.appendChild(worstCell);
      tbody.appendChild(row);
    });
    renderSpeedComparison();
    updatePrimaryEstimate();
  }
  function refreshEstimateValues() {
    var rows = all('[data-scenario-row]');
    rows.forEach(function (row) {
      var id = row.getAttribute('data-scenario-row');
      var scenario = scenarios().filter(function (item) { return item.id === id; })[0];
      if (!scenario) return;
      var times = estimateTimes(currentAnalysis, scenario.rate);
      var expected = row.querySelector('[data-scenario-expected]');
      var worst = row.querySelector('[data-scenario-worst]');
      if (expected) expected.textContent = times ? times.expected : '—';
      if (worst) worst.textContent = times ? times.worst : '—';
    });
    renderSpeedComparison();
    updatePrimaryEstimate();
  }
  function renderSpeedComparison() {
    var root = $('speedComparison');
    root.innerHTML = '';
    if (!currentAnalysis) {
      root.innerHTML = '<span class="empty-inline">Scenario comparisons appear after analysis.</span>';
      return;
    }
    selectedScenarios().forEach(function (scenario) {
      var card = document.createElement('div'); card.className = 'speed-item';
      var head = document.createElement('div'); head.className = 'speed-item-head';
      var name = document.createElement('strong'); name.textContent = scenario.name;
      var estimate = estimateTimes(currentAnalysis, scenario.rate);
      var time = document.createElement('span'); time.textContent = estimate ? estimate.expected : '—';
      head.appendChild(name); head.appendChild(time);
      var track = document.createElement('div'); track.className = 'speed-track';
      var bar = document.createElement('i');
      bar.style.width = clamp((log10(scenario.rate) + 1) / 31 * 100, 4, 100) + '%';
      track.appendChild(bar);
      var rate = document.createElement('small'); rate.textContent = formatRate(scenario.rate) + ' guesses/sec';
      card.appendChild(head); card.appendChild(track); card.appendChild(rate); root.appendChild(card);
    });
    if (!root.children.length) root.innerHTML = '<span class="empty-inline">Select one or more scenarios to compare their estimates.</span>';
  }

  function renderComposition(analysis) {
    var legend = $('compositionLegend');
    legend.innerHTML = '';
    if (!analysis) {
      $('compositionDonut').style.background = 'var(--surface-3)';
      setText('donutTotal', '—');
      setText('compositionSummary', 'No input');
      legend.innerHTML = '<span class=\"muted\">Enter a password to map its composition.</span>';
      return;
    }
    var total = analysis.length || 1;
    var stops = [];
    var cursor = 0;
    categories.forEach(function (category, index) {
      var count = analysis.counts[category.key];
      if (!count) return;
      var start = cursor / total * 100;
      cursor += count;
      var end = cursor / total * 100;
      stops.push(palette[index] + ' ' + start.toFixed(2) + '% ' + end.toFixed(2) + '%');
      var item = document.createElement('div');
      item.className = 'legend-item';
      var square = document.createElement('i');
      square.style.background = palette[index];
      var label = document.createElement('span');
      label.textContent = category.label;
      var value = document.createElement('strong');
      value.textContent = count + ' · ' + Math.round(count / total * 100) + '%';
      item.appendChild(square); item.appendChild(label); item.appendChild(value);
      legend.appendChild(item);
    });
    $('compositionDonut').style.background = 'conic-gradient(' + stops.join(',') + ')';
    setText('donutTotal', analysis.length);
    setText('compositionSummary', analysis.usedCategories + ' types · ' + analysis.length + ' code points');
  }

  function renderScoreBreakdown(analysis) {
    var root = $('scoreBreakdown');
    root.replaceChildren();
    if (!analysis) {
      root.innerHTML = '<div class="empty-inline">Pattern estimate details appear when you enter a password.</div>';
      renderModelSequence(null);
      return;
    }
    var formula = document.createElement('p');
    formula.className = 'breakdown-formula';
    formula.textContent = analysis.hasKnownPool
      ? 'For generated values, the score maps the configured character-pool estimate. For manually entered values, it maps a local pattern model’s candidate-guess estimate. Neither score is a probability or guarantee.'
      : 'The 0–100 score is mapped from estimated candidate guesses on a logarithmic scale. It is not a probability, exact entropy measurement, breach lookup, or guarantee.';
    root.appendChild(formula);
    var rows = [
      ['Guessability source', analysis.modelVersion, 'Runs on this device; password text is not sent to a service.'],
      ['Pattern matcher', analysis.patternModelVersion, analysis.hasKnownPool ? 'The configured generation pool is known, so pattern analysis is skipped for speed.' : 'Runs locally and returns pattern labels without matched password text.'],
      ['Input coverage', analysis.modelCoverage + ' / ' + analysis.modelTotal + (analysis.modelPartial ? ' · partial' : ''), analysis.hasKnownPool ? 'All code points contribute to the configured generation-pool estimate; pattern matching is skipped.' : (analysis.modelPartial ? 'For very long inputs, the model analyzes bounded sections at the start and end to keep typing responsive.' : 'The full input was processed in bounded segments.')],
      ['Recognized segments', String(analysis.modelMatches.length), 'Pattern labels and lengths are shown below; matched password text is deliberately hidden.'],
      ['Model time', analysis.modelCalculationMs.toFixed(1) + ' ms', 'Approximate time spent in the local pattern estimator; browser and device speed vary.'],
      ['Candidate-space estimate', analysis.guessabilityBits.toFixed(1) + ' modeled bits', analysis.confidenceDetail]
    ];
    rows.forEach(function (entry) {
      var row = document.createElement('div'); row.className = 'model-detail-row';
      var name = document.createElement('strong'); name.textContent = entry[0]; name.title = entry[2];
      var value = document.createElement('span'); value.textContent = entry[1];
      var explanation = document.createElement('small'); explanation.textContent = entry[2];
      row.appendChild(name); row.appendChild(value); row.appendChild(explanation); root.appendChild(row);
    });
    var caveat = document.createElement('small');
    caveat.className = 'score-caveat';
    caveat.textContent = 'A longer password can still contain guessable patterns. The sequence model improves pattern coverage but cannot know a manual password’s origin, reuse, or breach history.';
    root.appendChild(caveat);
    renderModelSequence(analysis);
  }

  function renderModelSequence(analysis) {
    var root = $('modelSequence');
    var count = $('modelSequenceCount');
    root.replaceChildren();
    if (!analysis || !analysis.modelMatches.length) {
      count.textContent = analysis ? 'No distinct matches' : 'No analysis yet';
      var empty = document.createElement('span'); empty.className = 'empty-inline';
      empty.textContent = analysis ? 'No recognizable sequence was returned by the model.' : 'Pattern labels appear here without showing password text.';
      root.appendChild(empty);
      return;
    }
    var matches = analysis.modelMatches.slice().sort(function (a, b) { return a.start - b.start || b.length - a.length; });
    count.textContent = matches.length + ' segment' + (matches.length === 1 ? '' : 's') + (analysis.modelPartial ? ' · partial input' : '');
    matches.slice(0, 12).forEach(function (match) {
      var item = document.createElement('div'); item.className = 'model-sequence-item';
      var label = document.createElement('strong'); label.textContent = match.label;
      var detail = document.createElement('small'); detail.textContent = match.length + ' code point' + (match.length === 1 ? '' : 's') + ' · positions ' + (match.start + 1) + '–' + match.end;
      item.appendChild(label); item.appendChild(detail); root.appendChild(item);
    });
    if (matches.length > 12) {
      var more = document.createElement('small'); more.className = 'model-sequence-more';
      more.textContent = (matches.length - 12) + ' additional segments omitted from this view.'; root.appendChild(more);
    }
    if (analysis.modelPartial) {
      var note = document.createElement('small'); note.className = 'model-sequence-note';
      note.textContent = 'Long input is sampled at the start and end for responsiveness. A pattern in the unmodeled middle may be missed.'; root.appendChild(note);
    }
  }

  function renderWeaknesses(analysis) {
    var root = $('weaknessList');
    root.innerHTML = '';
    if (!analysis) {
      root.innerHTML = '<div class="empty-inline">Detected strengths and risks appear here.</div>';
      setText('patternCount', 'No analysis yet');
      setText('repetitionBox', 'Repetition and sequence checks will appear here.');
      return;
    }
    setText('patternCount', analysis.risks.length + ' risks · ' + analysis.weaknesses.filter(function (item) { return item.kind === 'good'; }).length + ' strengths');
    analysis.weaknesses.forEach(function (item) {
      var row = document.createElement('div');
      row.className = 'weakness-item' + (item.kind === 'good' ? ' good' : '') + (item.kind === 'risk' ? ' severity-' + item.severity : '');
      var dot = document.createElement('i'); dot.className = 'weakness-indicator';
      var content = document.createElement('span');
      var titleLine = document.createElement('span'); titleLine.className = 'weakness-title-line';
      var title = document.createElement('strong'); title.textContent = item.title;
      titleLine.appendChild(title);
      if (item.kind === 'risk') {
        var badge = document.createElement('em'); badge.className = 'risk-level'; badge.textContent = item.severity + ' risk';
        titleLine.appendChild(badge);
      }
      var detail = document.createElement('small'); detail.textContent = item.detail;
      content.appendChild(titleLine); content.appendChild(detail);
      if (item.kind === 'risk') {
        var impact = document.createElement('small'); impact.className = 'weakness-impact'; impact.textContent = 'Guessability effect: ' + item.guessingImpact;
        content.appendChild(impact);
        if (item.recommendation) {
          var next = document.createElement('small'); next.className = 'weakness-recommendation'; next.textContent = 'Improve: ' + item.recommendation;
          content.appendChild(next);
        }
      }
      row.appendChild(dot); row.appendChild(content); root.appendChild(row);
    });
    var repeat = [];
    repeat.push(analysis.longestRepeatRun > 1 ? 'longest repeated run ' + analysis.longestRepeatRun : 'no consecutive repeated run');
    if (analysis.repeated && analysis.repeated.count > 1) repeat.push('repeated block length ' + analysis.repeated.unit.length);
    if (analysis.sequenceLength >= 3) repeat.push('sequence length ' + analysis.sequenceLength);
    if (analysis.hasKeyboard) repeat.push('keyboard walk found');
    setText('repetitionBox', repeat.join(' · ') + '.');
  }

  function renderAnalysisInsights(analysis, password) {
    if (!analysis) {
      setText('structureClass', 'Awaiting input');
      setText('confidenceLevel', 'No analysis yet');
      setText('confidenceExplanation', 'Manual strings cannot reveal how they were selected or whether they have appeared in a breach.');
      setText('footprintSummary', 'Code points, graphemes, bytes, Unicode, and emoji will appear here.');
      $('anatomyMap').innerHTML = '<span class="empty-inline">Structure map appears after analysis.</span>';
      return;
    }
    setText('structureClass', analysis.structure);
    setText('confidenceLevel', analysis.confidence);
    setText('confidenceExplanation', analysis.confidenceDetail);
    setText('footprintSummary', analysis.length + ' code points · ' + analysis.graphemes + ' graphemes · ' + analysis.utf8Bytes + ' UTF-8 bytes · ' +
      analysis.counts.whitespace + ' whitespace · ' + analysis.unicodeCount + ' distinct non-ASCII code points · ' + analysis.emoji + ' emoji graphemes');
    var map = $('anatomyMap'); map.innerHTML = '';
    var tokens = [];
    safeCodePoints(password).forEach(function (char) {
      var kind = classifyChar(char);
      var previous = tokens[tokens.length - 1];
      if (previous && previous.kind === kind) previous.count++;
      else tokens.push({ kind: kind, count: 1 });
    });
    tokens.forEach(function (token) {
      var part = document.createElement('span');
      part.className = 'anatomy-token anatomy-' + token.kind;
      part.textContent = token.kind + ' × ' + token.count;
      map.appendChild(part);
    });
    map.setAttribute('aria-label', 'Password anatomy map with ' + tokens.map(function (token) { return token.kind + ' run of ' + token.count; }).join(', '));
  }

  function recommendationsFor(analysis) {
    if (!analysis) return [];
    var recs = [];
    if (analysis.length < 20) recs.push('Add length: Password Security Analyzer’s length factor reaches its ceiling at 20 code points; prefer a longer unique password or independently selected passphrase words.');
    analysis.risks.forEach(function (item) { if (item.recommendation && recs.indexOf(item.recommendation) < 0) recs.push(item.recommendation); });
    if (!recs.length) recs.push('Keep this credential unique, store it in a password manager, and enable multi-factor authentication where available.');
    return recs.slice(0, 4);
  }

  function renderRecommendations(analysis) {
    var root = $('recommendations');
    root.innerHTML = '';
    if (!analysis) { root.hidden = true; return; }
    var title = document.createElement('strong'); title.textContent = 'Ways to improve this choice';
    var list = document.createElement('ul');
    recommendationsFor(analysis).forEach(function (recommendation) {
      var item = document.createElement('li'); item.textContent = recommendation; list.appendChild(item);
    });
    root.appendChild(title); root.appendChild(list); root.hidden = false;
  }

  function renderAnalysisSummary(analysis) {
    var card = $('analysisSummary');
    if (!analysis) { card.hidden = true; return; }
    var firstRisk = analysis.risks.length ? analysis.risks[0].title.toLowerCase() : '';
    var summary = analysis.label + ' by the local estimate. It uses ' + analysis.length + ' Unicode code points across ' + analysis.usedCategories + ' observed character type' + (analysis.usedCategories === 1 ? '' : 's') + '. ';
    if (firstRisk) summary += 'The most relevant pattern to review is ' + firstRisk + '. ';
    else summary += 'No dominant pattern was found in the modeled segments. ';
    summary += 'The model estimates ' + analysis.guessabilityBits.toFixed(1) + ' bits of candidate space with ' + analysis.confidence.toLowerCase() + '. ' + (analysis.modelPartial ? 'Only the beginning and end were modeled for responsiveness. ' : '') + 'Keep credentials unique and use account protections too.';
    $('analysisSummaryText').textContent = summary;
    card.hidden = false;
  }

  function readPersonalTerms() {
    var field = $('personalTerms');
    if (!field) return [];
    var seen = Object.create(null);
    return field.value.split(/[\n,;]+/).map(function (term) { return term.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 64); }).filter(function (term) {
      var key = term.toLocaleLowerCase();
      if (term.length < 2 || seen[key]) return false;
      seen[key] = true; return true;
    }).slice(0, 20);
  }

  function updatePersonalTermsStatus() {
    var status = $('personalTermsStatus');
    if (!status) return;
    var count = readPersonalTerms().length;
    status.textContent = count ? count + ' local term' + (count === 1 ? '' : 's') + ' active · not saved' : 'Up to 20 terms · not saved';
  }

  function clearPersonalTerms() {
    var field = $('personalTerms');
    if (!field) return;
    field.value = '';
    var disclosure = field.closest('details');
    if (disclosure) disclosure.open = false;
    updatePersonalTermsStatus();
  }

  function renderAnalysis(password) {
    try { currentAnalysis = analyzePassword(password, null, readPersonalTerms()); }
    catch (_) {
      currentAnalysis = null;
      renderAnalysis('');
      setText('analyzerStatus', 'Local estimator unavailable. Reload NEXUS and try again.');
      return;
    }
    var analysis = currentAnalysis;
    var meter = $('strengthMeter');
    var roleMeter = root.querySelector('.meter-track[role=\"meter\"]');
    if (!analysis) {
      setText('scoreValue', '—'); setText('orbitScore', '—'); setText('strengthLabel', 'No password');
      setText('entropyValue', '—'); setText('poolValue', '—'); setText('poolCaption', 'possible characters');
      setText('uniqueValue', '—'); setText('uniqueCaption', '0% of input'); setText('flagValue', '—');
      setText('rawEntropyValue', '—'); setText('effectiveEntropySmall', '—');
      $('rawEntropyBar').style.width = '0%'; meter.style.width = '0%';
      setText('charCount', '0 code points');
      roleMeter.setAttribute('aria-valuenow', '0');
      $('scoreOrbit').style.borderColor = 'rgba(var(--accent-rgb),.31)';
      $('emptyNote').hidden = false; $('recommendations').hidden = true;
      setText('analyzerStatus', 'Waiting for input');
      $('copyPassword').disabled = true;
      renderAnalysisSummary(null);
      renderComposition(null); renderScoreBreakdown(null); renderWeaknesses(null); renderAnalysisInsights(null, ''); updateScenarioTable();
      return;
    }
    var color = analysis.score >= 60 ? 'var(--accent)' : (analysis.score >= 40 ? 'var(--amber)' : 'var(--red)');
    setText('scoreValue', analysis.score); setText('orbitScore', analysis.score); setText('strengthLabel', analysis.label);
    setText('entropyValue', analysis.guessabilityBits.toFixed(1) + ' bits');
    setText('poolValue', formatNumber(analysis.pool)); setText('poolCaption', analysis.unicodeCount ? 'ASCII classes + observed Unicode; true choice pool unknown' : 'inferred ASCII class pool; not a true choice set');
    setText('uniqueValue', analysis.unique); setText('uniqueCaption', Math.round(analysis.uniqueRatio * 100) + '% of input');
    setText('flagValue', analysis.risks.length);
    setText('rawEntropyValue', analysis.rawEntropy.toFixed(1) + ' bits');
    setText('effectiveEntropySmall', analysis.guessabilityBits.toFixed(1) + ' bits');
    $('rawEntropyBar').style.width = clamp(analysis.rawEntropy / 160 * 100, 2, 100) + '%';
    meter.style.width = analysis.score + '%'; meter.style.background = color;
    roleMeter.setAttribute('aria-valuenow', String(analysis.score));
    $('scoreOrbit').style.borderColor = color;
    $('emptyNote').hidden = true;
    setText('analyzerStatus', (analysis.risks.length ? analysis.risks.length + ' pattern flag' + (analysis.risks.length === 1 ? '' : 's') + ' to review' : 'No dominant pattern found') + (analysis.modelPartial ? ' · modeled ' + analysis.modelCoverage + ' of ' + analysis.modelTotal + ' code points' : ''));
    $('copyPassword').disabled = false;
    setText('charCount', countLabel(analysis.length, 'code point') + ' · ' + countLabel(password.length, 'UTF-16 code unit'));
    renderComposition(analysis); renderScoreBreakdown(analysis); renderWeaknesses(analysis); renderAnalysisInsights(analysis, password); renderRecommendations(analysis); updateScenarioTable();
    renderAnalysisSummary(analysis);
  }

  function updateHistory(analysis) {
    if (!settings.historyEnabled || !analysis) return;
    historyItems.unshift({
      at: Date.now(), length: analysis.length, score: analysis.score, label: analysis.label,
      entropy: Number(analysis.guessabilityBits.toFixed(1)), flags: analysis.risks.length
    });
    historyItems = historyItems.slice(0, 8);
    renderHistory();
  }

  function scheduleHistory(analysis) {
    if (!settings.historyEnabled || !analysis) return;
    clearTimeout(historyTimer);
    historyTimer = setTimeout(function () { updateHistory(analysis); }, 650);
  }

  function renderHistory() {
    var list = $('historyList');
    if (!list) return;
    list.innerHTML = '';
    if (!settings.historyEnabled) {
      list.innerHTML = '<div class=\"empty-inline\">Enable recent history in Settings to see statistics here.</div>';
      return;
    }
    if (!historyItems.length) {
      list.innerHTML = '<div class=\"empty-inline\">No analyses yet. Only summary statistics will appear here.</div>';
      return;
    }
    historyItems.forEach(function (item) {
      var card = document.createElement('div'); card.className = 'history-item';
      var score = document.createElement('strong'); score.textContent = item.score + ' · ' + item.label;
      var details = document.createElement('small'); details.textContent = item.length + ' code points · ' + item.entropy + ' bits · ' + item.flags + ' flags · ' + new Date(item.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      card.appendChild(score); card.appendChild(details); list.appendChild(card);
    });
  }

  function showToast(message, isError) {
    var region = $('passwordSecurityToast');
    var toast = document.createElement('div'); toast.className = 'toast' + (isError ? ' error' : '');
    toast.textContent = message; region.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 2600);
  }

  async function copyText(value, successMessage) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        var helper = document.createElement('textarea');
        helper.value = value; helper.setAttribute('readonly', ''); helper.style.position = 'fixed'; helper.style.opacity = '0';
        document.body.appendChild(helper); helper.select();
        var ok = document.execCommand('copy'); helper.remove();
        if (!ok) throw new Error('Clipboard unavailable');
      }
      showToast(successMessage || 'Copied to clipboard');
      playSound();
      return true;
    } catch (_) {
      showToast('Copy is unavailable here. Select and copy the text manually.', true);
      return false;
    }
  }

  function playSound() {
    if (!settings.sound) return;
    try {
      var AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      var context = new AudioContextClass();
      var oscillator = context.createOscillator();
      var gain = context.createGain();
      oscillator.frequency.value = 620;
      gain.gain.value = 0.025;
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(); oscillator.stop(context.currentTime + 0.045);
      oscillator.onended = function () { context.close(); };
    } catch (_) { /* Audio is optional and may be blocked by browser policy. */ }
  }

  function downloadFile(filename, mime, content) {
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var anchor = document.createElement('a'); anchor.href = url; anchor.download = filename;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      showToast('Report exported without password text');
    } catch (_) { showToast('Could not create the report in this browser.', true); }
  }

  function reportObject() {
    var analysis = currentAnalysis;
    if (!analysis) return { product: 'Password Security Analyzer', generatedAt: new Date().toISOString(), note: 'No password was analyzed. Password text is never included in this report.' };
    return {
      product: 'Password Security Analyzer',
      generatedAt: new Date().toISOString(),
      privacy: 'Password text is deliberately excluded.',
      score: analysis.score,
      strength: analysis.label,
      characterStatistics: {
        codePoints: analysis.length,
        uniqueCharacters: analysis.unique,
        uniqueRatioPercent: Math.round(analysis.uniqueRatio * 100),
        characterPoolEstimate: analysis.pool,
        composition: analysis.counts
      },
      entropyEstimate: {
        characterSetCeilingBits: Number(analysis.rawEntropy.toFixed(2)),
        wordCombinationProxyBits: analysis.passphraseSearchBits ? Number(analysis.passphraseSearchBits.toFixed(2)) : null,
        modeledGuessabilityProxyBits: Number(analysis.guessabilityBits.toFixed(2)),
        explanation: 'Character-class ceiling plus a local pattern-sequence estimate. Manual password randomness, breach exposure, and actual guess rank cannot be determined from the string.'
      },
      patternModel: { version: analysis.patternModelVersion, guessabilitySource: analysis.modelVersion, matchedSegments: analysis.modelMatches.length, modeledCodePoints: analysis.modelCoverage, totalCodePoints: analysis.modelTotal, partial: analysis.modelPartial },
      confidence: { label: analysis.confidence, explanation: analysis.confidenceDetail },
      structure: analysis.structure,
      weaknesses: analysis.risks.map(function (item) { return { finding: item.title, severity: item.severity, explanation: item.detail, guessingImpact: item.guessingImpact, recommendation: item.recommendation }; }),
      strengths: analysis.weaknesses.filter(function (item) { return item.kind === 'good'; }).map(function (item) { return item.title; }),
      recommendations: recommendationsFor(analysis),
      guessingScenarios: scenarios().map(function (scenario) {
        var times = estimateTimes(analysis, scenario.rate);
        return { scenario: scenario.name, selected: scenario.selected, guessesPerSecond: scenario.rate, expectedTime: times ? times.expected : '—', worstCaseTime: times ? times.worst : '—', assumption: scenario.desc, methodContext: $('hashMethod').value };
      }),
      assumptions: 'Expected time uses an N/2 candidate-rank simplification and worst case uses N within the modeled rank. These estimates are illustrations, not predictions. Actual outcomes depend on hardware, storage and hashing, rate limits, attacker wordlists, reuse, and other controls.'
    };
  }

  function reportText() {
    var report = reportObject();
    if (!currentAnalysis) return 'NEXUS — PASSWORD SECURITY ANALYSIS REPORT\nGenerated: ' + report.generatedAt + '\n\nNo password was analyzed. Password text is never included in this report.';
    var analysis = currentAnalysis;
    var lines = [
      'NEXUS — PASSWORD SECURITY ANALYSIS REPORT',
      'Generated: ' + report.generatedAt,
      'Privacy: password text is deliberately excluded.',
      '',
      'SCORE',
      analysis.score + '/100 — ' + analysis.label,
      '',
      'CHARACTER STATISTICS',
      'Length: ' + analysis.length + ' Unicode code points',
      'Unique characters: ' + analysis.unique + ' (' + Math.round(analysis.uniqueRatio * 100) + '%)',
      'Character pool estimate: ' + analysis.pool,
      'Composition: lowercase ' + analysis.counts.lower + ', uppercase ' + analysis.counts.upper + ', numbers ' + analysis.counts.digits + ', symbols ' + analysis.counts.symbols + ', whitespace ' + analysis.counts.whitespace,
      'Encoding footprint: ' + analysis.graphemes + ' graphemes, ' + analysis.utf8Bytes + ' UTF-8 bytes, ' + analysis.unicodeCount + ' distinct non-ASCII code points, ' + analysis.emoji + ' emoji graphemes',
      'Structure classification: ' + analysis.structure,
      'Analysis confidence: ' + analysis.confidence + ' — ' + analysis.confidenceDetail,
      '',
      'ENTROPY ESTIMATES',
      'Character-set ceiling: ' + analysis.rawEntropy.toFixed(2) + ' bits',
      'Guessability estimate: ' + analysis.guessabilityBits.toFixed(2) + ' bits (' + analysis.modelVersion + '; ' + analysis.modelCoverage + '/' + analysis.modelTotal + ' code points covered)',
      'These are illustrative estimates, not guarantees.'
    ];
    lines.push('', 'FINDINGS');
    if (!analysis.risks.length) lines.push('No obvious patterns were returned by the local sequence model.');
    analysis.risks.forEach(function (item) { lines.push('- ' + item.title + ' [' + item.severity + ']: ' + item.detail + ' Guessability effect: ' + item.guessingImpact + ' Improve: ' + item.recommendation); });
    lines.push('', 'RECOMMENDATIONS');
    recommendationsFor(analysis).forEach(function (item) { lines.push('- ' + item); });
    lines.push('', 'ESTIMATED GUESSING TIMES');
    scenarios().forEach(function (item) { var times = estimateTimes(analysis, item.rate); lines.push('- ' + item.name + (item.selected ? ' [selected]' : ' [not selected]') + ' — ' + formatRate(item.rate) + ' guesses/sec — expected ' + (times ? times.expected : '—') + ', worst case ' + (times ? times.worst : '—') + '. ' + item.desc); });
    lines.push('', 'ASSUMPTIONS & LIMITATIONS', 'The expected-time estimate uses an N/2 candidate-rank simplification and the worst-case estimate uses N within the modeled rank. These are illustrations, not predictions. Actual results depend on hardware, password storage and hashing, rate limits, attacker wordlists, password reuse, and other controls. No cracking is performed.');
    return lines.join('\n');
  }

  function renderGlossary(query) {
    var root = $('glossaryList');
    root.innerHTML = '';
    var normalized = (query || '').trim().toLowerCase();
    var matches = glossary.filter(function (item) { return (item[0] + ' ' + item[1] + ' ' + item[2]).toLowerCase().indexOf(normalized) >= 0; });
    matches.forEach(function (item) {
      var details = document.createElement('details'); details.className = 'glossary-item';
      var summary = document.createElement('summary');
      var term = document.createElement('strong'); term.textContent = item[0];
      var tag = document.createElement('span'); tag.className = 'glossary-category'; tag.textContent = item[2];
      var chevron = document.createElement('span'); chevron.className = 'glossary-chevron'; chevron.appendChild(createIcon('chevron-down'));
      summary.appendChild(term); summary.appendChild(tag); summary.appendChild(chevron);
      var description = document.createElement('p'); description.textContent = item[1];
      details.appendChild(summary); details.appendChild(description); root.appendChild(details);
    });
    $('glossaryEmpty').hidden = matches.length > 0;
  }

  function clearRevealTimer(input) {
    if (revealTimers[input.id]) {
      clearTimeout(revealTimers[input.id]);
      delete revealTimers[input.id];
    }
  }

  function armRevealTimer(input, button, showLabel, hideLabel) {
    clearRevealTimer(input);
    if (!settings.autoHideReveal || input.type !== 'text') return;
    revealTimers[input.id] = window.setTimeout(function () {
      input.type = 'password';
      syncRevealButton(button, false, showLabel, hideLabel);
      delete revealTimers[input.id];
    }, 30000);
  }

  function syncRevealButton(button, visible, showLabel, hideLabel) {
    var label = visible ? hideLabel : showLabel;
    button.setAttribute('aria-label', label);
    button.title = label;
    var icon = button.querySelector('use');
    if (icon) icon.setAttribute('href', visible ? '#icon-eye-off' : '#icon-eye');
  }

  function setFieldVisibility(input, button, showLabel, hideLabel) {
    var show = input.type === 'password';
    clearRevealTimer(input);
    input.type = show ? 'text' : 'password';
    syncRevealButton(button, show, showLabel, hideLabel);
    if (show) armRevealTimer(input, button, showLabel, hideLabel);
  }

  function hideAllRevealedFields() {
    if (!settings.autoHideReveal) return;
    var analyzer = $('passwordInput');
    if (analyzer.type === 'text') setFieldVisibility(analyzer, $('togglePassword'), 'Show password', 'Hide password');
    all('.compare-reveal').forEach(function (button) {
      var input = $(button.getAttribute('data-target'));
      if (input.type === 'text') {
        var candidate = input.id === 'compareA' ? 'A' : 'B';
        setFieldVisibility(input, button, 'Show candidate ' + candidate, 'Hide candidate ' + candidate);
      }
    });
  }

  function clearAnalyzer() {
    clearTimeout(historyTimer);
    clearRevealTimer($('passwordInput'));
    $('passwordInput').value = '';
    $('passwordInput').type = 'password';
    syncRevealButton($('togglePassword'), false, 'Show password', 'Hide password');
    renderAnalysis('');
  }

  function clearComparison() {
    ['compareA', 'compareB'].forEach(function (id) { clearRevealTimer($(id)); });
    $('compareA').value = '';
    $('compareB').value = '';
    $('compareA').type = 'password';
    $('compareB').type = 'password';
    all('.compare-reveal').forEach(function (button) {
      var candidate = button.getAttribute('data-target') === 'compareA' ? 'A' : 'B';
      syncRevealButton(button, false, 'Show candidate ' + candidate, 'Hide candidate ' + candidate);
    });
    $('compareResults').hidden = true;
    $('emptyCompare').hidden = false;
  }

  function clearGeneratorResults() {
    lastGenerated = [];
    lastPhrases = [];
    $('generatedPasswords').innerHTML = '<div class="empty-generated">' + iconMarkup('key-round') + '<strong>Your results will appear here</strong><small>Choose options, then generate.</small></div>';
    $('phraseResults').innerHTML = '<div class="empty-phrase">Your passphrases will appear here.</div>';
  }

  function navigate(page, options) {
    options = options || {};
    var target = $('page-' + page);
    if (!target || page === currentPage) return;
    if (currentPage === 'dashboard') { clearAnalyzer(); clearPersonalTerms(); }
    if (currentPage === 'compare') clearComparison();
    if (currentPage === 'studio' && !options.preserveStudio) clearGeneratorResults();
    if (currentPage === 'simulator' && simState === 'running') pauseSimulation(true);
    all('.security-tool-pages .page').forEach(function (item) { item.classList.toggle('active', item === target); });
    all('.security-tool-tabs [data-page]').forEach(function (item) {
      var selected = item.getAttribute('data-page') === page;
      item.classList.toggle('active', selected);
      item.setAttribute('aria-selected', String(selected));
    });
    currentPage = page;
    window.scrollTo(0, 0);
    if (page === 'learn') renderGlossary($('glossarySearch').value);
    if (page === 'simulator') updateSimulatorButtons();
  }

  function randomInt(max) {
    if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') throw new Error('Secure random generation is not available in this browser.');
    if (!Number.isInteger(max) || max < 1 || max > 0x100000000) throw new Error('Invalid random selection range.');
    var range = 0x100000000;
    var limit = Math.floor(range / max) * max;
    var value = new Uint32Array(1);
    do { window.crypto.getRandomValues(value); } while (value[0] >= limit);
    return value[0] % max;
  }

  function secureShuffle(items) {
    for (var index = items.length - 1; index > 0; index--) {
      var swap = randomInt(index + 1);
      var temp = items[index]; items[index] = items[swap]; items[swap] = temp;
    }
    return items;
  }

  function uniqueChars(value) {
    return Array.from(new Set(safeCodePoints(value))).join('');
  }

  function generatorConfiguration() {
    var excludeAmbiguous = $('excludeAmbiguous').checked;
    var forbidden = excludeAmbiguous ? 'O0oIl1|' : '';
    var stripForbidden = function (value) { return Array.from(value).filter(function (char) { return forbidden.indexOf(char) < 0; }).join(''); };
    var groups = [];
    if ($('includeUpper').checked) groups.push(stripForbidden('ABCDEFGHIJKLMNOPQRSTUVWXYZ'));
    if ($('includeLower').checked) groups.push(stripForbidden('abcdefghijklmnopqrstuvwxyz'));
    if ($('includeNumbers').checked) groups.push(stripForbidden('0123456789'));
    if ($('includeSymbols').checked) groups.push(stripForbidden('!@#$%^&*()-_=+[]{}:;,.?/\\~'));
    var custom = stripForbidden(uniqueChars($('customChars').value));
    var poolChars = Array.from(uniqueChars(groups.join('') + custom));
    if (!groups.length && !custom) throw new Error('Choose at least one character type or add custom characters.');
    if (groups.some(function (group) { return !group; })) throw new Error('A selected character type has no available characters.');
    return { groups: groups, custom: custom, poolChars: poolChars };
  }

  function verificationLimitReason() {
    if (!$('includeUpper').checked || !$('includeLower').checked || !$('includeNumbers').checked || !$('includeSymbols').checked) {
      return 'A 100/100 score requires all four character categories in this scoring model. Enable uppercase, lowercase, numbers, and symbols.';
    }
    var length = Number($('passwordLength').value);
    if (length < 20) return 'The selected length cannot reach the model’s full length contribution. Use at least 20 characters for 100/100 mode.';
    var config;
    try { config = generatorConfiguration(); } catch (error) { return error.message; }
    if (length > config.poolChars.length) return 'A 100/100 score needs distinct characters for this model. This pool has ' + config.poolChars.length + ' unique characters; reduce length or add more custom characters.';
    return '';
  }

  function updateGeneratorSummary() {
    var summary = $('generatorPoolSummary');
    var text = $('generatorPoolText');
    if (!summary || !text) return;
    try {
      var config = generatorConfiguration();
      var length = Number($('passwordLength').value);
      var poolSize = config.poolChars.length;
      var ceiling = poolSize > 1 ? length * Math.log2(poolSize) : 0;
      summary.classList.remove('pool-summary-error');
      text.textContent = poolSize + ' unique ' + (poolSize === 1 ? 'character' : 'characters') + ' · ' + ceiling.toFixed(1) + ' bits theoretical ceiling at ' + length + ' characters. Assumes uniform random choices; not a security verdict.';
    } catch (error) {
      summary.classList.add('pool-summary-error');
      text.textContent = error.message;
    }
  }

  function updateVerificationUI() {
    updateGeneratorSummary();
    var enabled = $('verify100').checked;
    $('verificationStatus').hidden = !enabled;
    if (!enabled) {
      $('generatePasswords').disabled = false;
      setIconButtonLabel($('generatePasswords'), 'key-round', 'Generate secure passwords');
      $('generatorMessage').classList.remove('error-hint');
      return;
    }
    setIconButtonLabel($('generatePasswords'), 'badge-check', 'Generate analyzer-verified passwords');
    var reason = verificationLimitReason();
    $('generatePasswords').disabled = Boolean(reason);
    if (reason) {
      setText('generatorMessage', reason);
      $('generatorMessage').classList.add('error-hint');
    } else {
      setText('generatorMessage', 'Eligible settings. Each candidate will be checked by the shared analyzer; the attempt limit is 1,500 per result.');
      $('generatorMessage').classList.remove('error-hint');
    }
  }

  function applyPasswordPreset(value) {
    if (value === 'custom') return;
    var presets = {
      balanced: { length: 20, upper: true, lower: true, numbers: true, symbols: true, ambiguous: true },
      maximum: { length: 28, upper: true, lower: true, numbers: true, symbols: true, ambiguous: true },
      'easy-type': { length: 22, upper: true, lower: true, numbers: true, symbols: false, ambiguous: true }
    };
    var preset = presets[value];
    if (!preset) return;
    $('passwordLength').value = String(preset.length);
    setText('passwordLengthValue', String(preset.length));
    $('includeUpper').checked = preset.upper;
    $('includeLower').checked = preset.lower;
    $('includeNumbers').checked = preset.numbers;
    $('includeSymbols').checked = preset.symbols;
    $('excludeAmbiguous').checked = preset.ambiguous;
    updateVerificationUI();
  }

  function markPasswordSettingsCustom() {
    $('passwordPreset').value = 'custom';
    updateVerificationUI();
  }

  function buildPassword(length, uniqueMode) {
    var config = generatorConfiguration();
    if (length < config.groups.length + (config.custom ? 1 : 0)) throw new Error('The selected groups need more characters than this password length.');
    var result = [];
    if (uniqueMode) {
      if (length > config.poolChars.length) throw new Error('The selected character pool is smaller than this length. Reduce the length or add more custom characters.');
      var used = new Set();
      config.groups.forEach(function (group) {
        var choices = Array.from(group).filter(function (char) { return !used.has(char); });
        if (!choices.length) throw new Error('The selected character groups cannot all be represented uniquely. Adjust the custom set.');
        var chosen = choices[randomInt(choices.length)];
        used.add(chosen); result.push(chosen);
      });
      if (config.custom && !result.some(function (char) { return config.custom.indexOf(char) >= 0; })) {
        var customChoices = Array.from(config.custom).filter(function (char) { return !used.has(char); });
        if (customChoices.length) {
          var customChoice = customChoices[randomInt(customChoices.length)];
          used.add(customChoice); result.push(customChoice);
        } else {
          throw new Error('The custom character set could not be included uniquely. Adjust the custom set.');
        }
      }
      var remaining = config.poolChars.filter(function (char) { return !used.has(char); });
      secureShuffle(remaining);
      while (result.length < length && remaining.length) result.push(remaining.pop());
      if (result.length < length) throw new Error('Not enough distinct characters are available for this length.');
    } else {
      var groups = config.groups.slice();
      if (config.custom) groups.push(config.custom);
      groups.forEach(function (group) {
        var chars = Array.from(group);
        result.push(chars[randomInt(chars.length)]);
      });
      while (result.length < length) result.push(config.poolChars[randomInt(config.poolChars.length)]);
    }
    return secureShuffle(result).join('');
  }

  function renderGenerated(values) {
    var root = $('generatedPasswords');
    root.innerHTML = '';
    values.forEach(function (record, index) {
      var card = document.createElement('div'); card.className = 'generated-item';
      var main = document.createElement('div'); main.className = 'generated-item-main';
      var code = document.createElement('code'); code.className = 'generated-password'; code.textContent = record.password; main.appendChild(code);
      var head = document.createElement('div'); head.className = 'generated-item-head';
      var score = document.createElement('span'); score.className = 'generated-score-pill'; score.textContent = record.analysis.score + '/100';
      var strength = document.createElement('span'); strength.className = 'generated-strength'; strength.textContent = record.analysis.label;
      head.appendChild(score); head.appendChild(strength); main.appendChild(head);
      var stats = document.createElement('div'); stats.className = 'generated-stats';
      [['Length', record.analysis.length + ' code points'], ['Guessability proxy', record.analysis.guessabilityBits.toFixed(1) + ' modeled bits'], ['Character counts', record.analysis.counts.lower + ' lower · ' + record.analysis.counts.upper + ' upper · ' + record.analysis.counts.digits + ' digits · ' + record.analysis.counts.symbols + ' symbols']].forEach(function (item) {
        var chip = document.createElement('div'); chip.className = 'generated-stat';
        var label = document.createElement('span'); label.textContent = item[0];
        var value = document.createElement('strong'); value.textContent = item[1];
        chip.appendChild(label); chip.appendChild(value); stats.appendChild(chip);
      });
      main.appendChild(stats);
      var composition = document.createElement('div'); composition.className = 'generated-composition';
      var compositionTitle = document.createElement('span'); compositionTitle.className = 'generated-composition-title'; compositionTitle.textContent = 'Character mix';
      var compositionBar = document.createElement('div'); compositionBar.className = 'generated-composition-bar'; compositionBar.setAttribute('role', 'img');
      var compositionLegend = document.createElement('div'); compositionLegend.className = 'generated-composition-legend';
      var compositionLabels = [];
      categories.forEach(function (category, categoryIndex) {
        var count = record.analysis.counts[category.key];
        if (!count) return;
        compositionLabels.push(category.label + ': ' + count);
        var segment = document.createElement('i'); segment.style.width = (count / record.analysis.length * 100) + '%'; segment.style.background = palette[categoryIndex]; compositionBar.appendChild(segment);
        var legendItem = document.createElement('span');
        var swatch = document.createElement('i'); swatch.style.background = palette[categoryIndex];
        var legendLabel = document.createElement('span'); legendLabel.textContent = category.label;
        legendItem.appendChild(swatch); legendItem.appendChild(legendLabel); compositionLegend.appendChild(legendItem);
      });
      compositionBar.setAttribute('aria-label', 'Character mix: ' + compositionLabels.join(', '));
      composition.appendChild(compositionTitle); composition.appendChild(compositionBar); composition.appendChild(compositionLegend);
      main.appendChild(composition);
      var actions = document.createElement('div'); actions.className = 'generated-actions';
      [['Copy', 'data-copy-index', 'Copy generated password ', 'copy'], ['Analyze', 'data-analyze-index', 'Analyze generated password ', 'scan-search'], ['Regenerate', 'data-regenerate-index', 'Regenerate password ', 'rotate-cw']].forEach(function (action) {
        var button = document.createElement('button'); button.className = 'mini-action'; button.type = 'button';
        appendIconLabel(button, action[3], action[0]); button.setAttribute(action[1], String(index)); button.setAttribute('aria-label', action[2] + (index + 1)); actions.appendChild(button);
      });
      card.appendChild(main); card.appendChild(actions); root.appendChild(card);
    });
    var note = document.createElement('p'); note.className = 'generator-score-note';
    note.textContent = $('verify100').checked ? 'Each result below was accepted only after the shared analyzer returned exactly 100/100.' : 'The shared analyzer uses the configured pool for its theoretical estimate; the score still describes only Password Security Analyzer’s model.';
    root.appendChild(note);
    if (values.length > 1) {
      var copyAll = document.createElement('button');
      copyAll.type = 'button'; copyAll.className = 'button button-outline batch-copy'; appendIconLabel(copyAll, 'copy', 'Copy all ' + values.length);
      copyAll.id = 'copyAllGenerated'; root.appendChild(copyAll);
    }
  }

  function createGeneratedRecord(length, verified) {
    var attemptsPerPassword = 1500;
    if (verified) {
      var blockedReason = verificationLimitReason();
      if (blockedReason) throw new Error(blockedReason);
    }
    for (var attempt = 0; attempt < (verified ? attemptsPerPassword : 1); attempt++) {
      var candidate = buildPassword(length, verified);
      var config = generatorConfiguration();
      var analysis = analyzePassword(candidate, { origin: 'generated', poolSize: config.poolChars.length });
      if (!verified || analysis.score === 100) return { password: candidate, analysis: analysis };
    }
    throw new Error('No qualifying password was found within ' + attemptsPerPassword + ' attempts. Try a shorter length or review the selected character settings.');
  }

  function generatePasswords() {
    try {
      var length = Number($('passwordLength').value);
      var batch = Number($('passwordBatch').value);
      var values = [];
      var verified = $('verify100').checked;
      if (verified && verificationLimitReason()) throw new Error(verificationLimitReason());
      for (var i = 0; i < batch; i++) {
        values.push(createGeneratedRecord(length, verified));
      }
      lastGenerated = values;
      renderGenerated(values);
      setText('generatorMessage', verified ? 'All ' + values.length + ' accepted result' + (values.length === 1 ? '' : 's') + ' were scored 100/100 by the shared analyzer. Securely generated in this tab only.' : 'Generated locally with crypto.getRandomValues(). Values are held only in this tab.');
      $('generatorMessage').classList.remove('error-hint');
      showToast(verified ? countLabel(values.length, '100/100 password') + ' generated and analyzer-verified' : countLabel(values.length, 'password') + ' generated with secure randomness');
      playSound();
    } catch (error) {
      setText('generatorMessage', error && error.message ? error.message : 'Password generation could not complete.');
      $('generatorMessage').classList.add('error-hint');
      showToast(error && error.message ? error.message : 'Password generation failed.', true);
    }
  }

  function regenerateGenerated(index) {
    if (!lastGenerated[index]) return;
    try {
      var record = createGeneratedRecord(Number($('passwordLength').value), $('verify100').checked);
      lastGenerated[index] = record;
      renderGenerated(lastGenerated);
      $('generatorMessage').classList.remove('error-hint');
      showToast('Result regenerated and rescored');
    } catch (error) {
      setText('generatorMessage', error && error.message ? error.message : 'Could not regenerate this password.');
      $('generatorMessage').classList.add('error-hint');
      showToast(error && error.message ? error.message : 'Could not regenerate this password.', true);
    }
  }

  function renderPhrases(records) {
    var root = $('phraseResults');
    root.innerHTML = '';
    records.forEach(function (record, index) {
      var card = document.createElement('div'); card.className = 'phrase-result-card';
      var value = document.createElement('div'); value.className = 'phrase-result-value'; value.textContent = record.phrase;
      var meta = document.createElement('div'); meta.className = 'phrase-result-meta';
      var entropy = document.createElement('span'); entropy.textContent = 'Word-list estimate: ' + record.entropy.toFixed(1) + ' bits';
      var score = document.createElement('span'); score.textContent = 'Analyzer: ' + record.analysis.score + '/100 · ' + record.analysis.label;
      meta.appendChild(entropy); meta.appendChild(score);
      var actions = document.createElement('div'); actions.className = 'phrase-result-actions';
      [['Copy', 'data-phrase-copy', 'Copy passphrase ', 'copy'], ['Analyze', 'data-phrase-analyze', 'Analyze passphrase ', 'scan-search']].forEach(function (entry) {
        var button = document.createElement('button'); button.type = 'button'; button.className = 'mini-action';
        appendIconLabel(button, entry[3], entry[0]); button.setAttribute(entry[1], String(index)); button.setAttribute('aria-label', entry[2] + (index + 1)); actions.appendChild(button);
      });
      card.appendChild(value); card.appendChild(meta); card.appendChild(actions); root.appendChild(card);
    });
    if (records.length > 1) {
      var copyAll = document.createElement('button'); copyAll.type = 'button'; copyAll.className = 'button button-outline batch-copy';
      copyAll.id = 'copyAllPhrases'; appendIconLabel(copyAll, 'copy', 'Copy all ' + records.length); root.appendChild(copyAll);
    }
  }

  function generatePassphrase() {
    try {
      var wordCount = Number($('wordCount').value);
      var separatorChoice = $('phraseSeparator').value;
      var separator = separatorChoice === 'custom' ? $('customSeparator').value : separatorChoice;
      if (separatorChoice === 'custom' && !separator) separator = '+';
      var batch = Number($('phraseBatch').value);
      var records = [];
      for (var itemIndex = 0; itemIndex < batch; itemIndex++) {
        var words = [];
        for (var i = 0; i < wordCount; i++) {
          var word = WORDLIST[randomInt(WORDLIST.length)];
          if ($('phraseCaps').checked) word = word.charAt(0).toUpperCase() + word.slice(1);
          words.push(word);
        }
        var phrase = words.join(separator);
        var extraBits = 0;
        if ($('phraseNumbers').checked) {
          phrase += separator + String(randomInt(100)).padStart(2, '0');
          extraBits = Math.log2(100);
        }
        records.push({ phrase: phrase, entropy: wordCount * Math.log2(WORDLIST.length) + extraBits, analysis: analyzePassword(phrase) });
      }
      lastPhrases = records;
      renderPhrases(records);
      showToast(countLabel(records.length, 'passphrase') + ' generated with secure randomness');
      playSound();
    } catch (error) {
      showToast(error && error.message ? error.message : 'Passphrase generation failed.', true);
    }
  }

  function analyzeCandidate(password) {
    navigate('dashboard', { preserveStudio: true });
    clearGeneratorResults();
    $('passwordInput').value = password;
    $('passwordInput').type = 'password';
    renderAnalysis(password);
    $('passwordInput').focus();
  }

  function makeCompareCard(label, analysis, rate) {
    var card = document.createElement('article'); card.className = 'panel compare-card';
    var heading = document.createElement('h2');
    var title = document.createElement('span'); title.textContent = label;
    var score = document.createElement('strong'); score.className = 'compare-score'; score.textContent = analysis.score + '/100';
    heading.appendChild(title); heading.appendChild(score); card.appendChild(heading);
    var strength = document.createElement('div'); strength.className = 'compare-strength'; strength.textContent = analysis.label; card.appendChild(strength);
    var stats = document.createElement('div'); stats.className = 'compare-stats';
    [
      ['Length', analysis.length + ' code points'],
      ['Guessability proxy', analysis.guessabilityBits.toFixed(1) + ' modeled bits'],
      ['Same pace', timeForRate(analysis, rate)]
    ].forEach(function (item) {
      var stat = document.createElement('div'); stat.className = 'compare-stat';
      var small = document.createElement('small'); small.textContent = item[0];
      var strong = document.createElement('strong'); strong.textContent = item[1];
      stat.appendChild(small); stat.appendChild(strong); stats.appendChild(stat);
    });
    card.appendChild(stats);
    var comp = document.createElement('p'); comp.className = 'form-hint';
    comp.textContent = 'Composition: ' + analysis.counts.lower + ' lower · ' + analysis.counts.upper + ' upper · ' + analysis.counts.digits + ' numbers · ' + analysis.counts.symbols + ' symbols/other';
    card.appendChild(comp);
    var title2 = document.createElement('strong'); title2.textContent = 'Findings'; card.appendChild(title2);
    var list = document.createElement('ul');
    if (!analysis.risks.length) {
      var none = document.createElement('li'); none.textContent = 'No dominant pattern was found by the local sequence model.'; list.appendChild(none);
    } else {
      analysis.risks.slice(0, 5).forEach(function (item) { var li = document.createElement('li'); li.textContent = item.title; list.appendChild(li); });
    }
    card.appendChild(list);
    return card;
  }

  function comparePasswords() {
    var valueA = $('compareA').value, valueB = $('compareB').value;
    if (!valueA || !valueB) {
      showToast('Enter both candidates to compare them.', true);
      return;
    }
    var analysisA = analyzePassword(valueA), analysisB = analyzePassword(valueB);
    var rate = selectedCustomRate();
    var root = $('compareResults');
    var cardA = makeCompareCard('Candidate A', analysisA, rate);
    var cardB = makeCompareCard('Candidate B', analysisB, rate);
    cardA.id = 'compareCardA'; cardB.id = 'compareCardB';
    $('compareCardA').replaceWith(cardA);
    $('compareCardB').replaceWith(cardB);
    var higher = analysisA.score === analysisB.score ? 'Both candidates received the same score.' : (analysisA.score > analysisB.score ? 'Candidate A scored higher in this local model comparison.' : 'Candidate B scored higher in this local model comparison.');
    var gap = Math.abs(analysisA.score - analysisB.score);
    $('comparisonTakeaway').innerHTML = '<strong>' + escapeHtml(higher) + '</strong><p>Score difference: ' + gap + ' points. A relative score is not a security verdict. Both estimates use the same selected pace of ' + escapeHtml(formatRate(rate)) + ' guesses per second and remain illustrative.</p>';
    root.hidden = false; $('emptyCompare').hidden = true;
  }

  function getSimulationRate() {
    return [1000, 100000, 10000000, 1000000000][Number($('simSpeed').value) - 1] || 100000;
  }
  function updateSimulationRateNote() {
    setText('simRateNote', 'A fictional visual rate of ' + formatRate(getSimulationRate()) + ' guesses per simulated second.');
  }
  function formatCount(value) {
    if (value < 1000000) return formatNumber(value);
    if (value < 1e9) return (value / 1e6).toFixed(value < 1e7 ? 1 : 0) + 'M';
    if (value < 1e12) return (value / 1e9).toFixed(value < 1e10 ? 1 : 0) + 'B';
    return '10^' + log10(value).toFixed(2);
  }
  function formatElapsed(seconds) {
    var whole = Math.floor(seconds);
    var hours = Math.floor(whole / 3600);
    var minutes = Math.floor((whole % 3600) / 60);
    var secs = whole % 60;
    var pad = function (num) { return String(num).padStart(2, '0'); };
    return hours ? pad(hours) + ':' + pad(minutes) + ':' + pad(secs) : pad(minutes) + ':' + pad(secs);
  }
  function writeTerminalLine(text, className) {
    var root = $('terminalBody');
    var line = document.createElement('div'); line.className = 'terminal-line' + (className ? ' ' + className : '');
    line.textContent = text; root.appendChild(line);
    while (root.children.length > 42) root.removeChild(root.firstChild);
    root.scrollTop = root.scrollHeight;
  }
  function updateSimulatorUI() {
    setText('simCount', formatCount(simCount));
    setText('simElapsed', formatElapsed(simElapsed));
    var progress = (simCount % 1000000) / 1000000 * 100;
    $('simProgress').style.width = progress.toFixed(2) + '%';
    setText('simProgressLabel', Math.floor(progress) + '%');
    setText('simState', simState.toUpperCase());
    $('simState').classList.toggle('running', simState === 'running');
    updateSimulatorButtons();
  }
  function updateSimulatorButtons() {
    $('simStart').disabled = simState === 'running' || simState === 'paused';
    $('simPause').disabled = simState !== 'running';
    $('simResume').disabled = simState !== 'paused';
    $('simStop').disabled = simState !== 'running' && simState !== 'paused';
  }
  function stopSimTimer() {
    if (simTimer) clearInterval(simTimer);
    simTimer = null;
  }
  function startSimulation(fresh) {
    if (fresh) {
      stopSimTimer();
      simCount = 0; simElapsed = 0; simTicks = 0; fakeCursor = 0;
      $('terminalBody').innerHTML = '';
      writeTerminalLine('> Password Security Analyzer educational simulation ready', 'system-line');
      writeTerminalLine('> Fictional strings only; no password is read or tested.', 'system-line');
    }
    simState = 'running';
    writeTerminalLine('> Simulation running at ' + formatRate(getSimulationRate()) + ' fictional guesses/sec', 'system-line');
    simTimer = setInterval(function () {
      simTicks++;
      simCount += getSimulationRate() / 4;
      simElapsed += 0.25;
      if (simTicks % 2 === 0) {
        var sample = fakeGuesses[fakeCursor % fakeGuesses.length];
        fakeCursor++;
        writeTerminalLine('[' + formatCount(simCount) + '] ' + sample, 'guess-line');
      }
      updateSimulatorUI();
    }, 250);
    updateSimulatorUI();
  }
  function pauseSimulation(leavingPage) {
    if (simState !== 'running') return;
    stopSimTimer(); simState = 'paused';
    writeTerminalLine(leavingPage ? '> Paused while you viewed another section.' : '> Paused by user.', 'system-line');
    updateSimulatorUI();
  }
  function resumeSimulation() {
    if (simState !== 'paused') return;
    simState = 'running';
    writeTerminalLine('> Resumed visual demonstration.', 'system-line');
    simTimer = setInterval(function () {
      simTicks++;
      simCount += getSimulationRate() / 4;
      simElapsed += 0.25;
      if (simTicks % 2 === 0) {
        var sample = fakeGuesses[fakeCursor % fakeGuesses.length];
        fakeCursor++;
        writeTerminalLine('[' + formatCount(simCount) + '] ' + sample, 'guess-line');
      }
      updateSimulatorUI();
    }, 250);
    updateSimulatorUI();
  }
  function stopSimulation() {
    stopSimTimer(); simState = 'stopped';
    writeTerminalLine('> Stopped. Restart resets this visual counter.', 'system-line');
    updateSimulatorUI();
  }

  function updateChecklist() {
    var boxes = all('#securityChecklist input[type=\"checkbox\"]');
    var checked = boxes.filter(function (box) { return box.checked; }).length;
    $('checklistMeter').style.width = (checked / boxes.length * 100) + '%';
    setText('checklistProgress', checked + ' of ' + boxes.length + ' complete');
  }

  function labMixedSample(length, mix, variant) {
    var fixtures = {
      lower: ['qmvkzbtfphwdnrxjgasuyeloc', 'tzfjqmpwckxvnsyrbhalugdeo'],
      'lower-digits': ['q7m4v2k9z5b8t3f6p1h0wxdjgcyaes', 't4z9f2j7q5m8v1p6w0c3kxdnbyrghae'],
      all: ['q7!Mv4#Z2@k9$W5%t8^R3&x6*P1?', 'v3$Q8@r2!N7#k5^B9%t4&X1*']
    };
    if (variant === 'repeated') return 'ab'.repeat(Math.ceil(length / 2)).slice(0, length);
    if (variant === 'sequence') return 'qwerty123456'.repeat(Math.ceil(length / 12)).slice(0, length);
    if (variant === 'dictionary') return 'Garden2026!'.repeat(Math.ceil(length / 11)).slice(0, length);
    var source = (fixtures[mix] || fixtures.all)[variant === 'alternate' ? 1 : 0];
    return source.repeat(Math.ceil(length / source.length)).slice(0, length);
  }

  function createLabCard(title, note, sample, analysis, rate) {
    var card = document.createElement('article'); card.className = 'lab-result-card';
    var head = document.createElement('div'); head.className = 'lab-result-head';
    var name = document.createElement('strong'); name.textContent = title;
    var tag = document.createElement('span'); tag.textContent = note;
    head.appendChild(name); head.appendChild(tag); card.appendChild(head);
    var fixture = document.createElement('code'); fixture.className = 'lab-fake-sample'; fixture.textContent = sample; fixture.setAttribute('aria-label', 'Fictional sample string');
    card.appendChild(fixture);
    var scoreRow = document.createElement('div'); scoreRow.className = 'lab-score-row';
    var score = document.createElement('strong'); score.textContent = analysis.score + '/100';
    var strength = document.createElement('span'); strength.textContent = analysis.label;
    scoreRow.appendChild(score); scoreRow.appendChild(strength); card.appendChild(scoreRow);
    var track = document.createElement('div'); track.className = 'lab-bar-track';
    var fill = document.createElement('i'); fill.style.width = analysis.score + '%'; track.appendChild(fill); card.appendChild(track);
    var stats = document.createElement('div'); stats.className = 'lab-stat-row';
    [['Length', analysis.length + ' code points'], ['Guessability proxy', analysis.guessabilityBits.toFixed(1) + ' modeled bits'], ['Expected at this pace', timeForRate(analysis, rate)], ['Pattern flags', String(analysis.risks.length)]].forEach(function (item) {
      var stat = document.createElement('div'); stat.className = 'lab-stat';
      var small = document.createElement('small'); small.textContent = item[0];
      var strong = document.createElement('strong'); strong.textContent = item[1];
      stat.appendChild(small); stat.appendChild(strong); stats.appendChild(stat);
    });
    card.appendChild(stats);
    var flags = document.createElement('p'); flags.className = 'form-hint';
    flags.textContent = analysis.risks.length ? analysis.risks.slice(0, 2).map(function (item) { return item.title; }).join(' · ') : 'No obvious pattern flags in this example.';
    card.appendChild(flags);
    return card;
  }

  function updateLab() {
    if (!$('labCards')) return;
    var length = Number($('labLength').value);
    var mix = $('labMix').value;
    var selectedPattern = $('labPattern').value;
    var rate = Number($('labRate').value) || 10000;
    setText('labLengthValue', length + ' code points');
    var mixed = labMixedSample(length, mix, 'mixed');
    var patterned = labMixedSample(length, mix, selectedPattern === 'mixed' ? 'alternate' : selectedPattern);
    var labOrigin = $('labOrigin').value === 'generated' ? { origin: 'assumed-generated', poolSize: mix === 'all' ? 94 : (mix === 'lower-digits' ? 36 : 26) } : {};
    var mixedAnalysis = analyzePassword(mixed, labOrigin);
    var patternedAnalysis = analyzePassword(patterned, labOrigin);
    var cards = $('labCards'); cards.innerHTML = '';
    cards.appendChild(createLabCard('Random-looking fixture', mix === 'all' ? 'POOL ≈ 94' : (mix === 'lower' ? 'POOL = 26' : 'POOL = 36'), mixed, mixedAnalysis, rate));
    cards.appendChild(createLabCard(selectedPattern === 'mixed' ? 'Alternate fixture' : 'Pattern fixture', selectedPattern === 'mixed' ? 'FIXED SAMPLE' : selectedPattern.toUpperCase(), patterned, patternedAnalysis, rate));
    var insight = $('labInsight');
    if (selectedPattern === 'mixed') {
      insight.innerHTML = '<strong>Compare the fixture scores.</strong> Both samples are fixed teaching examples. The selected origin control changes the model assumption only; it cannot turn a fixed sample into an actual random value.';
    } else {
      var delta = mixedAnalysis.score - patternedAnalysis.score;
      insight.innerHTML = '<strong>' + (delta > 0 ? 'The random-like fixture scored ' + delta + ' points higher.' : 'The scores are close in this run.') + '</strong> ' + escapeHtml(patternedAnalysis.risks.length ? patternedAnalysis.risks[0].detail : 'This pattern did not trigger a high-priority warning in the local checks.') + ' A longer predictable string can still be easier to guess.';
    }
    var ramp = $('lengthRamp'); ramp.innerHTML = '';
    [6, 10, 14, 20, 28].forEach(function (rampLength) {
      var sample = labMixedSample(rampLength, mix, 'mixed');
      var result = analyzePassword(sample, labOrigin);
      var step = document.createElement('div'); step.className = 'ramp-step';
      var value = document.createElement('strong'); value.textContent = result.score + '/100';
      var bar = document.createElement('i'); bar.className = 'ramp-bar'; bar.style.height = Math.max(4, result.score * 0.72) + 'px'; bar.setAttribute('aria-label', 'Fictional length ' + rampLength + ': score ' + result.score);
      var label = document.createElement('small'); label.textContent = rampLength + ' chars';
      step.appendChild(value); step.appendChild(bar); step.appendChild(label); ramp.appendChild(step);
    });
  }

  function renderChallengeRound() {
    var rounds = [
      { a: 'Summer2025!', b: 'n8#Q2vR5!mK' },
      { a: 'qwerty123456', b: 'R4@kN7!pX2#v' },
      { a: 'abababababab', b: 'f3$W8mQ1#tL6' },
      { a: 'Welcome2026!', b: '7x!K3v#Q9mR2' }
    ];
    challengeRoundIndex = (challengeRoundIndex + 1) % rounds.length;
    challengeRound = rounds[challengeRoundIndex];
    setText('challengeSampleA', challengeRound.a);
    setText('challengeSampleB', challengeRound.b);
    setText('challengeScoreA', 'Score hidden until you choose');
    setText('challengeScoreB', 'Score hidden until you choose');
    setText('challengeFeedback', 'Select A or B to see which patterns affected the score.');
    ['challengeChoiceA', 'challengeChoiceB'].forEach(function (id) {
      $(id).classList.remove('is-selected', 'is-best');
      $(id).setAttribute('aria-pressed', 'false');
    });
  }

  function answerChallenge(choice) {
    if (!challengeRound) return;
    var analysisA = analyzePassword(challengeRound.a);
    var analysisB = analyzePassword(challengeRound.b);
    var better = analysisA.score === analysisB.score ? 'tie' : (analysisA.score > analysisB.score ? 'A' : 'B');
    setText('challengeScoreA', analysisA.score + '/100 · ' + analysisA.label);
    setText('challengeScoreB', analysisB.score + '/100 · ' + analysisB.label);
    $('challengeChoiceA').classList.toggle('is-selected', choice === 'A');
    $('challengeChoiceB').classList.toggle('is-selected', choice === 'B');
    $('challengeChoiceA').classList.toggle('is-best', better === 'A' || better === 'tie');
    $('challengeChoiceB').classList.toggle('is-best', better === 'B' || better === 'tie');
    $('challengeChoiceA').setAttribute('aria-pressed', String(choice === 'A'));
    $('challengeChoiceB').setAttribute('aria-pressed', String(choice === 'B'));
    if (better === 'tie') {
      setText('challengeFeedback', 'Both examples score ' + analysisA.score + '/100 in this model. Try another round to spot a clearer pattern difference.');
      return;
    }
    var wasCorrect = choice === better;
    var difference = Math.abs(analysisA.score - analysisB.score);
    var bestAnalysis = better === 'A' ? analysisA : analysisB;
    var lowerAnalysis = better === 'A' ? analysisB : analysisA;
    var patterns = lowerAnalysis.risks.slice(0, 2).map(function (item) { return item.title; });
    var explanation = patterns.length ? 'Pattern flags on the lower-scoring example: ' + patterns.join(' · ') + '.' : 'The difference comes from this model’s length, variety, and distribution checks.';
    setText('challengeFeedback', (wasCorrect ? 'Correct' : 'Not quite') + '. ' + better + ' scored higher (' + bestAnalysis.score + '/100 vs. ' + (better === 'A' ? analysisB.score : analysisA.score) + '/100, a ' + difference + '-point difference). ' + explanation);
  }

  function syncDefaultSpeed(value) {
    settings.defaultSpeed = value;
    settings.customSpeed = $('defaultCustomSpeed').value || settings.customSpeed;
    saveSettings(); applySettings();
  }

  function filterSettings() {
    var query = $('settingsSearch').value.trim().toLowerCase();
    var visibleCount = 0;
    all('.settings-section').forEach(function (section) {
      var sectionMatches = 0;
      all('.setting-row', section).forEach(function (row) {
        var match = !query || row.textContent.toLowerCase().indexOf(query) >= 0;
        row.hidden = !match;
        if (match) sectionMatches++;
      });
      all('.theme-option', section).forEach(function (option) {
        var themeGroupMatch = query && section.querySelector('#themeGrid') && /theme|appearance|palette|color/.test(query);
        var match = !query || themeGroupMatch || option.textContent.toLowerCase().indexOf(query) >= 0;
        option.hidden = !match;
        if (match) sectionMatches++;
      });
      section.hidden = sectionMatches === 0;
      visibleCount += sectionMatches;
    });
    $('settingsSearchEmpty').hidden = visibleCount > 0;
  }

  function syncPaceDisplay() {
    var rate = selectedCustomRate();
    $('paceSlider').value = String(clamp(log10(Math.max(1000, rate)), 3, 15));
    setText('paceSliderValue', formatRate(rate) + ' / sec');
  }

  function setCustomPace(rate) {
    var safeRate = parseRate(rate, 10000);
    $('paceUnit').value = 'sec';
    $('customSpeed').value = String(safeRate);
    var hasPreset = Array.prototype.some.call($('pacePreset').options, function (option) { return option.value === String(safeRate); });
    $('pacePreset').value = hasPreset ? String(safeRate) : 'custom';
    settings.defaultSpeed = $('pacePreset').value;
    if (!hasPreset) settings.customSpeed = String(safeRate);
    settings.customSpeedUnit = 'sec';
    $('defaultSpeedPreset').value = settings.defaultSpeed;
    $('defaultCustomSpeedWrap').hidden = settings.defaultSpeed !== 'custom';
    $('defaultCustomSpeed').value = settings.customSpeed;
    $('defaultCustomSpeedWrap').hidden = settings.defaultSpeed !== 'custom';
    syncPaceDisplay();
    saveSettings();
    refreshEstimateValues();
  }

  function useCustomPaceInput() {
    settings.defaultSpeed = 'custom';
    settings.customSpeed = $('customSpeed').value;
    settings.customSpeedUnit = $('paceUnit').value;
    $('pacePreset').value = 'custom';
    $('defaultSpeedPreset').value = 'custom';
    $('defaultCustomSpeed').value = settings.customSpeed;
    $('defaultCustomSpeedWrap').hidden = settings.defaultSpeed !== 'custom';
    syncPaceDisplay();
    saveSettings();
    refreshEstimateValues();
  }

  function wireEvents() {
    all('[data-page]').forEach(function (button) {
      button.addEventListener('click', function () { navigate(button.getAttribute('data-page')); });
    });
    all('[data-page-link]').forEach(function (link) {
      link.addEventListener('click', function (event) { event.preventDefault(); navigate(link.getAttribute('data-page-link')); });
    });
    all('[data-goto]').forEach(function (button) {
      button.addEventListener('click', function () { navigate(button.getAttribute('data-goto')); });
    });
    $('securityPlanForm').addEventListener('submit',function(event){
      event.preventDefault();var title=$('planAction').value.trim();if(!title)return;if(planItems.length>=250){showToast('Security Plan is full. Remove an action before adding another.',true);return;}
      planItems=normalizeSecurityPlan([{id:'plan-'+Date.now().toString(36)+'-'+(++planIdSequence),title:title,area:$('planArea').value,priority:$('planPriority').value,due:$('planDue').value,done:false,createdAt:Date.now()}].concat(planItems));
      $('planAction').value='';planFilter='open';renderSecurityPlan();void saveSecurityPlan();$('planAction').focus();
    });
    $('planSearch').addEventListener('input',renderSecurityPlan);
    all('[data-plan-filter]').forEach(function(button){button.addEventListener('click',function(){planFilter=button.dataset.planFilter;renderSecurityPlan();});});
    $('securityPlanList').addEventListener('change',function(event){var checkbox=event.target.closest('[data-plan-toggle]');if(!checkbox)return;var item=planItems.find(function(entry){return entry.id===checkbox.dataset.planToggle;});if(!item)return;item.done=checkbox.checked;item.completedAt=item.done?Date.now():null;renderSecurityPlan();void saveSecurityPlan();});
    $('securityPlanList').addEventListener('click',function(event){var button=event.target.closest('[data-plan-delete]');if(!button)return;planItems=planItems.filter(function(item){return item.id!==button.dataset.planDelete;});renderSecurityPlan();void saveSecurityPlan();});
    $('passwordInput').addEventListener('input', function () {
      renderAnalysis($('passwordInput').value);
      if (currentAnalysis) scheduleHistory(currentAnalysis);
      if ($('passwordInput').type === 'text') armRevealTimer($('passwordInput'), $('togglePassword'), 'Show password', 'Hide password');
    });
    $('personalTerms').addEventListener('input', function () {
      updatePersonalTermsStatus();
      renderAnalysis($('passwordInput').value);
    });
    $('togglePassword').addEventListener('click', function () {
      setFieldVisibility($('passwordInput'), $('togglePassword'), 'Show password', 'Hide password');
    });
    $('copyPassword').addEventListener('click', function () {
      if ($('passwordInput').value) copyText($('passwordInput').value, 'Password copied by your request');
    });
    $('clearPassword').addEventListener('click', clearAnalyzer);
    $('pacePreset').addEventListener('change', function () {
      settings.defaultSpeed = $('pacePreset').value;
      if (settings.defaultSpeed === 'custom') {
        $('customSpeed').value = settings.customSpeed;
        $('paceUnit').value = settings.customSpeedUnit;
      } else {
        $('customSpeed').value = settings.defaultSpeed;
        $('paceUnit').value = 'sec';
      }
      saveSettings(); applySettings(); refreshEstimateValues();
    });
    $('customSpeed').addEventListener('input', useCustomPaceInput);
    $('paceUnit').addEventListener('change', useCustomPaceInput);
    $('paceSlider').addEventListener('input', function () {
      var perSecond = Math.pow(10, Number($('paceSlider').value));
      var unitScale = { sec: 1, min: 1 / 60, hour: 1 / 3600 }[$('paceUnit').value] || 1;
      $('customSpeed').value = String(perSecond / unitScale);
      useCustomPaceInput();
    });
    all('[data-speed-preset]').forEach(function (button) {
      button.addEventListener('click', function () { setCustomPace(button.getAttribute('data-speed-preset')); });
    });
    $('resetPace').addEventListener('click', function () { setCustomPace(10000); showToast('Guessing pace reset to 10,000 per second'); });
    $('hashMethod').addEventListener('change', updateScenarioTable);
    $('scenarioRows').addEventListener('input', function (event) {
      var rateInput = event.target.closest('[data-scenario-rate]');
      if (!rateInput) return;
      var id = rateInput.getAttribute('data-scenario-rate');
      var rate = Number(rateInput.value);
      if (id === 'user-configured') {
        if (Number.isFinite(rate) && rate > 0) setCustomPace(rate);
        else refreshEstimateValues();
        return;
      }
      var scenario = scenarioState.filter(function (item) { return item.id === id; })[0];
      if (scenario) scenario.rate = Number.isFinite(rate) && rate > 0 ? clamp(rate, 0.000001, 1e30) : NaN;
      refreshEstimateValues();
    });
    $('scenarioRows').addEventListener('change', function (event) {
      var toggle = event.target.closest('[data-scenario-toggle]');
      if (!toggle) return;
      var id = toggle.getAttribute('data-scenario-toggle');
      if (id === 'user-configured') customScenarioSelected = toggle.checked;
      else {
        var scenario = scenarioState.filter(function (item) { return item.id === id; })[0];
        if (scenario) scenario.selected = toggle.checked;
      }
      refreshEstimateValues();
    });
    $('copyReport').addEventListener('click', function () { copyText(reportText(), 'Password-free report copied'); });
    $('exportTxt').addEventListener('click', function () { downloadFile('NEXUS-analyzer-report.txt', 'text/plain;charset=utf-8', reportText()); });
    $('exportJson').addEventListener('click', function () { downloadFile('NEXUS-analyzer-report.json', 'application/json;charset=utf-8', JSON.stringify(reportObject(), null, 2)); });
    $('clearHistory').addEventListener('click', function () { historyItems = []; clearTimeout(historyTimer); renderHistory(); showToast('Session history cleared'); });

    $('passwordLength').addEventListener('input', function () { setText('passwordLengthValue', $('passwordLength').value); markPasswordSettingsCustom(); });
    $('passwordPreset').addEventListener('change', function () { applyPasswordPreset($('passwordPreset').value); });
    ['includeUpper', 'includeLower', 'includeNumbers', 'includeSymbols', 'excludeAmbiguous'].forEach(function (id) {
      $(id).addEventListener('change', markPasswordSettingsCustom);
    });
    $('customChars').addEventListener('input', markPasswordSettingsCustom);
    $('verify100').addEventListener('change', updateVerificationUI);
    $('wordCount').addEventListener('input', function () { setText('wordCountValue', $('wordCount').value + ' words'); });
    $('phraseSeparator').addEventListener('change', function () { $('customSeparatorWrap').hidden = $('phraseSeparator').value !== 'custom'; });
    $('generatePasswords').addEventListener('click', generatePasswords);
    $('generatedPasswords').addEventListener('click', function (event) {
      var copyButton = event.target.closest('[data-copy-index]');
      var analyzeButton = event.target.closest('[data-analyze-index]');
      var regenerateButton = event.target.closest('[data-regenerate-index]');
      if (copyButton) {
        var copyRecord = lastGenerated[Number(copyButton.getAttribute('data-copy-index'))];
        if (copyRecord) copyText(copyRecord.password, 'Generated password copied');
      } else if (analyzeButton) {
        var analyzeRecord = lastGenerated[Number(analyzeButton.getAttribute('data-analyze-index'))];
        if (analyzeRecord) analyzeCandidate(analyzeRecord.password);
      } else if (regenerateButton) {
        regenerateGenerated(Number(regenerateButton.getAttribute('data-regenerate-index')));
      } else if (event.target.id === 'copyAllGenerated') {
        if (lastGenerated.length) copyText(lastGenerated.map(function (record) { return record.password; }).join('\n'), 'All generated passwords copied');
      }
    });
    $('wordCount').addEventListener('input', function () { setText('wordCountValue', $('wordCount').value + ' words'); });
    $('phraseResults').addEventListener('click', function (event) {
      var copyButton = event.target.closest('[data-phrase-copy]');
      var analyzeButton = event.target.closest('[data-phrase-analyze]');
      if (copyButton) {
        var record = lastPhrases[Number(copyButton.getAttribute('data-phrase-copy'))];
        if (record) copyText(record.phrase, 'Passphrase copied');
      } else if (analyzeButton) {
        var analyzeRecord = lastPhrases[Number(analyzeButton.getAttribute('data-phrase-analyze'))];
        if (analyzeRecord) analyzeCandidate(analyzeRecord.phrase);
      } else if (event.target.id === 'copyAllPhrases') {
        if (lastPhrases.length) copyText(lastPhrases.map(function (record) { return record.phrase; }).join('\n'), 'All passphrases copied');
      }
    });
    $('generatePhrase').addEventListener('click', generatePassphrase);

    all('.compare-reveal').forEach(function (button) {
      button.addEventListener('click', function () {
        var input = $(button.getAttribute('data-target'));
        var candidate = input.id === 'compareA' ? 'A' : 'B';
        setFieldVisibility(input, button, 'Show candidate ' + candidate, 'Hide candidate ' + candidate);
      });
    });
    $('compareButton').addEventListener('click', comparePasswords);
    ['compareA', 'compareB'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        $('compareResults').hidden = true; $('emptyCompare').hidden = false;
        if ($(id).type === 'text') {
          var candidate = id === 'compareA' ? 'A' : 'B';
          var button = root.querySelector('.compare-reveal[data-target="' + id + '"]');
          armRevealTimer($(id), button, 'Show candidate ' + candidate, 'Hide candidate ' + candidate);
        }
      });
    });

    $('simSpeed').addEventListener('change', updateSimulationRateNote);
    $('simStart').addEventListener('click', function () { startSimulation(true); });
    $('simPause').addEventListener('click', function () { pauseSimulation(false); });
    $('simResume').addEventListener('click', resumeSimulation);
    $('simStop').addEventListener('click', stopSimulation);
    $('simRestart').addEventListener('click', function () { startSimulation(true); });
    $('labLength').addEventListener('input', updateLab);
    $('labMix').addEventListener('change', updateLab);
    $('labPattern').addEventListener('change', updateLab);
    $('labRate').addEventListener('change', updateLab);
    $('labOrigin').addEventListener('change', updateLab);
    $('runLab').addEventListener('click', function () { updateLab(); showToast('Fictional experiment recalculated'); });
    $('newChallenge').addEventListener('click', renderChallengeRound);
    $('challengeChoiceA').addEventListener('click', function () { answerChallenge('A'); });
    $('challengeChoiceB').addEventListener('click', function () { answerChallenge('B'); });

    $('glossarySearch').addEventListener('input', function () { renderGlossary($('glossarySearch').value); });
    $('clearGlossary').addEventListener('click', function () { $('glossarySearch').value = ''; renderGlossary(''); $('glossarySearch').focus(); });
    all('#securityChecklist input[type=\"checkbox\"]').forEach(function (box) { box.addEventListener('change', updateChecklist); });
    $('resetChecklist').addEventListener('click', function () {
      all('#securityChecklist input[type=\"checkbox\"]').forEach(function (box) { box.checked = false; });
      updateChecklist(); showToast('Checklist reset');
    });

    $('openNexusAppearance').addEventListener('click', function () { if (bridge && typeof bridge.openAppearance === 'function') bridge.openAppearance(); });
    $('keepRevealedPasswords').addEventListener('change', function () {
      settings.autoHideReveal = !$('keepRevealedPasswords').checked;
      saveSettings();
      var fields = [
        [$('passwordInput'), $('togglePassword'), 'Show password', 'Hide password'],
        [$('compareA'), root.querySelector('.compare-reveal[data-target="compareA"]'), 'Show candidate A', 'Hide candidate A'],
        [$('compareB'), root.querySelector('.compare-reveal[data-target="compareB"]'), 'Show candidate B', 'Hide candidate B']
      ];
      fields.forEach(function (item) { armRevealTimer(item[0], item[1], item[2], item[3]); });
    });
    $('soundToggle').addEventListener('change', function () { settings.sound = $('soundToggle').checked; saveSettings(); });
    $('showEstimates').addEventListener('change', function () { settings.showEstimates = $('showEstimates').checked; saveSettings(); applySettings(); });
    $('showAdvanced').addEventListener('change', function () { settings.showAdvanced = $('showAdvanced').checked; saveSettings(); applySettings(); });
    $('historyToggle').addEventListener('change', function () {
      settings.historyEnabled = $('historyToggle').checked;
      if (!settings.historyEnabled) { historyItems = []; clearTimeout(historyTimer); }
      saveSettings(); applySettings();
    });
    $('defaultSpeedPreset').addEventListener('change', function () { syncDefaultSpeed($('defaultSpeedPreset').value); });
    $('defaultCustomSpeed').addEventListener('input', function () {
      var value = Number($('defaultCustomSpeed').value);
      if (value > 0) {
        settings.customSpeed = $('defaultCustomSpeed').value;
        $('customSpeed').value = settings.customSpeed;
        saveSettings(); updateScenarioTable();
      }
    });
    $('settingsClearHistory').addEventListener('click', function () { historyItems = []; clearTimeout(historyTimer); renderHistory(); showToast('Session history cleared'); });
    $('resetSettings').addEventListener('click', function () {
      settings = Object.assign({}, defaults);
      scenarioState.forEach(function (scenario, index) { scenario.rate = [0.1, 100, 1000000000, 1000][index]; scenario.selected = true; });
      customScenarioSelected = true;
      saveSettings();
      historyItems = []; clearTimeout(historyTimer); applySettings(); renderAnalysis($('passwordInput').value);
      showToast('Settings restored to defaults');
    });
  }

  function clearSensitiveFields() {
    if (root) {
      var password = $('passwordInput');
      if (password) { password.value = ''; password.type = 'password'; }
      ['compareA', 'compareB'].forEach(function (id) {
        var field = $(id);
        if (field) { field.value = ''; field.type = 'password'; }
      });
      clearPersonalTerms();
      var generated = $('generatedPasswords'); if (generated) generated.replaceChildren();
      var phrases = $('phraseResults'); if (phrases) phrases.replaceChildren();
    }
    currentAnalysis = null;
    lastGenerated = [];
    lastPhrases = [];
  }

  function unmount() {
    if (!root) return;
    stopSimTimer();
    if (simState === 'running') simState = 'paused';
    Object.keys(revealTimers).forEach(function (key) { clearTimeout(revealTimers[key]); delete revealTimers[key]; });
    clearTimeout(historyTimer);
    clearSensitiveFields();
    root.replaceChildren();
    root = null;
  }

  function mount(host, services) {
    unmount();
    if (!host) throw new Error('Password Security Analyzer mount point is missing.');
    var template = document.getElementById('passwordSecurityTemplate');
    if (!template || !template.content) throw new Error('Password Security Analyzer template is unavailable.');
    bridge = services || null;
    var ui = document.createElement('div');
    ui.className = 'password-security-ui';
    ui.appendChild(template.content.cloneNode(true));
    host.replaceChildren(ui);
    root = ui;
    settings = readSettings();
    currentPage = 'dashboard';
    planFilter = 'open';
    currentAnalysis = null;
    lastGenerated = [];
    lastPhrases = [];
    wireEvents();
    applySettings();
    renderAnalysis('');
    renderGlossary('');
    updateChecklist();
    renderSecurityPlan();
    $('planSaveStatus').textContent=planItems.length?'Loaded from this workspace':'Ready to save locally';
    updateSimulationRateNote();
    updateSimulatorUI();
    renderChallengeRound();
    return ui;
  }

  function onVisibilityChange() {
    if (!root) return;
    if (document.hidden) hideAllRevealedFields();
    if (document.hidden && simState === 'running') pauseSimulation(true);
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', unmount);
  window.NEXUSPasswordSecurity = { mount: mount, unmount: unmount };
}());

