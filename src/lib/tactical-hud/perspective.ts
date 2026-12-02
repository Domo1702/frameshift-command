/** A canvas's 2D context; the HUD's canvases are created for 2D drawing, so it is always available. */
export function context2d(
  canvas: HTMLCanvasElement,
  options?: CanvasRenderingContext2DSettings,
): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', options);
  if (!ctx) throw new Error('Canvas 2D drawing is unavailable');
  return ctx;
}
export type PanelAngles = { twist: number; tilt: number };
type Point = { x: number; y: number };

export function panelProjection(width: number, height: number, { twist, tilt }: PanelAngles) {
  const yaw = (twist * Math.PI) / 180;
  const roll = (tilt * Math.PI) / 180;
  const focal = width * 2.25;
  const cx = width / 2,
    cy = height / 2;
  const projectedX = Math.cos(yaw),
    depth = Math.sin(yaw);
  const cosRoll = Math.cos(roll),
    sinRoll = Math.sin(roll);

  function camera(x: number, y: number): Point {
    const sizing = focal / (focal + depth * x);
    const horizontal = projectedX * x;
    return {
      x: (horizontal * cosRoll - y * sinRoll) * sizing,
      y: (horizontal * sinRoll + y * cosRoll) * sizing,
    };
  }

  const corners = [camera(-cx, -cy), camera(cx, -cy), camera(cx, cy), camera(-cx, cy)];
  const maxX = Math.max(...corners.map(({ x }) => Math.abs(x)));
  const maxY = Math.max(...corners.map(({ y }) => Math.abs(y)));
  // Fit the view about the panel's own center. Turning a panel never moves its layout anchor.
  const fit = Math.min(cx / maxX, cy / maxY);
  return {
    project: (x: number, y: number): Point => {
      const point = camera(x - cx, y - cy);
      return { x: cx + fit * point.x, y: cy + fit * point.y };
    },
    unproject: (x: number, y: number): Point => {
      const screenX = (x - cx) / fit,
        screenY = (y - cy) / fit;
      const horizontal = screenX * cosRoll + screenY * sinRoll;
      const vertical = screenY * cosRoll - screenX * sinRoll;
      const localX = (focal * horizontal) / (focal * projectedX - depth * horizontal);
      return { x: cx + localX, y: cy + (vertical * (focal + depth * localX)) / focal };
    },
  };
}

export function projectPanelArtwork(
  source: HTMLCanvasElement,
  angles: PanelAngles,
): HTMLCanvasElement {
  if (angles.twist === 0 && angles.tilt === 0) return source;
  const { width, height } = source;
  const { unproject } = panelProjection(width, height, angles);
  const input = context2d(source).getImageData(0, 0, width, height).data;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = context2d(canvas, { willReadFrequently: true });
  const output = ctx.createImageData(width, height);
  const pixels = output.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sample = unproject(x + 0.5, y + 0.5);
      if (sample.x < 0 || sample.y < 0 || sample.x >= width || sample.y >= height) continue;
      const sx = Math.max(0, sample.x - 0.5),
        sy = Math.max(0, sample.y - 0.5);
      const left = Math.floor(sx),
        top = Math.floor(sy);
      const fx = sx - left,
        fy = sy - top;
      const a = (top * width + left) * 4;
      const b = left + 1 < width ? a + 4 : a;
      const c = top + 1 < height ? a + width * 4 : a;
      const d = top + 1 < height ? b + width * 4 : b;

      // Weight by coverage before blending the color channels to keep transparent edges clean.
      const wa = (1 - fx) * (1 - fy) * input[a + 3];
      const wb = fx * (1 - fy) * input[b + 3];
      const wc = (1 - fx) * fy * input[c + 3];
      const wd = fx * fy * input[d + 3];
      const alpha = wa + wb + wc + wd;
      if (alpha < 0.5) continue;

      const target = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        pixels[target + channel] =
          (wa * input[a + channel] +
            wb * input[b + channel] +
            wc * input[c + channel] +
            wd * input[d + channel]) /
          alpha;
      }
      pixels[target + 3] = alpha;
    }
  }
  ctx.putImageData(output, 0, 0);
  return canvas;
}
