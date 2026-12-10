/* NEXUS native-style controls. Values remain in the original form fields so
   existing workspace handlers and backup formats continue to work. */
(() => {
  const DATE_SELECTOR = 'input[type="date"],input[type="datetime-local"]';
  const TIME_SELECTOR = 'input[type="time"]';
  const COLOR_SELECTOR = 'input[type="color"]';
  const pad = value => String(value).padStart(2, '0');
  const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const localDateKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const validDateKey = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(`${value}T12:00:00`);
    return !Number.isNaN(date.getTime()) && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  };
  const displayDate = value => validDateKey(value) ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${value}T12:00:00`)) : '';
  const readTime = value => /^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})$/.exec(value || '');
  const fire = (input, type) => input.dispatchEvent(new Event(type, { bubbles: true }));
  const labelFor = input => input.getAttribute('aria-label') || input.labels?.[0]?.textContent?.trim() || input.closest('label')?.querySelector('span')?.textContent?.trim() || input.id.replace(/([A-Z])/g, ' $1').replace(/^./, letter => letter.toUpperCase()) || 'Choose a value';

  let activeDate = null;
  let activeTime = null;

  const datePopover = () => {
    let popover = document.getElementById('nexusDatePickerPopover');
    if (popover) return popover;
    popover = document.createElement('section');
    popover.id = 'nexusDatePickerPopover';
    popover.className = 'nexus-date-popover hidden';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'NEXUS date picker');
    document.body.append(popover);
    popover.addEventListener('click', event => {
      const button = event.target.closest('[data-nexus-date-action]');
      if (!button || !activeDate) return;
      const action = button.dataset.nexusDateAction;
      if (action === 'previous' || action === 'next') {
        const step = action === 'next' ? 1 : -1;
        if (activeDate.viewMode === 'years') activeDate.yearPageStart = Math.max(1, Math.min(9988, (activeDate.yearPageStart || yearPageStart(activeDate.view.getFullYear())) + step * 12));
        else if (activeDate.viewMode === 'months') activeDate.view = localViewDate(activeDate.view.getFullYear() + step, activeDate.view.getMonth(), 1);
        else {
          activeDate.view = localViewDate(activeDate.view.getFullYear(), activeDate.view.getMonth() + step, 1);
          activeDate.focusDate = dateKey(activeDate.view.getFullYear(), activeDate.view.getMonth() + 1, 1);
        }
        paintDatePopover();
        datePopover().querySelector('[data-nexus-date-action="' + action + '"]')?.focus({ preventScroll: true });
      } else if (action === 'select-month-year') {
        activeDate.viewMode = activeDate.viewMode === 'calendar' ? 'months' : activeDate.viewMode === 'months' ? 'years' : 'calendar';
        activeDate.yearPageStart = yearPageStart(activeDate.view.getFullYear());
        paintDatePopover();
        datePopover().querySelector('[data-nexus-date-action="view-' + activeDate.viewMode + '"]')?.focus({ preventScroll: true });
      } else if (action === 'view-months' || action === 'view-years' || action === 'view-calendar') {
        activeDate.viewMode = action.slice(5);
        if (activeDate.viewMode === 'years') activeDate.yearPageStart = yearPageStart(activeDate.view.getFullYear());
        paintDatePopover();
        datePopover().querySelector('[data-nexus-date-action="' + (activeDate.viewMode === 'calendar' ? 'select-month-year' : action) + '"]')?.focus({ preventScroll: true });
      } else if (action === 'choose-month') {
        const year = activeDate.view.getFullYear(), month = Number(button.dataset.month), selectedDay = Number(activeDate.selected.slice(8, 10)) || Number(activeDate.focusDate.slice(8, 10)) || 1;
        activeDate.view = localViewDate(year, month, 1);
        activeDate.focusDate = dateKey(year, month + 1, Math.min(selectedDay, daysInMonth(year, month)));
        activeDate.viewMode = 'calendar';
        paintDatePopover(true);
      } else if (action === 'choose-year') {
        const year = Number(button.dataset.year), month = activeDate.view.getMonth();
        if (!Number.isInteger(year) || year < 1 || year > 9999) return;
        activeDate.view = localViewDate(year, month, 1);
        activeDate.focusDate = dateKey(year, month + 1, 1);
        activeDate.yearPageStart = yearPageStart(year);
        activeDate.viewMode = 'months';
        paintDatePopover();
        datePopover().querySelector('[data-nexus-date-action="choose-month"][data-month="' + month + '"]')?.focus({ preventScroll: true });
      } else if (action === 'day') {
        activeDate.selected = button.dataset.date;
        activeDate.focusDate = activeDate.selected;
        if (activeDate.input.type === 'date') commitDatePicker(true);
        else paintDatePopover(true);
      } else if (action === 'today') {
        activeDate.selected = localDateKey(new Date());
        activeDate.focusDate = activeDate.selected;
        activeDate.view = new Date(activeDate.selected + 'T12:00:00');
        activeDate.viewMode = 'calendar';
        if (activeDate.input.type === 'date') commitDatePicker(true);
        else paintDatePopover(true);
      } else if (action === 'clear') {
        if (!dateIsOptional(activeDate.input)) return;
        activeDate.input.value = '';
        syncDateTrigger(activeDate.input, activeDate.trigger);
        fire(activeDate.input, 'input');
        fire(activeDate.input, 'change');
        closeDatePicker(true);
      } else if (action === 'hour' || action === 'minute') {
        const parts = activeDate.time.split(':').map(Number);
        const offset = Number(button.dataset.step) * (action === 'hour' ? 60 : 1);
        const total = (parts[0] * 60 + parts[1] + offset + 1440) % 1440;
        activeDate.time = pad(Math.floor(total / 60)) + ':' + pad(total % 60);
        paintDatePopover(true);
      } else if (action === 'apply') commitDatePicker(true);
      else if (action === 'cancel') closeDatePicker(true);
    });
    popover.addEventListener('change', event => {
      if (!activeDate) return;
      if (event.target.matches('[data-nexus-date-month]')) {
        activeDate.view = new Date(activeDate.view.getFullYear(), Number(event.target.value), 1);
        activeDate.focusDate = dateKey(activeDate.view.getFullYear(), activeDate.view.getMonth() + 1, 1);
        paintDatePopover(true);
      } else if (event.target.matches('[data-nexus-date-year]')) {
        const year = Math.max(1, Math.min(9999, Number(event.target.value) || activeDate.view.getFullYear()));
        activeDate.view = new Date(year, activeDate.view.getMonth(), 1);
        activeDate.focusDate = dateKey(year, activeDate.view.getMonth() + 1, 1);
        paintDatePopover(true);
      }
    });
    return popover;
  };

  const dateKey = (year, month, day) => String(year).padStart(4, '0') + '-' + pad(month) + '-' + pad(day);
  const localViewDate = (year, month, day = 1) => { const date = new Date(0); date.setHours(12, 0, 0, 0); date.setFullYear(year, month, day); return date; };
  const yearPageStart = year => Math.max(1, Math.min(9988, Math.floor((year - 1) / 12) * 12 + 1));
  const yearWithinLimits = (input, year) => {
    const min = String(input.min || '').slice(0, 10), max = String(input.max || '').slice(0, 10);
    return (!max || dateKey(year, 1, 1) <= max) && (!min || dateKey(year, 12, 31) >= min);
  };
  const daysInMonth = (year, month) => localViewDate(year, month + 1, 0).getDate();
  const monthWithinLimits = (input, year, month) => {
    const min = String(input.min || '').slice(0, 10), max = String(input.max || '').slice(0, 10);
    const lastDay = daysInMonth(year, month);
    return (!min || dateKey(year, month + 1, lastDay) >= min) && (!max || dateKey(year, month + 1, 1) <= max);
  };
  const dateIsOptional = input => !input.required && input.getAttribute('aria-required') !== 'true' && input.dataset.allowClear !== 'false';
  const dateWithinLimits = (input, value, time = '') => {
    const min = String(input.min || '').slice(0, 10), max = String(input.max || '').slice(0, 10);
    if (input.type === 'datetime-local' && time) {
      const candidate = value + 'T' + time;
      const minDateTime = String(input.min || '').slice(0, 16), maxDateTime = String(input.max || '').slice(0, 16);
      return (!minDateTime || candidate >= minDateTime) && (!maxDateTime || candidate <= maxDateTime);
    }
    return (!min || value >= min) && (!max || value <= max);
  };
  const syncDateTrigger = (input, trigger) => {
    if (!trigger?.isConnected) return;
    const value = input.value || '';
    const date = input.type === 'datetime-local' ? value.slice(0, 10) : value;
    const time = input.type === 'datetime-local' ? readTime(value) : null;
    const display = validDateKey(date) ? displayDate(date) + (time ? ' · ' + time[1] + ':' + time[2] : '') : 'Choose date';
    const valueNode = trigger.querySelector('.nexus-date-value');
    if (valueNode) valueNode.textContent = display;
    trigger.setAttribute('aria-label', labelFor(input) + ': ' + display);
  };

  const positionPopover = (popover, anchor) => {
    if (!anchor?.isConnected) return;
    const rect = anchor.getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewportWidth = viewport?.width || window.innerWidth;
    const viewportHeight = viewport?.height || window.innerHeight;
    const viewportTop = viewport?.offsetTop || 0;
    const widthLimit = popover.id === 'nexusColorPickerPopover' ? 410 : popover.id === 'nexusTimePickerPopover' ? 330 : 360;
    const width = Math.max(240, Math.min(widthLimit, viewportWidth - 20));
    const height = Math.max(180, Math.min(popover.scrollHeight || popover.offsetHeight || 410, viewportHeight - 20));
    const left = Math.max(10, Math.min(rect.left, viewportWidth - width - 10));
    const below = rect.bottom + height + 10 <= viewportTop + viewportHeight;
    const top = below ? rect.bottom + 8 : Math.max(viewportTop + 10, Math.min(rect.top - height - 8, viewportTop + viewportHeight - height - 10));
    popover.style.width = width + 'px';
    popover.style.maxHeight = Math.max(180, viewportHeight - 20) + 'px';
    popover.style.overflowY = 'auto';
    popover.style.left = left + 'px';
    popover.style.top = top + 'px';
  };

  const paintDatePopover = (focusDay = false) => {
    if (!activeDate) return;
    const popover = datePopover();
    const view = activeDate.view;
    const year = view.getFullYear();
    const month = view.getMonth();
    const viewMode = activeDate.viewMode || 'calendar';
    const monthName = new Intl.DateTimeFormat(undefined, { month: 'long' }).format(view);
    const firstDay = localViewDate(year, month, 1).getDay();
    const count = daysInMonth(year, month);
    const cells = Array.from({ length: firstDay }, () => '<span class="nexus-date-empty" aria-hidden="true"></span>');
    for (let day = 1; day <= count; day++) {
      const key = dateKey(year, month + 1, day);
      const selected = key === activeDate.selected;
      const focused = key === activeDate.focusDate;
      const today = key === localDateKey(new Date());
      const disabled = !dateWithinLimits(activeDate.input, key);
      const classes = 'nexus-date-day' + (selected ? ' is-selected' : '') + (focused ? ' is-focused' : '') + (today ? ' is-today' : '');
      cells.push('<button type="button" role="gridcell" class="' + classes + '" data-nexus-date-action="day" data-date="' + key + '" aria-label="' + escapeHTML(new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(key + 'T12:00:00'))) + '" aria-pressed="' + String(selected) + '"' + (today ? ' aria-current="date"' : '') + (disabled ? ' disabled' : '') + '>' + day + '</button>');
    }
    while (cells.length % 7) cells.push('<span class="nexus-date-empty" aria-hidden="true"></span>');
    const monthButtons = Array.from({ length: 12 }, (_, index) => {
      const label = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(localViewDate(2020, index, 1));
      return '<button type="button" role="option" aria-selected="' + String(index === month) + '" class="nexus-date-choice' + (index === month ? ' is-selected' : '') + '" data-nexus-date-action="choose-month" data-month="' + index + '"' + (monthWithinLimits(activeDate.input, year, index) ? '' : ' disabled') + '>' + escapeHTML(label) + '</button>';
    }).join('');
    const firstYear = activeDate.yearPageStart || yearPageStart(year), years = Array.from({ length: 12 }, (_, index) => firstYear + index).filter(value => value <= 9999);
    const yearButtons = years.map(value => '<button type="button" role="option" aria-selected="' + String(value === year) + '" class="nexus-date-choice' + (value === year ? ' is-selected' : '') + '" data-nexus-date-action="choose-year" data-year="' + value + '"' + (yearWithinLimits(activeDate.input, value) ? '' : ' disabled') + '>' + value + '</button>').join('');
    const selectorTabs = viewMode === 'calendar' ? '' : '<div class="nexus-date-select-tabs" role="tablist" aria-label="Date navigation"><button type="button" role="tab" aria-selected="' + String(viewMode === 'months') + '" data-nexus-date-action="view-months">Month</button><button type="button" role="tab" aria-selected="' + String(viewMode === 'years') + '" data-nexus-date-action="view-years">Year</button><button type="button" role="tab" aria-selected="false" data-nexus-date-action="view-calendar">Calendar</button></div>';
    const previousLabel = viewMode === 'years' ? 'Previous 12 years' : viewMode === 'months' ? 'Previous year' : 'Previous month';
    const nextLabel = viewMode === 'years' ? 'Next 12 years' : viewMode === 'months' ? 'Next year' : 'Next month';
    const title = viewMode === 'months' ? 'Choose month · ' + year : viewMode === 'years' ? 'Choose year · ' + firstYear + '–' + Math.min(9999, firstYear + 11) : monthName + ' ' + year;
    const selectionView = viewMode === 'months' ? '<div class="nexus-date-select-grid nexus-date-select-months" role="listbox" aria-label="Choose a month">' + monthButtons + '</div>' : viewMode === 'years' ? '<div class="nexus-date-select-grid nexus-date-select-years" role="listbox" aria-label="Choose a year">' + yearButtons + '</div>' : '<div class="nexus-date-weekdays" aria-hidden="true">' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => '<span>' + day + '</span>').join('') + '</div><div class="nexus-date-grid" role="grid" aria-label="' + escapeHTML(monthName + ' ' + year) + '">' + cells.join('') + '</div>';
    const timePart = activeDate.input.type === 'datetime-local' ? '<div class="nexus-date-time"><span>Time</span><div><button type="button" data-nexus-date-action="hour" data-step="-1" aria-label="Earlier hour">−</button><output>' + activeDate.time + '</output><button type="button" data-nexus-date-action="hour" data-step="1" aria-label="Later hour">+</button><i></i><button type="button" data-nexus-date-action="minute" data-step="-5" aria-label="Earlier five minutes">−</button><small>minutes</small><button type="button" data-nexus-date-action="minute" data-step="5" aria-label="Later five minutes">+</button></div></div>' : '';
    const selectedText = activeDate.selected ? escapeHTML(displayDate(activeDate.selected)) : 'No date selected';
    const clearButton = dateIsOptional(activeDate.input) ? '<button type="button" class="button button-small" data-nexus-date-action="clear">Clear</button>' : '';
    const todayDisabled = !dateWithinLimits(activeDate.input, localDateKey(new Date()));
    const apply = activeDate.input.type === 'datetime-local' ? '<button type="button" class="button button-primary button-small" data-nexus-date-action="apply"' + (activeDate.selected && dateWithinLimits(activeDate.input, activeDate.selected, activeDate.time) ? '' : ' disabled') + '>Apply</button>' : '';
    const cancel = activeDate.input.type === 'datetime-local' ? '<button type="button" class="button button-small" data-nexus-date-action="cancel">Cancel</button>' : '';
    popover.innerHTML = '<header class="nexus-date-head"><button type="button" data-nexus-date-action="previous" aria-label="' + previousLabel + '" title="' + previousLabel + '"' + ((viewMode === 'years' && firstYear <= 1) || (viewMode === 'months' && year <= 1) || (viewMode === 'calendar' && year <= 1 && month === 0) ? ' disabled' : '') + '>‹</button><button type="button" class="nexus-date-heading" data-nexus-date-action="select-month-year" aria-expanded="' + String(viewMode !== 'calendar') + '" aria-controls="nexusDateSelectorPanel">' + escapeHTML(title) + '<span aria-hidden="true">⌄</span></button><button type="button" data-nexus-date-action="next" aria-label="' + nextLabel + '" title="' + nextLabel + '"' + ((viewMode === 'years' && firstYear >= 9988) || (viewMode === 'months' && year >= 9999) || (viewMode === 'calendar' && year >= 9999 && month === 11) ? ' disabled' : '') + '>›</button></header>' + selectorTabs + '<div id="nexusDateSelectorPanel" class="nexus-date-selector-panel"' + (viewMode === 'calendar' ? ' hidden' : '') + '>' + (viewMode === 'months' ? '<div class="nexus-date-select-grid nexus-date-select-months" role="listbox" aria-label="Choose a month">' + monthButtons + '</div>' : viewMode === 'years' ? '<div class="nexus-date-select-grid nexus-date-select-years" role="listbox" aria-label="Choose a year">' + yearButtons + '</div>' : '') + '</div>' + (viewMode === 'calendar' ? selectionView : '') + timePart + '<footer class="nexus-date-foot"><button type="button" class="button button-small" data-nexus-date-action="today"' + (todayDisabled ? ' disabled' : '') + '>Today</button><span class="nexus-date-selection" aria-live="polite">' + selectedText + '</span>' + clearButton + cancel + apply + '</footer>';
    popover.classList.remove('hidden');
    activeDate.trigger.setAttribute('aria-expanded', 'true');
    positionPopover(popover, activeDate.trigger);
    if (focusDay && viewMode === 'calendar') {
      const key = activeDate.focusDate || activeDate.selected;
      const day = key && [...popover.querySelectorAll('.nexus-date-day')].find(button => button.dataset.date === key && !button.disabled);
      day?.focus({ preventScroll: true });
    }
  };

  const closeDatePicker = (restoreFocus = false) => {
    const popover = document.getElementById('nexusDatePickerPopover');
    const trigger = activeDate?.trigger;
    activeDate = null;
    popover?.classList.add('hidden');
    if (trigger?.isConnected) trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
  };

  const commitDatePicker = (close = false) => {
    if (!activeDate || !validDateKey(activeDate.selected) || !dateWithinLimits(activeDate.input, activeDate.selected, activeDate.time)) return false;
    const { input, trigger, selected, time } = activeDate;
    input.value = input.type === 'datetime-local' ? selected + 'T' + time : selected;
    syncDateTrigger(input, trigger);
    fire(input, 'input');
    fire(input, 'change');
    if (close) closeDatePicker(true);
    return true;
  };

  const openDatePicker = (input, trigger) => {
    if (activeDate) closeDatePicker(false);
    if (activeTime) closeTimePicker(false);
    if (activeColor) closeColorPicker(false);
    const valueDate = input.type === 'datetime-local' ? input.value.slice(0, 10) : input.value;
    const existing = validDateKey(valueDate) ? valueDate : '';
    const focusDate = existing || localDateKey(new Date());
    const timeMatch = readTime(input.value);
    activeDate = { input, trigger, selected: existing, focusDate, time: timeMatch ? timeMatch[1] + ':' + timeMatch[2] : '09:00', view: new Date(focusDate + 'T12:00:00'), viewMode: 'calendar' };
    trigger.setAttribute('aria-controls', 'nexusDatePickerPopover');
    paintDatePopover(true);
  };

  const timeDisplayFormat = input => {
    const preference = input?.dataset?.nexusTimeFormat;
    if (preference === '12h' || preference === '24h') return preference;
    const cycle = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle;
    return cycle === 'h11' || cycle === 'h12' ? '12h' : '24h';
  };
  const parseClockTime = value => {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ''));
    return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
  };
  const clockTimeValue = (hour, minute) => pad(((Math.trunc(hour) % 24) + 24) % 24) + ':' + pad(((Math.trunc(minute) % 60) + 60) % 60);
  const displayClockTime = (value, format) => {
    const time = parseClockTime(value);
    if (!time) return 'Choose time';
    if (format === '12h') return ((time.hour + 11) % 12 + 1) + ':' + pad(time.minute) + (time.hour < 12 ? ' AM' : ' PM');
    return pad(time.hour) + ':' + pad(time.minute);
  };
  const timePopover = () => {
    let popover = document.getElementById('nexusTimePickerPopover');
    if (popover) return popover;
    popover = document.createElement('section');
    popover.id = 'nexusTimePickerPopover';
    popover.className = 'nexus-time-popover hidden';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'NEXUS time picker');
    document.body.append(popover);
    popover.addEventListener('click', event => {
      const button = event.target.closest('[data-nexus-time-action]');
      if (!button || !activeTime) return;
      const action = button.dataset.nexusTimeAction;
      const time = parseClockTime(activeTime.draft) || { hour: 9, minute: 0 };
      const repaintAndRefocus = () => {
        const selector = '[data-nexus-time-action="' + action + '"]' + (button.dataset.step ? '[data-step="' + button.dataset.step + '"]' : button.dataset.minute ? '[data-minute="' + button.dataset.minute + '"]' : button.dataset.value ? '[data-value="' + button.dataset.value + '"]' : '');
        paintTimePopover();
        timePopover().querySelector(selector)?.focus({ preventScroll: true });
      };
      if (action === 'hour' || action === 'minute') {
        const current = time.hour * 60 + time.minute;
        const change = action === 'hour' ? Number(button.dataset.step) * 60 : Number(button.dataset.step) * activeTime.minuteStep;
        const total = ((current + change) % 1440 + 1440) % 1440;
        activeTime.draft = clockTimeValue(Math.floor(total / 60), total % 60);
        repaintAndRefocus();
      } else if (action === 'minute-preset') {
        activeTime.draft = clockTimeValue(time.hour, Number(button.dataset.minute));
        repaintAndRefocus();
      } else if (action === 'meridiem') {
        const wantPm = button.dataset.value === 'PM';
        const isPm = time.hour >= 12;
        if (wantPm !== isPm) activeTime.draft = clockTimeValue(time.hour + (wantPm ? 12 : -12), time.minute);
        repaintAndRefocus();
      } else if (action === 'now') {
        const now = new Date(), step = activeTime.minuteStep;
        const rounded = Math.round(now.getMinutes() / step) * step;
        activeTime.draft = clockTimeValue(now.getHours() + Math.floor(rounded / 60), rounded % 60);
        repaintAndRefocus();
      } else if (action === 'clear') {
        if (!activeTime.input.required) commitTimePicker('', true);
      } else if (action === 'apply') commitTimePicker(activeTime.draft, true);
      else if (action === 'cancel') closeTimePicker(true);
    });
    return popover;
  };
  const syncTimeTrigger = (input, trigger) => {
    if (!trigger?.isConnected) return;
    const display = displayClockTime(input.value, timeDisplayFormat(input));
    const valueNode = trigger.querySelector('.nexus-time-value');
    if (valueNode) valueNode.textContent = display;
    trigger.disabled = input.disabled;
    trigger.setAttribute('aria-label', `${labelFor(input)}: ${display}`);
  };
  const paintTimePopover = () => {
    if (!activeTime) return;
    const popover = timePopover(), format = timeDisplayFormat(activeTime.input);
    const time = parseClockTime(activeTime.draft) || { hour: 9, minute: 0 };
    const shownHour = format === '12h' ? ((time.hour + 11) % 12 + 1) : time.hour;
    const meridiem = time.hour < 12 ? 'AM' : 'PM';
    const minuteStep = activeTime.minuteStep;
    popover.innerHTML = '<header class="nexus-time-head"><span class="nexus-time-icon" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5"/><path d="M10 5.5V10l3 1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div><strong>Choose time</strong><small>' + escapeHTML(labelFor(activeTime.input)) + '</small></div><button type="button" data-nexus-time-action="cancel" aria-label="Close time picker">×</button></header><div class="nexus-time-display"><div class="nexus-time-unit"><span>Hour</span><button type="button" data-nexus-time-action="hour" data-step="-1" aria-label="Decrease hour">−</button><output aria-live="polite">' + pad(shownHour) + '</output><button type="button" data-nexus-time-action="hour" data-step="1" aria-label="Increase hour">+</button></div><b aria-hidden="true">:</b><div class="nexus-time-unit"><span>Minute</span><button type="button" data-nexus-time-action="minute" data-step="-1" aria-label="Decrease minute by ' + minuteStep + '">−</button><output aria-live="polite">' + pad(time.minute) + '</output><button type="button" data-nexus-time-action="minute" data-step="1" aria-label="Increase minute by ' + minuteStep + '">+</button></div>' + (format === '12h' ? '<div class="nexus-time-meridiem" aria-label="AM or PM"><button type="button" data-nexus-time-action="meridiem" data-value="AM" aria-pressed="' + String(meridiem === 'AM') + '">AM</button><button type="button" data-nexus-time-action="meridiem" data-value="PM" aria-pressed="' + String(meridiem === 'PM') + '">PM</button></div>' : '') + '</div><div class="nexus-time-presets" aria-label="Quick minute choices">' + [0, 15, 30, 45].map(minute => '<button type="button" data-nexus-time-action="minute-preset" data-minute="' + minute + '" aria-pressed="' + String(time.minute === minute) + '">:' + pad(minute) + '</button>').join('') + '<button type="button" data-nexus-time-action="now">Now</button></div><footer class="nexus-time-foot">' + (activeTime.input.required ? '' : '<button type="button" class="button button-small" data-nexus-time-action="clear">Clear</button>') + '<span class="nexus-time-summary" aria-live="polite">' + escapeHTML(displayClockTime(activeTime.draft, format)) + '</span><button type="button" class="button button-small" data-nexus-time-action="cancel">Cancel</button><button type="button" class="button button-primary button-small" data-nexus-time-action="apply">Apply</button></footer>';
    popover.classList.remove('hidden');
    activeTime.trigger.setAttribute('aria-expanded', 'true');
    positionPopover(popover, activeTime.trigger);
  };
  const closeTimePicker = (restoreFocus = false) => {
    const popover = document.getElementById('nexusTimePickerPopover'), trigger = activeTime?.trigger;
    activeTime = null;
    popover?.classList.add('hidden');
    if (trigger?.isConnected) trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
  };
  const commitTimePicker = (value, close = false) => {
    if (!activeTime) return false;
    if (value && !parseClockTime(value)) return false;
    const { input, trigger } = activeTime;
    input.value = value || '';
    syncTimeTrigger(input, trigger);
    fire(input, 'input');
    fire(input, 'change');
    if (close) closeTimePicker(true);
    return true;
  };
  const openTimePicker = (input, trigger) => {
    if (activeDate) closeDatePicker(false);
    if (activeTime) closeTimePicker(false);
    if (activeColor) closeColorPicker(false);
    const minuteStep = Math.max(1, Math.min(30, Number(input.dataset.minuteStep) || (input.getAttribute('step') ? Math.floor(Number(input.getAttribute('step')) / 60) || 1 : 1)));
    const now = new Date(), rounded = Math.round(now.getMinutes() / minuteStep) * minuteStep;
    const fallback = clockTimeValue(now.getHours() + Math.floor(rounded / 60), rounded % 60);
    activeTime = { input, trigger, draft: input.value || fallback, minuteStep };
    trigger.setAttribute('aria-controls', 'nexusTimePickerPopover');
    paintTimePopover();
    timePopover().querySelector('[data-nexus-time-action="hour"][data-step="-1"]')?.focus({ preventScroll: true });
  };

  const hexToRgb = hex => {
    const match = /^#([\da-f]{6})$/i.exec(hex);
    if (!match) return null;
    const n = parseInt(match[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };
  const rgbToHex = ({ r, g, b }) => `#${[r, g, b].map(value => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  const hexToHsl = hex => {
    const { r: red, g: green, b: blue } = hexToRgb(hex) || { r: 0, g: 0, b: 0 };
    const r = red / 255, g = green / 255, b = blue / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
    let h = 0, s = 0, l = (max + min) / 2;
    if (delta) {
      s = delta / (1 - Math.abs(2 * l - 1));
      if (max === r) h = 60 * (((g - b) / delta) % 6);
      else if (max === g) h = 60 * ((b - r) / delta + 2);
      else h = 60 * ((r - g) / delta + 4);
    }
    return [Math.round((h + 360) % 360), Math.round(s * 100), Math.round(l * 100)];
  };
  const hslToHex = (h, s, l) => {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0');
    return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
  };
  const rgbToHsv = hex => {
    const { r: rr, g: gg, b: bb } = hexToRgb(hex) || { r: 0, g: 0, b: 0 };
    const r = rr / 255, g = gg / 255, b = bb / 255, max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
    let h = 0;
    if (delta) h = max === r ? 60 * (((g - b) / delta) % 6) : max === g ? 60 * ((b - r) / delta + 2) : 60 * ((r - g) / delta + 4);
    return [(h + 360) % 360, max ? delta / max * 100 : 0, max * 100];
  };
  const hsvToHex = (h, s, v) => {
    h = ((Number(h) % 360) + 360) % 360; s = Math.max(0, Math.min(100, Number(s))) / 100; v = Math.max(0, Math.min(100, Number(v))) / 100;
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return rgbToHex({ r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 });
  };
  const normalizeHex = value => {
    const text = String(value || '').trim();
    const match = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(text);
    if (!match) return null;
    const raw = match[1].length === 3 ? [...match[1]].map(char => char + char).join('') : match[1];
    return `#${raw.toUpperCase()}`;
  };
  const parseColorText = (value, format) => {
    const text = String(value || '').trim();
    if (format === 'hex') return normalizeHex(text);
    if (format === 'rgb') {
      const match = /^rgba?\(\s*([\d.]+)(%)?\s*,\s*([\d.]+)(%)?\s*,\s*([\d.]+)(%)?(?:\s*,\s*([\d.]+)\s*)?\)$/i.exec(text);
      if (!match) return null;
      const hasAlpha = match[7] !== undefined, isRgba = /^rgba\(/i.test(text), percent = match[2] === '%';
      if ((match[4] === '%') !== percent || (match[6] === '%') !== percent || (hasAlpha && !isRgba) || (isRgba && !hasAlpha)) return null;
      if (hasAlpha && (!Number.isFinite(Number(match[7])) || Number(match[7]) !== 1)) return null;
      const channels = [match[1], match[3], match[5]].map(Number);
      if (channels.some(value => !Number.isFinite(value) || value < 0 || value > (percent ? 100 : 255))) return null;
      const toByte = value => percent ? value * 255 / 100 : value;
      return rgbToHex({ r: toByte(channels[0]), g: toByte(channels[1]), b: toByte(channels[2]) });
    }
    if (format === 'hsl') {
      const match = /^hsla?\(\s*([\d.]+)(?:deg)?\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%(?:\s*,\s*([\d.]+)\s*)?\)$/i.exec(text);
      if (!match) return null;
      const [, h, s, l, alpha] = match.map(value => value === undefined ? undefined : Number(value));
      const hasAlpha = alpha !== undefined, isHsla = /^hsla\(/i.test(text);
      if ((hasAlpha && !isHsla) || (isHsla && !hasAlpha) || (hasAlpha && (!Number.isFinite(alpha) || alpha !== 1))) return null;
      if (![h, s, l].every(Number.isFinite) || s < 0 || s > 100 || l < 0 || l > 100) return null;
      return hslToHex(h, s, l);
    }
    return null;
  };
  const colorPresets = [
    ['Red', '#E5484D'], ['Light Red', '#FF8A8A'], ['Dark Red', '#8E1B24'], ['Pink', '#F472B6'], ['Rose', '#D94678'],
    ['Orange', '#F97316'], ['Dark Orange', '#B54708'], ['Amber', '#E5A000'], ['Yellow', '#FACC15'], ['Gold', '#C49A30'],
    ['Lime', '#84CC16'], ['Green', '#22A06B'], ['Dark Green', '#14532D'], ['Mint', '#67DDB5'], ['Cyan', '#06B6D4'],
    ['Turquoise', '#20B8A9'], ['Teal', '#0F766E'], ['Light Blue', '#67B7F7'], ['Blue', '#3978F6'], ['Dark Blue', '#1D4ED8'],
    ['Navy Blue', '#172554'], ['Purple', '#8B5CF6'], ['Violet', '#6D28D9'], ['Magenta', '#D946EF'], ['Brown', '#8B5E3C'],
    ['Gray', '#717784'], ['White', '#FFFFFF'], ['Black', '#111318']
  ];
  const palettes = {
    NEXUS: [['NEXUS Periwinkle', '#A4B2FF'], ['NEXUS Indigo', '#7B83FF'], ['NEXUS Blue', '#4C68ED'], ['NEXUS Navy', '#25388F'], ['NEXUS Cyan', '#55C7D8'], ['NEXUS Teal', '#25886B'], ['NEXUS Green', '#83C56E'], ['NEXUS Gold', '#E5B85C'], ['NEXUS Coral', '#ED8A5A'], ['NEXUS Rose', '#D65B78'], ['NEXUS Violet', '#B37BDF'], ['NEXUS Mist', '#F1F3F9']],
    Presets: colorPresets,
    Green: ['#0B3D2E', '#146A4C', '#25886B', '#41A67A', '#73C69A', '#B7E3C7', '#D8F2E2', '#1F655A', '#5CA697', '#A1C9B7', '#3B7D3A', '#9BCB62'].map((color, index) => [`Green shade ${index + 1}`, color]),
    Blue: ['#142B57', '#1D4382', '#285DA8', '#347FC4', '#54A9DB', '#A5D5EF', '#D9F0FB', '#294B68', '#417A91', '#64B8C2', '#6677D9', '#A4B2FF'].map((color, index) => [`Blue shade ${index + 1}`, color]),
    Purple: ['#35204B', '#523178', '#7048A6', '#8B62C5', '#B28AE0', '#D9C0F4', '#F0E7FA', '#643B5B', '#9C5C87', '#D184AA', '#815ED1', '#B8A4F2'].map((color, index) => [`Purple shade ${index + 1}`, color]),
    Warm: ['#542B26', '#884534', '#B95F42', '#E07E53', '#F3A66B', '#F7D2A7', '#FCF0DE', '#76502F', '#A47A42', '#D0AC64', '#B85158', '#E58E8F'].map((color, index) => [`Warm shade ${index + 1}`, color]),
    Neutral: ['#111318', '#272A31', '#414650', '#626A76', '#858E9B', '#ABB2BC', '#D4D8DE', '#EEF0F3', '#FFFFFF', '#F1EDE5', '#D8CFBF', '#A39784'].map((color, index) => [`Neutral shade ${index + 1}`, color])
  };
  const loadColorShelf = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem('nexus-color-library-v1') || '{}');
      return { recent: Array.isArray(parsed.recent) ? parsed.recent.filter(value => normalizeHex(value)).slice(0, 12) : [], saved: Array.isArray(parsed.saved) ? parsed.saved.filter(value => normalizeHex(value)).slice(0, 32) : [], palettes: Array.isArray(parsed.palettes) ? parsed.palettes.filter(palette => palette && /^[\w-]{1,48}$/.test(palette.id) && typeof palette.name === 'string').map(palette => ({ id: palette.id, name: palette.name.slice(0, 32), colors: Array.isArray(palette.colors) ? [...new Set(palette.colors.map(normalizeHex).filter(Boolean))].slice(0, 48) : [] })).slice(0, 12) : [] };
    } catch { return { recent: [], saved: [], palettes: [] }; }
  };
  const colorShelf = loadColorShelf();
  let activeColor = null;
  let paletteGroup = 'NEXUS';
  const persistColorShelf = () => { try { localStorage.setItem('nexus-color-library-v1', JSON.stringify(colorShelf)); return true; } catch { return false; } };
  const colorShelfGroups = () => [...Object.keys(palettes), 'Shades & Tints', 'Recent', 'Saved', ...colorShelf.palettes.map(palette => `palette:${palette.id}`)];
  const namedColor = color => colorPresets.find(([, value]) => value === color)?.[0] || Object.values(palettes).flat().find(([, value]) => value === color)?.[0] || color;
  const colorToRgbText = hex => { const { r, g, b } = hexToRgb(hex); return `rgb(${r}, ${g}, ${b})`; };
  const colorToHslText = hex => { const [h, s, l] = hexToHsl(hex); return `hsl(${h}, ${s}%, ${l}%)`; };
  const luminance = hex => {
    const rgb = hexToRgb(hex);
    const channels = [rgb.r, rgb.g, rgb.b].map(value => { const channel = value / 255; return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4; });
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  const contrastRatio = (a, b) => { const values = [luminance(a), luminance(b)].sort((x, y) => y - x); return (values[0] + .05) / (values[1] + .05); };
  const contrastTextFor = color => contrastRatio(color, '#FFFFFF') >= contrastRatio(color, '#111318') ? '#FFFFFF' : '#111318';
  const mixColor = (hex, mix, amount) => { const a = hexToRgb(hex), b = hexToRgb(mix), part = Math.max(0, Math.min(1, amount)); return rgbToHex({ r: a.r * (1 - part) + b.r * part, g: a.g * (1 - part) + b.g * part, b: a.b * (1 - part) + b.b * part }); };
  const colorPopover = () => {
    let popover = document.getElementById('nexusColorPickerPopover');
    if (popover) return popover;
    popover = document.createElement('section');
    popover.id = 'nexusColorPickerPopover';
    popover.className = 'nexus-color-popover hidden';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'NEXUS color picker');
    document.body.append(popover);
    popover.addEventListener('click', async event => {
      const button = event.target.closest('[data-nexus-color-action]');
      if (!button || !activeColor) return;
      const action = button.dataset.nexusColorAction;
      if (action === 'group') { paletteGroup = button.dataset.group; paintColorPopover(); }
      else if (action === 'swatch') setPickerColor(button.dataset.color);
      else if (action === 'remove-saved') { const previous = [...colorShelf.saved]; colorShelf.saved = colorShelf.saved.filter(color => color !== button.dataset.color); const saved = persistColorShelf(); if (!saved) colorShelf.saved = previous; paintColorPopover(); if (!saved) setColorMessage('Saved colors could not be updated in this browser. Check local storage availability.'); }
      else if (action === 'apply') closeColorPicker(true, true);
      else if (action === 'cancel') closeColorPicker(false, true);
      else if (action === 'save-color') {
        const index = colorShelf.saved.indexOf(activeColor.value);
        if (index < 0 && colorShelf.saved.length >= 32) { setColorMessage('Saved colors are full (32). Remove one before saving another.'); return; }
        const previous = [...colorShelf.saved];
        if (index >= 0) colorShelf.saved.splice(index, 1); else colorShelf.saved.unshift(activeColor.value);
        const saved = persistColorShelf();
        if (!saved) colorShelf.saved = previous;
        paintColorPopover();
        if (!saved) setColorMessage('Saved colors could not be updated in this browser. Check local storage availability.');
      } else if (action === 'create-palette') {
        if (colorShelf.palettes.length >= 12) { setColorMessage('Color palettes are full (12). Remove a palette before creating another.'); return; }
        const name = await window.NEXUSDialogs.prompt('Create color palette',{label:'Palette name',value:'My palette',maxLength:32});
        if (!name?.trim()) return;
        const previous = structuredClone(colorShelf.palettes), previousGroup = paletteGroup, id = 'p' + Date.now().toString(36);
        colorShelf.palettes.push({ id, name: name.trim().slice(0, 32), colors: [activeColor.value] });
        paletteGroup = 'palette:' + id;
        const saved = persistColorShelf();
        if (!saved) { colorShelf.palettes = previous; paletteGroup = previousGroup; }
        paintColorPopover();
        if (!saved) setColorMessage('The palette could not be saved in this browser. Check local storage availability.');
      } else if (action === 'add-to-palette') {
        const palette = colorShelf.palettes.find(item => 'palette:' + item.id === paletteGroup);
        if (!palette || palette.colors.includes(activeColor.value)) return;
        if (palette.colors.length >= 48) { setColorMessage('This palette is full (48 colors). Remove a color before adding another.'); return; }
        const previous = [...palette.colors];
        palette.colors.push(activeColor.value);
        const saved = persistColorShelf();
        if (!saved) palette.colors = previous;
        paintColorPopover();
        if (!saved) setColorMessage('The color could not be added because local storage is unavailable.');
      } else if (action === 'delete-palette') {
        const index = colorShelf.palettes.findIndex(item => 'palette:' + item.id === paletteGroup);
        if (index < 0 || !(await window.NEXUSDialogs.confirm('Delete the color palette “' + colorShelf.palettes[index].name + '”?',{title:'Delete palette',confirmText:'Delete palette',danger:true}))) return;
        const previous = structuredClone(colorShelf.palettes), previousGroup = paletteGroup;
        colorShelf.palettes.splice(index, 1); paletteGroup = 'NEXUS';
        const saved = persistColorShelf();
        if (!saved) { colorShelf.palettes = previous; paletteGroup = previousGroup; }
        paintColorPopover();
        if (!saved) setColorMessage('The palette could not be deleted because local storage is unavailable.');
      } else if (action === 'copy' || action === 'copy-palette') {
        const value = action === 'copy-palette' ? activePaletteColors().map(([name, color]) => `${name}: ${color}`).join('\n') : button.dataset.valueFormat === 'rgb' ? colorToRgbText(activeColor.value) : button.dataset.valueFormat === 'hsl' ? colorToHslText(activeColor.value) : activeColor.value;
        try {
          if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser.');
          navigator.clipboard.writeText(value).then(() => setColorMessage(action === 'copy-palette' ? 'Palette copied to clipboard.' : `Copied ${value}`), () => setColorMessage('Clipboard access is unavailable in this browser.'));
        } catch { setColorMessage('Clipboard access is unavailable in this browser.'); }
      } else if (action === 'screen-pick') {
        if (!window.isSecureContext || typeof window.EyeDropper !== 'function') { setColorMessage('Screen color picking requires a supported browser and a secure context (HTTPS or localhost).'); return; }
        let request;
        try { request = new window.EyeDropper().open(); }
        catch (error) { setColorMessage(`Screen color sampling could not start: ${error?.message || error?.name || 'browser error'}`); return; }
        request.then(result => {
          const sampled = normalizeHex(result?.sRGBHex);
          if (!sampled) { setColorMessage('The browser returned an invalid screen color.'); return; }
          setPickerColor(sampled);
          setColorMessage(`Selected ${sampled} from the screen.`);
        }, error => {
          if (error?.name === 'AbortError') setColorMessage('Screen pick cancelled.');
          else if (error?.name === 'SecurityError' || error?.name === 'NotAllowedError') setColorMessage('The browser blocked screen sampling. Use HTTPS or localhost and allow the screen-pick prompt.');
          else if (error?.name === 'NotSupportedError') setColorMessage('This browser cannot sample screen colors. Use a supported browser or enter a color value.');
          else setColorMessage(`Screen color sampling failed${error?.name ? ` (${error.name})` : ''}. Try again or enter a color value.`);
        });
      }
    });
    popover.addEventListener('input', event => {
      if (!activeColor) return;
      const target = event.target;
      if (target.matches('[data-nexus-color-entry]')) {
        const value = parseColorText(target.value, target.dataset.nexusColorEntry);
        target.setAttribute('aria-invalid', String(!value));
        if (value) setPickerColor(value, { preserveField: target.dataset.nexusColorEntry });
      } else if (target.matches('[data-nexus-color-slider]')) {
        activeColor.hsv[Number(target.dataset.nexusColorSlider)] = Number(target.value);
        setPickerColor(hsvToHex(...activeColor.hsv), { hsv: [...activeColor.hsv] });
      }
    });
    popover.addEventListener('change', event => {
      const target = event.target;
      if (target.matches('[data-nexus-color-entry]')) {
        const value = parseColorText(target.value, target.dataset.nexusColorEntry);
        if (value) setPickerColor(value); else target.setAttribute('aria-invalid', 'true');
      }
    });
    popover.addEventListener('pointerdown', event => {
      const plane = event.target.closest('[data-nexus-color-plane]');
      if (!plane || !activeColor) return;
      activeColor.dragPointer = event.pointerId; plane.setPointerCapture?.(event.pointerId); updateColorPlane(event, plane); event.preventDefault();
    });
    popover.addEventListener('pointermove', event => { if (activeColor?.dragPointer === event.pointerId) updateColorPlane(event, popover.querySelector('[data-nexus-color-plane]')); });
    popover.addEventListener('pointerup', event => { if (activeColor?.dragPointer === event.pointerId) activeColor.dragPointer = null; });
    popover.addEventListener('pointercancel', event => { if (activeColor?.dragPointer === event.pointerId) activeColor.dragPointer = null; });
    popover.addEventListener('keydown', event => {
      const plane = event.target.closest('[data-nexus-color-plane]');
      if (!plane || !activeColor || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault(); const step = event.shiftKey ? 5 : 1;
      if (event.key === 'ArrowLeft') activeColor.hsv[1] -= step;
      if (event.key === 'ArrowRight') activeColor.hsv[1] += step;
      if (event.key === 'ArrowUp') activeColor.hsv[2] += step;
      if (event.key === 'ArrowDown') activeColor.hsv[2] -= step;
      activeColor.hsv[1] = Math.max(0, Math.min(100, activeColor.hsv[1])); activeColor.hsv[2] = Math.max(0, Math.min(100, activeColor.hsv[2]));
      setPickerColor(hsvToHex(...activeColor.hsv), { hsv: [...activeColor.hsv] });
    });
    return popover;
  };
  const setColorMessage = message => { const node = document.querySelector('[data-nexus-color-message]'); if (node) node.textContent = message; };
  const updateColorPlane = (event, plane) => {
    if (!activeColor || !plane) return;
    const rect = plane.getBoundingClientRect(); if (!rect.width || !rect.height) return;
    activeColor.hsv[1] = Math.round(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * 100);
    activeColor.hsv[2] = Math.round((1 - Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))) * 100);
    setPickerColor(hsvToHex(...activeColor.hsv), { hsv: [...activeColor.hsv] });
  };
  const shadeTintColors = base => [
    [0.8, 'Tint 5'], [0.64, 'Tint 4'], [0.48, 'Tint 3'], [0.32, 'Tint 2'], [0.16, 'Tint 1']
  ].map(([amount, label]) => [label, mixColor(base, '#FFFFFF', amount)])
    .concat([['Base', base]])
    .concat([[0.16, 'Shade 1'], [0.32, 'Shade 2'], [0.48, 'Shade 3'], [0.64, 'Shade 4'], [0.8, 'Shade 5']].map(([amount, label]) => [label, mixColor(base, '#000000', amount)]));
  const activePaletteColors = () => {
    if (!activeColor) return [];
    if (paletteGroup === 'Shades & Tints') return shadeTintColors(activeColor.value);
    if (paletteGroup === 'Recent') return colorShelf.recent.map(color => [color, color]);
    if (paletteGroup === 'Saved') return colorShelf.saved.map(color => [color, color]);
    if (paletteGroup.startsWith('palette:')) return (colorShelf.palettes.find(item => `palette:${item.id}` === paletteGroup)?.colors || []).map(color => [color, color]);
    return palettes[paletteGroup] || palettes.NEXUS;
  };
  const colorSwatchesMarkup = (rows, savedMode) => rows.length ? `<div class="nexus-color-swatches">${rows.map(([name, color]) => `<div class="nexus-color-swatch-cell"><button type="button" data-nexus-color-action="swatch" data-color="${color}" style="--swatch:${color}" aria-label="Use ${escapeHTML(name)} ${color}" title="${escapeHTML(name)} · ${color}"${activeColor.value === color ? ' aria-pressed="true"' : ''}><i aria-hidden="true"></i><span class="nexus-color-swatch-label">${escapeHTML(name)} ${color}</span></button>${savedMode ? `<button type="button" data-nexus-color-action="remove-saved" data-color="${color}" aria-label="Remove ${color} from saved colors"><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>` : ''}</div>`).join('')}</div>` : '<p class="nexus-color-empty">No colors here yet. Save one or create a palette.</p>';
  const setPickerColor = (value, options = {}) => {
    const hex = normalizeHex(value);
    if (!hex || !activeColor) return;
    const popover = document.getElementById('nexusColorPickerPopover');
    activeColor.value = hex;
    activeColor.hsv = Array.isArray(options.hsv) && options.hsv.length === 3
      ? [((Number(options.hsv[0]) % 360) + 360) % 360, Math.max(0, Math.min(100, Number(options.hsv[1]))), Math.max(0, Math.min(100, Number(options.hsv[2])))]
      : rgbToHsv(hex);
    activeColor.input.value = hex;
    const swatch = activeColor.trigger.querySelector('.nexus-color-swatch'), label = activeColor.trigger.querySelector('.nexus-color-hex');
    if (swatch) swatch.style.backgroundColor = hex;
    if (label) label.textContent = hex;
    popover?.querySelectorAll('[data-nexus-color-slider]').forEach(slider => { const readout=slider.parentElement?.querySelector('small'); if(readout)readout.textContent=slider.dataset.nexusColorSlider==='0'?`${Math.round(activeColor.hsv[0])}°`:`${Math.round(activeColor.hsv[Number(slider.dataset.nexusColorSlider)])}%`; });
    activeColor.trigger.setAttribute('aria-label', `${labelFor(activeColor.input)} color ${hex}`);
    const preview = popover?.querySelector('[data-nexus-color-preview]');
    if (preview) { preview.style.backgroundColor = hex; preview.querySelector('strong').textContent = hex; }
    const plane = popover?.querySelector('[data-nexus-color-plane]');
    if (plane) { plane.style.setProperty('--picker-hue', `${Math.round(activeColor.hsv[0])}`); const cursor = plane.querySelector('i'); cursor.style.left = `${activeColor.hsv[1]}%`; cursor.style.top = `${100 - activeColor.hsv[2]}%`; plane.setAttribute('aria-valuenow', String(Math.round(activeColor.hsv[1]))); plane.setAttribute('aria-valuetext', `Saturation ${Math.round(activeColor.hsv[1])} percent, brightness ${Math.round(activeColor.hsv[2])} percent`); }
    popover?.querySelectorAll('[data-nexus-color-slider]').forEach(slider => { slider.value = String(Math.round(activeColor.hsv[Number(slider.dataset.nexusColorSlider)])); if (slider.dataset.nexusColorSlider === '0') slider.style.setProperty('--hue', `${Math.round(activeColor.hsv[0])}`); const readout=slider.parentElement?.querySelector('small');if(readout)readout.textContent=slider.dataset.nexusColorSlider==='0'?`${Math.round(activeColor.hsv[0])}°`:`${Math.round(activeColor.hsv[Number(slider.dataset.nexusColorSlider)])}%`; });
    popover?.querySelectorAll('[data-nexus-color-entry]').forEach(field => { if (field.dataset.nexusColorEntry === options.preserveField) return; field.value = field.dataset.nexusColorEntry === 'hex' ? hex : field.dataset.nexusColorEntry === 'rgb' ? colorToRgbText(hex) : colorToHslText(hex); field.removeAttribute('aria-invalid'); });
    popover?.querySelectorAll('[data-nexus-color-action="swatch"]').forEach(swatchButton => { if (swatchButton.dataset.color === hex) swatchButton.setAttribute('aria-pressed','true'); else swatchButton.removeAttribute('aria-pressed'); });
    if (paletteGroup === 'Shades & Tints') { const grid=popover?.querySelector('[data-nexus-color-palette]'); if(grid)grid.innerHTML=colorSwatchesMarkup(activePaletteColors(),false); }
    const whiteRatio = contrastRatio(hex, '#FFFFFF'), blackRatio = contrastRatio(hex, '#111318'), contrast = popover?.querySelector('[data-nexus-color-contrast]');
    if (contrast) { const ink = blackRatio >= whiteRatio ? '#111318' : '#FFFFFF', ratio = Math.max(whiteRatio, blackRatio); contrast.style.setProperty('--contrast-sample', ink); contrast.textContent = `Text on this color: ${ink} · ${ratio.toFixed(2)}:1 contrast`; contrast.dataset.wcag = ratio >= 4.5 ? 'pass' : 'review'; }
    const save = popover?.querySelector('[data-nexus-color-action="save-color"]');
    if (save) { const saved = colorShelf.saved.includes(hex); save.setAttribute('aria-pressed', String(saved)); save.textContent = saved ? '★ Saved color' : '☆ Save color'; }
    fire(activeColor.input, 'input');
  };
  const paintColorPopover = () => {
    if (!activeColor) return;
    const popover = colorPopover();
    const groups = colorShelfGroups();
    const rows = activePaletteColors();
    const savedMode = paletteGroup === 'Saved';
    const colors = colorSwatchesMarkup(rows, savedMode);
    const [h, s, v] = activeColor.hsv;
    const customPalette = paletteGroup.startsWith('palette:');
    popover.innerHTML = `<header class="nexus-color-head"><div><strong>Choose a color</strong><small>${escapeHTML(labelFor(activeColor.input))}</small></div><div class="nexus-color-head-actions"><button type="button" class="nexus-color-close icon-button" data-nexus-color-action="cancel" aria-label="Close color picker"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5.5 5.5 9 9m0-9-9 9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div></header><div class="nexus-color-main"><div class="nexus-color-plane" data-nexus-color-plane role="slider" tabindex="0" aria-label="Saturation and brightness" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(s)}" aria-valuetext="Saturation ${Math.round(s)} percent, brightness ${Math.round(v)} percent" style="--picker-hue:${Math.round(h)}"><i style="left:${s}%;top:${100 - v}%"></i></div><label class="nexus-color-hue-field"><span>Hue</span><input data-nexus-color-slider="0" type="range" min="0" max="360" value="${Math.round(h)}" aria-label="Hue"><small>${Math.round(h)}°</small></label><label class="nexus-color-slider-field"><span>Saturation</span><input data-nexus-color-slider="1" type="range" min="0" max="100" value="${Math.round(s)}" aria-label="Saturation"><small>${Math.round(s)}%</small></label><label class="nexus-color-slider-field"><span>Brightness</span><input data-nexus-color-slider="2" type="range" min="0" max="100" value="${Math.round(v)}" aria-label="Brightness"><small>${Math.round(v)}%</small></label></div><div class="nexus-color-value-row"><div class="nexus-color-live-preview" data-nexus-color-preview style="background:${activeColor.value}"><strong>${activeColor.value}</strong></div><div class="nexus-color-value-fields"><label>HEX<input data-nexus-color-entry="hex" value="${activeColor.value}" maxlength="7" spellcheck="false" aria-label="HEX color"></label><label>RGB<input data-nexus-color-entry="rgb" value="${colorToRgbText(activeColor.value)}" spellcheck="false" aria-label="RGB color"></label><label>HSL<input data-nexus-color-entry="hsl" value="${colorToHslText(activeColor.value)}" spellcheck="false" aria-label="HSL color"></label></div></div><div class="nexus-color-tool-row"><button type="button" class="button button-small" data-nexus-color-action="screen-pick" ${window.isSecureContext && typeof window.EyeDropper === 'function' ? '' : 'disabled title="Screen picking requires a supported browser and HTTPS or localhost."'}>${window.isSecureContext && typeof window.EyeDropper === 'function' ? 'Pick from screen' : 'Screen picker unavailable'}</button><button type="button" class="button button-small" data-nexus-color-action="save-color" aria-pressed="${colorShelf.saved.includes(activeColor.value)}">${colorShelf.saved.includes(activeColor.value) ? '★ Saved color' : '☆ Save color'}</button><button type="button" class="button button-small" data-nexus-color-action="create-palette">New palette</button>${customPalette ? '<button type="button" class="button button-small" data-nexus-color-action="add-to-palette">Add color</button><button type="button" class="button button-small button-danger" data-nexus-color-action="delete-palette">Delete palette</button>' : ''}<button type="button" class="button button-small" data-nexus-color-action="copy-palette">Copy palette</button></div><div class="nexus-color-copy-row"><button type="button" data-nexus-color-action="copy" data-value-format="hex">Copy HEX</button><button type="button" data-nexus-color-action="copy" data-value-format="rgb">Copy RGB</button><button type="button" data-nexus-color-action="copy" data-value-format="hsl">Copy HSL</button></div><div class="nexus-color-contrast" data-nexus-color-contrast></div><nav class="nexus-color-tabs" aria-label="Color palettes">${groups.map(group => { const id = group.startsWith('palette:') ? group : group; const label = group.startsWith('palette:') ? colorShelf.palettes.find(item => `palette:${item.id}` === group)?.name || 'Palette' : group; return `<button type="button" data-nexus-color-action="group" data-group="${escapeHTML(id)}" aria-pressed="${paletteGroup === group}">${escapeHTML(label)}</button>`; }).join('')}</nav><div class="nexus-color-palette-heading"><strong>${escapeHTML(paletteGroup.startsWith('palette:') ? colorShelf.palettes.find(item => `palette:${item.id}` === paletteGroup)?.name || 'Palette' : paletteGroup)}</strong><small>${rows.length} colors</small></div> <div data-nexus-color-palette>${colors}</div><p class="nexus-color-message" data-nexus-color-message aria-live="polite">Theme controls store solid colors; partially transparent RGBA and HSLA values are not supported.</p><footer class="nexus-color-foot"><button type="button" class="button button-quiet button-small" data-nexus-color-action="cancel">Cancel</button><button type="button" class="button button-primary button-small" data-nexus-color-action="apply">Use color</button></footer>`;
    popover.classList.remove('hidden');
    positionPopover(popover, activeColor.trigger);
    setPickerColor(activeColor.value);
  };
  const closeColorPicker = (commit, restoreFocus = false) => {
    const popover = document.getElementById('nexusColorPickerPopover');
    const current = activeColor;
    if (!current) return;
    if (commit) {
      fire(current.input, 'change');
      const previousRecent = [...colorShelf.recent]; colorShelf.recent = [current.value, ...colorShelf.recent.filter(color => color !== current.value)].slice(0, 12); if (!persistColorShelf()) colorShelf.recent = previousRecent;
    } else {
      current.input.value = current.start;
      current.trigger.querySelector('.nexus-color-swatch').style.backgroundColor = current.start;
      current.trigger.querySelector('.nexus-color-hex').textContent = current.start;
      fire(current.input, 'input');
    }
    current.trigger?.setAttribute('aria-expanded','false');
    activeColor = null;
    popover?.classList.add('hidden');
    if (restoreFocus && current.trigger?.isConnected) requestAnimationFrame(() => current.trigger.focus({ preventScroll: true }));
  };
  const openColorPicker = (input, trigger) => {
    if (activeDate) closeDatePicker(false);
    if (activeTime) closeTimePicker(false);
    if (activeColor) closeColorPicker(false);
    const value = normalizeHex(input.value) || '#4C68ED';
    activeColor = { input, trigger, value, start: value, hsv: rgbToHsv(value) };
    trigger.setAttribute('aria-expanded','true');
    paletteGroup = 'NEXUS';
    paintColorPopover();
    colorPopover().querySelector('[data-nexus-color-entry="hex"]')?.focus({ preventScroll: true });
  };

  const enhanceInputs = root => {
    if (!root?.querySelectorAll) return;
    const dates = [...root.querySelectorAll(`${DATE_SELECTOR}:not([data-nexus-date-enhanced])`)];
    if (root.matches?.(`${DATE_SELECTOR}:not([data-nexus-date-enhanced])`)) dates.unshift(root);
    dates.forEach(input => {
      input.dataset.nexusDateEnhanced = 'true';
      const wrapper = document.createElement('span');
      wrapper.className = 'nexus-date-control';
      input.parentNode.insertBefore(wrapper, input);
      wrapper.append(input);
      input.classList.add('nexus-date-native');
      input.setAttribute('aria-hidden', 'true');
      input.tabIndex = -1;
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'nexus-date-trigger';
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.setAttribute('aria-label', `${labelFor(input)}: ${input.value ? input.value.replace('T', ' ') : 'choose date'}`);
      trigger.innerHTML = `<span class="nexus-date-icon" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><rect x="3" y="5" width="14" height="12" rx="2.5" stroke="currentColor" stroke-width="1.5"/><path d="M6.5 3.5v3M13.5 3.5v3M3 8.5h14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></span><span class="nexus-date-value">${escapeHTML(input.value ? (input.type === 'datetime-local' ? `${displayDate(input.value.slice(0, 10))} · ${readTime(input.value)?.[1]}:${readTime(input.value)?.[2]}` : displayDate(input.value)) : 'Choose date')}</span><span class="nexus-date-chevron" aria-hidden="true">⌄</span>`;
      wrapper.append(trigger);
      trigger.disabled = input.disabled;
      trigger.setAttribute('aria-expanded', 'false');
      trigger.addEventListener('click', () => openDatePicker(input, trigger));
      input.addEventListener('input', () => syncDateTrigger(input, trigger));
      input.addEventListener('change', () => syncDateTrigger(input, trigger));
    });
    const times = [...root.querySelectorAll(`${TIME_SELECTOR}:not([data-nexus-time-enhanced])`)];
    if (root.matches?.(`${TIME_SELECTOR}:not([data-nexus-time-enhanced])`)) times.unshift(root);
    times.forEach(input => {
      input.dataset.nexusTimeEnhanced = 'true';
      const wrapper = document.createElement('span');
      wrapper.className = 'nexus-time-control';
      input.parentNode.insertBefore(wrapper, input);
      wrapper.append(input);
      input.classList.add('nexus-time-native');
      input.setAttribute('aria-hidden', 'true');
      input.tabIndex = -1;
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'nexus-time-trigger';
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.setAttribute('aria-required', String(input.required));
      trigger.innerHTML = '<span class="nexus-time-icon" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5"/><path d="M10 5.5V10l3 1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="nexus-time-value"></span><span class="nexus-time-chevron" aria-hidden="true">⌄</span>';
      wrapper.append(trigger);
      syncTimeTrigger(input, trigger);
      trigger.addEventListener('click', () => activeTime?.trigger === trigger ? closeTimePicker(true) : openTimePicker(input, trigger));
      input.addEventListener('input', () => syncTimeTrigger(input, trigger));
      input.addEventListener('change', () => syncTimeTrigger(input, trigger));
    });
    const colors = [...root.querySelectorAll(`${COLOR_SELECTOR}:not([data-nexus-color-enhanced])`)];
    if (root.matches?.(`${COLOR_SELECTOR}:not([data-nexus-color-enhanced])`)) colors.unshift(root);
    colors.forEach(input => {
      input.dataset.nexusColorEnhanced = 'true';
      const wrapper = document.createElement('span');
      wrapper.className = 'nexus-color-control';
      input.parentNode.insertBefore(wrapper, input);
      wrapper.append(input);
      input.classList.add('nexus-color-native');
      input.setAttribute('aria-hidden', 'true');
      input.tabIndex = -1;
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'nexus-color-trigger';
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.setAttribute('aria-label', `${labelFor(input)} color ${input.value}`);
      trigger.innerHTML = `<span class="nexus-color-swatch" style="background:${escapeHTML(input.value)}"></span><span class="nexus-color-hex">${escapeHTML(input.value.toUpperCase())}</span><span aria-hidden="true">⌄</span>`;
      wrapper.append(trigger);
      trigger.disabled = input.disabled;
      trigger.addEventListener('click', () => openColorPicker(input, trigger));
      input.addEventListener('input', () => {
        if (!trigger.isConnected) return;
        trigger.querySelector('.nexus-color-swatch').style.backgroundColor = input.value;
        trigger.querySelector('.nexus-color-hex').textContent = input.value.toUpperCase();
        trigger.setAttribute('aria-label', `${labelFor(input)} color ${input.value.toUpperCase()}`);
      });
    });
  };

  const updateCustomThemePreview = form => {
    const preview = form?.querySelector('#customThemePreview');
    if (!preview) return;
    const values = Object.fromEntries([...form.querySelectorAll('[data-theme-key]')].map(input => [input.dataset.themeKey, input.value]));
    const variables = { background: 'bg', surface: 'surface', panel: 'panel', sidebar: 'sidebar', header: 'header', text: 'text', textSecondary: 'text-secondary', textMuted: 'muted', border: 'border', primary: 'accent', secondary: 'secondary', accentSoft: 'accent-soft', green: 'green', greenSoft: 'green-soft', amber: 'amber', amberSoft: 'amber-soft', red: 'red', redSoft: 'red-soft', purple: 'purple' };
    Object.entries(variables).forEach(([key, variable]) => { if (values[key]) preview.style.setProperty(`--preview-${variable}`, values[key]); });
    if (values.primary) preview.style.setProperty('--preview-accent-ink', contrastTextFor(values.primary));
    const radius = form.querySelector('#customThemeRadius')?.value;
    if (radius) preview.style.setProperty('--preview-radius', `${radius}px`);
    preview.classList.toggle('no-shadow', !form.querySelector('#customThemeShadow')?.checked);
    const name = form.querySelector('#customThemeName')?.value.trim();
    const nameNode = preview.querySelector('[data-preview-theme-name]');
    if (nameNode) nameNode.textContent = name || 'Your custom theme';
  };

  document.addEventListener('input', event => {
    if (event.target.closest?.('#customThemeForm')) updateCustomThemePreview(event.target.closest('#customThemeForm'));
  });
  document.addEventListener('change', event => {
    if (event.target.closest?.('#customThemeForm')) updateCustomThemePreview(event.target.closest('#customThemeForm'));
  });
  document.addEventListener('pointerdown', event => {
    const date = document.getElementById('nexusDatePickerPopover');
    if (activeDate && !date?.contains(event.target) && !activeDate.trigger.contains(event.target)) closeDatePicker();
    const time = document.getElementById('nexusTimePickerPopover');
    if (activeTime && !time?.contains(event.target) && !activeTime.trigger.contains(event.target)) closeTimePicker();
  });
  document.addEventListener('click', event => {
    const color = document.getElementById('nexusColorPickerPopover');
    if (activeColor && !color?.contains(event.target) && !activeColor.trigger.contains(event.target)) closeColorPicker(true);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && activeDate) { event.preventDefault(); event.stopImmediatePropagation(); closeDatePicker(true); return; }
    if (event.key === 'Escape' && activeTime) { event.preventDefault(); event.stopImmediatePropagation(); closeTimePicker(true); return; }
    if (event.key === 'Escape' && activeColor) { event.preventDefault(); event.stopImmediatePropagation(); closeColorPicker(false, true); return; }
    if (!activeDate || !event.target.closest?.('#nexusDatePickerPopover')) return;
    const dayButton = event.target.closest?.('.nexus-date-day');
    if (!dayButton || dayButton.disabled) return;
    const key = dayButton.dataset.date;
    const date = new Date(key + 'T12:00:00');
    let offset = null;
    if (event.key === 'ArrowLeft') offset = -1;
    else if (event.key === 'ArrowRight') offset = 1;
    else if (event.key === 'ArrowUp') offset = -7;
    else if (event.key === 'ArrowDown') offset = 7;
    else if (event.key === 'Home') offset = -date.getDay();
    else if (event.key === 'End') offset = 6 - date.getDay();
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      const amount = (event.key === 'PageDown' ? 1 : -1) * (event.shiftKey ? 12 : 1);
      const targetMonth = new Date(date.getFullYear(), date.getMonth() + amount, 1);
      const targetDay = Math.min(date.getDate(), new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate());
      date.setFullYear(targetMonth.getFullYear(), targetMonth.getMonth(), targetDay);
      offset = 0;
    } else if (event.key === 'Enter' && activeDate.input.type === 'datetime-local') {
      event.preventDefault(); commitDatePicker(true); return;
    } else return;
    event.preventDefault();
    if (offset !== 0 && offset !== null) date.setDate(date.getDate() + offset);
    const next = localDateKey(date);
    if (!dateWithinLimits(activeDate.input, next)) return;
    activeDate.selected = next;
    activeDate.focusDate = next;
    activeDate.view = new Date(date.getFullYear(), date.getMonth(), 1);
    paintDatePopover(true);
  });
  window.addEventListener('resize', () => {
    if (activeDate) positionPopover(datePopover(), activeDate.trigger);
    if (activeTime) positionPopover(timePopover(), activeTime.trigger);
    if (activeColor) positionPopover(colorPopover(), activeColor.trigger);
  });
  document.addEventListener('scroll', () => {
    if (activeDate) positionPopover(datePopover(), activeDate.trigger);
    if (activeTime) positionPopover(timePopover(), activeTime.trigger);
    if (activeColor) positionPopover(colorPopover(), activeColor.trigger);
  }, true);

  const observer = new MutationObserver(records => {
    // Rendering a page can insert several nested fragments at once. Reduce each
    // batch to its outermost added roots, and ignore the wrappers/popovers this
    // script creates. Otherwise wrapping a control queues another subtree scan
    // for every input and can stall large pages such as Date & Time tools.
    const roots = new Set();
    for (const record of records) for (const node of record.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE || node.closest?.('.nexus-date-control,.nexus-time-control,.nexus-color-control,#nexusDatePickerPopover,#nexusTimePickerPopover,#nexusColorPickerPopover')) continue;
      if (node.matches?.('.nexus-date-control,.nexus-time-control,.nexus-color-control,#nexusDatePickerPopover,#nexusTimePickerPopover,#nexusColorPickerPopover')) continue;
      if ([...roots].some(root => root === node || root.contains(node))) continue;
      for (const root of [...roots]) if (node.contains(root)) roots.delete(root);
      roots.add(node);
    }
    for (const root of roots) enhanceInputs(root);
    const form = document.getElementById('customThemeForm');
    if (form && !form.dataset.nexusPreviewBound) {
      form.dataset.nexusPreviewBound = 'true';
      updateCustomThemePreview(form);
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  enhanceInputs(document);
})();
