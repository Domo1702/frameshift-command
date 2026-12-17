import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isOneOf } from '../../../lib/closed-sets';
import { categoryText, presetText, priorityText } from '../../../lib/tactical-hud/copy';
import { priorities } from '../../../lib/tactical-hud/model';
import {
  applyPreset,
  categoryKeys,
  presets,
  type Category,
  type CategorySettings,
  type NotificationSettings,
} from '../../../lib/tactical-hud/production';
import { useHud } from '../../../lib/tactical-hud/store';
import { Field, Range, Toggle } from '../HudControls';
import { NotificationAnchor } from './NotificationAnchor';
import { NotificationHistory } from './NotificationHistory';

type Change = (update: (current: NotificationSettings) => NotificationSettings) => void;

/** Live notification delivery: preset, display, durations, rules per category and the history. */
export function NotificationControls() {
  const { t: l10n } = useTranslation('overlay');
  const settings = useHud((state) => state.config.notifications);
  const update = useHud((state) => state.update);
  const change: Change = (apply) =>
    update((c) => ({ ...c, notifications: apply(c.notifications) }));
  const patch = (next: Partial<NotificationSettings>) =>
    change((current) => ({ ...current, ...next }));
  return (
    <>
      <h3>{l10n('notificationControls.heading.liveNotifications')}</h3>
      <Field label={l10n('notificationControls.label.notificationPreset')}>
        <select
          value={settings.preset}
          onChange={(e) => {
            const preset = e.target.value;
            if (isOneOf(presets, preset)) change((current) => applyPreset(current, preset));
          }}
        >
          {presets.map((preset) => (
            <option key={preset} value={preset}>
              {presetText(preset)}
            </option>
          ))}
        </select>
      </Field>
      <DeliveryToggles settings={settings} patch={patch} />
      <DisplayControls settings={settings} patch={patch} />
      <Durations settings={settings} change={change} />
      <CategoryRules settings={settings} change={change} />
      <NotificationHistory settings={settings} patch={patch} />
    </>
  );
}

type Patch = (next: Partial<NotificationSettings>) => void;

function DeliveryToggles({ settings, patch }: { settings: NotificationSettings; patch: Patch }) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <Toggle
        label={l10n('notificationControls.label.showLiveNotifications')}
        checked={settings.visual}
        change={(visual) => patch({ visual })}
      />
      <Toggle
        label={l10n('notificationControls.label.speakEligibleNotifications')}
        checked={settings.voice}
        change={(voice) => patch({ voice })}
      />
      {settings.voice && (
        <small className="tactical-hud-note">
          {l10n('notificationControls.text.enableOtherVoice')}
        </small>
      )}
      <Toggle
        label={l10n('notificationControls.label.compactNotifications')}
        checked={settings.compact}
        change={(compact) => patch({ compact })}
      />
      <Toggle
        label={l10n('notificationControls.label.summarizeMissedWarnings')}
        checked={settings.missedSummary}
        change={(missedSummary) => patch({ missedSummary })}
      />
      <Toggle
        label={l10n('notificationControls.label.streamerPrivacy')}
        checked={settings.streamer}
        change={(streamer) => patch({ streamer })}
      />
    </>
  );
}

function DisplayControls({ settings, patch }: { settings: NotificationSettings; patch: Patch }) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <NotificationAnchor label={l10n('notificationControls.label.liveNotificationPosition')} />
      <Range
        label={l10n('notificationControls.label.notificationScale')}
        value={Math.round(settings.scale * 100)}
        min={65}
        max={120}
        step={1}
        suffix="%"
        change={(v) => patch({ scale: v / 100 })}
      />
      <Range
        label={l10n('notificationControls.label.notificationOpacity')}
        value={Math.round(settings.opacity * 100)}
        min={20}
        max={100}
        step={1}
        suffix="%"
        change={(v) => patch({ opacity: v / 100 })}
      />
      <Range
        label={l10n('notificationControls.label.maximumLiveNotifications')}
        value={settings.maxVisible}
        min={1}
        max={3}
        step={1}
        change={(maxVisible) => patch({ maxVisible })}
      />
    </>
  );
}

function Durations({ settings, change }: { settings: NotificationSettings; change: Change }) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <h3>{l10n('notificationControls.heading.displayDurations')}</h3>
      {priorities.map((priority) => (
        <Range
          key={priority}
          label={l10n('notificationControls.message.priorityDuration', {
            value: priorityText(priority),
          })}
          min={1}
          max={15}
          step={1}
          suffix=" s"
          value={settings.durations[priority]}
          change={(v) =>
            change((current) => ({
              ...current,
              durations: { ...current.durations, [priority]: v },
            }))
          }
        />
      ))}
    </>
  );
}

const spokenCategories: readonly Category[] = [
  'safety',
  'combat',
  'missions',
  'navigation',
  'materials',
  'mining',
  'exobiology',
  'system',
];

function CategoryRules({ settings, change }: { settings: NotificationSettings; change: Change }) {
  const { t: l10n } = useTranslation('overlay');
  const [category, choose] = useState<Category>('safety');
  const rule = settings.categories[category];
  function editRule(next: Partial<CategorySettings>) {
    change((current) => {
      const categories = {
        ...current.categories,
        [category]: { ...current.categories[category], ...next },
      };
      return { ...current, categories, customCategories: categories, preset: 'Custom' };
    });
  }
  return (
    <>
      <h3>{l10n('notificationControls.heading.categoryRules')}</h3>
      <Field label={l10n('notificationControls.label.notificationCategory')}>
        <select
          value={category}
          onChange={(e) => {
            if (isOneOf(categoryKeys, e.target.value)) choose(e.target.value);
          }}
        >
          {categoryKeys.map((key) => (
            <option key={key} value={key}>
              {categoryText(key)}
            </option>
          ))}
        </select>
      </Field>
      <RuleControls category={category} rule={rule} edit={editRule} />
    </>
  );
}

function RuleControls({
  category,
  rule,
  edit,
}: {
  category: Category;
  rule: CategorySettings;
  edit: (next: Partial<CategorySettings>) => void;
}) {
  // WHY: one category's rule as a single run of controls, in display order.
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <Toggle
        label={l10n('notificationControls.label.categoryEnabled')}
        checked={rule.enabled}
        change={(enabled) => edit({ enabled })}
      />
      <Toggle
        label={l10n('notificationControls.label.showCategoryOverlay')}
        checked={rule.visual}
        change={(visual) => edit({ visual })}
      />
      {spokenCategories.includes(category) && (
        <Toggle
          label={l10n('notificationControls.label.speakCategory')}
          checked={rule.voice}
          change={(voice) => edit({ voice })}
        />
      )}
      <Field label={l10n('notificationControls.label.minimumPriority')}>
        <select
          value={rule.minimum}
          onChange={(e) => {
            if (isOneOf(priorities, e.target.value)) edit({ minimum: e.target.value });
          }}
        >
          {priorities.map((priority) => (
            <option key={priority} value={priority}>
              {priorityText(priority)}
            </option>
          ))}
        </select>
      </Field>
      <Range
        label={l10n('notificationControls.label.categoryCooldown')}
        value={rule.cooldownSeconds}
        min={0}
        max={60}
        step={1}
        suffix=" s"
        change={(cooldownSeconds) => edit({ cooldownSeconds })}
      />
      <Field label={l10n('notificationControls.label.categoryDuration')}>
        <select
          value={rule.durationSeconds ?? ''}
          onChange={(e) =>
            edit({ durationSeconds: e.target.value ? Number(e.target.value) : null })
          }
        >
          <option value="">{l10n('notificationControls.option.usePriorityDuration')}</option>
          {Array.from({ length: 15 }, (_, i) => (
            <option key={i} value={i + 1}>
              {l10n('notificationControls.message.seconds', { value: i + 1 })}
            </option>
          ))}
        </select>
      </Field>
    </>
  );
}
