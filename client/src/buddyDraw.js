// Draws the creature with its feet at (BOX / 2, BOX * 0.75), facing right.
export const BOX = 64;
const SKIN = '#ff8a3d';
const SHADE = '#e56b1f';

export function drawBuddy(ctx, { state, t, dur, dir, clock, ink, vy, look, hurt }) {
  ctx.clearRect(0, 0, BOX, BOX);
  ctx.save();
  ctx.translate(BOX / 2, BOX * 0.75);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const line = (color, width, ...points) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.stroke();
  };
  // angle 0 points down, positive goes forward
  const limb = (px, py, angle, length) => line(ink, 1.5, [px, py], [px + Math.sin(angle) * length, py + Math.cos(angle) * length]);
  const tail = (px, py, wag) => {
    ctx.strokeStyle = SHADE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px - 4, py + 1, px - 5 - wag, py - 4);
    ctx.stroke();
  };
  const face = (hx, hy, { closed = false, grin = false } = {}) => {
    ctx.fillStyle = SHADE;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(hx + side * 1.3, hy - 3.6);
      ctx.lineTo(hx + side * 3.6, hy - 7);
      ctx.lineTo(hx + side * 3.8, hy - 2.4);
      ctx.fill();
    }
    ctx.fillStyle = SKIN;
    ctx.beginPath();
    ctx.arc(hx, hy, 4.6, 0, Math.PI * 2);
    ctx.fill();
    const eyes = hx + 1.2 + look * 0.8;
    const shut = closed || clock % 3.4 < 0.12;
    for (const e of [eyes - 1.5, eyes + 1.5]) {
      if (shut) line('#2a1608', 0.8, [e - 0.8, hy - 0.4], [e + 0.8, hy - 0.4]);
      else {
        ctx.fillStyle = '#2a1608';
        ctx.beginPath();
        ctx.arc(e, hy - 0.6, 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (grin) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(eyes, hy + 1.2, 1.7, 0, Math.PI);
      ctx.fill();
    }
  };
  // text above the head, never mirrored
  const say = (text, sx, sy, size = 9, alpha = 1) => {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ink;
    ctx.font = `bold ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(text, sx * dir, sy);
    ctx.restore();
  };

  ctx.scale(dir, 1);

  if (state === 'crawl' || state === 'climb') {
    // On a wall the same crawl is turned so the feet touch the card's side.
    if (state === 'climb') ctx.rotate(-Math.PI / 2);
    const p = Math.sin(clock * 13) * 0.6;
    limb(-3.5, -3.4, p, 3.6);
    limb(2.5, -3.4, -p, 3.6);
    limb(-2.5, -3.4, -p, 3.6);
    limb(3.5, -3.4, p, 3.6);
    tail(-4, -5, Math.sin(clock * 6));
    line(SHADE, 4.4, [-3, -4.8], [3, -4.8]);
    face(6.5, -7.6, { grin: state === 'climb' });
  } else if (state === 'sleep') {
    const breath = Math.sin(clock * 2) * 0.35;
    limb(-3, -1.8, -1.5, 4);
    line(SHADE, 4.2 + breath, [-2.5, -2.6], [2.5, -2.6]);
    face(6, -4.4, { closed: true });
    for (let i = 0; i < 3; i++) {
      const k = (clock * 0.45 + i / 3) % 1;
      say('z', 9 + k * 9, -9 - k * 20, 6 + k * 5, Math.min(1, t) * (1 - k));
    }
  } else if (state === 'sit') {
    const swing = Math.sin(clock * 3.5);
    line(ink, 1.5, [0, -1], [3.4, -0.8], [3.4 + swing, 3.6]);
    line(ink, 1.5, [0, -1], [2.2, -0.6], [2.2 - swing, 3.6]);
    tail(-1.5, -2, swing);
    line(SHADE, 4.4, [0, -5.6], [0, -2.6]);
    limb(-0.5, -5.4, -0.7, 4.6);
    face(0.3, -10.4);
  } else {
    let squash = 1;
    if (state === 'crouch') squash = 0.74;
    if (state === 'land') squash = 0.74 + 0.26 * Math.min(1, t / 0.18);
    if (state === 'stretch') squash = 1 + Math.sin((t / dur) * Math.PI) * 0.16;
    const beat = Math.sin(clock * 12);
    let hop = 0;
    let lean = 0;
    let legs = [0.18, -0.18];
    let arms = [0.35, -0.35];
    const mood = {};

    if (state === 'walk') {
      const p = Math.sin(clock * 13);
      legs = [p * 0.7, -p * 0.7];
      arms = [-p * 0.8, p * 0.8];
      hop = Math.abs(p) * 0.7;
    } else if (state === 'air') {
      legs = vy < 0 ? [0.5, -0.7] : [0.8, -0.8];
      arms = vy < 0 ? [2.6, -2.6] : [2.2 + beat * 0.3, -2.2 - beat * 0.3];
      mood.grin = vy < 0 && !hurt;
      mood.closed = hurt;
    } else if (state === 'rope' || state === 'ladder') {
      const p = Math.sin(clock * 9);
      legs = [0.7 + p * 0.3, 0.3 - p * 0.3];
      arms = [2.9 + p * 0.25, 2.7 - p * 0.25];
      lean = Math.sin(clock * 3) * 0.08;
    } else if (state === 'throw' || state === 'place') {
      arms = [Math.PI - 0.2, -0.5];
      lean = -0.12;
    } else if (state === 'kick') {
      legs = [t % 0.35 < 0.18 ? 1.5 : 0.2, -0.1];
      lean = -0.15;
      mood.grin = true;
    } else if (state === 'laugh') {
      const shake = Math.sin(clock * 26);
      hop = Math.abs(shake) * 1.2;
      arms = [0.9, -0.5]; // holding its belly
      lean = -0.14 + shake * 0.05;
      mood.grin = true;
      mood.closed = true;
    } else if (state === 'dance') {
      hop = Math.abs(beat) * 2.4;
      legs = [beat * 0.5, -beat * 0.5];
      arms = [2.3 + beat * 0.6, -2.3 + beat * 0.6];
      lean = beat * 0.12;
      mood.grin = true;
    } else if (state === 'tease') {
      arms = [2.2 + beat * 0.5, -2.2 - beat * 0.5];
      lean = beat * 0.1;
      mood.grin = true;
    } else if (state === 'think') {
      arms = [2.5, -0.3]; // hand on chin
      lean = 0.05;
    } else if (state === 'stretch') {
      arms = [2.9, -2.9];
      mood.closed = true;
    } else if (state === 'dizzy') {
      lean = Math.sin(clock * 6) * 0.16;
      mood.closed = true;
    }

    ctx.save();
    ctx.translate(0, -hop);
    ctx.rotate(lean);
    ctx.scale(2 - squash, squash);
    limb(-0.9, -5, legs[1], 5);
    limb(0.9, -5, legs[0], 5);
    const climbing = state === 'rope' || state === 'ladder';
    const reaching = climbing || state === 'throw' || state === 'place'; // arms go over the head
    if (!reaching) limb(-1, -8.8, arms[1], 4.6);
    tail(-1.5, -5.5, Math.sin(clock * 5));
    line(SHADE, 4.4, [0, -8.6], [0, -6]);
    if (!reaching) limb(1, -8.8, arms[0], state === 'think' ? 3 : 4.6);
    face(0.3, -13.6, mood);
    if (reaching) {
      const pull = climbing ? Math.sin(clock * 9) * 1.8 : 0;
      line(ink, 1.5, [1.8, -8.6], [5.6, -13], [2, -20 - pull]);
      if (climbing) line(ink, 1.5, [-1.8, -8.6], [-5.2, -13], [1, -20 + pull]);
    }
    ctx.restore();

    if (state === 'think') {
      const idea = t > dur - 0.5;
      say(idea ? '!' : '.'.repeat(1 + (Math.floor(t * 3) % 3)), 7, idea ? -22 : -21, idea ? 11 : 12);
    }
    if (state === 'dance') say('♪', 8 + beat, -22, 8, 0.8);
    if (state === 'dizzy') for (const k of [0, 2.1, 4.2]) say('*', Math.cos(clock * 5 + k) * 7, -19 + Math.sin(clock * 5 + k) * 2, 8);
  }
  ctx.restore();
}
