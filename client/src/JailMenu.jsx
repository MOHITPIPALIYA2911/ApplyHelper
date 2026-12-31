import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { buddyOrder, LEVELS, readLevel } from './buddyEngine.js';
import { setJailed } from './jail.js';

const BEHAVIOURS = [
  ['Resting', [['sleep', 'Sleep'], ['stretch', 'Stretch'], ['sit', 'Sit and swing legs'], ['think', 'Think']]],
  ['Moving', [['walk', 'Walk'], ['crawl', 'Crawl'], ['hop', 'Hop'], ['down', 'Jump down']]],
  ['Mischief', [['dance', 'Dance'], ['kick', 'Kick'], ['tease', 'Tease'], ['laugh', 'Laugh']]],
  ['Climbing', [['rope', 'Climb the rope'], ['ladder', 'Climb the ladder'], ['jump', 'Jump card to card'], ['climb', 'Climb the side of a card']]],
  ['Drama', [['cry', 'Cry'], ['dizzy', 'Get dizzy'], ['hit', 'Get hit'], ['ninjas', 'Call the ninjas']]],
];

// Opens from the icon while Chiku is locked up. Every choice also lets Chiku out.
export default function JailMenu({ icon, onClose }) {
  const ref = useRef(null);
  const [open, setOpen] = useState('');

  useEffect(() => {
    const onDown = (e) => !ref.current.contains(e.target) && !icon.contains(e.target) && onClose();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [icon, onClose]);

  const choose = (order) => {
    buddyOrder(order);
    onClose();
    setJailed(false);
  };
  const group = (key, label, children) => (
    <>
      <button type="button" aria-expanded={open === key} onClick={() => setOpen(open === key ? '' : key)}>
        {label}<span aria-hidden="true">{open === key ? '▾' : '▸'}</span>
      </button>
      {open === key && <div className="jail-sub">{children}</div>}
    </>
  );

  // It sits outside the header, but React still sends its events to the icon and the link around it.
  const stop = (e) => e.stopPropagation();
  return createPortal(
    <div ref={ref} className="jail-menu" role="group" aria-label="Chiku options" onClick={stop} onPointerDown={stop} onPointerMove={stop} onPointerUp={stop}>
      <button type="button" onClick={() => choose({ story: 'billudi' })}>Play Billudi story</button>
      <button type="button" onClick={() => choose({ story: 'friends' })}>Play friends story</button>
      {group('level', 'Activeness', Object.entries(LEVELS).map(([key, { label }]) => (
        <button key={key} type="button" aria-pressed={readLevel() === key} onClick={() => choose({ level: key })}>
          {label}{readLevel() === key && <span aria-hidden="true">✓</span>}
        </button>
      )))}
      {group('behaviour', 'Behaviour', BEHAVIOURS.map(([title, list]) => (
        <div key={title}>
          <h4>{title}</h4>
          {list.map(([key, label]) => <button key={key} type="button" onClick={() => choose({ behaviour: key })}>{label}</button>)}
        </div>
      )))}
    </div>,
    document.body,
  );
}
