import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isOneOf } from '../../../lib/closed-sets';
import { hudNotice } from '../../../lib/tactical-hud/client';
import { categoryText, hudNoticeCopy, priorityText } from '../../../lib/tactical-hud/copy';
import { priorities } from '../../../lib/tactical-hud/model';
import {
  categoryKeys,
  type Notice,
  type NotificationSettings,
} from '../../../lib/tactical-hud/production';
import { matchingNotices, type NoticeFilter } from '../../../lib/tactical-hud/settings';
import { applyProduction, useHud } from '../../../lib/tactical-hud/store';
import { useDisplayFormat } from '../../../localization/use-display-format';
import { Button } from '../../ui/button';
import { Field, Range, Toggle } from '../HudControls';

type Patch = (next: Partial<NotificationSettings>) => void;

/** Whether and for how long notifications are kept, and the kept history with its filters and actions. */
export function NotificationHistory({
  settings,
  patch,
}: {
  settings: NotificationSettings;
  patch: Patch;
}) {
  const { t: l10n } = useTranslation('overlay');
  const production = useHud((state) => state.production);
  const [filter, setFilter] = useState<NoticeFilter>({
    category: '',
    priority: '',
    session: '',
    search: '',
  });
  const [message, setMessage] = useState('');
  const history = production?.history ?? [];
  const visibleMessage = (item: Notice) =>
    settings.streamer && ['communications', 'wing'].includes(item.category)
      ? l10n('liveHud.detailsHidden')
      : hudNoticeCopy(item).detail;
  const matches = matchingNotices(history, filter, (item) => [
    item.title,
    hudNoticeCopy(item).title,
    visibleMessage(item),
    item.system,
    item.body,
  ]);
  async function noticeAction(action: string, id = '') {
    try {
      applyProduction(await hudNotice(action, id));
      setMessage('');
    } catch {
      setMessage(l10n('notificationControls.message.historyFailed'));
    }
  }
  return (
    <>
      <h3>{l10n('notificationControls.heading.liveNotificationHistory')}</h3>
      <RetentionControls settings={settings} patch={patch} />
      <HistoryFilters filter={filter} change={setFilter} sessions={history} />
      <div className="tactical-hud-actions">
        <Button
          size="sm"
          variant="outline"
          disabled={!production?.active.length}
          onClick={() => void noticeAction('clear-active')}
        >
          {l10n('notificationControls.action.clearVisible')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!history.length}
          onClick={() => void noticeAction('clear-history')}
        >
          {l10n('notificationControls.action.clearHistory')}
        </Button>
      </div>
      {message && (
        <p className="tactical-hud-error" role="alert">
          {message}
        </p>
      )}
      {matches.length ? (
        <ol className="tactical-hud-history">
          {matches.map((item) => (
            <NoticeEntry
              key={item.id}
              item={item}
              message={visibleMessage(item)}
              act={(action) => void noticeAction(action, item.id)}
            />
          ))}
        </ol>
      ) : (
        <p className="tactical-hud-note">{l10n('notificationControls.text.noMatchingLive')}</p>
      )}
    </>
  );
}

function RetentionControls({ settings, patch }: { settings: NotificationSettings; patch: Patch }) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <Toggle
        label={l10n('notificationControls.label.keepNotificationHistory')}
        checked={settings.history}
        change={(history) => patch({ history })}
      />
      <Toggle
        label={l10n('notificationControls.label.keepHistoryAcross')}
        checked={settings.persist}
        change={(persist) => patch({ persist })}
      />
      <Range
        label={l10n('notificationControls.label.historyRetention')}
        value={settings.days}
        min={1}
        max={30}
        step={1}
        suffix={l10n('notificationControls.text.daysSuffix')}
        change={(days) => patch({ days })}
      />
    </>
  );
}

function HistoryFilters({
  filter,
  change,
  sessions,
}: {
  filter: NoticeFilter;
  change: (filter: NoticeFilter) => void;
  sessions: readonly Notice[];
}) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <Field label={l10n('notificationControls.label.searchNotificationHistory')}>
        <input
          type="search"
          value={filter.search}
          maxLength={100}
          onChange={(e) => change({ ...filter, search: e.target.value })}
        />
      </Field>
      <div className="tactical-hud-inline">
        <Field label={l10n('notificationControls.label.historyCategory')}>
          <select
            value={filter.category}
            onChange={(e) => change({ ...filter, category: e.target.value })}
          >
            <option value="">{l10n('notificationControls.option.allCategories')}</option>
            {categoryKeys.map((key) => (
              <option key={key} value={key}>
                {categoryText(key)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={l10n('notificationControls.label.historyPriority')}>
          <select
            value={filter.priority}
            onChange={(e) => change({ ...filter, priority: e.target.value })}
          >
            <option value="">{l10n('notificationControls.option.allPriorities')}</option>
            {priorities.map((key) => (
              <option key={key} value={key}>
                {priorityText(key)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <SessionFilter
        value={filter.session}
        change={(session) => change({ ...filter, session })}
        history={sessions}
      />
    </>
  );
}

function SessionFilter({
  value,
  change,
  history,
}: {
  value: string;
  change: (session: string) => void;
  history: readonly Notice[];
}) {
  const { t: l10n } = useTranslation('overlay');
  const current = useHud((state) => state.production?.session);
  const sessions = Array.from(new Set(history.map((item) => item.session)));
  return (
    <Field label={l10n('notificationControls.label.historySession')}>
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{l10n('notificationControls.option.allSessions')}</option>
        {sessions.map((session, index) => (
          <option key={session} value={session}>
            {session === current
              ? l10n('notificationControls.option.currentSession')
              : l10n('notificationControls.message.previousSession', { value: index + 1 })}
          </option>
        ))}
      </select>
    </Field>
  );
}

function NoticeEntry({
  item,
  message,
  act,
}: {
  item: Notice;
  message: string;
  act: (action: 'read' | 'dismiss') => void;
}) {
  const { t: l10n } = useTranslation('overlay');
  const { timeOfDay } = useDisplayFormat();
  const active = useHud((state) => state.production?.active.some((entry) => entry.id === item.id));
  const state = item.dismissed
    ? l10n('notificationControls.text.dismissed')
    : item.acknowledged
      ? l10n('notificationControls.text.read')
      : item.suppressed
        ? l10n('journalReplay.text.visualDeliverySuppressed')
        : null;
  return (
    <li>
      <strong>{hudNoticeCopy(item).title}</strong>{' '}
      <time dateTime={new Date(item.createdAt).toISOString()}>{timeOfDay(item.createdAt)}</time>
      <span>
        {[
          isOneOf(categoryKeys, item.category) ? categoryText(item.category) : item.category,
          isOneOf(priorities, item.priority) ? priorityText(item.priority) : item.priority,
          item.system,
          item.body,
          state,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {message && <span>{message}</span>}
      <div className="tactical-hud-actions">
        {!item.acknowledged && (
          <button type="button" onClick={() => act('read')}>
            {l10n('notificationControls.action.markRead')}
          </button>
        )}
        {active && (
          <button type="button" onClick={() => act('dismiss')}>
            {l10n('notificationControls.action.dismiss')}
          </button>
        )}
      </div>
    </li>
  );
}
