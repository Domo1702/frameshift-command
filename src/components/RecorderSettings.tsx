import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { recorderControl } from '../lib/database';
import { SupportBundle } from './SupportBundle';
import { Button } from './ui/button';

const key = ['flight-recorder'] as const;

export function RecorderSettings() {
  const { t } = useTranslation('settings');
  const client = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const status = useQuery({
    queryKey: key,
    queryFn: () => recorderControl('Status'),
    refetchInterval: 5000,
    retry: false,
  });
  const control = useMutation({
    mutationFn: recorderControl,
    onSuccess: (value) => client.setQueryData(key, value),
    onSettled: () => {
      setConfirm(false);
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const data = status.data;
  const busy = control.isPending || !data;
  return (
    <section>
      <label className="settings-control-row">
        {t('recorder.title')}
        <input
          type="checkbox"
          checked={data?.enabled ?? false}
          disabled={busy || confirm}
          onChange={(event) => control.mutate(event.target.checked ? 'Enable' : 'Disable')}
        />
      </label>
      <p className="muted">
        {t('recorder.detail')} {t('recorder.additional')}
      </p>
      <p role="status">
        {status.isError || control.isError || data?.failed
          ? t('recorder.failed')
          : data && t(data.recording ? 'recorder.active' : 'recorder.off')}
        {data && ' ' + t('recorder.usage', { bytes: data.bytes, dropped: data.dropped })}
      </p>
      <div className="button-row">
        {confirm ? (
          <>
            <Button disabled={busy} onClick={() => control.mutate('Clear')}>
              {t('recorder.confirm')}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setConfirm(false)}>
              {t('recorder.cancel')}
            </Button>
          </>
        ) : (
          <Button
            variant="outline"
            disabled={busy || (!data?.bytes && !data?.failed)}
            onClick={() => setConfirm(true)}
          >
            {t('recorder.clear')}
          </Button>
        )}
      </div>
      {!confirm && (
        <SupportBundle
          key={data?.generation}
          enabled={!!data?.recording}
          available={!busy && !!data?.bytes}
        />
      )}
    </section>
  );
}
