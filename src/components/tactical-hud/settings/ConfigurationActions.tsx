import type { TFunction } from 'i18next';
import { defaults } from '../../../lib/tactical-hud/model';
import { resetHudPosition } from '../../../lib/tactical-hud/settings';
import { useHud } from '../../../lib/tactical-hud/store';
import { Button } from '../../ui/button';

export function ConfigurationActions({
  active,
  openEditor,
  t,
}: {
  active: boolean;
  openEditor: () => void;
  t: TFunction<'overlay'>;
}) {
  const ready = useHud((state) => state.ready);
  const busy = useHud((state) => state.busy);
  const emergency = useHud((state) => state.status.emergency);
  const readFailed = useHud((state) => state.preference.phase === 'readFailed');
  const update = useHud((state) => state.update);
  const begin = useHud((state) => state.beginConfiguration);
  const finish = useHud((state) => state.finishConfiguration);
  const retryPreferences = useHud((state) => state.retryPreferences);
  const useDefaultsAfterReadFailure = useHud((state) => state.useDefaultsAfterReadFailure);

  return (
    <div className="tactical-hud-actions">
      {readFailed ? (
        <>
          <Button size="sm" disabled={busy} onClick={() => void retryPreferences()}>
            {t('hudConfiguration.retryRead')}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={useDefaultsAfterReadFailure}>
            {t('hudConfiguration.useDefaults')}
          </Button>
        </>
      ) : active ? (
        <>
          <Button size="sm" disabled={busy} onClick={() => void finish(true)}>
            {t('hudConfiguration.save')}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void finish(false)}>
            {t('hudConfiguration.cancel')}
          </Button>
        </>
      ) : (
        <Button
          size="sm"
          disabled={!ready || readFailed || busy || emergency}
          onClick={() => {
            begin();
            openEditor();
          }}
        >
          {t('hudConfiguration.enter')}
        </Button>
      )}
      <Button
        size="sm"
        variant="outline"
        disabled={!ready || readFailed || busy || !active}
        onClick={() => update(resetHudPosition)}
      >
        {t('hudConfiguration.resetPosition')}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!ready || readFailed || busy || !active}
        onClick={() => update(defaults)}
      >
        {t('hudConfiguration.resetDefaults')}
      </Button>
    </div>
  );
}
