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

export function IntelligenceConsole() {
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
      <summary>Local Tactical HUD action console</summary>
      <p className="subtle">
        Test how FrameShift answers a structured request. HUD actions in this console run inside
        FrameShift. Voice control for these actions requires a compatible Elite Intel adapter.
      </p>
      <div className="field">
        <label htmlFor={`${id}-action`}>Action</label>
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
              {intelligenceActions[name].label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${id}-arguments`}>Arguments</label>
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
          Apply this change to my current FrameShift settings or session
        </label>
      )}
      <Button
        variant="outline"
        disabled={busy || (intelligenceActions[action].writes && !confirmed)}
        onClick={() => void run()}
      >
        Run local action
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
