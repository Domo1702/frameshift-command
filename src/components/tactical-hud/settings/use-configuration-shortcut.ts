import { useEffect } from 'react';
import { useHud } from '../../../lib/tactical-hud/store';

export function useConfigurationShortcut(openEditor: () => void) {
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const state = useHud.getState();
      const binding = state.config.configurationHotkey;
      const shortcut =
        !!binding &&
        binding !== state.config.hotkey &&
        event.ctrlKey &&
        event.shiftKey &&
        !event.altKey &&
        !event.metaKey &&
        binding === 'Ctrl+Shift+' + event.key;
      if (event.repeat || (!shortcut && !(state.configuration && event.key === 'Escape'))) return;
      event.preventDefault();
      if (state.configuration) void state.finishConfiguration(false);
      else {
        state.beginConfiguration();
        if (useHud.getState().configuration) openEditor();
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [openEditor]);
}
