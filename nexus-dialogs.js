/* Small site-owned dialogs for prompts and confirmations. */
(() => {
  let host = null;
  let active = null;

  const ensureHost = () => {
    if (host?.isConnected) return host;
    host = document.createElement('div');
    host.id = 'nexusDialogHost';
    document.body.append(host);
    return host;
  };

  const close = value => {
    if (!active) return;
    const pending = active;
    active = null;
    pending.keyHandler && document.removeEventListener('keydown', pending.keyHandler, true);
    pending.host.replaceChildren();
    pending.host.classList.remove('is-open');
    pending.resolve(value);
    pending.returnFocus?.isConnected && pending.returnFocus.focus({ preventScroll: true });
  };

  const show = ({ kind, title, message = '', label = '', value = '', placeholder = '',
    maxLength = 160, multiline = false, confirmText = 'Continue', cancelText = 'Cancel',
    danger = false, inputType = 'text' }) => new Promise(resolve => {
    if (active) close(null);
    const dialogHost = ensureHost();
    const returnFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'nexus-dialog-backdrop';
    const dialog = document.createElement('section');
    dialog.className = 'nexus-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'nexusDialogTitle');
    const heading = document.createElement('h2');
    heading.id = 'nexusDialogTitle';
    heading.textContent = title;
    dialog.append(heading);
    if (message) {
      const description = document.createElement('p');
      description.className = 'nexus-dialog-message';
      description.textContent = message;
      dialog.append(description);
    }
    let field = null;
    if (kind === 'prompt') {
      const fieldLabel = document.createElement('label');
      fieldLabel.className = 'nexus-dialog-field-label';
      fieldLabel.textContent = label || title;
      field = multiline ? document.createElement('textarea') : document.createElement('input');
      if (!multiline) field.type = inputType;
      field.className = multiline ? 'textarea-control nexus-dialog-field' : 'input-control nexus-dialog-field';
      field.value = value;
      field.placeholder = placeholder;
      field.maxLength = maxLength;
      fieldLabel.append(field);
      dialog.append(fieldLabel);
    }
    const actions = document.createElement('div');
    actions.className = 'nexus-dialog-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'button button-quiet';
    cancel.textContent = cancelText;
    cancel.addEventListener('click', () => close(null));
    const submit = document.createElement('button');
    submit.type = 'button';
    submit.className = danger ? 'button button-danger' : 'button button-primary';
    submit.textContent = confirmText;
    submit.addEventListener('click', () => close(kind === 'prompt' ? field.value : true));
    actions.append(cancel, submit);
    dialog.append(actions);
    overlay.append(dialog);
    overlay.addEventListener('pointerdown', event => {
      if (event.target === overlay) close(null);
    });
    const keyHandler = event => {
      if (!active || active.host !== dialogHost) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(null);
      } else if (event.key === 'Enter' && (!multiline || event.ctrlKey || event.metaKey)) {
        if (event.target === field || kind === 'confirm') {
          event.preventDefault();
          submit.click();
        }
      } else if (event.key === 'Tab') {
        const controls = [...dialog.querySelectorAll('input,textarea,button')].filter(node => !node.disabled);
        if (!controls.length) return;
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    active = { host: dialogHost, resolve, returnFocus, keyHandler };
    dialogHost.replaceChildren(overlay);
    dialogHost.classList.add('is-open');
    document.addEventListener('keydown', keyHandler, true);
    requestAnimationFrame(() => {
      (field || submit).focus({ preventScroll: true });
      field?.select?.();
    });
  });

  window.NEXUSDialogs = Object.freeze({
    prompt: (title, options = {}) => show({ kind: 'prompt', title, ...options }),
    confirm: (message, options = {}) => show({ kind: 'confirm', title: options.title || 'Please confirm', message, ...options })
  });
})();
