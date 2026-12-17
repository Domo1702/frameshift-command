import type { Evidence, SurfaceBody } from './types';
import { describe, expect, it } from 'vitest';
import { spanshRows } from './spansh';
import {
  ArrivalTracker,
  liveHgeSignals,
  pristineCommunitySpots,
  pristineJournalSpots,
} from './arrival-alerts';

import {
  now,
  iso,
  evidence,
  commander,
  withHge,
  withMining,
  report,
} from '../test/arrival-fixtures';
describe('Confirmed arrival opportunities', () => {
  it('recognises corrected hotspot counts and community-to-journal evidence upgrades', () => {
    const tracker = new ArrivalTracker();
    tracker.inspect(commander(), true, false, now);
    const jumped = commander('Sirius', 'FSDJump');
    expect(tracker.inspect(jumped, true, false, now, report()).opportunity?.spots[0].source).toBe(
      'Reported',
    );
    const local = withMining(jumped);
    expect(tracker.inspect(local, true, false, now, report()).opportunity?.spots[0].source).toBe(
      'Mapped',
    );
    const corrected = structuredClone(local);
    corrected.hotspots.spot.count = 3;
    expect(tracker.inspect(corrected, true, false, now).opportunity?.spots[0].count).toBe(3);
    expect(tracker.inspect(corrected, true, false, now).opportunity).toBeNull();
  });
  it('does not treat a new game session in the same cached jump location as a fresh arrival', () => {
    const tracker = new ArrivalTracker();
    const initial = { ...commander(), companion: { SurfaceSession: { timestamp: iso(-10000) } } };
    tracker.inspect(initial, true, false, now);
    const jumped = { ...commander('Sirius', 'FSDJump'), companion: initial.companion };
    tracker.inspect(jumped, true, false, now);
    expect(tracker.armed).toBe(true);
    const rejoined = { ...jumped, companion: { SurfaceSession: { timestamp: iso(0) } } };
    expect(tracker.inspect(rejoined, true, false, now, report()).opportunity).toBeNull();
    expect(tracker.armed).toBe(false);
    expect(tracker.inspect(withHge(rejoined), true, false, now).opportunity?.hge).toBe(1);
  });
  it('does not suppress a distinct later HGE or hotspot merely because its category already appeared', () => {
    const tracker = new ArrivalTracker(),
      c = commander();
    tracker.inspect(c, true, false, now);
    const first = withHge(c);
    expect(tracker.inspect(first, true, false, now).opportunity?.hge).toBe(1);
    const second = structuredClone(first);
    second.signals.newSignal = {
      ...second.signals.hge,
      TimeRemaining: 700,
      evidence: { ...evidence, source_id: 'Journal:distinct-offset' },
    };
    expect(tracker.inspect(second, true, false, now).opportunity?.hge).toBe(2);
    expect(tracker.inspect(second, true, false, now).opportunity).toBeNull();
    const mining = withMining(second);
    expect(tracker.inspect(mining, true, false, now).opportunity?.spots).toHaveLength(1);
    const next = structuredClone(mining);
    next.hotspots.other = { ...next.hotspots.spot, body: 'Other B Ring' };
    next.surface_bodies!.body.Rings!.push({ Name: 'Other B Ring' });
    expect(tracker.inspect(next, true, false, now).opportunity?.spots).toHaveLength(1);
  });
  it('reports ordinary scanned hotspots as informational and never upgrades unknown reserves to Pristine', () => {
    const tracker = new ArrivalTracker(),
      c = commander();
    tracker.inspect(c, true, false, now);
    const data = withMining(c);
    delete data.surface_bodies!.body.ReserveLevel;
    const result = tracker.inspect(data, true, false, now).opportunity;
    expect(result?.spots).toHaveLength(0);
    expect(result?.informationSpots).toHaveLength(1);
    expect(tracker.inspect(data, true, false, now).opportunity).toBeNull();
    const reserveOnly = commander();
    reserveOnly.surface_bodies = withMining(c).surface_bodies;
    expect(new ArrivalTracker().inspect(reserveOnly, true, false, now).opportunity).toBeNull();
  });
  it('requires an unexpired live journal HGE with its original observation and lifetime', () => {
    const c = withHge(commander());
    expect(liveHgeSignals(c, now)).toHaveLength(1);
    const changes: Partial<Evidence>[] = [
      { classification: 'PREDICTED' },
      { classification: 'CACHED' },
      { provider: 'Spansh' },
      { observed_at: iso(1) },
      { expires_at: undefined },
      { expires_at: iso(0) },
    ];
    for (const change of changes) {
      expect(
        liveHgeSignals(
          { ...c, signals: { hge: { ...c.signals.hge, evidence: { ...evidence, ...change } } } },
          now,
        ),
      ).toEqual([]);
    }
    expect(
      liveHgeSignals({ ...c, system: { StarSystem: 'Other', SystemAddress: 1 } }, now),
    ).toEqual([]);
    expect(liveHgeSignals({ ...c, system: { StarSystem: 'Sol', SystemAddress: 2 } }, now)).toEqual(
      [],
    );
  });
  it('joins pristine journal reserves with actual mapped signals on the same ring', () => {
    const c = withMining(commander());
    expect(pristineJournalSpots(c, now)).toHaveLength(1);
    const changes: Partial<SurfaceBody>[] = [
      { ReserveLevel: 'Major' },
      { Rings: [{ Name: 'Other Ring' }] },
      { ring_evidence: undefined },
      { system_address: 9 },
    ];
    for (const change of changes) {
      expect(
        pristineJournalSpots(
          { ...c, surface_bodies: { body: { ...c.surface_bodies!.body, ...change } } },
          now,
        ),
      ).toEqual([]);
    }
    expect(pristineJournalSpots({ ...c, hotspots: {} }, now)).toEqual([]);
    expect(
      pristineJournalSpots({ ...c, hotspots: { spot: { ...c.hotspots.spot, count: 0 } } }, now),
    ).toEqual([]);
  });
  it('accepts only mapped current-system community reports, never composition or nearby predictions', () => {
    const r = report();
    expect(pristineCommunitySpots(r, 'Sirius', now)).toHaveLength(1);
    expect(pristineCommunitySpots(r, 'Sol', now)).toEqual([]);
    for (const change of [
      { classification: 'PREDICTED' as const },
      { provider: 'Unknown' },
      { expires_at: iso(0) },
    ]) {
      expect(pristineCommunitySpots({ ...r, ...change }, 'Sirius', now)).toEqual([]);
    }
    for (const change of [
      { distance: 0.2 },
      { reserve_level: 'Major' },
      { rings: [{ name: 'Test', type: 'Metallic' }] },
      { rings: [{ name: 'Test', signals: [{ name: 'Platinum', count: 0 }] }] },
    ]) {
      expect(
        pristineCommunitySpots(
          { ...r, data: { results: [{ ...spanshRows(r)[0], ...change }] } },
          'Sirius',
          now,
        ),
      ).toEqual([]);
    }
  });
  it('keeps startup records quiet, then notifies once for a new live discovery', () => {
    const tracker = new ArrivalTracker();
    const old = withHge(commander());
    expect(tracker.inspect(old, true, false, now).opportunity).toBeNull();
    const fresh = {
      ...old,
      signals: {
        ...old.signals,
        new: { ...old.signals.hge, evidence: { ...evidence, source_id: 'live:2' } },
      },
    };
    expect(tracker.inspect(fresh, true, false, now).opportunity?.hge).toBe(2);
    expect(tracker.inspect(fresh, true, false, now + 2000).opportunity).toBeNull();
  });
  it('arms on a live jump and rejects stale-origin reports; merges local and community mappings', () => {
    const tracker = new ArrivalTracker();
    tracker.inspect(commander(), true, false, now);
    const jumped = commander('Sirius', 'FSDJump');
    expect(tracker.inspect(jumped, true, false, now, report('Sol')).opportunity).toBeNull();
    expect(tracker.armed).toBe(true);
    expect(
      tracker.inspect(withMining(jumped), true, false, now, report()).opportunity?.spots,
    ).toHaveLength(1);
    expect(tracker.inspect(withMining(jumped), true, false, now, report()).opportunity).toBeNull();
    expect(
      tracker.inspect(withHge(withMining(jumped)), true, false, now, report()).opportunity?.hge,
    ).toBe(1);
  });
  it('clears on replay, disabled alerts and profile changes without replaying imported records', () => {
    for (const [enabled, demo] of [
      [false, false],
      [true, true],
    ]) {
      const tracker = new ArrivalTracker();
      tracker.inspect(commander(), true, false, now);
      expect(
        tracker.inspect(withHge(commander('Sirius', 'FSDJump')), enabled, demo, now, report())
          .opportunity,
      ).toBeNull();
      expect(tracker.armed).toBe(false);
    }
    const tracker = new ArrivalTracker();
    tracker.inspect(commander(), true, false, now);
    expect(
      tracker.inspect(
        { ...withHge(commander('Sirius', 'FSDJump')), id: 'F2:Live' },
        true,
        false,
        now,
        report(),
      ).opportunity,
    ).toBeNull();
    expect(tracker.armed).toBe(false);
  });
});
