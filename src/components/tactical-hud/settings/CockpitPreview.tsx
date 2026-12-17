import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Play } from 'lucide-react';
import { isOneOf, keysOf } from '../../../lib/closed-sets';
import { modeText, menuText } from '../../../lib/tactical-hud/copy';
import { activities, menuNames, type Panel } from '../../../lib/tactical-hud/model';
import { runScenario } from '../../../lib/tactical-hud/simulation';
import { useHud } from '../../../lib/tactical-hud/store';
import { Button } from '../../ui/button';
import { Field } from '../HudControls';
import { HudPreview } from '../HudPreview';
import { usePreviewScene } from './use-preview-scene';
import { useSimulationEvent } from './use-simulation-event';

const sizes = {
  '1920 × 1080': [1920, 1080],
  '2560 × 1440': [2560, 1440],
  '3840 × 2160': [3840, 2160],
  '3440 × 1440': [3440, 1440],
  '1280 × 1024': [1280, 1024],
} as const;
type Resolution = keyof typeof sizes;

/** The cockpit preview of the demonstration scene, with its resolution, activity and simulation tools. */
export function CockpitPreview({ move }: { move: (id: Panel, x: number, y: number) => void }) {
  const { t: l10n } = useTranslation('overlay');
  const previewMode = useHud((state) => state.previewMode);
  const { scene, decision } = usePreviewScene();
  const [resolution, setResolution] = useState<Resolution>('1920 × 1080');
  const fullscreen = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const preview = (
    <HudPreview
      mode={previewMode}
      size={sizes[resolution]}
      cards={scene}
      decision={decision}
      move={move}
    />
  );
  return (
    <section className="tactical-hud-preview" aria-labelledby="tactical-hud-preview-heading">
      <div className="tactical-hud-preview-bar">
        <h3 id="tactical-hud-preview-heading">
          {l10n('tacticalHudSettings.heading.cockpitPreview')}
        </h3>
        <ResolutionSelect value={resolution} change={setResolution} />
      </div>
      <ActivityButtons />
      {preview}
      <PreviewTools
        expand={() => {
          fullscreen.current?.showModal();
          setExpanded(true);
        }}
      />
      <ExpandedPreview dialog={fullscreen} collapse={() => setExpanded(false)}>
        {expanded && preview}
      </ExpandedPreview>
    </section>
  );
}

/** The preview enlarged in a modal dialog, with its close button. */
function ExpandedPreview({
  dialog,
  collapse,
  children,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  collapse: () => void;
  children: ReactNode;
}) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <dialog
      ref={dialog}
      className="tactical-hud-enlarged"
      aria-label={l10n('tacticalHudSettings.accessible.expandedCockpitPreview')}
      onClose={collapse}
    >
      <button
        type="button"
        className="tactical-hud-close-preview"
        onClick={() => dialog.current?.close()}
      >
        {l10n('tacticalHudSettings.action.closePreview')}
      </button>
      {children}
    </dialog>
  );
}

function ResolutionSelect({
  value,
  change,
}: {
  value: Resolution;
  change: (value: Resolution) => void;
}) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <label className="tactical-hud-resolution">
      <span className="sr-only">{l10n('tacticalHudSettings.text.previewResolution')}</span>
      <select
        value={value}
        onChange={(e) => {
          if (isOneOf(keysOf(sizes), e.target.value)) change(e.target.value);
        }}
      >
        {keysOf(sizes).map((size) => (
          <option key={size}>{size}</option>
        ))}
      </select>
    </label>
  );
}

function ActivityButtons() {
  const { t: l10n } = useTranslation('overlay');
  const previewMode = useHud((state) => state.previewMode);
  const setPreview = useHud((state) => state.setPreview);
  return (
    <div
      className="tactical-hud-mode-row"
      role="group"
      aria-label={l10n('tacticalHudSettings.accessible.previewActivity')}
    >
      {activities.map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={mode === previewMode}
          onClick={() => setPreview(mode)}
        >
          {modeText(mode)}
        </button>
      ))}
    </div>
  );
}

function PreviewTools({ expand }: { expand: () => void }) {
  const { t: l10n } = useTranslation('overlay');
  const previewMode = useHud((state) => state.previewMode);
  const scenario = useHud((state) => state.scenario);
  return (
    <div className="tactical-hud-preview-tools">
      <Button variant="outline" size="sm" onClick={expand}>
        {l10n('tacticalHudSettings.action.expandPreview')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => scenario((s, c, at) => runScenario(s, previewMode, at, c))}
      >
        <Play size={14} />
        {l10n('tacticalHudSettings.action.runScenario')}
      </Button>
      <SimulatedMenu />
    </div>
  );
}

function SimulatedMenu() {
  const { t: l10n } = useTranslation('overlay');
  const guiFocus = useHud((state) => state.simulation.game.guiFocus);
  const trigger = useSimulationEvent();
  return (
    <Field label={l10n('tacticalHudSettings.label.simulatedGameMenu')}>
      <select value={guiFocus ?? 99} onChange={(e) => trigger('menu', Number(e.target.value))}>
        {menuNames.map((name, index) => (
          <option value={index} key={name}>
            {index === 0 ? l10n('tacticalHudSettings.option.gameplay') : menuText(name)}
          </option>
        ))}
        <option value={99}>{l10n('tacticalHudSettings.option.unknownInterface')}</option>
      </select>
    </Field>
  );
}
