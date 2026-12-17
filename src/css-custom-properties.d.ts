import 'react';

declare module 'react' {
  /** Inline styles may set CSS custom properties (`--name`), which the stylesheet reads. */
  interface CSSProperties {
    [property: `--${string}`]: string | number | undefined;
  }
}
