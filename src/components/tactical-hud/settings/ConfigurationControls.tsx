import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useHud } from '../../../lib/tactical-hud/store';
import { ConfigurationActions } from './ConfigurationActions';
import { ConfigurationOptions } from './ConfigurationOptions';
import { useConfigurationShortcut } from './use-configuration-shortcut';

export function ConfigurationControls({ openEditor }: { openEditor: () => void }) {
  const { t } = useTranslation('overlay');
  const active = useHud((state) => state.configuration !== null);
  const setEditorMounted = useHud((state) => state.setConfigurationEditorMounted);
  useConfigurationShortcut(openEditor);
  useEffect(() => {
    setEditorMounted(true);
    return () => {
      setEditorMounted(false);
      void useHud.getState().finishConfiguration(false);
    };
  }, [setEditorMounted]);
  return (
    <section className="tactical-hud-configuration" aria-label={t('hudConfiguration.heading')}>
      <div className="tactical-hud-configuration-heading">
        <h3>{t('hudConfiguration.heading')}</h3>
        {active && <span role="status">{t('hudConfiguration.active')}</span>}
      </div>
      <p className="tactical-hud-note">
        {t(active ? 'hudConfiguration.editing' : 'hudConfiguration.description')}
      </p>
      <ConfigurationActions active={active} openEditor={openEditor} t={t} />
      <ConfigurationOptions />
    </section>
  );
}
