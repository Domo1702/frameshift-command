// Files not yet brought up to the ESLint rules in eslint.config.js (CODING_STANDARD.md, "Tooling gates").
// ESLint skips them entirely. This list only shrinks: when a module is cleaned up, delete its lines here in the same
// change. Never add a file; new code must pass the rules.
export const notYetLinted = [
  'src/App.tsx',
  'src/components/AppUpdates.test.tsx',
  'src/components/MarketPanels.tsx',
  'src/components/MaterialCollectionNotice.test.tsx',
  'src/components/MaterialsPage.tsx',
  'src/components/NavigationOverlay.tsx',
  'src/components/NavigationRuntime.test.tsx',
  'src/components/NavigationRuntime.tsx',
  'src/components/NavigationWorkspace.tsx',
  'src/components/Notifications.tsx',
  'src/components/OperationsCockpit.tsx',
  'src/components/PowerplayOperations.tsx',
  'src/components/PredictedHgeCandidates.tsx',
  'src/components/Settings.tsx',
  'src/components/powerplay/PowerplayIntelligence.tsx',
  'src/components/powerplay/PowerplayPanels.tsx',
  'src/lib/carrier.test.ts',
  'src/lib/elite-intel.test.ts',
  'src/lib/navigation-action.test.ts',
  'src/lib/operations.ts',
  'src/lib/powerplay-workspace.ts',
  'src/lib/snapshot-stream.test.ts',
  'src/lib/types.ts',
];
