import { BOX, drawBuddy } from './buddyDraw.js';
import { clearestX, clearX, isClear, textBoxes } from './clearWay.js';
import { isJailed, onJail } from './jail.js';
import { makeNinjas } from './ninjas.js';
import { makeStories, WALK } from './stories.js';
import { orderStory, takeStory, watchStoryClock } from './storyClock.js';

// Everything is in viewport pixels. (x, y) is the point between the feet.
const GRAVITY = 900;
const HEIGHT = 20;
const JUMP_UP = 75;
const CARDS = '.bcard, .doc-card, .section, .item, .companies > .card, .companies > input, .auth, .profile-card';
const BARS = '.board-foot, .savebar';

const NAME = 'Chiku';
const GIRL_NAME = 'Billudi';
// Every 8th hover, with the first name of whoever is logged in: "Dayali gay, ...".
let userName = '';
export const setBuddyUser = (name = '') => {
  const first = name.trim().split(/\s+/)[0];
  userName = first.charAt(0).toUpperCase() + first.slice(1);
};
const forgot = () => `${userName ? `${userName}li gay` : 'Gay'}, tane maru naam yaad nahi rehtu?`;

// Its day is made of rounds, five in 8 minutes: a nap, then sitting and playing. In seconds.
const SIT = 10;
// How active it is, chosen from the jail menu and remembered in this browser.
export const LEVELS = {
  lazy: { label: 'Lazy', nap: [80, 100], play: 12 },
  normal: { label: 'Normal', nap: [50, 70], play: 26 },
  hyper: { label: 'Hyper', nap: [10, 15], play: 70 },
};
const LEVEL_KEY = 'applykit_active';
let level = 'normal';
try {
  const saved = localStorage.getItem(LEVEL_KEY);
  if (Object.hasOwn(LEVELS, saved)) level = saved;
} catch {
  // Storage is blocked: stay normal.
}
export const readLevel = () => level;
function saveLevel(value) {
  level = value;
  try {
    localStorage.setItem(LEVEL_KEY, value);
  } catch {
    // Not remembered.
  }
}
const ROPE_EVERY = 430; // about once in 8 minutes
const LADDER_EVERY = [140, 185]; // two or three times in 8 minutes

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const LAUGH = 2.8; // seconds
const HITS = 10; // this many hits
const HITS_WITHIN = 15; // in this many seconds bring its friends
const LADDER_TIP = 0.6; // seconds the ladder takes to fall over
const LADDER_REST = 2; // seconds it then lies on the lowest surface
let laughNow = () => {};
let whereNow = () => null;
let order = null;

// Makes the creature laugh and say something in a bubble.
export const buddyLaugh = (text) => laughNow(text);

// The middle of the creature, or null when it is not on the page.
export const buddyAt = () => whereNow();

// What it does once it is let out of jail: { story }, { behaviour } or { level }.
export const buddyOrder = (value) => {
  order = value;
};

export function startBuddy(canvas, rope, bubble, ladderEl) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

  const ctx = canvas.getContext('2d');
  const pointer = { x: -999, y: -999 };
  const aim = { x: 0, y: 0 }; // the mouse, or the last touch
  let hitTimes = [];
  const ninjas = makeNinjas(canvas.parentElement, aim, {
    // The card under the pointer shakes with every blast.
    onBoom: () => nudge(document.elementFromPoint(aim.x, aim.y)?.closest(CARDS), ['translate(4px, -2px)', 'translate(-4px, 2px)', 'translate(3px, 1px)', 'translate(-2px, -1px)'], 320),
    onEnd: () => {
      if (on && !isJailed()) go('dance', 2.5);
    },
  });
  let state = 'air';
  let t = 0; // seconds in this state
  let dur = 0;
  let next = null; // what to do when this state ends
  let x = rand(0.3, 0.7) * window.innerWidth;
  let y = 50;
  let vx = 0;
  let vy = 0;
  let dir = 1;
  let on = null; // { el } it stands on, el is null for the bottom of the window
  let ox = 0; // position along that element
  let walk = null;
  let climb = null;
  let grab = null; // card side to catch while jumping
  let ignore; // element to fall through
  let fallFrom = y;
  let ropeTop = 0;
  let hurtUntil = 0;
  let ink = '#000';
  let inkAt = -1;
  let clock = 0;
  let sayUntil = 0;
  let speaker = null; // who the bubble belongs to, null for Chiku
  let laughUntil = 0;
  let hovering = false;
  let hoveringGirl = false;
  let due = { wait: Infinity, next: 'friends' }; // the next story
  let hovers = 0;
  let round = { start: 0, sleep: rand(...LEVELS[level].nap), sit: SIT, play: LEVELS[level].play }; // seconds left of each
  let ordered = null; // a story the user asked for
  let wish = null; // { name, until }: a move that needs the right cards around it
  let awakeUntil = rand(4, 8); // no nap before this time
  let ropeAt = rand(60, 300); // not before this time
  let ladderAt = rand(20, 80);
  let ladder = null; // { x, y, base, target, height, side, fallen, vy, rest }: fallen counts seconds since it was let go
  let page = window.location.pathname;
  let pageHead = document.querySelector('.app-head'); // comes and goes with login

  // ---------- surfaces ----------
  const head = () => document.querySelector('.app-head');
  const headBottom = () => head()?.getBoundingClientRect().bottom ?? 0;

  function surface(el) {
    if (!el) return { el: null, left: 0, right: window.innerWidth, y: window.innerHeight };
    const r = el.getBoundingClientRect();
    if (el.classList.contains('app-head')) {
      // Stay between the name and the icons.
      const a = el.querySelector('.brand').getBoundingClientRect().right;
      const b = el.querySelector('.head-icons').getBoundingClientRect().left;
      return { el, left: a, right: b, y: r.bottom, head: true };
    }
    return { el, left: r.left, right: r.right, y: r.top, bottom: r.bottom, bar: el.matches(BARS) };
  }

  function usable(s) {
    if (!s.el) return true;
    if (!s.el.isConnected || s.right - s.left < 30) return false;
    return s.head || s.bar || (s.y > headBottom() + HEIGHT && s.y < window.innerHeight - 2);
  }

  const surfaces = () => [null, ...document.querySelectorAll(`.app-head, ${BARS}, ${CARDS}`)].map(surface).filter(usable);
  const range = (s) => [Math.max(s.left, 0) + 6, Math.min(s.right, window.innerWidth) - 6];

  // The lowest surface at this x: a bar at the bottom of the page, or the bottom of the window.
  function floorAt(at) {
    const px = clamp(at, 0, document.documentElement.clientWidth - 1); // also for those still off the screen
    const bars = [...document.querySelectorAll(BARS)].map(surface).filter((s) => usable(s) && px >= s.left && px <= s.right);
    return bars[0] || surface(null);
  }

  const stories = makeStories(canvas.parentElement, {
    floorY: (px) => floorAt(px).y,
    header: () => head() && surface(head()),
    ropeX: (want, from, to, y) => clearestX(textBoxes(), { from, to, top: headBottom(), bottom: y, want }),
    say: (text, seconds) => say(text, seconds),
  });

  // A small push that does not move anything for real. Skipped while the user types in that card.
  function nudge(el, frames, duration) {
    if (!el || !el.matches(CARDS) || el.contains(document.activeElement)) return;
    el.animate([{ transform: 'none' }, ...frames.map((transform) => ({ transform })), { transform: 'none' }], { duration, easing: 'ease-out' });
  }

  // ---------- actions ----------
  function go(name, seconds = 0, then = null) {
    state = name;
    t = 0;
    dur = seconds;
    next = then;
  }

  function letGo(options = {}) {
    on = null;
    climb = null;
    vx = options.vx || 0;
    vy = options.vy || 0;
    ignore = options.ignore;
    grab = options.grab || null;
    fallFrom = y;
    go('air', 0, options.then);
  }

  function walkTo(targetX, then, { speed = rand(22, 36), crawl = false, limit = 15 } = {}) {
    const s = surface(on.el);
    const [a, b] = range(s);
    walk = { ox: clamp(targetX, a, b) - s.left, speed, crawl, limit };
    go(crawl ? 'crawl' : 'walk', 0, then);
  }

  function jumpTo(el, targetX) {
    const s = surface(el);
    if (!usable(s)) return think();
    const up = y - s.y;
    const apex = Math.max(up, 0) + 14;
    const v = Math.sqrt(2 * GRAVITY * apex);
    const time = (v + Math.sqrt(2 * GRAVITY * (apex - up))) / GRAVITY;
    dir = targetX < x ? -1 : 1;
    go('crouch', 0.16, () => letGo({ vx: (targetX - x) / time, vy: -v }));
  }

  function climbCard(el, side) {
    const s = surface(el);
    if (!usable(s) || Math.abs(x - s[side]) > 16) return think();
    dir = side === 'left' ? 1 : -1;
    const reach = y - (s.bottom - 6);
    if (reach > 0) {
      go('crouch', 0.16, () => letGo({ vy: -Math.sqrt(2 * GRAVITY * (reach + 8)), grab: { el, side } }));
    } else startClimb(el, side);
  }

  function startClimb(el, side) {
    const s = surface(el);
    on = null;
    grab = null;
    climb = { el, side, offset: y - s.y, speed: Math.max(30, (y - s.y) / 7) };
    go('climb');
  }

  function throwRope() {
    if (!isClear(textBoxes(), x, headBottom(), y)) {
      ropeAt = clock + 10; // the page moved meanwhile
      return think();
    }
    ropeAt = clock + ROPE_EVERY;
    ropeTop = y - 14;
    go('throw', 0.5, () => {
      on = null;
      climb = { speed: Math.max(42, (y - headBottom()) / 7) };
      go('rope');
    });
  }

  // Stands a ladder on this surface that reaches the top of a card too high to jump to.
  function placeLadder(target) {
    const s = surface(target);
    const [a, b] = range(s);
    if (!usable(s) || x < a - 1 || x > b + 1 || y - s.y < HEIGHT || !isClear(textBoxes(), x, s.y, y)) {
      ladderAt = clock + 10; // the page moved meanwhile
      return think();
    }
    ladderAt = clock + rand(...LADDER_EVERY);
    ladder = { x, y, base: on.el, target, height: y - s.y, side: x < window.innerWidth / 2 ? 1 : -1, fallen: null, vy: 0, rest: 0 };
    go('place', 0.8, () => {
      on = null;
      climb = { speed: Math.max(42, ladder.height / 7) };
      go('ladder');
    });
  }

  const think = () => go('think', rand(1.5, 3));

  function kick() {
    const { el } = on;
    go('kick', 0.7, () => decide());
    nudge(el, ['translateX(3px) rotate(.25deg)', 'translateX(-2px) rotate(-.2deg)', 'translateX(1px)'], 420);
  }

  // ---------- choosing what to do ----------
  const cardBelow = (all) => all.some((q) => q.el && !q.bar && !q.head && q.y > y && x >= q.left && x <= q.right);
  const climbDown = () => {
    const { el } = on;
    go('crouch', 0.16, () => letGo({ vy: -130, ignore: el }));
  };

  // Stories start in the lower left corner. It sets off early, so that it is there in time.
  const corner = () => ((ordered || due.next) === 'friends' ? 14 : 60);
  const storyCalls = () => head() && !ninjas.busy() && (ordered || due.wait <= Math.max(0, x - corner()) / WALK);

  function goToCorner() {
    if (on.el && on.el !== floorAt(corner()).el) return climbDown();
    return walkTo(corner(), startStory, { speed: WALK, limit: 300 });
  }

  function startStory() {
    const name = ordered || takeStory();
    ordered = null;
    due.wait = Infinity; // until the clock ticks again
    if (!name) return decide();
    on = null;
    return stories.start(name, x, y);
  }

  function moveStory(dt) {
    ({ x, y, dir, state, t, dur, vy } = stories.update(dt));
    if (stories.active()) return;
    const s = floorAt(x);
    on = { el: s.el };
    ox = x - s.left;
    awakeUntil = clock + rand(4, 8);
    think();
  }

  function newRound() {
    // Half of a missed nap is made up for, and playing too long shortens the next play.
    const missed = Math.max(0, round.sleep) / 2;
    const { nap, play: fun } = LEVELS[level];
    round = { start: clock, sleep: Math.min(nap[1] + 20, rand(...nap) + missed), sit: SIT, play: clamp(fun + round.play, 10, fun + 10) };
  }

  // A nap that could not be finished by then is given up.
  const roundLimit = () => LEVELS[level].nap[1] + SIT + LEVELS[level].play + 24;

  // Where the rope can hang from the header down to this surface without covering text, or null.
  function ropeWay(s, h, boxes) {
    if (s.head || s.y - h.y <= 90) return null;
    const [a, b] = range(s);
    const [ha, hb] = range(h);
    return clearX(boxes, { from: Math.max(a, ha), to: Math.min(b, hb), top: h.y, bottom: s.y, want: x });
  }

  // Cards too high to jump to from this surface, with a place for the ladder beside the text. Nearest first.
  function ladderWays(s, all, boxes) {
    if (s.head) return [];
    const [a, b] = range(s);
    return all
      .filter((q) => q.el && !q.bar && !q.head && s.y - q.y > JUMP_UP)
      .map((q) => {
        const [qa, qb] = range(q);
        return { q, start: clearX(boxes, { from: Math.max(a, qa), to: Math.min(b, qb), top: q.y, bottom: s.y, want: x + rand(-80, 80) }) };
      })
      .filter(({ start }) => start !== null)
      .sort((p, r) => r.q.y - p.q.y);
  }

  function decide() {
    if (storyCalls()) return goToCorner();
    const napDone = round.sleep < 3;
    if (napDone ? round.sit < 1.5 && round.play < 1.5 : clock - round.start > roundLimit()) newRound();
    if (round.sleep >= 3 && clock >= awakeUntil) return go('sleep', round.sleep, () => go('stretch', 0.8));

    const s = surface(on.el);
    const [a, b] = range(s);
    const all = surfaces().filter((q) => q.el !== s.el);
    const h = head() && surface(head());

    const ladderDue = clock >= ladderAt && !ladder;
    const ropeDue = clock >= ropeAt && h;
    if (ladderDue || ropeDue) {
      const boxes = textBoxes();
      const rope = ropeDue ? ropeWay(s, h, boxes) : null;
      const ladders = ladder ? [] : ladderWays(s, all, boxes);
      // The rope cannot hang here without covering text, but it can from a card further up.
      const toRope = ropeDue && rope === null ? ladders.filter(({ q }) => ropeWay(q, h, boxes) !== null) : [];
      if (toRope.length || (ladderDue && ladders.length)) {
        const ways = toRope.length ? toRope : ladders.slice(0, 3); // one of the nearest
        const { q, start } = ways[Math.floor(Math.random() * ways.length)];
        return walkTo(start, () => placeLadder(q.el), { speed: Math.max(rand(22, 36), Math.abs(start - x) / 12) });
      }
      if (rope !== null) return walkTo(rope, throwRope);
      // Nothing from up here, but there is a way from further down: go down first.
      const bar = all.some((q) => q.bar);
      const lower = all.filter((q) => !q.head && q.y > y && (q.el || !bar));
      if (lower.some((q) => (ladderDue && ladderWays(q, all, boxes).length) || (ropeDue && ropeWay(q, h, boxes) !== null))) return climbDown();
    }

    if (!wish && napDone && round.sit >= 1.5 && (round.play < 1.5 || Math.random() < 0.3)) return go('sit', round.sit);
    return play(s, a, b, all);
  }

  function play(s, a, b, all) {
    const options = [];
    const add = (weight, act) => options.push([weight, act]);
    const low = !s.el || s.bar;
    // Going down to the bottom needs a ladder to come back up, so only when one is due soon.
    const mayGoLow = low || ladderAt - clock < 40;

    add(2, () => walkTo(x + rand(40, 140) * (Math.random() < 0.5 ? -1 : 1), null, { crawl: Math.random() < 0.2 }));
    add(1.5, think);
    add(3, () => go('dance', rand(1.5, 2.6)));
    add(2, () => go('crouch', 0.16, () => letGo({ vy: -rand(170, 230) }))); // hop on the spot

    const jumps = [];
    const climbs = [];
    for (const q of all) {
      const up = y - q.y;
      const [qa, qb] = range(q);
      const land = clamp(x + rand(-60, 60), qa, Math.max(qa, qb));
      const start = clamp(land, a, b);
      const gap = Math.abs(land - start);
      if (!q.head && up > -60 && up <= JUMP_UP && gap <= 70 && (up > 6 || gap > 10) && (mayGoLow || (q.el && !q.bar))) {
        jumps.push(() => walkTo(start, () => jumpTo(q.el, land)));
      }
      if (q.bottom && !q.bar && q.bottom - q.y > 36 && up > 30 && y - q.bottom <= 45) {
        for (const side of ['left', 'right']) {
          const wall = q[side];
          if (wall > 5 && wall < window.innerWidth - 5 && wall >= a - 8 && wall <= b + 8 && Math.abs(wall - x) < 250) {
            climbs.push(() => walkTo(wall, () => climbCard(q.el, side)));
          }
        }
      }
    }
    if (wish) {
      const ways = wish.name === 'jump' ? jumps : climbs;
      if (clock > wish.until) wish = null;
      else if (ways.length) {
        wish = null;
        return ways[Math.floor(Math.random() * ways.length)]();
      } else if (!low) return climbDown();
      else {
        ladderAt = Math.min(ladderAt, clock); // the cards are up there
        return walkTo(rand(a, b));
      }
    }
    if (jumps.length) add(4, () => jumps[Math.floor(Math.random() * jumps.length)]());
    if (climbs.length) add(2, () => climbs[Math.floor(Math.random() * climbs.length)]());

    if (s.head) add(3, climbDown);
    else if (!low) {
      if (cardBelow(all) || mayGoLow) add(1, climbDown);
      add(1, kick);
    }
    // Sneak up on a resting mouse pointer.
    if (Math.abs(pointer.y - y) < 60 && pointer.x > a && pointer.x < b && Math.abs(pointer.x - x) < 200) {
      add(2, () => walkTo(pointer.x + (x < pointer.x ? -14 : 14), () => go('tease', 1.8), { crawl: true }));
    }

    let pick = Math.random() * options.reduce((sum, [weight]) => sum + weight, 0);
    for (const [weight, act] of options) {
      pick -= weight;
      if (pick <= 0) return act();
    }
    return think();
  }

  // ---------- on the user's order ----------
  const hop = (times) => go('crouch', 0.16, () => letGo({ vy: -210, then: times > 1 ? () => hop(times - 1) : null }));
  const ACTS = {
    sleep: () => go('sleep', 10, () => go('stretch', 0.8)),
    stretch: () => go('stretch', 1.6),
    sit: () => go('sit', 8),
    think: () => go('think', 3.5),
    walk: () => walkTo(x + 100),
    crawl: () => walkTo(x + 70, null, { crawl: true }),
    hop: () => hop(3),
    down: () => climbDown(),
    dance: () => go('dance', 5),
    kick: () => go('kick', 1.4),
    tease: () => go('tease', 3),
    laugh: () => {
      say('Hahaha 😂', LAUGH);
      go('laugh', LAUGH);
    },
    cry: () => go('cry', 5),
    dizzy: () => go('dizzy', 3),
    hit: () => hit(x + 10),
    ninjas: () => {
      callNinjas();
      go('tease', 2.5);
    },
    rope: () => {
      ropeAt = clock;
      ladderAt = Math.max(ladderAt, clock + 60);
      decide();
    },
    ladder: () => {
      ladderAt = clock;
      ropeAt = Math.max(ropeAt, clock + 60);
      decide();
    },
    jump: () => {
      wish = { name: 'jump', until: clock + 60 };
      decide();
    },
    climb: () => {
      wish = { name: 'climb', until: clock + 60 };
      decide();
    },
  };

  // Steps out of the icon onto the free part of the header and does it there.
  function perform(name) {
    const s = surface(head());
    awakeUntil = clock + 45;
    if (!usable(s)) {
      next = ACTS[name]; // no room: after landing
      return;
    }
    const [a] = range(s);
    on = { el: s.el };
    ox = a - s.left;
    x = a;
    y = s.y;
    walkTo(a + 70, ACTS[name], { speed: WALK });
  }

  function obey({ story, behaviour, level: chosen }) {
    if (story) {
      ordered = story;
      orderStory(story);
      due.wait = Infinity; // until the clock ticks again
    }
    if (chosen) {
      saveLevel(chosen);
      round = { start: clock, sleep: 0, sit: 0, play: 0 };
      newRound();
    }
    if (behaviour && head()) perform(behaviour);
  }

  // ---------- reactions ----------
  function callNinjas() {
    hitTimes = [];
    say('Doston, bachao!', 2);
    ninjas.attack();
  }

  // Clicked: it gets knocked away, also off a wall, rope or ladder.
  function hit(fromX) {
    dir = x < fromX ? 1 : -1; // facing whoever hit it
    hurtUntil = clock + 1.6;
    if (stories.active()) {
      say('Aah!', 0.9);
      stories.hit();
      return;
    }
    awakeUntil = clock + rand(9, 12);
    const now = performance.now();
    hitTimes = ninjas.busy() ? [] : [...hitTimes, now].filter((at) => now - at < HITS_WITHIN * 1000);
    if (hitTimes.length >= HITS) callNinjas();
    else say('Aah!', 0.9);
    letGo({ vx: -dir * 70, vy: -190, then: () => go('dizzy', 1.4) });
  }

  whereNow = () => (isJailed() ? null : { x, y: y - HEIGHT / 2 });

  laughNow = (text) => {
    if (isJailed()) return;
    say(text, LAUGH);
    laughUntil = sayUntil;
    awakeUntil = clock + rand(6, 9);
    // While jumping or climbing only the bubble shows.
    if (on) go('laugh', LAUGH);
  };

  function say(text, seconds, who = null) {
    speaker = who;
    bubble.textContent = text;
    sayUntil = clock + seconds;
  }

  // The mouse came over it: it only says its name.
  function onHover() {
    hovering = true;
    hovers++;
    if (clock < laughUntil || clock < hurtUntil) return;
    if (hovers % 8 === 0) say(forgot(), 4.5);
    else say(NAME, 1.6);
  }

  const distance = (e, p) => Math.hypot(e.clientX - p.x, e.clientY - (p.y - HEIGHT / 2));
  const near = (e, reach) => distance(e, { x, y }) < reach;
  function onMove(e) {
    aim.x = e.clientX;
    aim.y = e.clientY;
    if (e.pointerType === 'touch') return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (isJailed()) return;
    const girl = stories.girl();
    if (girl && !e.buttons && distance(e, girl) < Math.min(16, distance(e, { x, y }))) {
      if (!hoveringGirl) say(GIRL_NAME, 1.6, girl);
      hoveringGirl = true;
      hovering = false;
      return;
    }
    hoveringGirl = false;
    if (!near(e, 26)) hovering = false;
    else if (!hovering && !e.buttons && near(e, 16)) onHover();
  }
  function onDown(e) {
    aim.x = e.clientX;
    aim.y = e.clientY;
    if (!isJailed() && near(e, 20)) hit(e.clientX);
  }

  // ---------- movement ----------
  function land(s) {
    const height = s.y - fallFrom;
    on = { el: s.el };
    y = s.y;
    ox = x - s.left;
    ignore = undefined;
    grab = null;
    if (vy > 150) nudge(s.el, ['translateY(2px)'], 160);
    const then = clock < laughUntil ? () => go('laugh', Math.max(0.5, laughUntil - clock)) : next;
    if (height > 280) go('dizzy', 1.8);
    else go('land', 0.18, then);
  }

  function fall(dt) {
    const before = y;
    vy = Math.min(vy + GRAVITY * dt, 700);
    x = clamp(x + vx * dt, 6, window.innerWidth - 6);
    y += vy * dt;
    if (grab) {
      const s = surface(grab.el);
      if (usable(s) && y <= s.bottom - 5) return startClimb(grab.el, grab.side);
    }
    if (vy <= 0) return undefined;
    const hit = surfaces()
      .filter((s) => (!s.el || s.el !== ignore) && x >= s.left - 2 && x <= s.right + 2 && s.y >= before - 2 && s.y <= y)
      .sort((p, q) => p.y - q.y)[0];
    if (hit) return land(hit);
    if (y > window.innerHeight) land(surface(null));
    return undefined;
  }

  // A new page: drop in from above the window, past the header.
  function dropIn() {
    stories.stop();
    if (!head()) ordered = null;
    wish = null;
    page = window.location.pathname;
    pageHead = head();
    sayUntil = 0;
    laughUntil = 0;
    awakeUntil = clock + rand(4, 8);
    ladder = null;
    x = rand(0.15, 0.85) * window.innerWidth;
    y = -4;
    letGo({ ignore: pageHead });
  }

  function moveLadder(dt) {
    if (ladder.fallen === null) {
      const base = surface(ladder.base);
      if (usable(base)) ladder.y = base.y;
      if (state !== 'place' && state !== 'ladder') ladder.fallen = 0;
      return;
    }
    // Tips over while dropping past the cards to the lowest surface.
    const bar = surfaces().find((s) => s.bar && ladder.x >= s.left && ladder.x <= s.right);
    const ground = bar ? bar.y : window.innerHeight;
    ladder.fallen += dt;
    ladder.vy += GRAVITY * dt;
    ladder.y = Math.min(ladder.y + ladder.vy * dt, ground);
    if (ladder.y >= ground && ladder.fallen >= LADDER_TIP) ladder.rest += dt;
    if (ladder.rest >= LADDER_REST) ladder = null;
  }

  function update(dt) {
    clock += dt;
    const inStory = stories.active();
    if (!inStory) round[state === 'sleep' || state === 'sit' ? state : 'play'] -= dt;
    // A story goes on when the page changes, but not after logout.
    if (inStory && pageHead === head()) page = window.location.pathname;
    if (page !== window.location.pathname || pageHead !== head()) dropIn();
    t += dt;
    if (ladder) moveLadder(dt);
    if (stories.active()) return moveStory(dt);
    if (state === 'sleep' && t > 1 && storyCalls()) go('stretch', 0.8);
    if (on) {
      const s = surface(on.el);
      // The card scrolled away or was removed: fall.
      if (!usable(s)) {
        y = clamp(y, headBottom() + 1, window.innerHeight);
        return letGo();
      }
      const [a, b] = range(s);
      ox = clamp(ox, a - s.left, Math.max(a, b) - s.left);
      x = s.left + ox;
      y = s.y;
    }
    if (state === 'air') return fall(dt);
    if (state === 'walk' || state === 'crawl') {
      const left = walk.ox - ox;
      const step = walk.speed * (walk.crawl ? 0.6 : 1) * dt;
      if (Math.abs(left) > 0.5) dir = Math.sign(left);
      const arrived = Math.abs(left) <= step;
      if (!arrived && t < walk.limit) {
        ox += Math.sign(left) * step;
        x += Math.sign(left) * step;
        return undefined;
      }
      if (arrived) {
        ox = walk.ox;
        x += left;
      }
      return arrived && next ? next() : decide();
    }
    if (state === 'climb') {
      const s = surface(climb.el);
      if (!usable(s) || climb.offset > window.innerHeight) return letGo();
      climb.offset -= climb.speed * dt;
      x = s[climb.side];
      y = s.y + climb.offset;
      if (climb.offset > 0) return undefined;
      on = { el: climb.el };
      ox = climb.side === 'left' ? 7 : s.right - s.left - 7;
      climb = null;
      return go('land', 0.18);
    }
    if (state === 'rope') {
      const h = head();
      if (!h) return letGo();
      ropeTop = headBottom();
      y -= climb.speed * dt;
      if (y > ropeTop) return undefined;
      climb = null;
      on = { el: h };
      ox = x - surface(h).left;
      return go('land', 0.18, () => go('dance', 1.4));
    }
    if (state === 'ladder') {
      const s = surface(ladder.target);
      const base = surface(ladder.base);
      // The card or the ground moved away under it.
      if (!usable(s) || !usable(base) || x < s.left || x > s.right || base.y <= s.y) return letGo();
      ladder.height = base.y - s.y;
      y = Math.min(y - climb.speed * dt, base.y);
      if (y > s.y) return undefined;
      climb = null;
      on = { el: s.el };
      ox = x - s.left;
      return go('land', 0.18);
    }
    if (state === 'throw') ropeTop = y - 14 - (y - 14 - headBottom()) * Math.min(1, t / (dur * 0.8));
    if (t < dur) return undefined;
    return next ? next() : decide();
  }

  // ---------- drawing ----------
  function render() {
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(BOX * dpr)) canvas.width = canvas.height = Math.round(BOX * dpr);
    if (clock > inkAt + 0.5) {
      ink = getComputedStyle(canvas).color;
      inkAt = clock;
    }
    ctx.setTransform(canvas.width / BOX, 0, 0, canvas.width / BOX, 0, 0);
    drawBuddy(ctx, { state, t, dur, dir, clock, ink, vy, hurt: clock < hurtUntil, look: clamp((pointer.x - x) / 120, -1, 1) * dir });
    canvas.style.transform = `translate(${x - BOX / 2}px, ${y - BOX * 0.75}px)`;
    canvas.dataset.state = state;
    ladderEl.style.display = ladder ? 'block' : 'none';
    if (ladder) {
      const tip = Math.min(1, (ladder.fallen ?? 0) / LADDER_TIP) ** 2;
      const grow = state === 'place' && ladder.fallen === null ? Math.min(1, t / (dur * 0.8)) : 1;
      ladderEl.style.height = `${ladder.height}px`;
      ladderEl.style.opacity = 0.45 * clamp((LADDER_REST - ladder.rest) / 0.3, 0, 1);
      ladderEl.style.transform = `translate(${ladder.x - 6}px, ${ladder.y - ladder.height - 6 * tip}px) rotate(${ladder.side * tip * 90}deg) scaleY(${grow})`;
    }
    const talking = clock < sayUntil;
    bubble.style.display = talking ? 'block' : 'none';
    if (talking) {
      const half = bubble.offsetWidth / 2;
      const at = speaker || { x, y };
      const above = at.y - 30 - bubble.offsetHeight;
      const left = clamp(at.x, half + 6, window.innerWidth - half - 6) - half;
      bubble.style.transform = `translate(${left}px, ${above > 4 ? above : at.y + 10}px)`;
    }
    const roped = !stories.active() && (state === 'throw' || state === 'rope');
    rope.style.display = roped ? 'block' : 'none';
    if (roped) {
      rope.style.transform = `translate(${x + dir * 1.5}px, ${ropeTop}px)`;
      rope.style.height = `${Math.max(0, y - (state === 'throw' ? 14 : -8) - ropeTop)}px`;
    }
  }

  let frame;
  let last;
  function tick(now) {
    const dt = Math.min(0.04, (now - (last ?? now)) / 1000);
    update(dt);
    last = now;
    render();
    stories.draw(dt, clock, ink);
    frame = requestAnimationFrame(tick);
  }

  // Locked up, nothing runs and nothing shows. Let out, it falls from the icon it was locked in.
  function onLock() {
    cancelAnimationFrame(frame);
    canvas.style.display = isJailed() ? 'none' : '';
    if (isJailed()) {
      hitTimes = [];
      ordered = null;
      ninjas.flee();
      stories.leave(clock, ink);
      for (const el of [rope, bubble, ladderEl]) el.style.display = 'none';
      return;
    }
    dropIn();
    hurtUntil = 0;
    hovering = false;
    const cell = document.querySelector('.app-head .logo')?.getBoundingClientRect();
    if (cell) {
      x = cell.left + cell.width / 2;
      y = headBottom();
      fallFrom = y;
    }
    const wanted = order;
    order = null;
    if (wanted) obey(wanted);
    last = undefined;
    frame = requestAnimationFrame(tick);
  }

  if (isJailed()) onLock();
  else frame = requestAnimationFrame(tick);
  const stopJail = onJail(onLock);
  const stopClock = watchStoryClock(() => document.visibilityState === 'visible' && head(), (next) => {
    due = next;
  });
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  return () => {
    laughNow = () => {};
    whereNow = () => null;
    stopJail();
    stopClock();
    ninjas.stop();
    stories.stop();
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerdown', onDown);
  };
}
