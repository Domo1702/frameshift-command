import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { isOneOf } from '../../lib/closed-sets';
import { record } from '../../lib/source-row';
import { useHud } from '../../lib/tactical-hud/store';
import {
  defaultVrLayout,
  estimatedPanelRadius,
  readVrLayout,
  validVrName,
  vrFields,
  vrSlots,
  vrTargets,
  type VrLayout,
  type VrSlot,
} from '../../lib/tactical-hud/vr';
import { displayLocale, download } from '../../lib/utils';
import { tCopy } from '../../lib/tactical-hud/copy';
import { Button } from '../ui/button';
import './vr-settings.css';

const aspects: Record<VrSlot, number> = { left: 0.75, right: 0.75, notice: 0.29, strip: 0.19 };
// The runtime reports these ids; one this code does not know shows the generic status text.
const reasonKeys = {
  disabled: 'disabled',
  'runtime-unavailable': 'runtimeUnavailable',
  'loader-unavailable': 'loaderUnavailable',
  'incompatible-runtime': 'incompatibleRuntime',
  'runtime-not-installed': 'runtimeNotInstalled',
  'runtime-inactive': 'runtimeInactive',
  'initialization-failed': 'initializationFailed',
  'headset-unavailable': 'headsetUnavailable',
  'tracking-unavailable': 'trackingUnavailable',
  dashboard: 'dashboard',
  'unverified-scene': 'unverifiedScene',
  'parent-suppressed': 'parentSuppressed',
  'calibration-required': 'calibrationRequired',
  'submission-failed': 'submissionFailed',
  'layout-obstructed': 'layoutObstructed',
  'empty-scene': 'emptyScene',
  visible: 'visible',
} as const;
/** A VR panel setting in the display language; English keeps the figure it has always shown. */
const vrFigure = (value: number) => {
  const locale = displayLocale();
  return locale ? value.toLocaleString(locale) : value;
};

function SpatialPreview({ layout }: { layout: VrLayout }) {
  const { t: l10n } = useTranslation('overlay');
  const { exclusionYaw, exclusionPitch, panels } = layout;
  const box = (yaw: number, pitch: number, width: number, height: number) => ({
    left: `${((yaw + 75) / 150) * 100}%`,
    top: `${((55 - pitch) / 110) * 100}%`,
    width: `${(width / 150) * 100}%`,
    height: `${(height / 110) * 100}%`,
  });
  const guarded = vrSlots.filter((slot) => {
    const p = panels[slot];
    const radius = estimatedPanelRadius(p, aspects[slot]);
    return (
      p.enabled &&
      Math.abs(p.yaw) < exclusionYaw + radius &&
      Math.abs(p.pitch) < exclusionPitch + radius
    );
  });
  return (
    <>
      <div
        className="vr-angle-preview"
        role="img"
        aria-label={l10n('spatialPreview.accessible.approximateFrontView')}
      >
        <div className="vr-exclusion" style={box(0, 0, exclusionYaw * 2, exclusionPitch * 2)}>
          {l10n('spatialPreview.text.clearView')}
        </div>
        {vrSlots
          .filter((slot) => panels[slot].enabled)
          .map((slot) => {
            const p = panels[slot];
            return (
              <div
                className="vr-angle-panel"
                data-guarded={guarded.includes(slot)}
                key={slot}
                style={{
                  ...box(p.yaw, p.pitch, p.angle, p.angle * aspects[slot]),
                  rotate: `${-p.roll}deg`,
                }}
              >
                {l10n(`vrSettings.slot.${slot}`)}
              </div>
            );
          })}
      </div>
      {guarded.length > 0 && (
        <p role="status">
          {l10n('spatialPreview.message.awayCentre', {
            value: guarded.map((s) => l10n(`vrSettings.slot.${s}`)).join(', '),
          })}
        </p>
      )}
    </>
  );
}

function ProfileControls({
  current,
  profiles,
  replace,
  save,
}: {
  current: VrLayout;
  profiles: Record<string, VrLayout>;
  replace: (layout: VrLayout) => void;
  save: (profiles: Record<string, VrLayout>) => void;
}) {
  const { t: l10n } = useTranslation('overlay');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const existing = Object.hasOwn(profiles, name);
  async function importLayout(file: File) {
    try {
      if (file.size > 16384) throw Error();
      const raw = record(JSON.parse(await file.text()));
      if (raw?.format !== 'frameshift-vr-layout' || raw.version !== 1 || !record(raw.layout))
        throw Error();
      replace(readVrLayout(raw.layout));
      setMessage(l10n('profileControls.message.imported'));
    } catch {
      setMessage(l10n('profileControls.message.importRequirements'));
    }
  }
  return (
    <div className="vr-profiles">
      <label className="tactical-hud-field">
        {l10n('profileControls.text.profileName')}
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={24} />
      </label>
      <div className="button-row">
        <Button
          size="sm"
          variant="outline"
          disabled={!validVrName(name) || (!existing && Object.keys(profiles).length >= 6)}
          onClick={() => save({ ...profiles, [name]: current })}
        >
          {l10n('profileControls.action.saveLayout')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!existing}
          onClick={() => replace(profiles[name])}
        >
          {l10n('profileControls.action.loadLayout')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!existing}
          onClick={() => {
            const next = { ...profiles };
            delete next[name];
            save(next);
          }}
        >
          {l10n('profileControls.action.removeProfile')}
        </Button>
      </div>
      {Object.keys(profiles).length > 0 && (
        <label className="tactical-hud-field">
          {l10n('profileControls.text.savedProfiles')}
          <select value={existing ? name : ''} onChange={(event) => setName(event.target.value)}>
            <option value="">{l10n('profileControls.option.selectProfile')}</option>
            {Object.keys(profiles).map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        </label>
      )}
      <div className="button-row">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            download('frameshift-vr-layout.json', {
              format: 'frameshift-vr-layout',
              version: 1,
              layout: current,
            })
          }
        >
          {l10n('profileControls.action.exportVrLayout')}
        </Button>
        <label className="tactical-hud-field">
          {l10n('profileControls.text.importVrLayout')}
          <input
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importLayout(file);
              event.target.value = '';
            }}
          />
        </label>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}

export function VrSettings() {
  const { t: l10n } = useTranslation('overlay');
  const vrReason = (reason: string) =>
    Object.hasOwn(reasonKeys, reason)
      ? l10n(`vrSettings.reason.${reasonKeys[reason as keyof typeof reasonKeys]}`)
      : l10n('vrSettings.text.vrStatusUnavailable');
  const [slot, setSlot] = useState<VrSlot>('left');
  const config = useHud((state) => state.config);
  const status = useHud((state) => state.status);
  const busy = useHud((state) => state.busy);
  const update = useHud((state) => state.update);
  const action = useHud((state) => state.action);
  const { layout, target, profiles } = config.vr;
  const panel = layout.panels[slot];
  const replace = (next: VrLayout) => update((p) => ({ ...p, vr: { ...p.vr, layout: next } }));
  const test = config.enabled && target !== 'desktop' && target !== 'disabled' && !status.emergency;
  const detail = status.vr;
  return (
    <section
      aria-label={l10n('vrSettings.accessible.virtualRealitySettings')}
      className="vr-settings"
    >
      <h3>{l10n('vrSettings.heading.virtualReality')}</h3>
      <p>{l10n('vrSettings.text.experimentalSteamvrCompositor')}</p>
      <label className="tactical-hud-field">
        {l10n('vrSettings.text.presentationTarget')}
        <select
          value={target}
          onChange={(event) => {
            const value = event.target.value;
            if (isOneOf(vrTargets, value))
              update((p) => ({ ...p, vr: { ...p.vr, target: value } }));
          }}
        >
          {vrTargets.map((value) => (
            <option key={value} value={value}>
              {value === 'automatic' || value === 'disabled'
                ? tCopy(`hudTerms.mode.${value}`)
                : l10n(`vrSettings.target.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <p role="status">
        {status.emergency
          ? l10n('vrSettings.text.emergencyHideActive')
          : vrReason(detail?.reason ?? 'disabled')}
      </p>
      <dl className="tactical-hud-readout">
        <div>
          <dt>{l10n('vrSettings.text.headsetTracking')}</dt>
          <dd>
            {detail?.tracking ? l10n('vrSettings.text.valid') : l10n('vrSettings.text.unavailable')}
          </dd>
        </div>
        <div>
          <dt>{l10n('vrSettings.text.eliteDangerousVr')}</dt>
          <dd>
            {detail?.gameScene
              ? l10n('vrSettings.text.confirmed')
              : l10n('vrSettings.text.unconfirmed')}
          </dd>
        </div>
        <div>
          <dt>{l10n('vrSettings.text.seatedReference')}</dt>
          <dd>
            {detail?.calibrated
              ? l10n('vrSettings.text.captured')
              : l10n('vrSettings.text.uncalibrated')}
          </dd>
        </div>
        <div>
          <dt>{l10n('vrSettings.text.lastTextureUpload')}</dt>
          <dd>
            {detail?.uploads
              ? l10n('vrSettings.text.msUploads', {
                  value: detail.uploadMs.toFixed(2),
                  uploads: detail.uploads,
                })
              : '—'}
          </dd>
        </div>
      </dl>
      <div className="button-row">
        <Button size="sm" disabled={!test || busy} onClick={() => void action('test')}>
          {l10n('vrSettings.action.showCalibrationPanels')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!test || busy}
          onClick={() => void action('start')}
        >
          {l10n('vrSettings.action.returnGameplayHud')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void action(status.emergency ? 'resume' : 'hide')}
        >
          {status.emergency
            ? l10n('vrSettings.action.resumeHud')
            : l10n('vrSettings.action.emergencyHide')}
        </Button>
      </div>
      <label className="tactical-hud-field">
        {l10n('vrSettings.text.referenceSpace')}
        <select
          value={layout.seated ? 'seated' : 'head'}
          onChange={(event) => replace({ ...layout, seated: event.target.value === 'seated' })}
        >
          <option value="head">{l10n('vrSettings.option.headRelative')}</option>
          <option value="seated">{l10n('vrSettings.option.calibratedSeatedReference')}</option>
        </select>
      </label>
      {layout.seated && (
        <div className="button-row">
          <Button
            size="sm"
            variant="outline"
            disabled={!detail?.tracking || detail.dashboard || !test}
            onClick={() => useHud.setState({ vrCalibration: (Date.now() % 4294967295) + 1 })}
          >
            {l10n('vrSettings.action.captureLookingStraight')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => useHud.setState({ vrCalibration: 0 })}>
            {l10n('vrSettings.action.clearSeatedReference')}
          </Button>
        </div>
      )}
      <h4>{l10n('vrSettings.heading.spatialLayout')}</h4>
      <SpatialPreview layout={layout} />
      <label className="tactical-hud-field">
        {l10n('vrSettings.text.spatialPanel')}
        <select
          value={slot}
          onChange={(event) => {
            if (isOneOf(vrSlots, event.target.value)) setSlot(event.target.value);
          }}
        >
          {vrSlots.map((id) => (
            <option key={id} value={id}>
              {l10n(`vrSettings.slot.${id}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="tactical-hud-toggle">
        <input
          type="checkbox"
          checked={panel.enabled}
          onChange={(event) =>
            replace({
              ...layout,
              panels: { ...layout.panels, [slot]: { ...panel, enabled: event.target.checked } },
            })
          }
        />
        {l10n('vrSettings.text.showSpatialPanel')}
      </label>
      {vrFields.map(([key, , min, max, step, unit]) => (
        <label className="tactical-hud-range" key={key}>
          <span>
            {l10n(`vrSettings.field.${key}`)}{' '}
            <b>
              {vrFigure(panel[key])}
              {unit}
            </b>
          </span>
          <input
            type="range"
            aria-label={l10n(`vrSettings.field.${key}`)}
            min={min}
            max={max}
            step={step}
            value={panel[key]}
            onChange={(event) =>
              replace({
                ...layout,
                panels: {
                  ...layout.panels,
                  [slot]: { ...panel, [key]: event.target.valueAsNumber },
                },
              })
            }
          />
        </label>
      ))}
      <div className="vr-exclusion-controls">
        <label className="tactical-hud-range">
          <span>
            {l10n('vrSettings.text.clearZoneHalf')}
            <b>{layout.exclusionYaw}°</b>
          </span>
          <input
            type="range"
            min={12}
            max={24}
            value={layout.exclusionYaw}
            onChange={(event) => replace({ ...layout, exclusionYaw: event.target.valueAsNumber })}
          />
        </label>
        <label className="tactical-hud-range">
          <span>
            {l10n('vrSettings.text.clearZoneHalfHeight')}
            <b>{layout.exclusionPitch}°</b>
          </span>
          <input
            type="range"
            min={9}
            max={20}
            value={layout.exclusionPitch}
            onChange={(event) => replace({ ...layout, exclusionPitch: event.target.valueAsNumber })}
          />
        </label>
      </div>
      <div className="button-row">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const left = layout.panels.left;
            replace({
              ...layout,
              panels: {
                ...layout.panels,
                right: { ...left, yaw: Math.abs(left.yaw), roll: -left.roll },
              },
            });
          }}
        >
          {l10n('vrSettings.action.mirrorLeftRight')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => replace(defaultVrLayout())}>
          {l10n('vrSettings.action.restoreDefaultVr')}
        </Button>
      </div>
      <ProfileControls
        current={layout}
        profiles={profiles}
        replace={replace}
        save={(next) => update((p) => ({ ...p, vr: { ...p.vr, profiles: next } }))}
      />
    </section>
  );
}
