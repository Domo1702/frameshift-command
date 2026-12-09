import type { Activity } from './model';
import { demoPanels, label, pixels, type DemoContext, type DemoPanels } from './demo-scene';

/** An activity's demonstration panels, and the FrameShift brand beside the banner when the banner shows. */
export function demoActivity(scene: DemoContext, mode: Activity) {
  const panels = demoPanels(scene, mode);
  switch (mode) {
    case 'mining':
      miningDemo(panels);
      break;
    case 'exobiology':
      exobiologyDemo(panels);
      break;
    case 'combat':
      combatDemo(panels);
      break;
    case 'notifications':
      notificationsDemo(panels);
      break;
  }
  if (scene.config.layouts[mode].top.enabled) {
    scene.add(
      'brand',
      'FrameShift Command',
      { kind: 'chrome', role: 'brand' },
      pixels(1465, 10, 190, 45),
    );
  }
}

function miningDemo(scene: DemoPanels) {
  const { state, config, reference, banner, panel, labelText, text } = scene;
  const refined = reference ? 64 : state.refined;
  const highYield = state.prospect >= config.mineThreshold;
  banner(
    'pick',
    labelText('miningMode'),
    text(highYield ? 'demoHud.text.highYieldDetected' : 'demoHud.text.prospectorAnalysis'),
  );
  prospectorAnalysis(scene);
  miningSession(scene, refined);
  miningFooter(scene, refined);
  panel('prospect-cue', labelText('prospectorAdvisory'), {
    kind: 'prospect-cue',
    advice: text(highYield ? 'demoHud.text.mine' : 'demoHud.text.skip'),
    positive: highYield,
  });
}

function prospectorAnalysis({ standard, state, labelText, text, fixed, mineral }: DemoPanels) {
  standard('left', text('demoHud.text.prospectorAnalysis'), 'aim', [
    label(text('demoHud.text.asteroidType'), text('demoHud.text.metallic')),
    label(labelText('materialContent'), text('demoHud.text.high'), undefined, 'green'),
    label(text('demoHud.text.motherlodeMineral'), mineral('platinum', 'Platinum')),
    label(labelText('remaining'), fixed(57.2, 1) + '%'),
    label(text('demoHud.text.topMinerals'), '', undefined, 'amber'),
    label(mineral('platinum', 'Platinum'), fixed(state.prospect, 1) + '%', 'platinum'),
    label(mineral('painite', 'Painite'), fixed(12.7, 1) + '%', 'painite'),
    label(mineral('osmium', 'Osmium'), fixed(8.9, 1) + '%', 'osmium'),
  ]);
}

function miningSession(
  { standard, state, reference, labelText, text, credit }: DemoPanels,
  refined: number,
) {
  standard('right', labelText('miningSession'), 'graph', [
    label(text('demoHud.text.cargoUsed'), (reference ? 84 : state.cargo) + ' / 192 t', 'crate'),
    label(text('demoHud.text.limpetsRemaining'), String(state.limpets), 'limpet'),
    label(text('demoHud.text.refinedSession'), refined + ' t', 'refinery'),
    label(
      text('demoHud.text.sessionValue'),
      '≈ ' + credit(reference ? 97280000 : state.refined * 1518),
      'credits',
      'amber',
      { large: true },
    ),
  ]);
}

function miningFooter({ footer, state, labelText, text, mineral }: DemoPanels, refined: number) {
  const platinum = Math.floor(refined / 2);
  const painite = Math.floor((refined - platinum) / 2);
  const osmium = refined - platinum - painite;
  footer([
    { icon: 'refinery', label: text('demoHud.text.refinedThisSession'), value: '' },
    { icon: 'platinum', value: mineral('platinum', 'Platinum') + '  ' + platinum + ' t' },
    { icon: 'painite', value: mineral('painite', 'Painite') + '  ' + painite + ' t' },
    { icon: 'osmium', value: mineral('osmium', 'Osmium') + '  ' + osmium + ' t' },
    { icon: 'limpet', label: labelText('limpets'), value: String(state.limpets), tone: 'green' },
  ]);
}

function exobiologyDemo(scene: DemoPanels) {
  const { state, reference, banner, panel, footer, labelText, text, credit } = scene;
  const progress = reference ? 2 : state.samples;
  banner('leaf', labelText('exobiologyMode'), text('demoHud.text.organicSignalConfirmed'));
  panel('left', labelText('sampleTracking'), {
    kind: 'samples',
    progress,
    body: 'HIP 118213 3 b',
  });
  surveySession(scene);
  footer([
    { icon: 'field', label: text('demoHud.text.sampleChainHint'), value: '', progress },
    {
      label: text('demoHud.text.nextSample'),
      value: text('demoHud.text.nextSampleHeading', { distance: '300 m', heading: state.heading }),
      tone: 'green',
    },
    { value: text('demoHud.text.calculatedGuidance'), tone: 'muted' },
    {
      icon: 'credits',
      label: text('demoHud.text.vistaEstimate'),
      value: '≈ ' + credit(12750000),
      tone: 'amber',
    },
  ]);
}

function surveySession({ standard, state, reference, labelText, text, fixed }: DemoPanels) {
  const onSurface = state.game.surface || reference;
  standard('right', text('demoHud.text.surveySession'), 'flower', [
    label(labelText('latitude'), '+' + fixed(state.latitude, 4) + '°', 'aim'),
    label(labelText('longitude'), fixed(state.longitude, 4) + '°', 'aim'),
    label(labelText('heading'), state.heading + '°', 'heading'),
    label(labelText('altitude'), '37 m', 'altitude'),
    label(text('demoHud.text.gravity'), fixed(0.37, 2) + ' g', 'gravity'),
    label(labelText('atmosphere'), fixed(0.02, 2) + ' atm (CO₂)', 'cloud'),
    label(text('demoHud.text.surfaceTemperature'), '−27 °C', 'temperature'),
    label(labelText('health'), onSurface ? '100%' : '—', 'heart', 'green'),
    label(labelText('oxygen'), onSurface ? '98%' : '—', 'oxygen', 'green'),
  ]);
}

function combatDemo(scene: DemoPanels) {
  const { state, now, reference, banner, panel, labelText, text, credit } = scene;
  const name = state.target ? 'Cobra Mk IV' : 'Federal Gunship';
  banner(
    'aim',
    labelText('combatMode'),
    text(
      state.shields && !reference ? 'demoHud.text.scanSnapshot' : 'demoHud.text.threatPriorityHigh',
    ),
    state.shields && !reference ? undefined : 'red',
  );
  panel('left', labelText('targetIntelligence'), {
    kind: 'target',
    scan: state.hasScan,
    name,
    age: state.scanAt
      ? text('demoHud.text.secondsAgo', {
          value: Math.max(0, Math.floor((now - state.scanAt) / 1000)),
        })
      : '',
  });
  panel('right', text('demoHud.text.combatSession'), {
    kind: 'session',
    shields: state.shields && !reference,
    hull: state.hull,
    bounties: credit(reference ? 2460000 : state.bounties),
    kills: state.kills,
  });
  combatFooter(scene, name);
}

function combatFooter({ footer, text }: DemoPanels, name: string) {
  footer([
    { icon: 'aim', label: text('demoHud.text.target'), value: name },
    {
      icon: 'mission',
      label: text('demoHud.text.mission'),
      value: text('demoHud.text.massacreProgress'),
    },
    {
      icon: 'faction',
      label: text('demoHud.text.faction'),
      value: text('demoHud.text.hostilePirates'),
      tone: 'red',
    },
    {
      icon: 'alert',
      label: text('demoHud.text.defensiveAdvisory'),
      value: text('demoHud.text.boostAdvice'),
    },
  ]);
}

function notificationsDemo({ banner, standard, footer, labelText, text, fixed }: DemoPanels) {
  // WHY: the ship, route and status strip of the reference layout, in the order they are drawn.
  banner('bell', 'FRAMESHIFT COMMAND', labelText('liveNotices'));
  standard(
    'left',
    'COBRA MK IV',
    'cobra',
    [
      label(text('demoHud.text.shipStatus'), text('demoHud.text.inFlight')),
      label(text('demoHud.text.task'), text('demoHud.text.deliverComponents')),
      label(text('demoHud.text.cargo'), '18 / 64 t (28%)'),
      label(text('demoHud.text.fuel'), fixed(32.8, 1) + ' t'),
    ],
    'ship',
  );
  standard(
    'right',
    text('demoHud.text.routeSummary'),
    undefined,
    [
      label(text('demoHud.text.route'), 'Sol → HIP 12099', 'route'),
      label(
        text('demoHud.text.distance'),
        text('demoHud.text.jumps', { distance: fixed(76.4, 1) + ' ly', count: 7 }),
      ),
      label(text('demoHud.text.eta'), '14:28'),
      label(text('demoHud.text.session'), '1 h 12 m'),
    ],
    'route',
  );
  footer([
    { icon: 'aim', value: text('demoHud.text.tacticalMinimal') },
    { label: text('demoHud.text.threat'), value: text('demoHud.text.none'), tone: 'green' },
    { label: text('demoHud.text.contacts'), value: '—' },
    { label: text('demoHud.text.signatures'), value: '—' },
  ]);
}
