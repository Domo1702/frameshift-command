import { useEffect } from 'react';
import { Monitor, Send } from 'lucide-react';
import { desktop } from '../../lib/bridge';
import {
  loadExplorerOverlay,
  saveExplorerOverlay,
  testExplorerOverlay,
  useExplorerOverlay,
  overlayPositions,
  type OverlaySettings,
} from '../../lib/explorer-overlay';
import './explorer-overlay.css';
export function ExplorerOverlaySettings() {
  const { config, loaded, busy, error } = useExplorerOverlay(),
    s = config.settings;
  useEffect(() => {
    void loadExplorerOverlay(true);
  }, []);
  const update = (patch: Partial<OverlaySettings>) => void saveExplorerOverlay(patch);
  return (
    <div className="ex-overlay-settings" aria-label="Explorer game notification settings">
      <p>
        Show journal-confirmed exploration and exobiology alerts over Elite Dangerous for{' '}
        <strong>3 seconds</strong>. The game keeps keyboard and mouse control.
      </p>
      <label className="check">
        <input
          type="checkbox"
          checked={s.enabled}
          disabled={!loaded || busy}
          onChange={(e) => update({ enabled: e.target.checked })}
        />
        Enable Explorer notifications
      </label>
      <div className="ex-overlay-fields">
        <label>
          Show notifications
          <select
            aria-label="Explorer notification delivery"
            value={s.mode}
            disabled={!loaded || busy}
            onChange={(e) => update({ mode: e.target.value as OverlaySettings['mode'] })}
          >
            <option value="game">Over the game</option>
            <option value="app">Inside FrameShift</option>
            <option value="both">Game and FrameShift</option>
          </select>
        </label>
        <label>
          Game display
          <select
            aria-label="Explorer notification display"
            value={s.display}
            disabled={!loaded || busy}
            onChange={(e) => update({ display: e.target.value })}
          >
            <option value="game">Automatic · Elite Dangerous window</option>
            {config.displays.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Notification size
          <select
            aria-label="Explorer notification size"
            value={s.size}
            disabled={!loaded || busy}
            onChange={(e) => update({ size: e.target.value as OverlaySettings['size'] })}
          >
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </label>
        <label>
          Horizontal inset
          <input
            aria-label="Explorer notification horizontal inset"
            type="number"
            min="0"
            max="1000"
            value={s.xOffset}
            disabled={!loaded || busy}
            onChange={(e) => {
              if (e.target.value !== '') update({ xOffset: Number(e.target.value) });
            }}
          />
        </label>
        <label>
          Vertical inset
          <input
            aria-label="Explorer notification vertical inset"
            type="number"
            min="0"
            max="1000"
            value={s.yOffset}
            disabled={!loaded || busy}
            onChange={(e) => {
              if (e.target.value !== '') update({ yOffset: Number(e.target.value) });
            }}
          />
        </label>
      </div>
      <fieldset className="ex-overlay-positions" disabled={!loaded || busy}>
        <legend>
          <Monitor size={16} /> Position on the game screen
        </legend>
        <div>
          {overlayPositions.map((position) => (
            <button
              key={position}
              type="button"
              aria-label={`Notify ${position.replaceAll('-', ' ')}`}
              aria-pressed={s.position === position}
              className={s.position === position ? 'selected' : ''}
              onClick={() => update({ position })}
            >
              <span className={`ex-position-mini ${position}`} aria-hidden="true">
                <i />
              </span>
              {position.replaceAll('-', ' ')}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="button-row">
        <button
          type="button"
          className="button button-outline button-sm"
          disabled={!desktop || !config.supported || busy || !s.enabled || s.mode === 'app'}
          onClick={() => void testExplorerOverlay()}
        >
          <Send size={15} />
          Test game notification · 3 seconds
        </button>
        <small>Duration: 3 seconds</small>
      </div>
      <p className="subtle">
        Automatic alerts appear while Elite Dangerous is the foreground game, including when
        FrameShift is minimised. Use borderless or windowed mode. Test shows the selected position
        even when the game is not focused. Insets are in display-scaled pixels.
      </p>
      {!desktop && (
        <p className="subtle">
          Game overlays require the Windows desktop app. Browser previews display alerts inside
          FrameShift.
        </p>
      )}
      {error && (
        <p role="alert" className="error-line">
          {error}
        </p>
      )}
    </div>
  );
}
