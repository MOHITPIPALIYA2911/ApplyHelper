import { BOX, drawBuddy } from './buddyDraw.js';

// Two little stories in which Chiku is not alone. While one runs, it also moves Chiku.
export const WALK = 36; // pixels per second, the speed of Chiku's own walk
const GRAVITY = 900;
const GAP = 26; // between friends in the line
const NEAR = 18; // between Chiku and Billudi
const KNOCK = 1.6; // seconds lost when Chiku is hit

const GIRL = { skin: '#ffd3de', shade: '#f58fb0', shirt: '#d6336c', ink: '#f07ba0', girl: true };
// Same face as Chiku, everyone in different clothes.
const CLOTHES = [
  { shirt: '#2f9e44', pants: '#5c3d1e', cap: '#2f9e44' },
  { shirt: '#1c7ed6', pants: '#495057', scarf: '#ffd43b' },
  { shirt: '#e03131', pants: '#1864ab', cap: '#ffd43b' },
  { shirt: '#f2c200', pants: '#2b8a3e', scarf: '#e03131' },
  { shirt: '#7048e8', pants: '#868e96', cap: '#7048e8' },
  { shirt: '#0c8599', pants: '#a61e4d', scarf: '#ff922b' },
  { shirt: '#d6336c', pants: '#364fc7', cap: '#15aabf' },
  { shirt: '#74b816', pants: '#862e9c', scarf: '#1c7ed6' },
  { shirt: '#4dabf7', pants: '#c92a2a', cap: '#e03131' },
  { shirt: '#adb5bd', pants: '#087f5b', scarf: '#ae3ec9' },
];

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// place: 'floor' follows the bottom of the page, 'head' the header, 'free' neither.
const actor = (props) => ({ x: 0, y: 0, dir: 1, state: 'walk', t: 0, dur: 0, vy: 0, place: 'floor', beat: rand(0, 3), ...props });

// page: { floorY(x), header(): { left, right, y } or null, ropeX(want, from, to, y), say(text, seconds) }
export function makeStories(parent, page) {
  let canvas = null;
  let ctx;
  let script = null;
  let me = null;
  let girl = null;
  let cast = []; // everyone except Chiku
  let hearts = [];
  let rope = null; // { x, reach }: reach goes from 0 to 1 while it is thrown
  let knock = null; // seconds since Chiku was hit
  let leaving;

  const width = () => document.documentElement.clientWidth; // without the scroll bar

  // ---------- small steps ----------
  function pose(a, state, dur = 0) {
    if (a.state !== state) a.t = 0;
    a.state = state;
    a.dur = dur;
  }

  function face(a, b) {
    a.dir = b.x < a.x ? -1 : 1;
  }

  // Returns true once it is there.
  function walk(a, to, dt) {
    const left = to - a.x;
    const step = WALK * dt;
    if (Math.abs(left) <= step) {
      a.x = to;
      pose(a, 'stand');
      return true;
    }
    a.dir = Math.sign(left);
    a.x += a.dir * step;
    pose(a, 'walk');
    return false;
  }

  function* wait(seconds, each = () => {}) {
    for (let t = 0; t < seconds;) {
      const dt = yield;
      t += dt;
      each(dt, t);
    }
  }

  function* until(step) {
    while (!step(yield));
  }

  function heart(size = rand(4, 7)) {
    const x = (me.x + girl.x) / 2;
    hearts.push({ x: x + rand(-6, 6), y: me.y - rand(12, 20), vx: rand(-26, 26), vy: rand(-22, -8), size, age: 0, life: rand(1, 1.7) });
  }

  function heartsEvery(seconds) {
    let due = 0;
    return (dt) => {
      due -= dt;
      if (due > 0) return;
      due = seconds;
      heart();
    };
  }

  // ---------- story one: ten friends in a line ----------
  function* friends() {
    cast = CLOTHES.map((clothes, i) => actor({ ...clothes, x: -20 - i * GAP, y: page.floorY(0) }));
    const last = cast[cast.length - 1];
    let following = false;
    me.dir = -1;
    pose(me, 'tease');
    page.say('Arre, dosto!', 2);
    yield* until((dt) => {
      for (const f of cast) walk(f, width() + 60 + GAP * cast.length, dt);
      following ||= last.x > me.x + GAP;
      if (following && walk(me, width() - 14, dt)) pose(me, 'tease');
      return last.x > width() + 20;
    });
    cast = [];
    yield* wait(1);
  }

  // ---------- story two: Billudi ----------
  function* billudi() {
    girl = actor({ ...GIRL, x: -20, y: page.floorY(0) });
    cast = [girl];
    me.dir = -1;
    pose(me, 'tease');
    page.say('Billudi! 😍', 2.2);
    yield* until((dt) => walk(girl, me.x - NEAR, dt));
    pose(girl, 'tease');
    yield* wait(3, heartsEvery(0.6));

    const h = page.header();
    const room = h && h.right - h.left >= 64;
    const spot = room ? page.ropeX(me.x, h.left + 30, h.right - 30, me.y) : me.x;
    if (room) yield* climbTogether(spot);
    face(me, girl);
    face(girl, me);

    pose(me, 'sit');
    pose(girl, 'sit');
    yield* wait(18, heartsEvery(1.8));
    const closer = (gap) => (dt) => {
      const part = 1 - Math.exp(-6 * dt);
      const middle = (me.x + girl.x) / 2;
      me.x += (middle + (gap / 2) * -me.dir - me.x) * part;
      girl.x += (middle + (gap / 2) * -girl.dir - girl.x) * part;
    };
    yield* wait(1.2, closer(11));
    pose(me, 'kiss');
    pose(girl, 'kiss');
    const kissHearts = heartsEvery(0.17);
    yield* wait(6, (dt) => {
      closer(11)(dt);
      kissHearts(dt);
    });
    pose(me, 'hug');
    pose(girl, 'hug');
    const hugHearts = heartsEvery(0.45);
    yield* wait(6, (dt) => {
      closer(9)(dt);
      hugHearts(dt);
    });
    pose(me, 'sit');
    pose(girl, 'sit');
    yield* wait(2.5);

    if (room) {
      yield* until((dt) => [me, girl].map((a) => drop(a, dt)).every(Boolean));
      yield* wait(0.2);
    }
    // She walks in front, Chiku brings her to the corner.
    me.dir = 1;
    pose(me, 'stand');
    let ahead = false;
    yield* until((dt) => {
      const there = walk(girl, width() - 22, dt);
      ahead ||= there || girl.x >= me.x + NEAR;
      return ahead && walk(me, width() - 22 - NEAR, dt) && there;
    });
    face(girl, me);
    pose(me, 'tease');
    pose(girl, 'tease');
    page.say('Bye Billudi 👋', 3.5);
    yield* wait(4, heartsEvery(0.6));
    yield* until((dt) => walk(girl, width() + 24, dt));
    cast = [];
    girl = null;
    yield* wait(0.8, () => pose(me, 'stand'));
    pose(me, 'cry');
    page.say('Billudiii 😭', 6);
    yield* wait(8);
  }

  function* climbTogether(spot) {
    yield* until((dt) => [walk(me, spot, dt), walk(girl, spot - NEAR, dt)].every(Boolean));
    girl.dir = 1;
    pose(me, 'throw', 0.5);
    rope = { x: spot, reach: 0 };
    yield* wait(0.5, (dt, t) => {
      rope.reach = Math.min(1, t / 0.4);
    });
    const speed = Math.max(42, (me.y - (page.header()?.y ?? 0)) / 7);
    const up = (a, dt) => {
      const top = page.header()?.y ?? 0;
      if (a.place === 'head') return true;
      a.place = 'free';
      pose(a, 'rope');
      a.y -= speed * dt;
      if (a.y > top) return false;
      a.place = 'head';
      return true;
    };
    yield* until((dt) => {
      const first = up(me, dt) && walk(me, spot + NEAR / 2, dt);
      if (girl.place === 'floor' && me.y > girl.y - 34) return false;
      if (girl.place === 'floor' && !walk(girl, spot, dt)) return false;
      const second = up(girl, dt);
      if (second) rope = null;
      return second && walk(girl, spot - NEAR / 2, dt) && first;
    });
  }

  function drop(a, dt) {
    if (a.place === 'floor') return true;
    if (a.place === 'head') a.vy = 0;
    a.place = 'free';
    pose(a, 'air');
    a.vy = Math.min(a.vy + GRAVITY * dt, 700);
    a.y += a.vy * dt;
    const floor = page.floorY(a.x);
    if (a.y < floor) return false;
    a.y = floor;
    a.place = 'floor';
    pose(a, 'land', 0.18);
    return true;
  }

  // ---------- running ----------
  function settle(a, dt) {
    a.t += dt;
    if (a.place === 'head') a.y = page.header()?.y ?? a.y;
    // Steps onto and off a bar at the bottom of the page.
    if (a.place === 'floor') a.y += clamp(page.floorY(a.x) - a.y, -160 * dt, 160 * dt);
  }

  function stop() {
    cancelAnimationFrame(leaving);
    canvas?.remove();
    canvas = null;
    script = null;
    girl = null;
    rope = null;
    knock = null;
    cast = [];
    hearts = [];
  }

  function drawHeart(p) {
    const s = p.size;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - p.age / p.life) * 2);
    ctx.translate(p.x + p.vx * p.age, p.y + p.vy * p.age);
    ctx.fillStyle = '#f03e5f';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.9);
    ctx.bezierCurveTo(-s * 1.5, -s * 0.1, -s * 0.7, -s * 1.1, 0, -s * 0.35);
    ctx.bezierCurveTo(s * 0.7, -s * 1.1, s * 1.5, -s * 0.1, 0, s * 0.9);
    ctx.fill();
    ctx.restore();
  }

  function draw(dt, clock, ink) {
    if (!canvas) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(width() * scale);
    const h = Math.round(window.innerHeight * scale);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width(), window.innerHeight);
    if (rope) {
      const top = page.header()?.y ?? 0;
      const from = me.y - 14;
      const climbing = [me, girl].filter((a) => a.place !== 'head');
      const low = rope.reach < 1 ? from : Math.max(...climbing.map((a) => a.y + (a.place === 'floor' ? -4 : 8)));
      ctx.strokeStyle = '#b07b45';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rope.x + 2, from + (top - from) * rope.reach);
      ctx.lineTo(rope.x + 2, low);
      ctx.stroke();
    }
    for (const a of cast) {
      ctx.save();
      ctx.translate(a.x - BOX / 2, a.y - BOX * 0.75);
      drawBuddy(ctx, { ink, ...a, clock: clock + a.beat, look: 0.4, clear: false });
      ctx.restore();
    }
    hearts = hearts.filter((p) => (p.age += dt) < p.life);
    hearts.forEach(drawHeart);
  }

  return {
    active: () => script !== null,
    chiku: () => me,
    girl: () => girl,
    start(name, x, y) {
      stop();
      canvas = document.createElement('canvas');
      canvas.className = 'scene';
      parent.prepend(canvas); // behind Chiku
      ctx = canvas.getContext('2d');
      me = actor({ x, y, state: 'stand' });
      script = name === 'friends' ? friends() : billudi();
      script.next();
    },
    // Chiku was hit: the story waits until it is back on its feet.
    hit() {
      knock ??= 0;
    },
    // Moves everyone. Returns how Chiku looks now.
    update(dt) {
      if (knock !== null) {
        knock += dt;
        cast.forEach((a) => {
          a.t += dt;
          if (a.state === 'walk') pose(a, 'stand');
        });
        const hop = Math.max(0, 190 * knock - 450 * knock * knock);
        const look = { ...me, y: me.y - hop, vy: 900 * knock - 190, t: knock, state: hop > 0 ? 'air' : 'dizzy' };
        if (knock >= KNOCK) knock = null;
        return look;
      }
      const { done } = script.next(dt);
      settle(me, dt);
      cast.forEach((a) => settle(a, dt));
      const look = { ...me };
      if (done) stop();
      return look;
    },
    draw,
    // Chiku was locked up: the others run off to the nearest side.
    leave(clock, ink) {
      if (!canvas) return;
      script = null;
      rope = null;
      girl = null;
      knock = null;
      const from = cast.map((a) => a.x);
      let t = 0;
      let last;
      const run = (now) => {
        const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
        last = now;
        t += dt;
        cast.forEach((a, i) => {
          if (a.place === 'head') drop(a, 0);
          if (a.place === 'free' && !drop(a, dt)) return;
          a.dir = from[i] < width() / 2 ? -1 : 1;
          a.x += a.dir * Math.max(300, width() / 3) * dt;
          pose(a, 'walk');
          settle(a, dt);
        });
        draw(dt, clock + t, ink);
        if (t > 4 || cast.every((a) => a.x < -20 || a.x > width() + 20)) stop();
        else leaving = requestAnimationFrame(run);
      };
      leaving = requestAnimationFrame(run);
    },
    stop,
  };
}
