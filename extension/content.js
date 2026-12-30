(() => {
  if (window.__applykitDrop) return;
  window.__applykitDrop = true;

  let origin = null;
  let dragging = false;
  let synthetic = false;

  chrome.runtime.sendMessage({ type: 'origin' }).then((r) => {
    origin = r?.origin || null;
    dragging = Boolean(r?.dragging);
  }).catch(() => {});

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'dragging') dragging = msg.on;
  });
  chrome.storage.onChanged.addListener((c) => {
    if (c.origin) origin = c.origin.newValue;
  });

  const isApplyKit = () => origin && location.origin === origin;

  window.addEventListener('dragstart', (e) => {
    if (!isApplyKit()) return;
    const card = e.target instanceof Element ? e.target.closest('[data-applykit-file]') : null;
    if (!card) return;
    chrome.runtime.sendMessage({
      type: 'drag-start',
      file: { id: card.dataset.applykitFile, name: card.dataset.applykitName, mime: card.dataset.applykitMime },
    }).catch(() => {});
  }, true);

  window.addEventListener('dragend', () => {
    if (isApplyKit()) chrome.runtime.sendMessage({ type: 'drag-end' }).catch(() => {});
  }, true);

  // ApplyKit marks links that should open in their own window. Without the extension they open in a tab.
  window.addEventListener('click', (e) => {
    if (!isApplyKit() || e.button !== 0 || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return;
    const link = e.target instanceof Element ? e.target.closest('a[data-applykit-window]') : null;
    if (!link || !chrome.runtime?.id) return;
    e.preventDefault();
    const { availLeft, availTop, availWidth, availHeight } = window.screen;
    chrome.runtime.sendMessage({
      type: 'open-window',
      url: link.href,
      screen: { left: availLeft, top: availTop, width: availWidth, height: availHeight },
    }).catch(() => {});
  }, true);

  const active = (e) => dragging && !synthetic && !isApplyKit() && e.isTrusted;

  const accept = (e) => {
    if (!active(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  };
  window.addEventListener('dragenter', accept, true);
  window.addEventListener('dragover', accept, true);

  window.addEventListener('drop', async (e) => {
    if (!active(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    dragging = false;
    const target = e.composedPath()[0] instanceof Element ? e.composedPath()[0] : document.elementFromPoint(e.clientX, e.clientY);
    const { clientX, clientY } = e;
    const res = await chrome.runtime.sendMessage({ type: 'get-file' }).catch(() => ({ error: 'Extension was reloaded. Refresh this page.' }));
    if (!res?.file) return toast(res?.error || 'Could not load the document.', true);
    const { name, mime, data } = res.file;
    const bin = atob(data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], name, { type: mime });
    const ok = attach(target, file, clientX, clientY);
    toast(ok ? `Attached ${name}` : 'Drop the document on an upload box.', !ok);
  }, true);

  function fileTransfer(file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    return dt;
  }

  function findInput(el) {
    for (let node = el, depth = 0; node && node !== document.body && depth < 8; node = node.parentElement, depth++) {
      if (node.matches?.('input[type=file]')) return node;
      if (node.tagName === 'LABEL' && node.control?.type === 'file') return node.control;
      if (node.tagName === 'FORM') return null;
      const inputs = node.querySelectorAll?.('input[type=file]') || [];
      if (inputs.length === 1) {
        // Only accept a container that looks like one upload field.
        const others = node.querySelectorAll('input:not([type=file]):not([type=hidden]), textarea, select').length;
        return others === 0 ? inputs[0] : null;
      }
      if (inputs.length > 1) return null;
    }
    return null;
  }

  function fire(type, el, dt, x, y) {
    const ev = new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt, clientX: x, clientY: y });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  }

  function attach(target, file, x, y) {
    if (!target) return false;
    synthetic = true;
    try {
      const input = findInput(target);
      if (input) {
        input.files = fileTransfer(file).files;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      const dt = fileTransfer(file);
      fire('dragenter', target, dt, x, y);
      fire('dragover', target, dt, x, y);
      return fire('drop', target, dt, x, y);
    } finally {
      synthetic = false;
    }
  }

  function toast(text, bad) {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);padding:8px 14px;border-radius:8px;font:13px system-ui,sans-serif;color:#fff;background:${bad ? '#c92a2a' : '#1b1f2a'}`;
    (document.body || document.documentElement).appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }
})();
