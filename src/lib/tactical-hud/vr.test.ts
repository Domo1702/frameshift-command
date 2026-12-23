import { expect, it } from 'vitest';
import { readConfig } from './model';
import { readVr } from './vr';

it('loads old layouts without enabling the cockpit mirror', () => {
  expect(readVr({ target: 'both' })).toMatchObject({ mirror: false, mirrorKey: 0 });
  expect(readVr({ mirror: true, mirrorKey: 13 })).toMatchObject({ mirror: true, mirrorKey: 0 });
});

it('reserves emergency and configuration shortcuts before the mirror', () => {
  const config = { version: 1, hotkey: 'Ctrl+Shift+F3', configurationHotkey: 'Ctrl+Shift+F4' };
  const load = (mirrorKey: number) => readConfig({ ...config, vr: { mirror: true, mirrorKey } }).vr;
  expect(load(3).mirrorKey).toBe(0);
  expect(load(4).mirrorKey).toBe(0);
  expect(load(5)).toMatchObject({ mirror: true, mirrorKey: 5 });
});

it('anchors old profiles and saves independent mirror position, facing and size', () => {
  const layout = {
    seated: false,
    mirrorPose: { x: -2, y: 1, z: 0, yaw: 110, pitch: -60, roll: 30, width: 1.75, opacity: 0.55 },
  };
  const vr = readVr({ mirror: true, layout, profiles: { Cobra: layout } });
  expect(vr.mirrorAlongside).toBe(true);
  expect(vr.layout.seated).toBe(true);
  expect(vr.profiles.Cobra?.mirrorPose).toEqual(layout.mirrorPose);
  expect(readVr({ ...vr, mirrorAlongside: false }).mirrorAlongside).toBe(false);
});
