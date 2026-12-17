import { isOneOf, keysOf } from '../../../lib/closed-sets';
import type { ExobiologyKey, ExobiologyPreferences } from '../../../lib/tactical-hud/exobiology';
import { Button } from '../../ui/button';
import { Field } from '../HudControls';
import type { ExobiologyLive } from './use-exobiology-detail';
import { useExobiologyReadout } from './use-exobiology-readout';

const distanceUnitLabels = {
  metric: 'exobiologyIntelligence.distanceUnit.metric',
  kilometres: 'exobiologyIntelligence.distanceUnit.kilometres',
} as const satisfies Record<ExobiologyPreferences['distanceUnit'], ExobiologyKey>;
const presets: Record<string, { name: ExobiologyKey; values: Partial<ExobiologyPreferences> }> = {
  balanced: {
    name: 'exobiologyIntelligence.preset.balanced',
    values: {
      guidance: true,
      heading: true,
      showEnvironment: true,
      estimates: true,
      conditionalBonus: true,
      notices: true,
    },
  },
  minimalSampling: {
    name: 'exobiologyIntelligence.preset.minimalSampling',
    values: {
      guidance: true,
      heading: false,
      showEnvironment: false,
      estimates: false,
      notices: true,
    },
  },
  surfaceNavigation: {
    name: 'exobiologyIntelligence.preset.surfaceNavigation',
    values: {
      guidance: true,
      heading: true,
      showEnvironment: false,
      estimates: false,
      northUp: false,
    },
  },
  expeditionSurvey: {
    name: 'exobiologyIntelligence.preset.expeditionSurvey',
    values: {
      guidance: true,
      heading: true,
      showEnvironment: true,
      estimates: true,
      conditionalBonus: true,
      northUp: true,
    },
  },
};
const toggles = [
  ['guidance', 'exobiologyIntelligence.preference.guidance'],
  ['heading', 'exobiologyIntelligence.preference.heading'],
  ['estimates', 'exobiologyIntelligence.preference.estimates'],
  ['notices', 'exobiologyIntelligence.preference.notices'],
  ['conditionalBonus', 'exobiologyIntelligence.preference.conditionalBonus'],
  ['showEnvironment', 'exobiologyIntelligence.preference.showEnvironment'],
  ['northUp', 'exobiologyIntelligence.preference.northUp'],
] as const;
const choices = [
  ['marginM', 'exobiologyIntelligence.preference.marginM', [5, 12, 25, 50, 100, 250, 500]],
  [
    'freshnessSeconds',
    'exobiologyIntelligence.preference.freshnessSeconds',
    [2, 5, 10, 15, 20, 30],
  ],
  ['historyLimit', 'exobiologyIntelligence.preference.historyLimit', [5, 10, 20, 30, 50]],
] as const;

type Props = {
  settings: ExobiologyPreferences;
  busy: boolean;
  control: ExobiologyLive['control'];
  openLayout: () => void;
};

/** The Exobiology HUD preferences: presets, what the HUD shows, distance units, margins and history. */
export function ExobiologyPreferencesView({ settings, busy, control, openLayout }: Props) {
  const { l10n } = useExobiologyReadout();
  const toggle = <K extends keyof ExobiologyPreferences>(key: K, value: ExobiologyPreferences[K]) =>
    void control('settings', { ...settings, [key]: value });
  return (
    <>
      <div
        className="tactical-hud-actions"
        aria-label={l10n('exobiologyIntelligence.accessible.exobiologyPresets')}
      >
        {Object.entries(presets).map(([id, preset]) => (
          <Button
            key={id}
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void control('settings', { ...settings, ...preset.values })}
          >
            {l10n(preset.name)}
          </Button>
        ))}
      </div>
      {toggles.map(([key, label]) => (
        <label key={key} className="tactical-hud-toggle">
          <input
            type="checkbox"
            checked={settings[key]}
            disabled={busy}
            onChange={(event) => toggle(key, event.target.checked)}
          />
          <span>{l10n(label)}</span>
        </label>
      ))}
      <PreferenceChoices settings={settings} busy={busy} toggle={toggle} />
      <p>{l10n('exobiologyIntelligence.text.footSrvEligibility')}</p>
      <Button variant="outline" onClick={openLayout}>
        {l10n('exobiologyIntelligence.action.openHudLayout')}
      </Button>
    </>
  );
}

function PreferenceChoices({
  settings,
  busy,
  toggle,
}: {
  settings: ExobiologyPreferences;
  busy: boolean;
  toggle: <K extends keyof ExobiologyPreferences>(key: K, value: ExobiologyPreferences[K]) => void;
}) {
  const { l10n } = useExobiologyReadout();
  return (
    <>
      <Field label={l10n('exobiologyIntelligence.label.distanceUnits')}>
        <select
          value={settings.distanceUnit}
          disabled={busy}
          onChange={(event) => {
            if (isOneOf(keysOf(distanceUnitLabels), event.target.value))
              toggle('distanceUnit', event.target.value);
          }}
        >
          {keysOf(distanceUnitLabels).map((unit) => (
            <option key={unit} value={unit}>
              {l10n(distanceUnitLabels[unit])}
            </option>
          ))}
        </select>
      </Field>
      {choices.map(([key, label, options]) => (
        <Field key={key} label={l10n(label)}>
          <select
            value={settings[key]}
            disabled={busy}
            onChange={(event) => toggle(key, Number(event.target.value))}
          >
            {options.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </Field>
      ))}
    </>
  );
}
