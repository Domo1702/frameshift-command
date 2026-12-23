import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { scrollVoice } from './scroll-voice';

/** Gives an element the sizes jsdom does not lay out, and a scroll position that stops at its ends. */
function sized(element: Element, visible: number, content: number, { width = 1000, top = 0 } = {}) {
  let position = 0;
  Object.defineProperties(element, {
    clientHeight: { configurable: true, value: visible },
    clientWidth: { configurable: true, value: width },
    scrollHeight: { configurable: true, value: content },
    scrollTop: { configurable: true, get: () => position },
    scrollTo: {
      configurable: true,
      value: (to: ScrollToOptions) => {
        position = Math.min(Math.max(to.top ?? 0, 0), content - visible);
      },
    },
  });
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, top, width, visible));
  return element;
}
function add(html: string, parent: Element = document.body) {
  parent.insertAdjacentHTML('beforeend', html);
  const element = parent.lastElementChild;
  if (!element) throw Error(`Nothing was added for ${html}.`);
  return element;
}
const list = '<div style="overflow-y: auto"></div>';

let page: Element;
let main: Element;
beforeEach(() => {
  document.body.innerHTML = '';
  page = document.documentElement;
  Object.defineProperty(document, 'scrollingElement', { configurable: true, value: page });
  main = add('<main></main>');
});
afterEach(() => vi.restoreAllMocks());

it('moves the page by most of a screen, or to an end, and says when it is there already', async () => {
  sized(page, 1000, 3000);
  await expect(scrollVoice('up')).resolves.toEqual({ ok: true, moved: false });
  await expect(scrollVoice('down')).resolves.toEqual({ ok: true, moved: true });
  expect(page.scrollTop).toBe(800);
  await scrollVoice('down');
  expect(page.scrollTop).toBe(1600);
  await expect(scrollVoice('bottom')).resolves.toMatchObject({ moved: true });
  expect(page.scrollTop).toBe(2000);
  await expect(scrollVoice('down')).resolves.toMatchObject({ moved: false });
  await scrollVoice('up');
  expect(page.scrollTop).toBe(1200);
  await expect(scrollVoice('top')).resolves.toMatchObject({ moved: true });
  expect(page.scrollTop).toBe(0);
  await expect(scrollVoice('top')).resolves.toMatchObject({ moved: false });
});

it('scrolls the largest list on screen once the page is at its end', async () => {
  sized(page, 1000, 1100);
  const small = sized(add(list, main), 200, 900);
  const large = sized(add(list, main), 600, 2000);
  const below = sized(add(list, main), 900, 5000, { top: 1500 });
  await scrollVoice('down');
  expect([page.scrollTop, large.scrollTop]).toEqual([100, 0]);
  await expect(scrollVoice('down')).resolves.toMatchObject({ moved: true });
  expect(large.scrollTop).toBe(480);
  await scrollVoice('bottom');
  expect(large.scrollTop).toBe(1400);
  await expect(scrollVoice('down')).resolves.toMatchObject({ moved: false });
  expect([small.scrollTop, below.scrollTop]).toEqual([0, 0]);
});

it('leaves an element that hides its overflow alone', async () => {
  sized(page, 1000, 1000);
  const clipped = sized(add('<div style="overflow-y: hidden"></div>', main), 500, 900);
  await expect(scrollVoice('down')).resolves.toMatchObject({ moved: false });
  expect(clipped.scrollTop).toBe(0);
});

it('rejects rather than throws when the page cannot be scrolled', async () => {
  sized(page, 1000, 3000);
  Object.defineProperty(page, 'scrollTo', {
    configurable: true,
    value: () => {
      throw new Error('scrollTo is not a function');
    },
  });
  const answer = scrollVoice('down');
  await expect(answer).rejects.toThrow('scrollTo');
});

it('scrolls an open dialog, never the page under it', async () => {
  sized(page, 1000, 3000);
  const dialog = add('<dialog open></dialog>');
  const content = sized(add(list, dialog), 400, 1000);
  await expect(scrollVoice('down')).resolves.toMatchObject({ moved: true });
  expect([page.scrollTop, content.scrollTop]).toEqual([0, 320]);
  await scrollVoice('bottom');
  await expect(scrollVoice('down')).resolves.toMatchObject({ moved: false });
  expect(page.scrollTop).toBe(0);
});
