import type { ReactNode } from 'react';
import { useDisplayFormat } from '../../localization/use-display-format';

/** The small form and readout pieces the Tactical HUD settings and intelligence screens share. */

/** A labelled control. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="tactical-hud-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** A list of labelled readings. */
export function Readout({ values }: { values: ReadonlyArray<readonly [string, ReactNode]> }) {
  return (
    <dl className="tactical-hud-readout">
      {values.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Toggle({
  label,
  checked,
  change,
}: {
  label: string;
  checked: boolean;
  change: (checked: boolean) => void;
}) {
  return (
    <label className="tactical-hud-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />{' '}
      <span>{label}</span>
    </label>
  );
}

export function Range({
  label,
  value,
  min,
  max,
  step,
  suffix,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  change: (value: number) => void;
}) {
  const { decimal } = useDisplayFormat();
  return (
    <label className="tactical-hud-range">
      <span>
        {label}{' '}
        <b>
          {decimal(value)}
          {suffix}
        </b>
      </span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  );
}
