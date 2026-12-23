import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { materialShortages } from '../../lib/ships-studio';
import { openStudioFeature } from '../../lib/studio-navigation';
import type { Commander } from '../../lib/types';

export function MaterialRequirements({
  requirements,
  c,
  demo,
}: {
  requirements: Record<string, number>;
  c?: Commander | undefined;
  demo: boolean;
}) {
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const termLocale = useGameTermLocale();
  const rows = materialShortages(requirements, c);
  return rows.length ? (
    <div className="table-scroll">
      <table className="studio-material-table">
        <thead>
          <tr>
            <th>{l10n('materialRequirements.text.material')}</th>
            <th>{l10n('materialRequirements.text.required')}</th>
            <th>{l10n('materialRequirements.text.owned')}</th>
            <th>{l10n('materialRequirements.text.missing')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.name}>
              <td>
                <button
                  className="studio-text-button"
                  disabled={!m.symbol}
                  onClick={() =>
                    openStudioFeature('Materials', c?.id ?? '', demo, { material: m.symbol })
                  }
                >
                  {gameLabel(termLocale, 'material', m.symbol ?? m.name, m.name)}
                </button>
              </td>
              <td>{m.need}</td>
              <td>{m.owned ?? l10n('common:status.unknown')}</td>
              <td className={m.missing ? 'orange' : ''}>
                {m.missing ?? l10n('common:status.unknown')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="studio-caption">{l10n('materialRequirements.text.noEngineeringMaterial')}</p>
  );
}
