import { expect, it } from 'vitest';
import { engineerServices, engineerBlueprints, pinnedBlueprintLabel } from './engineer-services';
import { engineerReferences } from './engineers';

it('covers all referenced engineers with module grades or named personal upgrades', () => {
  for (const engineer of engineerReferences)
    expect(engineerServices(engineer.name).length).toBeGreaterThan(0);
  expect(engineerServices('Felicty Farseer')).toEqual(engineerServices('Felicity Farseer'));
  expect(engineerServices("Tod 'The Blaster' McQuinn")).toContainEqual({
    name: 'Rail Gun',
    grade: 5,
  });
  expect(engineerServices('Felicity Farseer')).toContainEqual({ name: 'Thrusters', grade: 3 });
  expect(engineerServices('Domino Green')).toContainEqual({
    name: 'Extra backpack capacity',
    grade: null,
  });
  expect(engineerServices('Unknown')).toEqual([]);
});

it('keeps module-specific weapon blueprints distinct, caps supported grades and preserves legacy pins', () => {
  const options = engineerBlueprints('The Dweller');
  const longRange = options.filter((b) => b.blueprint === 'Weapon_LongRange');
  expect(new Set(longRange.map((b) => b.module)).size).toBe(3);
  expect(new Set(longRange.map((b) => b.id)).size).toBe(3);
  for (const engineer of engineerReferences) {
    for (const blueprint of engineerBlueprints(engineer.name)) {
      expect(blueprint.grade).toBeLessThanOrEqual(
        engineerServices(engineer.name).find((s) => s.name === blueprint.module)!.grade!,
      );
    }
  }
  expect(pinnedBlueprintLabel('FSD_LongRange', 'Felicity Farseer')).toBe(
    'Increased range · module not recorded',
  );
  expect(pinnedBlueprintLabel('manual:Shield Generator / Thermal Resistant', 'Unknown')).toBe(
    'Shield Generator / Thermal Resistant',
  );
});
