// Counts the time ApplyKit is really on screen. A story is due every 30 minutes of it,
// Chiku's friends and Billudi taking turns. Shared by all tabs and kept after a refresh.
const KEY = 'applykit_story';
const EVERY = 30 * 60; // seconds
const TICK = 5;

let kept = { seconds: 0, at: 0, next: 'friends' }; // used when storage is blocked

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Number.isFinite(saved.seconds) && Number.isFinite(saved.at)) kept = saved;
  } catch {
    // Keep this tab's own count.
  }
  return kept;
}

function write(value) {
  kept = value;
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Not remembered.
  }
}

// Calls back with { wait, next } now and then: seconds until the next story, and which one it is.
export function watchStoryClock(counts, onTick) {
  const tick = () => {
    const now = Date.now();
    const s = read();
    if (counts()) {
      // Two windows side by side share `at`, so the same seconds are not counted twice.
      const passed = Math.min(TICK, Math.max(0, (now - s.at) / 1000));
      write({ ...s, at: now, seconds: Math.min(EVERY, s.seconds + passed) });
    }
    onTick({ wait: EVERY - kept.seconds, next: kept.next });
  };
  tick();
  const timer = setInterval(tick, TICK * 1000);
  return () => clearInterval(timer);
}

const restart = (played) => write({ seconds: 0, at: Date.now(), next: played === 'friends' ? 'billudi' : 'friends' });

// The user started this story, so the count begins again from zero.
export const orderStory = (name) => restart(name);

// Starts the count again. Returns null when another window has just played this story.
export function takeStory() {
  const { seconds, next } = read();
  if (EVERY - seconds > 200) return null;
  restart(next);
  return next;
}
