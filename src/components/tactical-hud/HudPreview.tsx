import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { panels, type Activity, type Panel } from '../../lib/tactical-hud/model';
import type { Card } from '../../lib/tactical-hud/simulation';

const art: Record<Activity, string> = {
  mining: 'mining.webp', exobiology: 'exobiology.webp', combat: 'combat.webp', notifications: 'notifications.webp',
};
type Dimensions = readonly [number, number];

function Tile({ card, size, interactive, begin, keyboard }: {
  card: Card; size: Dimensions; interactive: boolean;
  begin: (event: PointerEvent<SVGGElement>) => void;
  keyboard: (event: KeyboardEvent<SVGGElement>) => void;
}) {
  const [width, height] = size;
  const x = card.x * width, y = card.y * height, w = card.width * width, h = card.height * height;
  const cut = Math.min(w / 8, h / 4, 9 * height / 1080);
  const inset = Math.min(w / 10, cut + 1);
  const font = card.font * height;
  const line = Math.min(font * 1.3, (h - 2 * inset) / (card.lines.length + 1));
  const path = [[cut, 0], [w - cut, 0], [w, cut], [w, h - cut], [w - cut, h], [cut, h], [0, h - cut], [0, cut]]
    .map((point) => point.join(',')).join(' ');
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}
      data-hud-panel={card.id}
      tabIndex={interactive ? 0 : undefined} role={interactive ? 'button' : 'group'}
      aria-label={interactive ? 'Move ' + card.title + ' with arrow keys' : card.title}
      className={interactive ? 'tactical-hud-draggable' : undefined}
      onPointerDown={interactive ? begin : undefined} onKeyDown={interactive ? keyboard : undefined}>
      <title>{[card.title, ...card.lines].join('\n')}</title>
      {card.glow > 0 && <polygon points={path} fill="none" stroke={card.accent} opacity={card.glow * .24} strokeWidth={(card.border + 5 / 1080) * height} />}
      <polygon points={path} fill={card.background} stroke={card.accent} strokeWidth={card.border * height} />
      <svg x={inset} y={inset} width={w - inset * 2} height={h - inset * 2} overflow="hidden" aria-hidden="true">
        {[card.title, ...card.lines].map((label, i) => (
          <text key={i} x="0" y={line * (.82 + i)} fontSize={Math.min(font, line)}
            fontWeight={i === 0 ? 700 : 450} fill={i === 0 ? card.accent : card.text}>{label}</text>
        ))}
      </svg>
    </g>
  );
}
export function HudPreview({ mode, cards, size, decision, move }: {
  mode: Activity; cards: Card[]; size: Dimensions; decision: string;
  move: (panel: Panel, x: number, y: number) => void;
}) {
  const stage = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ id: Panel; x: number; y: number; left: number; top: number; pointer: number } | null>(null);
  const [width, height] = size;
  const shown = decision === 'Eligible to render';
  function start(event: PointerEvent<SVGGElement>, card: Card) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: card.id as Panel, x: event.clientX, y: event.clientY, left: card.x, top: card.y, pointer: event.pointerId };
  }
  function motion(event: PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    const box = stage.current?.getBoundingClientRect();
    if (!box || !active || active.pointer !== event.pointerId) return;
    move(active.id, active.left + (event.clientX - active.x) / box.width, active.top + (event.clientY - active.y) / box.height);
  }
  function keyboard(event: KeyboardEvent<SVGGElement>, card: Card) {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const nudge = event.shiftKey ? .02 : .005;
    move(card.id as Panel, card.x + direction[0] * nudge, card.y + direction[1] * nudge);
  }
  return (
    <div className="tactical-hud-stage" ref={stage} style={{
      aspectRatio: width + ' / ' + height,
      backgroundImage: 'url(/art/tactical-hud/' + art[mode] + ')',
    }}>
      <svg viewBox={'0 0 ' + width + ' ' + height} aria-label="Cockpit overlay preview"
        onPointerMove={motion} onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
        {shown && cards.map((card) => (
          <Tile key={card.id} card={card} size={size} interactive={panels.includes(card.id as Panel)}
            begin={(event) => start(event, card)} keyboard={(event) => keyboard(event, card)} />
        ))}
      </svg>
      {!shown && <div className="tactical-hud-suppression" role="status"><b>HUD hidden</b><span>{decision}</span></div>}
    </div>
  );
}
