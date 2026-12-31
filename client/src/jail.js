// Whether Chiku is locked up. Remembered in this browser, also after a refresh, until logout.
const KEY = 'applykit_jail';
const MEOW_KEY = 'applykit_meow'; // time of the last meow, shared by all tabs
const MEOW_EVERY = 5 * 60 * 1000;
const listeners = new Set();

const read = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false; // storage is blocked: it lasts until the page is reloaded
  }
};
let jailed = read();

function change(value) {
  if (value === jailed) return;
  jailed = value;
  listeners.forEach((fn) => fn());
}

export const isJailed = () => jailed;

let lastMeow = Date.now();

function saveMeow(time) {
  lastMeow = time;
  try {
    localStorage.setItem(MEOW_KEY, String(time));
  } catch {
    // Not remembered.
  }
}

// True once every 5 minutes, in one tab only.
export function meowDue() {
  let last = lastMeow;
  try {
    last = Number(localStorage.getItem(MEOW_KEY)) || last;
  } catch {
    // Use this tab's own time.
  }
  if (Date.now() - last < MEOW_EVERY) return false;
  saveMeow(Date.now());
  return true;
}

export function setJailed(value) {
  if (value) saveMeow(Date.now());
  try {
    if (value) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // Not remembered.
  }
  change(value);
}

export function onJail(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Another tab locked it up or freed it. The key is null when the whole storage was cleared.
window.addEventListener('storage', (e) => (e.key === KEY || e.key === null) && change(read()));
