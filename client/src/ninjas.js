// Chiku's friends. They leap in from all four sides, beat up the mouse pointer and leave.
const COUNT = 15;
const SPEED = [850, 1150]; // pixels per second on the way in, so whoever starts further away arrives later
const ARRIVE = [0.5, 2]; // seconds, at least and at most
const FIGHT = 5; // counted from when the first one arrives
const LEAVE = 0.9;
const SUIT = '#232a45';
const BAND = '#e03131';
const EDGE = 'rgb(255 255 255 / .6)'; // keeps the dark suit visible on the dark theme

const PUFFS_PER_SECOND = 55;
const BOOM_EVERY = [0.45, 0.75]; // seconds
const SHOUTS = ['Dhishum!', 'Dhadaam!', 'Bhoom!', 'Tadaak!', 'Phataak!'];

const rand = (a, b) => a + Math.random() * (b - a);

// Drawn around the middle of the body, facing right. punch goes from 0 to 1.
function drawNinja(ctx, { x, y, dir, time, punch, running }) {
  ctx.save();
  ctx.translate(x, y + 8);
  ctx.scale(dir, 1);
  ctx.rotate(running ? 0.25 : punch * 0.2);
  const swing = Math.sin(time * 16);
  const line = (color, width, ...points) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.stroke();
  };
  const head = (color, grow) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0.3, -11.5, 4.6 + grow, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0.3 + side * (0.8 - grow), -14.8);
      ctx.lineTo(0.3 + side * (3.6 + grow), -18.6 - grow);
      ctx.lineTo(0.3 + side * (4.2 + grow), -13.2);
      ctx.fill();
    }
  };
  // First everything a little bigger in the edge colour, then the ninja itself.
  for (const [color, grow] of [[EDGE, 0.9], [SUIT, 0]]) {
    const w = 1.8 + grow * 2;
    line(color, w, [-0.9, -3.5], [-0.9 - (running ? swing * 3.5 : 2), 1]);
    line(color, w, [0.9, -3.5], [0.9 + (running ? swing * 3.5 : 2), 1]);
    line(color, w, [-1, -6.8], [-4.5, -4.5 - swing]);
    line(color, 4.6 + grow * 2, [0, -6.8], [0, -4]);
    line(color, w, [1, -6.8], [3 + punch * 5, -6.8 - punch]);
    head(color, grow);
  }
  // Eyes in the slit of the mask, and a headband with loose ends.
  line('#ffd8b5', 2.6, [-1.6, -11.3], [3.8, -11.3]);
  line('#1b1208', 1.1, [0.2, -11.8], [1.2, -11.2]);
  line('#1b1208', 1.1, [3.6, -11.8], [2.8, -11.2]);
  line(BAND, 1.4, [-4, -13.4], [4.4, -13.4]);
  line(BAND, 1.1, [-4, -13.4], [-7.5, -14 + swing], [-9.5, -12.5 - swing]);
  ctx.restore();
}

// One soft puff, drawn once and then only stamped, which keeps the smoke cheap.
function makePuff() {
  const puff = document.createElement('canvas');
  puff.width = puff.height = 64;
  const ctx = puff.getContext('2d');
  const shade = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  shade.addColorStop(0, 'rgb(150 156 168 / .75)');
  shade.addColorStop(0.55, 'rgb(150 156 168 / .5)');
  shade.addColorStop(1, 'rgb(150 156 168 / 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  return puff;
}

// A spiky comic burst.
function drawBurst(ctx, b) {
  const k = b.age / b.life;
  const size = b.size * (0.4 + 0.6 * Math.min(1, k * 4));
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.turn);
  ctx.globalAlpha = Math.min(1, (1 - k) * 2);
  for (const [color, part] of [['#f03e3e', 1], ['#fd7e14', 0.78], ['#ffe066', 0.5]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 20; i++) {
      const r = size * part * (i % 2 ? 0.55 : 1);
      ctx.lineTo(Math.cos((i / 20) * Math.PI * 2) * r, Math.sin((i / 20) * Math.PI * 2) * r);
    }
    ctx.fill();
  }
  ctx.restore();
}

// aim: { x, y }, kept up to date by the caller. onBoom runs at every blast, onEnd when
// they have all left after a full fight.
export function makeNinjas(parent, aim, { onBoom, onEnd }) {
  let canvas = null;
  let ctx;
  let frame;
  let last;
  let t = 0;
  let team = [];
  let marks = []; // stars and shouts around the pointer
  let smoke = [];
  let bursts = [];
  let bits = []; // pieces flying off
  let puff;
  let puffsDue = 0;
  let nextBoom = 0;
  let fightAt = 0;
  let fled = false;
  let ink;
  let leaveAt = 0;

  function outside(side) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    return [
      { x: -30, y: rand(0.1, 0.9) * h },
      { x: w + 30, y: rand(0.1, 0.9) * h },
      { x: rand(0.1, 0.9) * w, y: -30 },
      { x: rand(0.1, 0.9) * w, y: h + 30 },
    ][side];
  }

  function stop() {
    cancelAnimationFrame(frame);
    canvas?.remove();
    canvas = null;
    team = [];
    marks = [];
    smoke = [];
    bursts = [];
    bits = [];
  }

  const strike = () => marks.push({ x: aim.x + rand(-14, 14), y: aim.y + rand(-14, 14), text: '*', age: 0, life: 0.35 });

  function boom() {
    const x = aim.x + rand(-42, 42);
    const y = aim.y + rand(-38, 38);
    bursts.push({ x, y, size: rand(24, 38), turn: rand(0, 1), age: 0, life: 0.38 });
    const text = SHOUTS[Math.floor(Math.random() * SHOUTS.length)];
    marks.push({ x: aim.x + rand(-60, 60), y: Math.max(34, aim.y - rand(74, 100)), text, age: 0, life: 0.8 });
    for (let i = 0; i < 9; i++) {
      bits.push({ x, y, vx: rand(-260, 260), vy: rand(-330, -60), size: rand(2, 4.5), turn: rand(0, 6), color: ['#fd7e14', '#ffd43b', '#868e96'][i % 3], age: 0, life: 0.8 });
    }
    onBoom();
  }

  // Smoke and blasts, only while they fight.
  function wreck(dt) {
    if (t < fightAt || t >= leaveAt) return;
    puffsDue += dt * PUFFS_PER_SECOND;
    for (; puffsDue >= 1; puffsDue--) {
      smoke.push({ x: aim.x + rand(-46, 46), y: aim.y + rand(-32, 40), vx: rand(-28, 28), vy: rand(-60, -15), size: rand(26, 50), age: 0, life: rand(0.5, 0.85) });
    }
    if (t >= nextBoom) {
      nextBoom = t + rand(...BOOM_EVERY);
      boom();
    }
  }

  const older = (list, dt) => list.filter((p) => (p.age += dt) < p.life);

  function drawSmoke(dt) {
    smoke = older(smoke, dt);
    for (const p of smoke) {
      const k = p.age / p.life;
      const size = p.size * (0.7 + k * 0.9);
      ctx.globalAlpha = Math.min(1, k * 6) * (1 - k);
      ctx.drawImage(puff, p.x + p.vx * p.age - size / 2, p.y + p.vy * p.age - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function drawBits(dt) {
    bits = older(bits, dt);
    for (const p of bits) {
      ctx.save();
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.translate(p.x + p.vx * p.age, p.y + p.vy * p.age + 450 * p.age * p.age);
      ctx.rotate(p.turn + p.age * 9);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }
  }

  function move(n, dt) {
    if (t < n.wait) return;
    const angle = n.angle + Math.sin(t * 1.3 + n.beat) * 0.25;
    // In the fight each one keeps jumping at the pointer and back.
    const wave = t < n.arrive ? 0 : Math.max(0, Math.sin(t * 9 + n.beat));
    const reach = n.radius - wave * (n.radius - 13);
    const to = t < leaveAt ? { x: aim.x + Math.cos(angle) * reach, y: aim.y + Math.sin(angle) * reach } : n.exit;
    const left = (t < n.arrive ? n.arrive : t < leaveAt ? 0 : leaveAt + LEAVE) - t;
    // On the way in and out it covers what is left in the time left, else it follows quickly.
    const part = left > 0 ? Math.min(1, dt / left) : 1 - Math.exp(-14 * dt);
    n.x += (to.x - n.x) * part;
    n.y += (to.y - n.y) * part;
    n.punch = wave;
    n.running = t < n.arrive || t >= leaveAt;
    const facing = (t < leaveAt ? aim.x : n.exit.x) - n.x;
    if (Math.abs(facing) > 2) n.dir = Math.sign(facing);
    if (!n.running && wave > 0.95 && !n.struck) strike();
    n.struck = wave > 0.95;
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
    last = now;
    t += dt;
    if (t >= leaveAt + LEAVE) {
      stop();
      if (!fled) onEnd();
      return;
    }
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(window.innerWidth * scale);
    const h = Math.round(window.innerHeight * scale);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    wreck(dt);
    team.forEach((n) => move(n, dt));
    // Half of them fight inside the cloud, the others in front of it.
    const draw = (n) => drawNinja(ctx, { ...n, time: t + n.beat });
    team.slice(0, 7).forEach(draw);
    drawSmoke(dt);
    bursts = older(bursts, dt);
    bursts.forEach((b) => drawBurst(ctx, b));
    team.slice(7).forEach(draw);
    drawBits(dt);
    ctx.textAlign = 'center';
    marks = older(marks, dt);
    for (const m of marks) {
      const star = m.text === '*';
      ctx.globalAlpha = 1 - m.age / m.life;
      ctx.fillStyle = star ? '#f59f00' : ink;
      ctx.font = `bold ${star ? 20 : 17}px system-ui, sans-serif`;
      ctx.fillText(m.text, m.x, m.y - m.age * 18 + (star ? 8 : 0));
    }
    ctx.globalAlpha = 1;
    frame = requestAnimationFrame(tick);
  }

  return {
    busy: () => canvas !== null,
    attack() {
      if (canvas) return;
      canvas = document.createElement('canvas');
      canvas.className = 'ninjas';
      parent.append(canvas);
      ctx = canvas.getContext('2d');
      ink = getComputedStyle(canvas).color;
      t = 0;
      fled = false;
      last = undefined;
      team = Array.from({ length: COUNT }, (_, i) => {
        const start = outside(i % 4);
        const wait = rand(0, 0.3);
        const way = Math.hypot(start.x - aim.x, start.y - aim.y) / rand(...SPEED);
        return {
          ...start,
          wait,
          exit: outside(i % 4),
          angle: (i / COUNT) * Math.PI * 2,
          radius: i % 2 ? 34 : 52,
          arrive: Math.min(ARRIVE[1], Math.max(ARRIVE[0], wait + way)),
          beat: rand(0, Math.PI * 2),
          dir: 1,
          punch: 0,
        };
      });
      fightAt = Math.min(...team.map((n) => n.arrive));
      leaveAt = fightAt + FIGHT;
      nextBoom = fightAt;
      puffsDue = 0;
      puff ??= makePuff();
      frame = requestAnimationFrame(tick);
    },
    flee() {
      fled = true;
      t = Math.max(t, leaveAt);
    },
    stop,
  };
}
