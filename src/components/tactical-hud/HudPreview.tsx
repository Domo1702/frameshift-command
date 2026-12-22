import { useTranslation } from 'react-i18next';
import { isOneOf } from '../../lib/closed-sets';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { layoutPanels, type Activity, type Panel } from '../../lib/tactical-hud/model';
import { previewArtwork } from '../../lib/tactical-hud/paint';
import { describeCard, type Card } from '../../lib/tactical-hud/skin';
import { reasonText } from '../../lib/tactical-hud/copy';
import { useHud } from '../../lib/tactical-hud/store';

const art: Record<Activity, string> = {
  mining: 'mining.webp',
  exobiology: 'exobiology.webp',
  combat: 'combat.webp',
  notifications: 'notifications.webp',
};
type Dimensions = readonly [number, number];

function Tile({
  card,
  url,
  size,
  interactive,
  begin,
  keyboard,
}: {
  card: Card;
  url: string;
  size: Dimensions;
  interactive: boolean;
  begin: (event: PointerEvent<SVGGElement>) => void;
  keyboard: (event: KeyboardEvent<SVGGElement>) => void;
}) {
  const [width, height] = size;
  const x = card.x * width,
    y = card.y * height,
    w = card.width * width,
    h = card.height * height;
  const { t: l10n } = useTranslation('overlay');
  const description = describeCard(card);
  return (
    <g
      transform={'translate(' + x + ' ' + y + ')'}
      data-hud-panel={card.id}
      tabIndex={interactive ? 0 : undefined}
      role={interactive ? 'button' : 'group'}
      aria-label={
        interactive
          ? l10n('hudPreview.message.moveWithArrowKeys', { value: card.title })
          : card.title
      }
      className={interactive ? 'tactical-hud-draggable' : undefined}
      onPointerDown={interactive ? begin : undefined}
      onKeyDown={interactive ? keyboard : undefined}
    >
      <title>{card.title}</title>
      {description && <desc>{description}</desc>}
      <image
        href={url}
        width={w}
        height={h}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      />
      {interactive && (
        <rect className="tactical-hud-hit-area" width={w} height={h} fill="transparent" />
      )}
    </g>
  );
}
export function HudPreview({
  mode,
  cards,
  size,
  decision,
  move,
}: {
  mode: Activity;
  cards: Card[];
  size: Dimensions;
  decision: string;
  move: (panel: Panel, x: number, y: number) => void;
}) {
  const { t: l10n } = useTranslation('overlay');
  const stage = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{
    id: Panel;
    x: number;
    y: number;
    left: number;
    top: number;
    pointer: number;
  } | null>(null);
  const [width, height] = size;
  const panels = layoutPanels(mode);
  const shown = decision === 'Eligible to render';
  const [rendered, setRendered] = useState<{
    mode: Activity;
    entries: { card: Card; url: string }[];
  }>();
  const [error, setError] = useState(false);
  const recoveredArtwork = useHud((state) => {
    const { lastError, lastSuccessAt } = state.synchronisation;
    return lastError?.subsystem === 'artwork' &&
      lastSuccessAt !== null &&
      lastSuccessAt >= lastError.at
      ? lastError.at
      : null;
  });
  useEffect(() => {
    if (!shown) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    function load() {
      void previewArtwork(cards).then(
        (urls) => {
          if (!active) return;
          setError(false);
          setRendered({ mode, entries: cards.map((card, index) => ({ card, url: urls[index] })) });
        },
        () => {
          if (!active) return;
          if (++attempts < 3) timer = setTimeout(load, 250 * attempts);
          else setError(true);
        },
      );
    }
    load();
    return () => {
      active = false;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [cards, mode, shown, recoveredArtwork]);
  function start(event: PointerEvent<SVGGElement>, card: Card) {
    if (event.button !== 0 || !isOneOf(panels, card.id)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: card.id,
      x: event.clientX,
      y: event.clientY,
      left: card.x,
      top: card.y,
      pointer: event.pointerId,
    };
  }
  function motion(event: PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    const box = stage.current?.getBoundingClientRect();
    if (!box || !active || active.pointer !== event.pointerId) return;
    move(
      active.id,
      active.left + (event.clientX - active.x) / box.width,
      active.top + (event.clientY - active.y) / box.height,
    );
  }
  function keyboard(event: KeyboardEvent<SVGGElement>, card: Card) {
    const direction = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    if (!direction) return;
    event.preventDefault();
    const nudge = event.shiftKey ? 0.02 : 0.005;
    if (isOneOf(panels, card.id))
      move(card.id, card.x + direction[0] * nudge, card.y + direction[1] * nudge);
  }
  return (
    <div
      className="tactical-hud-stage"
      ref={stage}
      style={{
        aspectRatio: width + ' / ' + height,
        backgroundImage: 'url(/art/tactical-hud/' + art[mode] + ')',
      }}
    >
      <svg
        viewBox={'0 0 ' + width + ' ' + height}
        aria-label={l10n('hudPreview.accessible.cockpitOverlayPreview')}
        onPointerMove={motion}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        {shown &&
          rendered?.mode === mode &&
          rendered.entries.map(({ card, url }) => (
            <Tile
              key={card.id}
              card={card}
              url={url}
              size={size}
              interactive={isOneOf(panels, card.id)}
              begin={(event) => start(event, card)}
              keyboard={(event) => keyboard(event, card)}
            />
          ))}
      </svg>
      {shown && error && (
        <div className="tactical-hud-suppression" role="status">
          {l10n('hudPreview.text.hudArtworkCould')}
        </div>
      )}
      {!shown && (
        <div className="tactical-hud-suppression" role="status">
          <b>{l10n('hudPreview.text.hudHidden')}</b>
          <span>{reasonText(decision)}</span>
        </div>
      )}
    </div>
  );
}
