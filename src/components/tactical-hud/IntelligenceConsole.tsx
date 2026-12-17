import { useTranslation } from 'react-i18next';
import { useId, useState } from 'react';
import { isOneOf } from '../../lib/closed-sets';
import {
  intelligenceActionIds,
  intelligenceActions,
  runIntelligenceAction,
  type IntelligenceAction,
  type IntelligenceResult,
} from '../../lib/tactical-hud/intelligence-actions';
import { Button } from '../ui/button';

// The action ids are the protocol's; these are their catalogue keys.
const optionKeys = {
  'overlay.status': 'overlayStatus',
  'adaptive.status': 'adaptiveStatus',
  'mining.status': 'miningStatus',
  'exobiology.status': 'exobiologyStatus',
  'combat.status': 'combatStatus',
  'overlay.selectMode': 'selectMode',
  'overlay.temporaryMode': 'temporaryMode',
  'overlay.hide': 'hide',
  'vr.target': 'vrTarget',
  'overlay.opacity': 'opacity',
  'layout.panel': 'layoutPanel',
  'notifications.category': 'notificationCategory',
  'sessions.change': 'sessionsChange',
} as const satisfies Record<IntelligenceAction, string>;

export function IntelligenceConsole() {
  const { t: l10n } = useTranslation('overlay');
  const id = useId();
  const [action, setAction] = useState<IntelligenceAction>('overlay.status');
  const [args, setArgs] = useState('{}');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<IntelligenceResult | null>(null);
  async function run() {
    let value: unknown;
    try {
      value = JSON.parse(args);
    } catch {
      setResult({ ok: false, code: 'invalid_arguments', message: 'Enter a JSON object.' });
      return;
    }
    setBusy(true);
    try {
      setResult(await runIntelligenceAction(action, value, confirmed));
    } finally {
      setBusy(false);
      setConfirmed(false);
    }
  }
  return (
    <details>
      <summary>{l10n('intelligenceConsole.text.localTacticalHud')}</summary>
      <p className="subtle">{l10n('intelligenceConsole.text.testHowFrameshift')}</p>
      <div className="field">
        <label htmlFor={`${id}-action`}>{l10n('intelligenceConsole.text.action')}</label>
        <select
          id={`${id}-action`}
          value={action}
          disabled={busy}
          onChange={(event) => {
            const name = event.target.value;
            if (!isOneOf(intelligenceActionIds, name)) return;
            setAction(name);
            setArgs(JSON.stringify(intelligenceActions[name].example, null, 2));
            setConfirmed(false);
            setResult(null);
          }}
        >
          {intelligenceActionIds.map((name) => (
            <option key={name} value={name}>
              {l10n(`intelligenceConsole.option.${optionKeys[name]}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${id}-arguments`}>{l10n('intelligenceConsole.text.arguments')}</label>
        <textarea
          id={`${id}-arguments`}
          value={args}
          disabled={busy}
          maxLength={1024}
          rows={4}
          spellCheck={false}
          onChange={(event) => {
            setArgs(event.target.value);
            setConfirmed(false);
            setResult(null);
          }}
        />
      </div>
      {intelligenceActions[action].writes && (
        <label className="elite-intel-enable">
          <input
            type="checkbox"
            checked={confirmed}
            disabled={busy}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          {l10n('intelligenceConsole.text.applyChangeMy')}
        </label>
      )}
      <Button
        variant="outline"
        disabled={busy || (intelligenceActions[action].writes && !confirmed)}
        onClick={() => void run()}
      >
        {l10n('intelligenceConsole.action.runLocalAction')}
      </Button>
      {result && (
        <div role="status">
          <p>{result.message}</p>
          <pre className="elite-intel-action-result">{JSON.stringify(result, null, 2)}</pre>
        </div>
      )}
    </details>
  );
}
