import { isOneOf } from '../../../lib/closed-sets';
import { anchorText } from '../../../lib/tactical-hud/copy';
import { anchors } from '../../../lib/tactical-hud/model';
import { useHud } from '../../../lib/tactical-hud/store';
import { Field } from '../HudControls';
import { useSetConfig } from './use-set-config';

/** Where live notifications appear on screen. */
export function NotificationAnchor({ label }: { label: string }) {
  const anchor = useHud((state) => state.config.notificationAnchor);
  const set = useSetConfig();
  return (
    <Field label={label}>
      <select
        value={anchor}
        onChange={(e) => {
          if (isOneOf(anchors, e.target.value)) set('notificationAnchor', e.target.value);
        }}
      >
        {anchors.map((value) => (
          <option key={value} value={value}>
            {anchorText(value)}
          </option>
        ))}
      </select>
    </Field>
  );
}
