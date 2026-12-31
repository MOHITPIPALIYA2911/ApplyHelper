// Finds a straight way up the page that does not cross any text, so that a rope
// or a ladder never covers words. Cards, boxes, pictures and icons may be crossed.
const SIDE = 8; // half the width of Chiku on a ladder

const pen = document.createElement('canvas').getContext('2d');

// Where the words in a form field are: [left, right].
function fieldText(el, r) {
  const text = el.tagName === 'SELECT' ? el.selectedOptions[0]?.text : el.value || el.placeholder;
  if (!text) return null;
  const css = getComputedStyle(el);
  if (el.tagName === 'TEXTAREA' || css.textAlign === 'center') return [r.left, r.right];
  pen.font = css.font;
  const left = r.left + parseFloat(css.paddingLeft) + parseFloat(css.borderLeftWidth);
  return [left, Math.min(r.right, left + pen.measureText(text).width + 6)];
}

// The part that is cut off by a box around it does not count.
function cut(box, el) {
  for (let p = el; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).overflowX === 'visible') continue;
    const r = p.getBoundingClientRect();
    box = { left: Math.max(box.left, r.left), right: Math.min(box.right, r.right), top: Math.max(box.top, r.top), bottom: Math.min(box.bottom, r.bottom) };
  }
  return box;
}

// Every piece of text on the screen, as boxes.
export function textBoxes() {
  const boxes = [];
  const add = (left, right, r, el) => {
    if (right <= left || r.bottom <= 0 || r.top >= window.innerHeight) return;
    const box = cut({ left, right, top: r.top, bottom: r.bottom }, el);
    if (box.right > box.left && box.bottom > box.top) boxes.push(box);
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    if (node.matches('.buddy, script, style, svg')) return NodeFilter.FILTER_REJECT;
    return node.matches('input, textarea, select') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
  });
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.TEXT_NODE) {
      const el = node.parentElement;
      if (el.closest('select, textarea') || !el.checkVisibility({ visibilityProperty: true })) continue;
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) add(r.left, r.right, r, el);
    } else if (node.checkVisibility({ visibilityProperty: true })) {
      const r = node.getBoundingClientRect();
      const span = r.width && r.bottom > 0 && r.top < window.innerHeight && fieldText(node, r);
      if (span) add(span[0], span[1], r, node);
    }
  }
  return boxes;
}

const inWay = (boxes, top, bottom) => boxes.filter((b) => b.bottom > top + 1 && b.top < bottom - 1);

export const isClear = (boxes, x, top, bottom) => !inWay(boxes, top, bottom).some((b) => x > b.left - SIDE + 1 && x < b.right + SIDE - 1);

// The clear x between from and to that is nearest to want, or null. It may touch the side of a text.
export function clearX(boxes, { from, to, top, bottom, want }) {
  if (from > to) return null;
  const near = inWay(boxes, top, bottom);
  const places = [Math.max(from, Math.min(to, want)), from, to, ...near.flatMap((b) => [b.left - SIDE, b.right + SIDE])];
  return places
    .filter((x) => x >= from && x <= to && !near.some((b) => x > b.left - SIDE && x < b.right + SIDE))
    .sort((p, q) => Math.abs(p - want) - Math.abs(q - want))[0] ?? null;
}

// The x that crosses the fewest texts, for when something has to go up in any case.
export function clearestX(boxes, way) {
  const clear = clearX(boxes, way);
  if (clear !== null) return clear;
  const near = inWay(boxes, way.top, way.bottom);
  let best = { x: way.want, count: Infinity };
  for (let x = way.from; x <= way.to; x += 4) {
    const count = near.filter((b) => x > b.left - SIDE && x < b.right + SIDE).length;
    if (count < best.count || (count === best.count && Math.abs(x - way.want) < Math.abs(best.x - way.want))) best = { x, count };
  }
  return best.x;
}
