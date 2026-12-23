// Elite Intel scrolls the page FrameShift has open, for a commander who cannot reach the mouse: in the VR cockpit
// mirror, or with both hands on the stick.

export type ScrollVoiceDirection = 'up' | 'down' | 'top' | 'bottom';
/** `moved` is false when everything on the page is already at that end, or it all fits on the screen. */
type ScrollVoiceState = { ok: true; moved: boolean };
export type ScrollVoice = (direction: ScrollVoiceDirection) => Promise<ScrollVoiceState>;

/** How much of the visible height one step moves; the rest stays on screen, so the commander keeps their place. */
const stepShare = 0.8;
const modal = 'dialog[open], [role="dialog"][aria-modal="true"]';

// WHY a promise executor: a DOM error then rejects, so the client answers `scroll_failed` instead of leaving
// Elite Intel to time out. An `async` function would too, but the lint rule `require-await` refuses one without an
// `await`.
export const scrollVoice: ScrollVoice = (direction) =>
  new Promise((resolve) =>
    // `some` stops at the first area that moves.
    resolve({ ok: true, moved: areas().some((area) => scroll(area, direction)) }),
  );

/**
 * What a scroll may move, in the order it is tried. An open dialog covers the page, so only it scrolls. Otherwise
 * the page itself comes first, and then the largest list on screen that scrolls by itself, so its end can be reached
 * once the page is at its own.
 */
function areas(): Element[] {
  const dialog = [...document.querySelectorAll(modal)].at(-1);
  if (dialog) return largestScroller([dialog, ...dialog.querySelectorAll('*')]);
  const page = document.scrollingElement;
  return [...(page ? [page] : []), ...largestScroller([...document.querySelectorAll('main *')])];
}

function largestScroller(elements: Element[]): Element[] {
  const [largest] = elements
    .filter((element) => scrollsByItself(element) && onScreen(element))
    .sort((a, b) => area(b) - area(a));
  return largest ? [largest] : [];
}

function scrollsByItself(element: Element) {
  return (
    element.scrollHeight > element.clientHeight &&
    ['auto', 'scroll'].includes(getComputedStyle(element).overflowY)
  );
}

function onScreen(element: Element) {
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > 0 && top < window.innerHeight;
}

const area = (element: Element) => element.clientWidth * element.clientHeight;

/** Moves at once, never smoothly, so the position read back is the one it ends on. */
function scroll(element: Element, direction: ScrollVoiceDirection) {
  const before = element.scrollTop;
  const step = element.clientHeight * stepShare;
  const end = element.scrollHeight - element.clientHeight;
  const top = { up: before - step, down: before + step, top: 0, bottom: end }[direction];
  element.scrollTo({ top: Math.min(Math.max(top, 0), end), behavior: 'instant' });
  // Positions can be fractions of a pixel on a scaled display; less than one is no movement anybody sees.
  return Math.abs(element.scrollTop - before) >= 1;
}
