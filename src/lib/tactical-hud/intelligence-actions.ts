import { command, desktop } from '../bridge';
import { isOneOf, keysOf } from '../closed-sets';
import { operationsControl } from '../operations-control';
import { record } from '../source-row';
import { useApp } from '../store';
import { activeCommander, refused } from '../voice-commander';
import {
  adaptiveOverride,
  combatDetail,
  exobiologyControl,
  exobiologyDetail,
  miningControl,
  miningDetail,
} from './client';
import { activities, clamp, layoutPanels, modeNames, modes } from './model';
import { categoryKeys } from './production';
import type { Production } from './production';
import { applyProduction, hudPresentation, saveHudSettings, useHud } from './store';
import { vrTargets } from './vr';

// These actions are callable from the local test console. The Elite Intel socket does
// not register them until the peer has a matching, authenticated command adapter.
export const intelligenceActions = {
  'overlay.status': { label: 'Read overlay status', example: {}, writes: false },
  'adaptive.status': { label: 'Explain the current activity', example: {}, writes: false },
  'mining.status': { label: 'Read mining intelligence', example: {}, writes: false },
  'exobiology.status': { label: 'Read exobiology intelligence', example: {}, writes: false },
  'combat.status': { label: 'Read combat intelligence', example: {}, writes: false },
  'overlay.selectMode': {
    label: 'Select or lock a layout',
    example: { mode: 'mining' },
    writes: true,
  },
  'overlay.temporaryMode': {
    label: 'Select a temporary layout',
    example: { mode: 'mining' },
    writes: true,
  },
  'overlay.hide': { label: 'Hide the overlay immediately', example: {}, writes: true },
  'vr.target': {
    label: 'Select desktop or VR presentation',
    example: { target: 'headset' },
    writes: true,
  },
  'overlay.opacity': { label: 'Set overlay opacity', example: { percent: 80 }, writes: true },
  'layout.panel': {
    label: 'Set a panel scale or visibility',
    example: { layout: 'mining', panel: 'left', percent: 80 },
    writes: true,
  },
  'notifications.category': {
    label: 'Set a notification category',
    example: { category: 'mining', enabled: true },
    writes: true,
  },
  'sessions.change': {
    label: 'Change an activity session',
    example: { activity: 'mining', operation: 'pause' },
    writes: true,
  },
} as const;
export const intelligenceActionIds = keysOf(intelligenceActions);
export type IntelligenceAction = (typeof intelligenceActionIds)[number];
export type IntelligenceResult =
  | { ok: true; message: string; readings: object; revision: number | null }
  | { ok: false; code: string; message: string };
const refuse = (code: string, message: string): IntelligenceResult => ({
  ok: false,
  code,
  message,
});
const invalid = () => refuse('invalid_arguments', 'Use the fields in the action example.');
const unavailable = () =>
  refuse('insufficient_data', 'There is no current live reading for this action.');
const answer = (message: string, readings: object = {}, view?: Production): IntelligenceResult => ({
  ok: true,
  message,
  readings,
  revision: view?.revision ?? null,
});
const noArgs = (args: object) => Object.keys(args).length === 0;
const only = (args: object, ...allowed: string[]) =>
  Object.keys(args).every((key) => allowed.includes(key));
const numeric = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const readProduction = () => command<Production>('tactical_hud_production');

async function overlayStatus(refresh = false) {
  const renderer = await hudPresentation(refresh);
  const production = await readProduction();
  const { config } = useHud.getState();
  const layout = production.adaptive?.layout ?? config.mode;
  const visible =
    (renderer.visible || renderer.vr?.visible === true) &&
    config.enabled &&
    layout !== 'disabled' &&
    !renderer.test &&
    !renderer.emergency;
  const reason = renderer.test ? 'Renderer is displaying a test scene.' : renderer.reason;
  return answer(
    visible ? `${modeNames[layout]} HUD is visible.` : `${modeNames[layout]} selected. ${reason}`,
    {
      requestedMode: config.mode,
      temporaryMode: production.adaptive?.temporaryMode ?? null,
      effectiveMode: layout,
      visible,
      vr: renderer.vr
        ? {
            visible: renderer.vr.visible,
            status: renderer.vr.reason,
            gameScene: renderer.vr.gameScene,
          }
        : null,
      reason,
      emergency: renderer.emergency,
      presentationRevision: production.adaptive?.presentationRevision ?? null,
    },
    production,
  );
}

function currentFact(production: Production, key: string, maxAgeMs: number) {
  const fact = production.facts[key];
  const now = Date.now() - (production.clockCorrectionMs ?? 0);
  if (!fact || now - fact.at > maxAgeMs || (fact.expiresAt !== null && fact.expiresAt <= now))
    return null;
  return fact.value;
}

async function readIntelligence(action: IntelligenceAction, production: Production) {
  switch (action) {
    case 'adaptive.status': {
      const state = production.adaptive;
      if (!state) return unavailable();
      const { activity, candidate, confidence, requested, layout, reason, hybrid } = state;
      return answer(
        reason,
        { activity, candidate, confidence, requested, layout, hybrid },
        production,
      );
    }
    case 'mining.status': {
      const mining = production.mining;
      if (!mining) return unavailable();
      const scan = mining.scan?.cached ? null : mining.scan;
      const value = mining.valuation?.cargo;
      return answer(
        'Mining intelligence from the current journal session.',
        {
          limpets: mining.limpets,
          cargoUsedTonnes: mining.used,
          cargoFreeTonnes: mining.free,
          refinedTonnes: mining.trip?.totalRefined ?? null,
          profileAdvice: scan?.advice?.tier ?? null,
          remainingPercent: scan?.remaining ?? null,
          estimateCredits: value?.estimatedCr ?? null,
          estimatePartial: value?.partial ?? null,
        },
        production,
      );
    }
    case 'exobiology.status': {
      const bio = production.exobiology;
      if (!bio) return unavailable();
      const chain = bio.chain?.cached ? null : bio.chain;
      const currentGameTime = Date.now() - (production.clockCorrectionMs ?? 0);
      const freshPosition =
        bio.position && currentGameTime - bio.position.point.at <= bio.freshnessSeconds * 1000;
      const guidance = freshPosition && chain ? bio.guidance : null;
      return answer(
        'Exobiology intelligence from the current survey.',
        {
          species: chain?.speciesName ?? null,
          samples: chain?.progress ?? null,
          chainStatus: chain?.status ?? null,
          signalCount: bio.survey?.signals ?? null,
          approximateSeparationMetres: guidance?.remainingRadialM ?? null,
          approximateHeading: guidance?.heading?.degrees ?? null,
          guidanceStatus: guidance?.status ?? null,
          baseEstimateCredits: bio.inventory?.baseEstimate ?? null,
        },
        production,
      );
    }
    case 'combat.status': {
      const combat = production.combat;
      if (!combat) return unavailable();
      const target = record(
        currentFact(production, 'combat.target', combat.preferences.scanFreshSeconds * 1000),
      );
      const hull = currentFact(production, 'ship.hull', 30000);
      const shields = currentFact(production, 'ship.shields', 30000);
      const details = await combatDetail(null);
      return answer(
        'Combat intelligence from recorded observations.',
        {
          targetShip: typeof target?.ship === 'string' ? target.ship : null,
          targetLegalStatus: typeof target?.legalStatus === 'string' ? target.legalStatus : null,
          ownHull: numeric(hull) ? hull : null,
          ownShieldsUp: typeof shields === 'boolean' ? shields : null,
          missionObjective: combat.mission?.objective ?? null,
          estimatedMissionProgress: combat.mission?.estimate ?? null,
          sessionBounties: combat.session.counts.bounty_awards ?? null,
          estimatedPendingCredits: details?.estimatedPendingCredits ?? null,
        },
        production,
      );
    }
    default:
      return invalid();
  }
}

async function changeSession(args: Record<string, unknown>) {
  if (
    !only(args, 'activity', 'operation') ||
    !isOneOf(['mining', 'exobiology', 'combat'] as const, args.activity) ||
    !isOneOf(['start', 'pause', 'resume', 'complete'] as const, args.operation)
  )
    return invalid();
  const { activity, operation } = args;
  const commander = activeCommander();
  if (refused(commander)) return refuse(commander.code, commander.message);
  if (activity === 'mining') {
    const data = await miningDetail();
    if (!data) return unavailable();
    await miningControl(data.scope, operation);
  } else if (activity === 'exobiology') {
    const data = await exobiologyDetail();
    if (!data) return unavailable();
    await exobiologyControl(data.scope, operation, operation === 'start' ? 'Expedition' : null);
  } else {
    if (operation === 'pause' || operation === 'resume')
      return refuse('unsupported_operation', 'Combat sessions support Start and Complete.');
    const data = await combatDetail(null);
    if (!data) return unavailable();
    await operationsControl(
      data.scope,
      false,
      'combat',
      operation === 'complete' ? 'stop' : 'start',
    );
  }
  const updated = await readProduction();
  return answer('The FrameShift session change was saved.', { activity, operation }, updated);
}

async function changePresentation(action: IntelligenceAction, args: Record<string, unknown>) {
  switch (action) {
    case 'vr.target': {
      const { target } = args;
      if (!only(args, 'target') || !isOneOf(vrTargets, target)) return invalid();
      await saveHudSettings((p) => ({ ...p, vr: { ...p.vr, target } }));
      break;
    }
    case 'overlay.selectMode': {
      const { mode } = args;
      if (!only(args, 'mode') || !isOneOf(modes, mode)) return invalid();
      await saveHudSettings((p) => ({ ...p, mode }));
      break;
    }
    case 'overlay.temporaryMode': {
      const { mode } = args;
      if (
        !only(args, 'mode') ||
        !(mode === null || (isOneOf(modes, mode) && mode !== 'automatic' && mode !== 'disabled'))
      )
        return invalid();
      applyProduction(await adaptiveOverride(mode));
      break;
    }
    case 'overlay.hide':
      if (!noArgs(args)) return invalid();
      await useHud.getState().action('hide');
      break;
    case 'overlay.opacity': {
      const { percent } = args;
      if (!only(args, 'percent') || !numeric(percent) || percent < 20 || percent > 100)
        return invalid();
      await saveHudSettings((p) => ({ ...p, opacity: percent / 100 }));
      break;
    }
    case 'layout.panel': {
      const { layout, panel, percent, enabled, relative } = args;
      if (
        !only(args, 'layout', 'panel', 'percent', 'enabled', 'relative') ||
        !isOneOf(activities, layout) ||
        !isOneOf(layoutPanels(layout), panel) ||
        (percent === undefined) === (enabled === undefined) ||
        (enabled !== undefined && typeof enabled !== 'boolean') ||
        (relative !== undefined && (typeof relative !== 'boolean' || !numeric(percent))) ||
        (percent !== undefined &&
          (!numeric(percent) ||
            (relative ? Math.abs(percent) > 100 : percent < 65 || percent > 130)))
      )
        return invalid();
      await saveHudSettings((p) => {
        const row = p.layouts[layout];
        const previous = row[panel];
        if (!previous) throw Error('This panel has no saved position.');
        const scale = numeric(percent)
          ? clamp(relative ? previous.scale * (1 + percent / 100) : percent / 100, 0.65, 1.3)
          : previous.scale;
        return {
          ...p,
          layouts: {
            ...p.layouts,
            [layout]: {
              ...row,
              [panel]: { ...previous, scale, enabled: enabled ?? previous.enabled },
            },
          },
        };
      });
      break;
    }
    case 'notifications.category': {
      const { category, enabled } = args;
      if (
        !only(args, 'category', 'enabled') ||
        !isOneOf(categoryKeys, category) ||
        typeof enabled !== 'boolean'
      )
        return invalid();
      await saveHudSettings((p) => ({
        ...p,
        notifications: {
          ...p.notifications,
          categories: {
            ...p.notifications.categories,
            [category]: { ...p.notifications.categories[category], enabled },
          },
        },
      }));
      break;
    }
    default:
      return invalid();
  }
  return overlayStatus(true);
}

export async function runIntelligenceAction(
  action: IntelligenceAction,
  value: unknown,
  confirmed: boolean,
): Promise<IntelligenceResult> {
  const args = record(value);
  if (!args || !isOneOf(intelligenceActionIds, action)) return invalid();
  const writes = intelligenceActions[action].writes;
  if (writes && !confirmed)
    return refuse('confirmation_required', 'Confirm the change in FrameShift.');
  if (!desktop)
    return refuse('desktop_required', 'Open FrameShift Command Preview to run this action.');
  try {
    if (action === 'overlay.status') return noArgs(args) ? await overlayStatus() : invalid();
    if (writes && action !== 'sessions.change') return await changePresentation(action, args);
    if (!writes && !noArgs(args)) return invalid();
    const production = await readProduction();
    const commander = activeCommander();
    if (refused(commander)) return refuse(commander.code, commander.message);
    if (
      production.lifecycle !== 'Live' ||
      !production.sessionMs ||
      useApp.getState().snapshot?.demo
    )
      return unavailable();
    return action === 'sessions.change'
      ? await changeSession(args)
      : await readIntelligence(action, production);
  } catch {
    return refuse(
      'action_failed',
      'FrameShift could not complete this action in the current state.',
    );
  }
}
