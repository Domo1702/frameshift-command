import { englishCopy, tCopy, tHud } from './copy';
import { translator } from '../../localization/i18n';
import { formatters } from '../../localization/formatters';
import { englishLocale, isLocale } from '../../localization/locale-registry';
import { gameLabel } from '../../localization/terminology/presentation';
import { referenceSize } from './model';
import { projectPanelArtwork, context2d } from './perspective';
import { tones, type Card, type Icon } from './skin';
import sprites from './sprites.json';

const root = '/art/tactical-hud/skin/';
const family = 'FrameShift HUD';
const light = '#fff1dc';
let assets: Promise<HTMLImageElement> | undefined;
function artwork() {
  return (assets ??= Promise.all([
    new FontFace(family, 'url(' + root + 'RobotoCondensed.ttf)', { weight: '100 900' }).load(),
    new FontFace(family, 'url(' + root + 'RobotoCondensed-Italic.ttf)', {
      weight: '100 900',
      style: 'italic',
    }).load(),
    (() => {
      const image = new Image();
      image.src = root + 'sprites.png';
      return image.decode().then(() => image);
    })(),
  ]).then(([upright, italic, atlas]) => {
    document.fonts.add(upright);
    document.fonts.add(italic);
    return atlas;
  }));
}

type Context = CanvasRenderingContext2D;
const language = () =>
  isLocale(translator.engine.language) ? translator.engine.language : englishLocale;
/** Demonstration credits; English keeps the figures it has always shown. */
const credits = (value: number) =>
  (englishCopy() ? value.toLocaleString('en-US') : formatters(language()).integer(value)) + ' CR';
type Graphic = Card['graphic'];
class Painter {
  constructor(
    readonly ctx: Context,
    readonly image: HTMLImageElement,
    readonly card: Card,
    readonly w: number,
    readonly h: number,
  ) {}
  get accent() {
    return this.card.accent;
  }
  color(tone?: keyof typeof tones) {
    return tone ? tones[tone] : light;
  }
  icon(key: Icon, x: number, y: number, w: number, h = w) {
    const [sx, sy, sw, sh] = sprites[key];
    const scale = Math.min(w / sw, h / sh);
    this.ctx.drawImage(
      this.image,
      sx,
      sy,
      sw,
      sh,
      x + (w - sw * scale) / 2,
      y + (h - sh * scale) / 2,
      sw * scale,
      sh * scale,
    );
  }
  font(size: number, weight = 400, italic = false) {
    this.ctx.font =
      (italic ? 'italic ' : '') +
      weight +
      ' ' +
      size * (this.card.fontSize / 15) +
      'px "' +
      family +
      '"';
  }
  text(
    value: string,
    x: number,
    y: number,
    size = 16,
    color = light,
    fit?: number,
    align: CanvasTextAlign = 'left',
    weight = 400,
    italic = false,
  ) {
    if (!value || (fit !== undefined && fit <= 0)) return;
    this.font(size, weight, italic);
    this.ctx.fillStyle = color;
    this.ctx.textAlign = align;
    this.ctx.textBaseline = 'middle';
    if (fit === undefined) this.ctx.fillText(value, x, y);
    else this.ctx.fillText(value, x, y, fit);
  }
  width(value: string, size = 16, weight = 400) {
    this.font(size, weight);
    return this.ctx.measureText(value).width;
  }
  line(x: number, y: number, x2: number, y2: number, color: string, width = 1) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  path(x: number, y: number, w: number, h: number, cut: number) {
    const shape = new Path2D();
    shape.moveTo(x + cut, y);
    shape.lineTo(x + w - cut, y);
    shape.lineTo(x + w, y + cut);
    shape.lineTo(x + w, y + h - cut);
    shape.lineTo(x + w - cut, y + h);
    shape.lineTo(x + cut, y + h);
    shape.lineTo(x, y + h - cut);
    shape.lineTo(x, y + cut);
    shape.closePath();
    return shape;
  }
  bevel(
    x: number,
    y: number,
    w: number,
    h: number,
    options: { cut?: number; color?: string; soft?: boolean; glow?: number } = {},
  ) {
    if (w <= 0 || h <= 0) return;
    const ctx = this.ctx;
    const color = options.color ?? this.accent;
    const shape = this.path(x, y, w, h, options.cut ?? 14);
    ctx.save();
    // A dark center keeps cockpit detail through the plate while the metal edges pick up the rim light.
    const base = ctx.createLinearGradient(0, y, 0, y + h);
    const opacity = (alpha: number) =>
      Math.round(this.card.background * alpha)
        .toString(16)
        .padStart(2, '0');
    base.addColorStop(0, '#261709' + opacity(222));
    base.addColorStop(0.18, '#0e0907' + opacity(234));
    base.addColorStop(0.83, '#030407' + opacity(246));
    base.addColorStop(1, '#1c0d06' + opacity(226));
    ctx.fillStyle = '#070503' + opacity(options.soft ? 84 : 135);
    ctx.fill(shape);
    ctx.fillStyle = base;
    ctx.fill(shape);
    ctx.lineWidth = this.card.border * (options.soft ? 0.72 : 1);
    const glow = (options.glow ?? 1) * this.card.glow;
    if (glow > 0) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 4 + glow * 14;
      ctx.strokeStyle = color + '99';
      ctx.stroke(shape);
      ctx.shadowBlur = 0;
    }
    const edge = ctx.createLinearGradient(x, y, x + w, y + h);
    edge.addColorStop(0, color);
    edge.addColorStop(0.28, color + '75');
    edge.addColorStop(0.66, color);
    edge.addColorStop(1, color + 'bd');
    ctx.strokeStyle = edge;
    ctx.stroke(shape);
    ctx.restore();
  }
  streak(x: number, y: number, length: number, color = this.accent, power = 1) {
    const ctx = this.ctx;
    if (length <= 0) return;
    const spread = ctx.createLinearGradient(x, 0, x + length, 0);
    spread.addColorStop(0, color + '00');
    spread.addColorStop(0.28, color + '75');
    spread.addColorStop(0.51, '#ffdf9f');
    spread.addColorStop(0.61, color + 'bb');
    spread.addColorStop(1, color + '00');
    ctx.save();
    ctx.globalAlpha *= power * this.card.glow;
    if (ctx.globalAlpha > 0) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 7;
      ctx.fillStyle = spread;
      ctx.fillRect(x, y, length, 2);
    }
    ctx.restore();
  }
  header(icon?: Icon, title = this.card.title) {
    const start = 22;
    const y = 30;
    if (icon) this.icon(icon, start, y - 14, icon === 'cobra' ? 57 : 30, 29);
    this.text(
      title,
      icon === 'cobra' ? 97 : icon ? 63 : start,
      y,
      21,
      icon === 'cobra' ? tones.amber : light,
      this.w - (icon ? 80 : 44),
      'left',
      450,
    );
    this.line(10, 51, this.w - 10, 51, this.accent + '80');
    this.streak(this.w * 0.47, 50, this.w * 0.37);
  }
  insetImage(icon: Icon, x: number, y: number, w: number, h: number) {
    this.ctx.save();
    this.ctx.clip(this.path(x, y, w, h, 9));
    this.icon(icon, x, y, w, h);
    this.ctx.restore();
    this.ctx.strokeStyle = this.accent + 'b3';
    this.ctx.lineWidth = 1;
    this.ctx.stroke(this.path(x, y, w, h, 9));
  }
  meter(
    x: number,
    y: number,
    w: number,
    value: number,
    segments = 10,
    color = '#ffc364',
    slope = true,
  ) {
    const ctx = this.ctx;
    ctx.save();
    const gap = slope ? 3 : 4,
      slot = w / segments,
      high = 11;
    for (let i = 0; i < segments; i++) {
      const start = x + i * slot,
        end = start + slot - gap;
      const skew = slope ? 5 : 0;
      const slant = new Path2D();
      slant.moveTo(start + skew, y);
      slant.lineTo(end + skew, y);
      slant.lineTo(end, y + high);
      slant.lineTo(start, y + high);
      slant.closePath();
      if (!slope) {
        ctx.beginPath();
        ctx.roundRect(start, y, slot - gap, high, 5);
      }
      const level = i < Math.round(value * segments);
      ctx.fillStyle = level ? color : '#59504a70';
      ctx.shadowColor = color;
      ctx.shadowBlur = level && !slope ? 6 : 0;
      if (slope) ctx.fill(slant);
      else ctx.fill();
      if (!slope) {
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = level ? '#c9ffe288' : '#f5e9dd90';
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  rows(graphic: Extract<Graphic, { kind: 'panel' }>) {
    const { rows, icon, columns } = graphic;
    this.bevel(5, 5, this.w - 10, this.h - 12, { cut: 17 });
    const hasHeader = columns !== 'route';
    if (hasHeader) this.header(icon);
    const top = hasHeader ? 55 : 15;
    const step = (this.h - top - 14) / rows.length;
    const valueColumn = columns === 'ship' ? 115 : columns === 'route' ? 139 : undefined;
    for (const [i, row] of rows.entries()) {
      const y = top + (i + 0.53) * step;
      const small = !hasHeader ? 14 : this.w < 310 ? 16 : step < 34 ? 14 : 15;
      const x = columns === 'route' ? 55 : row.icon ? 61 : 25;
      if (row.icon) this.icon(row.icon, 22, y - 12, 29, 24);
      if (!columns && !row.large && i > 0)
        this.line(18, top + i * step, this.w - 17, top + i * step, this.accent + '33', 0.8);
      this.text(
        row.label,
        x,
        y - (row.large ? 12 : 0),
        small,
        row.tone === 'amber' && !row.value ? tones.amber : light,
        valueColumn ? valueColumn - x - 8 : this.w - x - (row.value && !row.large ? 104 : 20),
      );
      this.text(
        row.value ?? '',
        valueColumn ?? this.w - 22,
        y + (row.large ? 4 : 0),
        row.large ? 21 : 17,
        this.color(row.tone),
        valueColumn ? this.w - valueColumn - 22 : row.large ? this.w - 44 : 137,
        columns ? 'left' : 'right',
        row.large ? 550 : 400,
      );
    }
    this.streak(this.w * 0.05, this.h - 9, this.w * 0.38, this.accent, 0.82);
  }
  samples(progress: number, body: string) {
    this.bevel(5, 6, this.w - 11, this.h - 13, { cut: 19 });
    this.header('dna');
    this.insetImage('species', 23, 62, 123, 116);
    const right = 163;
    this.text(tCopy('demoHud.text.speciesConfirmed'), right, 76, 15, light, this.w - right - 17);
    this.text('Stratum Tectonicas', right, 102, 23, light, this.w - right - 15, 'left', 500, true);
    this.line(right, 122, this.w - 22, 122, this.accent + '44');
    this.text(tCopy('demoHud.text.sampleProgress'), right, 141, 15, light, this.w - right - 62);
    this.text(progress + ' / 3', this.w - 25, 142, 17, light, undefined, 'right');
    this.meter(right, 164, this.w - right - 22, progress / 3, 3, '#39fcb0', false);
    for (const [i, [icon, label, value]] of (
      [
        ['sign', tHud('biologicalSignals'), '5'],
        ['planet', tHud('currentBody'), body],
        [
          'info',
          tCopy(
            progress === 3
              ? 'demoHud.text.chainComplete'
              : progress === 2
                ? 'demoHud.text.oneMoreSample'
                : 'demoHud.text.twoMoreSamples',
          ),
          '',
        ],
      ] as const
    ).entries()) {
      const y = 212 + i * 39;
      this.line(22, y - 18, this.w - 24, y - 18, this.accent + '44');
      this.icon(icon, 28, y - 14, 33, 28);
      this.text(label, 79, y, i === 2 ? 17 : 15, light, i === 2 ? this.w - 108 : 139);
      this.text(value, this.w - 22, y, 17, light, 99, 'right');
    }
    this.streak(22, this.h - 8, this.w * 0.48);
  }
  target(graphic: Extract<Graphic, { kind: 'target' }>) {
    this.bevel(5, 6, this.w - 11, this.h - 12, { cut: 20 });
    this.header('aim');
    const snapshot = [...tCopy('demoHud.text.scanSnapshot')].join(' ');
    this.text('◢  ' + snapshot + '  //', 23, 67, 14, light, 214);
    this.text(graphic.age, this.w - 23, 69, 12, tones.muted, 70, 'right');
    if (graphic.name === 'Federal Gunship') this.insetImage('ship', 22, 88, 128, 93);
    else this.insetImage('cobra', 22, 88, 128, 93);
    for (const [i, [name, value, color]] of (
      [
        [tCopy('demoHud.text.type'), graphic.name, light],
        [
          tCopy('demoHud.text.status'),
          graphic.scan ? tCopy('demoHud.text.wanted') : '—',
          tones.red,
        ],
        [
          tCopy('demoHud.text.combatRank'),
          graphic.scan ? gameLabel(language(), 'combatRank', 'Dangerous', 'Dangerous') : '—',
          tones.red,
        ],
        [tCopy('demoHud.text.bountyValue'), graphic.scan ? credits(2460000) : '—', tones.amber],
      ] as const
    ).entries()) {
      const y = 101 + i * 22;
      const labelWidth = Math.min(85, this.width(name, 14));
      this.text(name, 164, y, 14, light, labelWidth);
      const readingStart = 173 + labelWidth;
      this.text(value, readingStart, y, 15, color, this.w - readingStart - 19);
    }
    const values = [
      {
        icon: 'molecule',
        title: tCopy('demoHud.text.subsystem', {
          value: englishCopy()
            ? 'Power Plant'
            : gameLabel(language(), 'module', 'int_powerplant_size2_class1', 'Power Plant'),
        }),
        value: 63,
        color: '#ff9b34',
      },
      { icon: 'shield', title: tCopy('demoHud.text.targetHull'), value: 78, color: '#ffcf8a' },
      {
        icon: 'shieldBlue',
        title: tCopy('demoHud.text.targetShields'),
        value: 42,
        color: '#73dffa',
      },
    ] as const;
    for (const [i, row] of values.entries()) {
      const y = 202 + i * 47;
      this.line(20, y - 11, this.w - 18, y - 11, this.accent + '43');
      this.icon(row.icon, 25, y - 2, 29, 25);
      this.text(row.title, 67, y + 5, 15, light, this.w - 126);
      this.text(
        graphic.scan ? row.value + '%' : '—',
        this.w - 20,
        y + 5,
        18,
        tones.amber,
        38,
        'right',
      );
      this.meter(69, y + 21, this.w - 104, graphic.scan ? row.value / 100 : 0, 10, row.color);
    }
  }
  session(graphic: Extract<Graphic, { kind: 'session' }>) {
    this.bevel(5, 6, this.w - 11, this.h - 11, { cut: 20 });
    this.header('graph');
    const value = (name: string, text: string, icon: Icon, y: number, color: string, max = 110) => {
      this.icon(icon, 23, y - 11, 27, 23);
      this.text(name, 63, y, 15, light, this.w - max - 76);
      this.text(text, this.w - 21, y, 18, color, max, 'right');
    };
    value(
      tCopy('demoHud.text.ownShields'),
      graphic.shields ? tHud('online') : tHud('offline'),
      'shieldBlue',
      75,
      graphic.shields ? tones.cyan : tones.red,
    );
    this.line(19, 89, this.w - 18, 89, this.accent + '44');
    value(tCopy('demoHud.text.ownHull'), graphic.hull + '%', 'hull', 107, tones.amber);
    this.meter(this.w - 185, 113, 116, graphic.hull / 100, 6, '#ffbb49');
    this.line(19, 128, this.w - 18, 128, this.accent + '44');
    this.icon('pips', 23, 141, 29, 25);
    this.text(tCopy('demoHud.text.pips'), 63, 151, 15);
    for (const [i, system] of ['SYS', 'ENG', 'WEP'].entries()) {
      const x = 69 + i * 96;
      this.meter(x + 4, 170, 53, i === 1 ? 0.67 : 0.8, 3, '#ffbb49');
      this.text(system, x + 31, 195, 16, tones.amber, 38, 'center');
    }
    for (const [i, [name, reading, icon]] of (
      [
        [tCopy('demoHud.text.bountiesEarnedSession'), graphic.bounties, 'credits'],
        [tCopy('demoHud.text.rewardedKills'), String(graphic.kills), 'aim'],
        [tCopy('demoHud.text.wingCount', { value: 2 }), '', 'pips'],
      ] as const
    ).entries()) {
      const y = 223 + i * 33;
      this.line(19, y - 15, this.w - 18, y - 15, this.accent + '44');
      value(name, reading, icon, y, tones.amber);
    }
    this.text('CMDR Rayden, CMDR Vela', 65, 311, 16, light, this.w - 90);
  }
  banner(graphic: Extract<Graphic, { kind: 'banner' }>) {
    const main = Math.min(this.w - 23, this.w * 0.69);
    const x = (this.w - main) / 2;
    this.bevel(x, 4, main, this.h - 13, { cut: 17, color: '#ff7f17' });
    const ctx = this.ctx;
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.translate(this.w / 2, 0);
      ctx.scale(sign, 1);
      const wedge = new Path2D();
      wedge.moveTo(main / 2 + 8, this.h - 9);
      wedge.lineTo(main / 2 + 21, this.h - 9);
      wedge.lineTo(main / 2 + 29, this.h * 0.56);
      wedge.lineTo(this.w / 2 - 5, this.h * 0.56);
      wedge.lineTo(main / 2 + 17, this.h * 0.49);
      wedge.closePath();
      const color = ctx.createLinearGradient(main / 2, 0, this.w / 2, 0);
      color.addColorStop(0, '#ff7919');
      color.addColorStop(1, '#cc560800');
      ctx.fillStyle = color;
      ctx.fill(wedge);
      ctx.restore();
    }
    const textSize = 21;
    const words = graphic.label + '  //  ';
    const labelWidth = this.width(words, textSize, 550);
    const detailWidth = this.width(graphic.detail, textSize, 450);
    const iconWidth = 42;
    const factor = Math.min(1, (main - 39 - iconWidth) / (labelWidth + detailWidth));
    const textX = (this.w - (labelWidth + detailWidth) * factor - iconWidth) / 2;
    this.icon(graphic.icon, textX, this.h / 2 - 20, 32, 33);
    this.text(
      words,
      textX + iconWidth,
      this.h / 2 - 2,
      textSize,
      this.accent,
      labelWidth * factor,
      'left',
      550,
    );
    this.text(
      graphic.detail,
      textX + iconWidth + labelWidth * factor,
      this.h / 2 - 2,
      textSize,
      this.color(graphic.tone),
      detailWidth * factor,
      'left',
      450,
    );
    this.streak(x + main * 0.17, this.h - 10, main * 0.64);
  }
  footer(graphic: Extract<Graphic, { kind: 'footer' }>) {
    this.bevel(6, 6, this.w - 12, this.h - 12, { cut: 18 });
    const textSize = 16;
    const slots = graphic.segments.map(
      (part) =>
        this.width(part.label ?? '', textSize, 500) +
        this.width(part.value, textSize) +
        (part.icon ? 36 : 0) +
        (part.progress !== undefined ? 140 : 0) +
        20,
    );
    const full = slots.reduce((a, b) => a + b, 0);
    const scale = Math.min(1, (this.w - 66) / full);
    const remainder = (this.w - 64 - full * scale) / graphic.segments.length;
    let left = 31;
    for (const [i, part] of graphic.segments.entries()) {
      const slot = slots[i] * scale + remainder;
      let x = left;
      if (i) this.line(x - 13, 13, x - 13, this.h - 13, this.accent + '85');
      if (part.icon) {
        this.icon(part.icon, x, this.h / 2 - 14, 28);
        x += 35;
      }
      if (part.label) {
        const length = this.width(part.label, textSize, 500) * scale;
        this.text(part.label, x, this.h / 2, textSize, tones.amber, length, 'left', 500);
        x += length + 7;
      }
      if (part.progress !== undefined) {
        const y = this.h / 2;
        const start = x + 17,
          end = Math.min(left + slot - 19, start + 105);
        this.line(start, y, end, y, '#dfc99b9a', 1.2);
        this.line(start, y, start + ((end - start) * (part.progress - 1)) / 2, y, '#39fcb0', 2);
        for (let dot = 0; dot < 3; dot++) {
          const center = start + ((end - start) * dot) / 2;
          this.ctx.beginPath();
          this.ctx.arc(center, y, 6, 0, Math.PI * 2);
          this.ctx.fillStyle = dot < part.progress ? '#39fcb0' : '#0c0c10';
          this.ctx.strokeStyle = dot < part.progress ? '#8afcc4' : '#ffe8cd';
          this.ctx.lineWidth = 1;
          this.ctx.fill();
          this.ctx.stroke();
        }
      } else {
        this.text(part.value, x, this.h / 2, textSize, this.color(part.tone), left + slot - x - 9);
      }
      left += slot;
    }
    this.streak(this.w * 0.33, 6, this.w * 0.37);
  }
  chrome(graphic: Extract<Graphic, { kind: 'chrome' }>) {
    if (graphic.role === 'brand') {
      this.icon('brand', 0, 0, this.w, this.h);
      return;
    }
    this.bevel(2, 3, this.w - 5, this.h - 6, { cut: 5, color: '#bb701b', soft: true });
    this.text(
      tHud('demoData'),
      this.w / 2,
      this.h / 2,
      11,
      tones.amber,
      this.w - 14,
      'center',
      600,
    );
  }
  alert(graphic: Extract<Graphic, { kind: 'notice' }>) {
    const color = this.color(graphic.tone);
    this.bevel(5, 8, this.w - 10, this.h - 15, { cut: 13, color });
    this.icon(graphic.icon, 21, this.h / 2 - 17, 35, 34);
    const text = this.card.title;
    const width = this.w - 91;
    const titleWidth = this.width(text + ' // ', 17, 550);
    const sideBySide =
      titleWidth < width * 0.53 && this.width(graphic.detail, 15) + titleWidth < width;
    this.text(
      text + (sideBySide ? '  //' : ''),
      69,
      this.h / 2 + (sideBySide ? 0 : -8),
      17,
      light,
      width,
      'left',
      550,
    );
    this.text(
      graphic.detail,
      sideBySide ? 78 + titleWidth : 69,
      this.h / 2 + (sideBySide ? 0 : 12),
      16,
      light,
      sideBySide ? width - titleWidth - 9 : width,
    );
    this.streak(this.w * 0.1, this.h - 9, this.w * 0.75, color, 0.8);
  }
  notifications() {
    this.bevel(5, 5, this.w - 10, this.h - 10, { cut: 15, soft: true });
    this.icon('radio', 25, 16, 36, 27);
    this.text(tHud('liveNotices'), 74, 27, 20, light, 241, 'left', 550);
    this.streak(this.w * 0.09, 45, this.w * 0.84);
  }
  noticeRow(notice: Extract<Graphic, { kind: 'notice-row' }>['item']) {
    const color = this.color(notice.tone);
    this.bevel(4, 4, this.w - 8, 53, { cut: 10, color, soft: true, glow: 0.32 });
    this.icon(notice.icon, 16, 14, 35, 35);
    this.text(notice.title, 65, 20, 17, light, this.w - 125, 'left', 500);
    this.text(notice.detail, 65, 41, 14, '#e9dfd0', this.w - 75);
    this.text(notice.age, this.w - 13, 19, 13, light, 55, 'right');
  }
  render() {
    const graphic = this.card.graphic;
    this.ctx.globalAlpha = this.card.opacity;
    switch (graphic.kind) {
      case 'panel':
        this.rows(graphic);
        break;
      case 'samples':
        this.samples(graphic.progress, graphic.body);
        break;
      case 'target':
        this.target(graphic);
        break;
      case 'session':
        this.session(graphic);
        break;
      case 'banner':
        this.banner(graphic);
        break;
      case 'footer':
        this.footer(graphic);
        break;
      case 'chrome':
        this.chrome(graphic);
        break;
      case 'notice':
        this.alert(graphic);
        break;
      case 'notice-list':
        this.notifications();
        break;
      case 'notice-row':
        this.noticeRow(graphic.item);
        break;
      case 'prospect-cue':
        this.bevel(5, 6, this.w - 10, this.h - 13, { cut: 13, soft: true });
        this.icon('aim', 17, 32, 31);
        this.text(
          tCopy('demoHud.text.prospector') + '  //',
          56,
          37,
          18,
          tones.amber,
          131,
          'left',
          500,
        );
        this.text(
          graphic.subject ?? tCopy('demoHud.text.metallicAsteroid'),
          57,
          59,
          16,
          light,
          this.w - 72,
        );
        this.text(
          graphic.advice,
          57,
          82,
          19,
          (graphic.positive ?? graphic.advice === 'MINE') ? tones.green : tones.amber,
          this.w - 72,
        );
        break;
    }
  }
}
type Art = { canvas: HTMLCanvasElement; image?: string; packed?: string };
const cache = new Map<string, Art>();
function render(card: Card, atlas: HTMLImageElement) {
  const { design, title, graphic, accent, opacity, background, fontSize, border, glow, angles } =
    card;
  const key = JSON.stringify([
    translator.engine.language,
    design.width,
    design.height,
    title,
    graphic,
    accent,
    opacity,
    background,
    fontSize,
    border,
    glow,
    angles?.twist ?? 0,
    angles?.tilt ?? 0,
  ]);
  const saved = cache.get(key);
  if (saved) return saved;
  const oldest = cache.keys().next();
  if (cache.size >= 48 && !oldest.done) cache.delete(oldest.value);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(design.width * referenceSize[0]);
  canvas.height = Math.round(design.height * referenceSize[1]);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('HUD artwork requires a 2D canvas');
  new Painter(ctx, atlas, card, canvas.width, canvas.height).render();
  const entry: Art = { canvas: angles ? projectPanelArtwork(canvas, angles) : canvas };
  cache.set(key, entry);
  return entry;
}

export async function previewArtwork(cards: Card[]) {
  const atlas = await artwork();
  return cards.map((card) => {
    const art = render(card, atlas);
    return (art.image ??= art.canvas.toDataURL());
  });
}

export async function rendererArtwork(live: Card[], fixture: Card[]) {
  const atlas = await artwork();
  const pack = (card: Card) => {
    const art = render(card, atlas);
    const packed = (art.packed ??= packCanvas(art.canvas));
    return {
      id: card.id,
      x: card.x,
      y: card.y,
      width: card.width,
      height: card.height,
      font: card.fontSize / 1080,
      border: card.border / 1080,
      glow: card.glow,
      accent: card.accent + 'ff',
      text: light + 'ff',
      background: '#00000000',
      expiresAt: card.expiresAt,
      title: card.title,
      lines: [],
      packed,
    };
  };
  return { cards: live.map(pack), fixtureCards: fixture.map(pack) };
}
function packCanvas(canvas: HTMLCanvasElement) {
  const { width, height } = canvas;
  const rgba = context2d(canvas).getImageData(0, 0, width, height).data;
  const pixels = new Uint32Array(width * height);
  // Premultiplied BGRA is accepted by both the Direct2D and OpenGL texture paths.
  for (let i = 0; i < pixels.length; i++) {
    const at = i * 4,
      alpha = rgba[at + 3];
    const r = Math.round((rgba[at] * alpha) / 255);
    const g = Math.round((rgba[at + 1] * alpha) / 255);
    const b = Math.round((rgba[at + 2] * alpha) / 255);
    pixels[i] = (alpha << 24) | (r << 16) | (g << 8) | b;
  }
  const packed = new Uint8Array(4 + pixels.length * 5);
  const view = new DataView(packed.buffer);
  view.setUint16(0, width, true);
  view.setUint16(2, height, true);
  let at = 4,
    pixel = 0;
  const repeats = (index: number) => {
    let end = index + 1;
    while (end < pixels.length && end < index + 128 && pixels[end] === pixels[index]) end++;
    return end - index;
  };
  while (pixel < pixels.length) {
    const run = repeats(pixel);
    if (run >= 3) {
      packed[at++] = 127 + run;
      view.setUint32(at, pixels[pixel], true);
      at += 4;
      pixel += run;
      continue;
    }
    const first = pixel++;
    while (pixel < pixels.length && pixel - first < 128 && repeats(pixel) < 3) pixel++;
    packed[at++] = pixel - first - 1;
    for (let i = first; i < pixel; i++, at += 4) view.setUint32(at, pixels[i], true);
  }
  let bytes = '';
  for (let i = 0; i < at; i += 8192)
    bytes += String.fromCharCode(...packed.subarray(i, Math.min(at, i + 8192)));
  return btoa(bytes);
}
