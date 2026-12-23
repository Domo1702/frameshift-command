import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isOneOf } from '../lib/closed-sets';
import { reviewBundle, saveBundle } from '../lib/support';
import type { BundleRange } from '../lib/generated/BundleRange';
import type { BundleReview } from '../lib/generated/BundleReview';
import type { Symptom } from '../lib/generated/Symptom';
import type { SaveOutcome } from '../lib/generated/SaveOutcome';
import { useSupportReport } from './tactical-hud/settings/use-support-report';
import { Button } from './ui/button';

const ranges = ['Quarter', 'Hour', 'Session'] as const satisfies readonly BundleRange[];
const symptoms = [
  'MissingHud',
  'Delayed',
  'Connection',
  'Startup',
] as const satisfies readonly Symptom[];
const additional = [
  'navigation',
  'providers',
  'mining',
  'exobiology',
  'combat',
  'playback',
  'vr',
  'recovery',
] as const;
const categories = ['journal', 'hud', 'helper', 'snapshot', 'intel', 'checkpoints'] as const;

export function SupportBundle({ enabled, available }: { enabled: boolean; available: boolean }) {
  const { t } = useTranslation('settings');
  const { t: hud } = useTranslation('overlay');
  const report = useSupportReport();
  const [range, setRange] = useState<BundleRange>('Quarter');
  const [symptom, setSymptom] = useState<Symptom | null>(null);
  const [review, setReview] = useState<BundleReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SaveOutcome | 'Empty' | null>(null);
  function reset() {
    setReview(null);
    setResult(null);
  }
  async function run(token?: string) {
    reset();
    setBusy(true);
    try {
      if (token) setResult(await saveBundle(token));
      else {
        const data = await reviewBundle(range, symptom);
        if (data) setReview(data);
        else setResult('Empty');
      }
    } catch {
      setResult('Failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="support-bundle">
      <h4>{t('bundle.title')}</h4>
      <p className="muted">{t('bundle.detail')}</p>
      <label className="settings-control-row">
        {t('bundle.range')}
        <select
          disabled={busy}
          value={range}
          onChange={(event) => {
            const v = event.target.value;
            if (isOneOf(ranges, v)) {
              reset();
              setRange(v);
            }
          }}
        >
          {ranges.map((value) => (
            <option key={value} value={value} disabled={value === 'Session' && !enabled}>
              {t(`bundle.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="settings-control-row">
        {t('bundle.description')}
        <select
          disabled={busy}
          value={symptom ?? ''}
          onChange={(event) => {
            const v = event.target.value;
            reset();
            setSymptom(isOneOf(symptoms, v) ? v : null);
          }}
        >
          <option value="">{t('bundle.none')}</option>
          {symptoms.map((value) => (
            <option key={value} value={value}>
              {t(`bundle.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <div className="button-row">
        <Button variant="outline" disabled={!available || busy} onClick={() => void run()}>
          {t('bundle.review')}
        </Button>
      </div>
      <div role="status">
        {busy && t('bundle.busy')}
        {result && t(`bundle.${result}`)}
        {review && (
          <>
            <h5>{t('bundle.contents')}</h5>
            <p>{t('bundle.included')}</p>
            <p>{t('bundle.excluded')}</p>
            <p>
              {t('bundle.size', {
                events: review.summary.events,
                bytes: review.bytes,
                gaps: review.summary.gaps,
                recovered: review.summary.recovered,
              })}
            </p>
            <dl>
              {categories.map((k) => (
                <div key={k}>
                  <dt>{t(`bundle.${k}`)}</dt>
                  <dd>{review.summary[k] || t('bundle.missing')}</dd>
                </div>
              ))}
              {review.summary.extra &&
                additional.map((k) => (
                  <div key={k}>
                    <dt>{t(`bundle.${k}`)}</dt>
                    <dd>{review.summary.extra?.[k] || t('bundle.missing')}</dd>
                  </div>
                ))}
            </dl>
            {!review.summary.helper_identified && <p>{t('bundle.identity')}</p>}
            {!review.token && <p>{t('bundle.unavailable')}</p>}
          </>
        )}
      </div>
      {review?.token && (
        <Button disabled={!available || busy} onClick={() => void run(review.token ?? undefined)}>
          {t('bundle.save')}
        </Button>
      )}
      <div className="button-row">
        <Button variant="outline" onClick={report.toggleReport}>
          {report.report
            ? hud('tacticalHudSettings.action.closeSupportReport')
            : hud('tacticalHudSettings.action.reviewSupportReport')}
        </Button>
      </div>
      {report.message && <p role="alert">{report.message}</p>}
      {report.report && <pre>{JSON.stringify(report.report.data, null, 2)}</pre>}
    </section>
  );
}
