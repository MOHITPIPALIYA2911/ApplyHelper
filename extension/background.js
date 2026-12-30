const DEFAULT_ORIGIN = 'https://applyhelper.onrender.com';
let pending = null;

async function getOrigin() {
  const { origin } = await chrome.storage.local.get('origin');
  return origin || DEFAULT_ORIGIN;
}

function broadcast(message) {
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) chrome.tabs.sendMessage(tab.id, message).catch(() => {});
  });
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function loadFile(origin, { id, name, mime }) {
  const res = await fetch(`${origin}/api/files/${encodeURIComponent(id)}`, { credentials: 'include' });
  if (!res.ok) throw new Error(res.status === 401 ? 'Log in to ApplyKit again.' : 'Could not load the document.');
  return { name, mime, data: toBase64(await res.arrayBuffer()) };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'origin') {
    getOrigin().then((origin) => reply({ origin, dragging: Boolean(pending) }));
    return true;
  }
  if (msg.type === 'drag-start') {
    getOrigin().then((origin) => {
      if (sender.origin !== origin) return;
      const file = loadFile(origin, msg.file);
      file.catch(() => {});
      pending = { file, at: Date.now() };
      broadcast({ type: 'dragging', on: true });
    });
    return;
  }
  if (msg.type === 'drag-end') {
    const current = pending;
    setTimeout(() => {
      if (pending === current) {
        pending = null;
        broadcast({ type: 'dragging', on: false });
      }
    }, 1500);
    return;
  }
  if (msg.type === 'open-window') {
    getOrigin().then((origin) => {
      if (sender.origin !== origin || !/^https?:\/\//i.test(msg.url)) return;
      const { left, top, width, height } = msg.screen;
      const half = Math.floor(width / 2);
      // Right half of the screen, so ApplyKit can stay visible on the left.
      return chrome.windows
        .create({ url: msg.url, focused: true, left: left + half, top, width: width - half, height })
        .catch(() => chrome.windows.create({ url: msg.url, focused: true }));
    });
    return;
  }
  if (msg.type === 'get-file') {
    if (!pending || Date.now() - pending.at > 120000) {
      reply({ error: 'No document is being dragged.' });
      return;
    }
    pending.file.then((file) => reply({ file }), (err) => reply({ error: err.message }));
    return true;
  }
});
