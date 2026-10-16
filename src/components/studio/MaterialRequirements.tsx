import { materialShortages } from '../../lib/ships-studio';
import { openStudioFeature } from '../../lib/studio-navigation';
import type { Commander } from '../../lib/types';

export function MaterialRequirements({
  requirements,
  c,
  demo,
}: {
  requirements: Record<string, number>;
  c?: Commander;
  demo: boolean;
}) {
  const rows = materialShortages(requirements, c);
  return rows.length ? (
    <div className="table-scroll">
      <table className="studio-material-table">
        <thead>
          <tr>
            <th>Material</th>
            <th>Required</th>
            <th>Owned</th>
            <th>Missing</th>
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
                  {m.name}
                </button>
              </td>
              <td>{m.need}</td>
              <td>{m.owned ?? 'Unknown'}</td>
              <td className={m.missing ? 'orange' : ''}>{m.missing ?? 'Unknown'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="studio-caption">No engineering material requirements selected.</p>
  );
}
