import { useEffect, useRef } from 'react';
import { startBuddy } from './buddyEngine.js';

// A tiny creature that lives on top of the page. It never takes clicks.
export default function Buddy() {
  const canvas = useRef(null);
  const rope = useRef(null);
  const bubble = useRef(null);
  const ladder = useRef(null);
  useEffect(() => startBuddy(canvas.current, rope.current, bubble.current, ladder.current), []);
  return (
    <div className="buddy" aria-hidden="true">
      <div ref={ladder} className="buddy-ladder" />
      <div ref={rope} className="buddy-rope" />
      <canvas ref={canvas} />
      <div ref={bubble} className="buddy-say" />
    </div>
  );
}
