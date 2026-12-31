import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BOX, drawBuddy } from './buddyDraw.js';
import { buddyAt } from './buddyEngine.js';
import JailMenu from './JailMenu.jsx';
import { isJailed, meowDue, onJail, setJailed } from './jail.js';
import { playMeow } from './meow.js';

const REACH = 24; // how close the icon must come to Chiku, in pixels
const TOUCH_REACH = 34;
const DOUBLE_MS = 500;
const CELL = 24;
const BARS = [2.8, 8.6, 14, 19.8]; // between the eyes and beside them

function JailPhoto() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const scale = Math.max(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = CELL * scale;
    const ctx = canvas.getContext('2d');
    // Zoomed in on the face. The feet, at (BOX / 2, BOX * 0.75), are below the cell.
    const zoom = 1.5;
    ctx.setTransform(scale * zoom, 0, 0, scale * zoom, (CELL / 2 - (BOX / 2) * zoom) * scale, (30 - BOX * 0.75 * zoom) * scale);
    drawBuddy(ctx, { state: 'sit', t: 0, dur: 0, dir: 1, clock: 1, ink: '#1c2333', vy: 0, look: 0, hurt: false });
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#5b6478';
    BARS.forEach((x) => ctx.fillRect(x, 0, 1, CELL));
  }, []);
  return <canvas ref={ref} />;
}

// Now and then the prisoner complains, but only in the tab the user is looking at.
function Meow() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible' || !meowDue()) return;
      playMeow();
      setCount((n) => n + 1);
    }, 2000);
    return () => clearInterval(timer);
  }, []);
  return count > 0 && <span key={count} className="meow" aria-hidden="true">Meow!</span>;
}

// The icon in the corner. Dropped on Chiku it locks Chiku up; a click then opens
// its options and a double click lets Chiku out.
export default function Logo() {
  const jailed = useSyncExternalStore(onJail, isJailed);
  const ref = useRef(null);
  const drag = useRef(null);
  const moved = useRef(false); // the click that follows a drag is not a click
  const lastClick = useRef(-Infinity);
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);

  const end = () => {
    if (!drag.current) return;
    cancelAnimationFrame(drag.current.frame);
    drag.current = null;
    ref.current.classList.remove('dragging', 'catching');
    ref.current.style.transform = '';
  };
  useEffect(() => () => cancelAnimationFrame(drag.current?.frame), []);

  const reaches = () => {
    const cat = buddyAt();
    if (!cat) return false;
    const r = ref.current.getBoundingClientRect();
    return Math.hypot(r.left + r.width / 2 - cat.x, r.top + r.height / 2 - cat.y) < drag.current.reach;
  };

  const onPointerDown = (e) => {
    moved.current = false;
    if (jailed || e.button !== 0 || !e.isPrimary) return;
    drag.current = { x: e.clientX, y: e.clientY, reach: e.pointerType === 'touch' ? TOUCH_REACH : REACH };
    ref.current.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!moved.current) {
      if (Math.hypot(dx, dy) < 5) return;
      moved.current = true;
      ref.current.classList.add('dragging');
      // Chiku moves too, so keep checking while the icon is held still.
      const check = () => {
        ref.current.classList.toggle('catching', reaches());
        d.frame = requestAnimationFrame(check);
      };
      d.frame = requestAnimationFrame(check);
    }
    ref.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const onPointerUp = (e) => {
    if (!drag.current || !e.isPrimary) return;
    const caught = moved.current && reaches();
    end();
    if (!caught) return;
    setMenu(false);
    setJailed(true);
  };

  const onClick = (e) => {
    // Without a drag and with Chiku free, the icon is still the link to the board.
    if (!moved.current && !jailed) return;
    e.preventDefault();
    e.stopPropagation();
    if (moved.current) return;
    if (e.timeStamp - lastClick.current < DOUBLE_MS) {
      lastClick.current = -Infinity;
      setMenu(false);
      setJailed(false);
    } else {
      lastClick.current = e.timeStamp;
      setMenu(!menu);
    }
  };

  return (
    <span ref={ref} className={`logo ${jailed ? 'jail' : ''}`} title={jailed ? 'Click for options, double click to free Chiku' : undefined}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={end} onClick={onClick}>
      {jailed ? <><JailPhoto /><Meow />{menu && <JailMenu icon={ref.current} onClose={closeMenu} />}</> : <img src="/favicon.svg" alt="" width="18" height="18" draggable={false} />}
    </span>
  );
}
