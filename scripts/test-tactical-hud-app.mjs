import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { eliteIntelServer, openPage } from '../tests/elite-intel-server.mjs';

if (process.platform !== 'win32') throw Error('The WebView2 desktop test requires Windows.');
const output = resolve('.tools/tactical-hud');
mkdirSync(output, { recursive: true });
const profile = mkdtempSync(join(output, 'app-smoke-'));
const port = 19362;
const args = process.argv.slice(2);
const executable = resolve(
  args.find((arg) => !arg.startsWith('--')) ?? 'src-tauri/target/release/frameshift-command.exe',
);
const checkJournal = args.includes('--journal-fixture');

const app = spawn(executable, [], {
  stdio: 'ignore',
  windowsHide: true,
  env: {
    ...process.env,
    FRAMESHIFT_PREVIEW_DATA_DIR: join(profile, 'data'),
    WEBVIEW2_USER_DATA_FOLDER: join(profile, 'webview'),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
      '--remote-debugging-port=' + port + ' --remote-debugging-address=127.0.0.1',
  },
});
const ended = once(app, 'exit');
const powershell = (script) =>
  execFileSync('powershell.exe', ['-NoProfile', '-Command', script], {
    windowsHide: true,
    encoding: 'utf8',
  }).trim();
// The probe and Preview host are test-owned windows. WScript.AppActivate can report success
// without switching foreground input, so attach briefly to the foreground thread and verify the PID.
function focusOwnedWindow(pid) {
  const focused = powershell(`
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class HudFixtureFocus {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint first,uint second,bool attach);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr window);
}
'@
$target = (Get-Process -Id ${pid}).MainWindowHandle
$owner = [uint32]0
$foregroundThread = [HudFixtureFocus]::GetWindowThreadProcessId([HudFixtureFocus]::GetForegroundWindow(),[ref]$owner)
$caller = [HudFixtureFocus]::GetCurrentThreadId()
$attached = [HudFixtureFocus]::AttachThreadInput($caller,$foregroundThread,$true)
try {
  [void][HudFixtureFocus]::BringWindowToTop($target)
  [void][HudFixtureFocus]::SetForegroundWindow($target)
} finally {
  if ($attached) { [void][HudFixtureFocus]::AttachThreadInput($caller,$foregroundThread,$false) }
}
Start-Sleep -Milliseconds 250
[void][HudFixtureFocus]::GetWindowThreadProcessId([HudFixtureFocus]::GetForegroundWindow(),[ref]$owner)
$owner
`);
  assert.equal(Number(focused), pid, 'synthetic desktop foreground window');
}
const hudPid = () =>
  Number(
    powershell(
      '(Get-CimInstance Win32_Process -Filter "ParentProcessId=' +
        app.pid +
        " AND Name='frameshift-tactical-hud.exe'\").ProcessId",
    ),
  );
let browser;
let fixture;
let integration;
const pause = (ms) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
async function until(fn, description, timeout = 10000) {
  const stopAt = Date.now() + timeout;
  while (Date.now() < stopAt) {
    const value = await fn();
    if (value) return value;
    await pause(80);
  }
  throw Error('Timed out waiting for ' + description);
}
try {
  browser = await until(async () => {
    try {
      return await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 600 });
    } catch {
      return null;
    }
  }, 'isolated WebView2 context');
  const page = await until(
    () =>
      browser
        .contexts()
        .flatMap((context) => context.pages())
        .find((target) => target.url().includes('tauri.localhost')),
    'FrameShift page',
  );
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Settings', exact: true })
    .click();
  await page.getByRole('button', { name: 'Tactical HUD — Experimental' }).click();
  const ui = page.locator('.tactical-hud');
  const optIn = ui.getByRole('checkbox', { name: 'Enable Tactical HUD' });
  assert.equal(await optIn.isChecked(), false);
  const status = () =>
    page.evaluate(() => window.__TAURI_INTERNALS__.invoke('tactical_hud_status'));
  const production = () =>
    page.evaluate(() => window.__TAURI_INTERNALS__.invoke('tactical_hud_production'));
  const enterConfiguration = ui.getByRole('button', { name: 'Enter Configuration Mode' });
  const cancelConfiguration = ui.getByRole('button', { name: 'Cancel Changes' });
  const pin = ui.getByRole('checkbox', { name: 'Keep HUD visible when game loses focus' });
  const hudBounds = () =>
    JSON.parse(
      powershell(`
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class HudFixtureBounds {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string cls,string title);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window,out Rect rect);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr context);
}
'@
[void][HudFixtureBounds]::SetProcessDpiAwarenessContext([IntPtr](-4))
$window = [HudFixtureBounds]::FindWindow('FrameShiftTacticalHud','FrameShift Tactical HUD')
if ($window -eq [IntPtr]::Zero) { throw 'Tactical HUD window was not found' }
$rect = [HudFixtureBounds+Rect]::new()
if (-not [HudFixtureBounds]::GetWindowRect($window,[ref]$rect)) { throw 'Could not read Tactical HUD bounds' }
$primary = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
[pscustomobject]@{x=$rect.Left;y=$rect.Top;width=$rect.Right-$rect.Left;height=$rect.Bottom-$rect.Top;primaryX=$primary.X;primaryY=$primary.Y;primaryWidth=$primary.Width;primaryHeight=$primary.Height} | ConvertTo-Json -Compress
`),
    );
  await enterConfiguration.click();
  await until(async () => {
    const value = await status();
    if (value.error) throw Error(value.error);
    return value.configuration && value.test && value.visible;
  }, 'configuration draws with the HUD disabled and the game closed');
  const previousAck = (await status()).ack;
  await ui.getByLabel('Preview monitor (-1 = primary)').fill('31');
  await until(async () => {
    const value = await status();
    return (
      value.configuration && value.visible && value.ack !== previousAck && value.ackMs !== null
    );
  }, 'disconnected monitor frame is acknowledged');
  const bounds = await until(() => {
    try {
      const current = hudBounds();
      return current.x === current.primaryX &&
        current.y === current.primaryY &&
        current.width === current.primaryWidth &&
        current.height === current.primaryHeight
        ? current
        : null;
    } catch {
      return null;
    }
  }, 'HUD window bounds after monitor fallback');
  assert.deepEqual(
    { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
    {
      x: bounds.primaryX,
      y: bounds.primaryY,
      width: bounds.primaryWidth,
      height: bounds.primaryHeight,
    },
    'invalid monitor index falls back to the primary work area',
  );
  await pin.check();
  await cancelConfiguration.click();
  await until(async () => {
    const value = await status();
    return !value.configuration && !value.visible && value.process === 'Stopped';
  }, 'configuration cancel restores disabled HUD');
  assert.equal(await pin.isChecked(), false);
  assert.equal(await optIn.isChecked(), false);
  const savedSettings = () =>
    page.evaluate(() =>
      window.__TAURI_INTERNALS__.invoke('get_preference', { key: 'tactical_hud_v1' }),
    );
  await enterConfiguration.click();
  await pin.check();
  await ui.getByRole('slider', { name: /^HUD opacity/ }).fill('67');
  await ui.getByRole('button', { name: 'Save & Exit Configuration' }).click();
  await until(async () => {
    const value = await savedSettings();
    return value?.opacity === 0.67 && !value.visibility.inactive && !(await status()).configuration;
  }, 'configuration save persists the draft and exits');
  await enterConfiguration.click();
  await ui.getByRole('slider', { name: /^HUD opacity/ }).fill('30');
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Settings', exact: true })
    .click();
  await page.getByRole('button', { name: 'Tactical HUD — Experimental' }).click();
  await enterConfiguration.waitFor();
  await until(
    async () => !(await status()).configuration && !(await status()).visible,
    'reload clears the temporary configuration mode',
  );
  assert.equal((await savedSettings()).opacity, 0.67);
  await pin.uncheck();
  await ui.getByRole('button', { name: 'Overview', exact: true }).click();
  await optIn.check();
  await ui.getByRole('button', { name: 'Launch prototype test mode' }).click();
  const running = await until(async () => {
    const value = await status();
    if (value.error) throw Error(value.error);
    return value.visible && value.connection === 'Connected' && value;
  }, 'native demo frame');
  const picker = ui.getByRole('group', { name: 'Preview activity' });
  for (const [mode, title] of [
    ['Exobiology', 'SAMPLE TRACKING'],
    ['Combat', 'TARGET INTELLIGENCE'],
    ['Notifications', 'LIVE NOTIFICATIONS'],
    ['Mining', 'PROSPECTOR ANALYSIS'],
  ]) {
    const previous = await status();
    await picker.getByRole('button', { name: mode, exact: true }).click();
    await ui
      .locator(
        '.tactical-hud-preview > .tactical-hud-stage g[aria-label*=' +
          JSON.stringify(title) +
          '] image',
      )
      .waitFor();
    await until(async () => {
      const value = await status();
      if (value.error) throw Error(value.error);
      return value.visible && value.test && value.ack !== previous.ack;
    }, mode + ' native artwork');
  }
  await ui.getByRole('button', { name: 'Layout editor' }).click();
  const previous = await status();
  await ui.getByRole('slider', { name: /^Twist \(Y axis\)/ }).fill('20');
  await until(async () => {
    const value = await status();
    if (value.error) throw Error(value.error);
    return value.visible && value.test && value.ack !== previous.ack;
  }, 'adjusted side-panel artwork');
  await ui.getByRole('button', { name: 'Restore this layout' }).click();
  const menu = ui.getByLabel('Simulated game menu');
  await menu.selectOption('6');
  await until(async () => {
    const value = await status();
    return !value.visible && value.reason === 'Galaxy map suppression';
  }, 'menu suppression');
  await menu.selectOption('0');
  await until(async () => (await status()).visible, 'layout restoration');
  await ui.getByRole('button', { name: 'Visibility', exact: true }).click();
  await ui.getByRole('button', { name: 'Emergency hide', exact: true }).click();
  await until(async () => {
    const value = await status();
    return value.emergency && !value.visible;
  }, 'emergency hide');
  if (args.includes('--readiness-fixture')) {
    const hiddenRenderer = hudPid();
    await ui.getByRole('button', { name: 'Overview', exact: true }).click();
    await ui.getByRole('button', { name: 'Restart', exact: true }).click();
    await until(async () => {
      const current = await status();
      const pid = hudPid();
      return (
        current.connection === 'Connected' &&
        current.emergency &&
        !current.visible &&
        !current.vr?.visible &&
        pid > 0 &&
        pid !== hiddenRenderer
      );
    }, 'emergency hide holds after renderer restart');
    await picker.getByRole('button', { name: 'Combat', exact: true }).click();
    await until(async () => {
      const current = await status();
      return current.emergency && !current.visible && !current.vr?.visible;
    }, 'activity switch keeps the emergency latch');
    await ui.getByRole('button', { name: 'Visibility', exact: true }).click();
  }
  await ui.getByRole('button', { name: 'Resume when eligible' }).click();
  await until(async () => (await status()).visible, 'emergency release');
  await ui.getByRole('button', { name: 'Overview', exact: true }).click();
  await ui.getByRole('button', { name: 'Restart', exact: true }).click();
  const restarted = await until(async () => {
    const value = await status();
    return value.connection === 'Connected' && value.visible && value;
  }, 'renderer restart');
  const oldRenderer = hudPid();
  assert.ok(oldRenderer > 0, 'renderer belongs to the temporary FrameShift host');
  powershell('Stop-Process -Id ' + oldRenderer);
  const recovered = await until(async () => {
    const value = await status();
    return value.visible && value.connection === 'Connected' && hudPid() !== oldRenderer;
  }, 'automatic recovery from a renderer exit');
  assert.ok(recovered);
  if (args.includes('--vr-fixture')) {
    await ui.getByRole('button', { name: 'Virtual reality', exact: true }).click();
    const vr = ui.getByRole('region', { name: 'Virtual reality settings' });
    const target = vr.getByRole('combobox', { name: 'Presentation target' });
    await target.selectOption('headset');
    const unavailable = await until(async () => {
      const current = await status();
      if (current.error && ['Failed', 'Unavailable'].includes(current.process))
        throw Error(current.error);
      return (
        !current.visible &&
        !current.vr?.visible &&
        ['runtime-inactive', 'runtime-not-installed', 'headset-unavailable'].includes(
          current.vr?.reason,
        ) &&
        current.vr.reason
      );
    }, 'VR-only suppresses desktop while SteamVR or the headset is unavailable');
    if (process.env.FRAMESHIFT_VR_SCREENSHOT) {
      await vr
        .getByText(/Start SteamVR to connect|No OpenVR runtime registered|Headset unavailable/)
        .waitFor();
      await vr
        .getByRole('img', { name: 'Approximate front view of headset panel angles' })
        .screenshot({ path: process.env.FRAMESHIFT_VR_SCREENSHOT });
    }
    await target.selectOption('automatic');
    await until(async () => {
      const current = await status();
      return current.test && current.visible && !current.vr?.visible;
    }, 'automatic restores the desktop fixture during VR unavailability');
    await target.selectOption('both');
    await until(async () => {
      const current = await status();
      return current.test && current.visible && !current.vr?.visible;
    }, 'combined target preserves the desktop fixture during VR unavailability');
    await target.selectOption('desktop');
    await until(async () => {
      const current = await status();
      return current.test && current.visible && current.vr?.reason === 'disabled';
    }, 'desktop-only disconnects the VR adapter');
    console.log(JSON.stringify({ vrFixturePassed: true, reason: unavailable }));
    await ui.getByRole('button', { name: 'Overview', exact: true }).click();
  }
  await ui.getByRole('button', { name: 'Start', exact: true }).click();
  await until(async () => {
    const value = await status();
    return (
      value.connection === 'Connected' &&
      !value.test &&
      !value.visible &&
      value.reason === 'Game window unavailable'
    );
  }, 'game-mode fallback');
  let productionFixture;
  if (checkJournal) {
    const sandboxTarget = join(profile, 'EliteDangerous64.exe');
    copyFileSync(join(output, 'win32-x64', 'frameshift-tactical-hud-probe.exe'), sandboxTarget);
    fixture = spawn(sandboxTarget, ['--tracking-fixture'], { stdio: 'ignore', windowsHide: true });
    await until(async () => (await status()).gameDetected, 'synthetic game window');
    await ui.getByRole('button', { name: 'Visibility', exact: true }).click();
    await ui.getByRole('checkbox', { name: 'Hide when game loses focus' }).uncheck();
    const directory = join(profile, 'journal');
    mkdirSync(directory);
    const journal = join(directory, 'Journal.fixture.log');
    const timestamp = () => new Date().toISOString();
    const updateStatus = (focus) =>
      writeFileSync(
        join(directory, 'Status.json'),
        JSON.stringify({
          timestamp: timestamp(),
          event: 'Status',
          Flags: 16777216,
          Flags2: 0,
          GuiFocus: focus,
        }),
      );
    const lines = (...events) =>
      events.map((event) => JSON.stringify({ timestamp: timestamp(), ...event })).join('\n') + '\n';
    const material = {
      event: 'MaterialCollected',
      Name: 'iron',
      Name_Localised: 'Iron',
      Category: 'Raw',
      Count: 2,
    };
    writeFileSync(
      journal,
      lines(
        {
          event: 'LoadGame',
          FID: 'HUD-FIXTURE',
          Commander: 'HUD fixture',
          Ship: 'CobraMkIV',
          ShipID: 1,
        },
        { event: 'Location', StarSystem: 'Sol' },
        { event: 'Loadout', Ship: 'CobraMkIV', ShipID: 1, CargoCapacity: 64 },
        {
          event: 'Cargo',
          Vessel: 'Ship',
          Count: 15,
          Inventory: [{ Name: 'drones', Count: 15, Stolen: 0 }],
        },
        material,
      ),
    );
    updateStatus(0);
    await page.evaluate(
      (path) => window.__TAURI_INTERNALS__.invoke('connect_journal', { directory: path }),
      directory,
    );
    await until(async () => (await status()).visible, 'journal and window eligibility');
    await pin.uncheck();
    focusOwnedWindow(fixture.pid);
    await until(async () => {
      const value = await status();
      return value.focused && value.visible;
    }, 'focused game retains normal gameplay HUD');
    focusOwnedWindow(app.pid);
    await until(async () => {
      const value = await status();
      return !value.focused && !value.visible && value.reason === 'Game inactive';
    }, 'unpinned gameplay hides when the game loses focus');
    await enterConfiguration.click();
    await until(async () => {
      const value = await status();
      return value.configuration && value.visible && !value.focused;
    }, 'configuration remains visible while game is unfocused');
    await cancelConfiguration.click();
    await until(async () => {
      const value = await status();
      return !value.configuration && !value.visible && value.reason === 'Game inactive';
    }, 'cancel restores gameplay focus suppression');
    await pin.check();
    await until(async () => (await status()).visible, 'pin restores unfocused gameplay visibility');
    const initial = await production();
    assert.equal(initial.lifecycle, 'Live');
    assert.equal(initial.facts['nav.system'].value, 'Sol');
    assert.equal(initial.history.length, 0, 'startup journal history does not announce');
    if (args.includes('--adaptive-fixture')) {
      await page.evaluate(async () => {
        const key = 'tactical_hud_v1';
        const current = await window.__TAURI_INTERNALS__.invoke('get_preference', { key });
        await window.__TAURI_INTERNALS__.invoke('set_preference', {
          key,
          value: { ...current, adaptive: { interruptionSeconds: 6, restorationSeconds: 1 } },
        });
      });
      const observedAt = performance.now();
      appendFileSync(
        journal,
        lines({
          event: 'ProspectedAsteroid',
          Remaining: 50,
          Materials: [{ Name: 'platinum', Proportion: 30 }],
        }),
      );
      const mining = await until(async () => {
        const value = await production();
        return value.adaptive?.layout === 'mining' && value;
      }, 'automatic mining layout');
      const detectedMs = performance.now() - observedAt;
      assert.equal(mining.adaptive.confidence, 'high');
      updateStatus(6);
      await until(async () => {
        const report = await status();
        return !report.visible && report.reason === 'Galaxy map suppression';
      }, 'automatic mode obeys galaxy map suppression');
      appendFileSync(journal, lines({ event: 'UnderAttack', Target: 'Mothership' }));
      await until(
        async () => (await production()).adaptive?.hybrid === true,
        'hybrid defence while menu open',
      );
      assert.equal((await status()).visible, false);
      updateStatus(0);
      await until(async () => (await status()).visible, 'automatic layout restores after the map');
      await ui.getByRole('button', { name: 'Adaptive HUD', exact: true }).click();
      const inspector = ui.getByRole('region', { name: 'Adaptive HUD', exact: true });
      await inspector.getByText('Hybrid defensive assistance', { exact: true }).first().waitFor();
      if (process.env.FRAMESHIFT_ADAPTIVE_SCREENSHOT) {
        await inspector.screenshot({ path: process.env.FRAMESHIFT_ADAPTIVE_SCREENSHOT });
      }
      await until(async () => {
        const value = (await production()).adaptive;
        return value?.layout === 'mining' && !value.hybrid && (await status()).visible;
      }, 'restore visible Mining without another journal or Status write');
      await inspector.getByLabel('Requested HUD mode').selectOption('mining');
      await until(
        async () => (await production()).adaptive?.requested === 'mining',
        'persistent manual Mining lock',
      );
      await inspector.getByLabel('Temporary layout').selectOption('combat');
      await inspector.getByRole('button', { name: 'Show for 60 seconds' }).click();
      await until(
        async () => (await production()).adaptive?.temporaryMode === 'combat',
        'temporary Combat layout',
      );
      await inspector.getByRole('button', { name: 'End temporary layout' }).click();
      await until(async () => {
        const value = (await production()).adaptive;
        return value?.layout === 'mining' && value.temporaryMode === null;
      }, 'end temporary override without unlocking Mining');
      await inspector.getByLabel('Requested HUD mode').selectOption('automatic');
      await until(
        async () => (await production()).adaptive?.requested === 'automatic',
        'return to Automatic mode',
      );
      console.log(
        JSON.stringify({
          adaptiveFixturePassed: true,
          detectedMs,
          processingMs: mining.diagnostics.processingMs,
        }),
      );
    }
    const historyCount = (await production()).history.length;
    const appended = performance.now();
    const appendWallTime = Date.now();
    appendFileSync(journal, lines(material, material));
    const live = await until(async () => {
      const value = await production();
      return value.active.some((notice) => notice.message === 'Iron +4') && value;
    }, 'aggregate a real journal append in the production queue');
    const collected = live.active.find((notice) => notice.message === 'Iron +4');
    productionFixture = {
      appendToFirstEnqueueMs: collected.createdAt - appendWallTime,
      observedAppendToQueueMs: performance.now() - appended,
      processingMs: live.diagnostics.processingMs,
    };
    assert.equal(live.history.length, historyCount + 1);
    await ui
      .getByRole('navigation', { name: 'Tactical HUD settings' })
      .getByRole('button', { name: 'Notifications' })
      .click();
    await ui.getByText('MATERIAL COLLECTED', { exact: true }).waitFor();
    if (process.env.FRAMESHIFT_HUD_SCREENSHOTS) {
      await ui.getByText('MATERIAL COLLECTED', { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({
        path: join(process.env.FRAMESHIFT_HUD_SCREENSHOTS, 'phase-1-notification-history.png'),
      });
    }
    await ui.getByRole('button', { name: 'Overview', exact: true }).click();
    await ui.getByRole('button', { name: 'Restart', exact: true }).click();
    await until(async () => (await status()).visible, 'renderer restart with production snapshot');
    assert.equal(
      (await production()).active.length,
      0,
      'renderer restart does not replay a transient',
    );
    updateStatus(5);
    await until(async () => {
      const value = await status();
      return (
        value.guiFocus === 5 && !value.visible && value.reason === 'Station services suppression'
      );
    }, 'station services suppression from Status.json');
    appendFileSync(journal, lines({ event: 'ShieldState', ShieldsUp: false }));
    await until(async () => {
      const value = await production();
      return value.history.some(
        (notice) => notice.title === 'SHIELDS OFFLINE' && notice.suppressed,
      );
    }, 'critical journal event recorded during menu suppression');
    updateStatus(0);
    await until(async () => (await status()).visible, 'restored game view');
    assert.equal(
      (await production()).active.length,
      0,
      'restoring the gate does not republish suppressed events',
    );
    if (args.includes('--mining-fixture')) {
      const main = ui.getByRole('navigation', { name: 'Tactical HUD settings' });
      await main.getByRole('button', { name: 'Mining Intelligence' }).click();
      const inspector = ui.getByRole('region', { name: 'Mining Intelligence', exact: true });
      await inspector.getByRole('button', { name: 'Start trip', exact: true }).click();
      await inspector.getByText('Active', { exact: true }).waitFor();
      const miningStart = performance.now();
      appendFileSync(
        journal,
        lines({
          event: 'ProspectedAsteroid',
          Content: '$AsteroidMaterialContent_High;',
          Remaining: 90,
          Materials: [
            { Name: 'Platinum', Proportion: 46.5 },
            { Name: 'Osmium', Proportion: 12.5 },
          ],
        }),
      );
      const scanned = await until(async () => {
        const value = await production();
        return value.mining?.scan?.minerals[0]?.id === 'platinum' && value;
      }, 'verified prospector scan from production journal');
      productionFixture.miningAppendToObservationMs = performance.now() - miningStart;
      productionFixture.miningProcessingMs = scanned.diagnostics.processingMs;
      assert.equal(scanned.mining.advice.tier, 'excellent');
      assert.equal(scanned.mining.scan.minerals[0].percent, 46.5);
      assert.equal(scanned.mining.trip.scans, 1);
      appendFileSync(
        journal,
        lines(
          { event: 'MiningRefined', Type: 'Platinum' },
          { event: 'MiningRefined', Type: 'Platinum' },
        ),
      );
      await until(async () => {
        const v = (await production()).mining;
        return v?.trip?.totalRefined === 2 && v?.limpets === null;
      }, 'two refinery events before cargo reconciliation');
      const lastMiningNotice = (await production()).history.find(
        (notice) => notice.category === 'mining',
      );
      if (lastMiningNotice)
        await until(
          () => Date.now() - lastMiningNotice.createdAt >= 2200,
          'mining notification cooldown',
        );
      writeFileSync(
        join(directory, 'Cargo.json'),
        JSON.stringify({
          timestamp: timestamp(),
          event: 'Cargo',
          Vessel: 'Ship',
          Count: 3,
          Inventory: [
            { Name: 'drones', Count: 1, Stolen: 0 },
            { Name: 'platinum', Count: 2, Stolen: 0 },
          ],
        }),
      );
      await until(async () => {
        const value = await production();
        return (
          value.mining?.used === 3 &&
          value.mining?.limpetLevel === 'low' &&
          value.history.some((notice) => notice.title === 'LOW LIMPETS')
        );
      }, 'cargo companion reconciliation and low-limpet notification');
      await inspector.getByRole('button', { name: 'Trips', exact: true }).click();
      await inspector.getByRole('heading', { name: 'Production', exact: true }).waitFor();
      await inspector.getByText('Platinum · 2 t', { exact: true }).waitFor();
      await inspector.getByRole('button', { name: 'Profiles', exact: true }).click();
      await inspector.getByRole('button', { name: 'Duplicate profile', exact: true }).click();
      await until(
        async () => (await inspector.getByLabel('Profile name').inputValue()).endsWith('copy'),
        'copy a mining profile',
      );
      await inspector.getByRole('button', { name: 'Diagnostics', exact: true }).click();
      await inspector.getByRole('button', { name: 'Load replay', exact: true }).click();
      await inspector.getByText('0 / 10', { exact: true }).waitFor();
      assert.equal(
        (await production()).mining.trip.totalRefined,
        2,
        'replay does not write to the live trip',
      );
    }

    if (args.includes('--exobiology-fixture')) {
      const nav = ui.getByRole('navigation', { name: 'Tactical HUD settings' });
      await nav.getByRole('button', { name: 'Visibility', exact: true }).click();
      await ui.getByRole('checkbox', { name: 'Allow eligible exterior on-foot views' }).check();
      const system = {
        event: 'Location',
        StarSystem: 'Fixture A',
        SystemAddress: 42,
        Body: 'Fixture A 3',
        BodyID: 3,
      };
      const planet = {
        event: 'Scan',
        BodyName: 'Fixture A 3',
        SystemAddress: 42,
        BodyID: 3,
        Radius: 1000000,
        Landable: true,
        SurfaceGravity: 3.626,
        SurfaceTemperature: 175,
        Atmosphere: 'thin carbon dioxide atmosphere',
      };
      appendFileSync(journal, lines(system, planet));
      const surface = (longitude, focus = 0) =>
        writeFileSync(
          join(directory, 'Status.json'),
          JSON.stringify({
            timestamp: timestamp(),
            event: 'Status',
            Flags: 2097152,
            Flags2: 32785,
            GuiFocus: focus,
            Latitude: 0,
            Longitude: longitude,
            Heading: 90,
            BodyName: 'Fixture A 3',
            PlanetRadius: 1000000,
            Oxygen: 0.98,
            Health: 1,
          }),
        );
      surface(179.99);
      await until(
        async () => (await production()).exobiology?.position?.point.longitude === 179.99,
        'same-body surface observation',
      );
      await until(async () => (await status()).visible, 'on-foot HUD eligibility');
      await nav.getByRole('button', { name: 'Exobiology Intelligence', exact: true }).click();
      const inspector = ui.getByRole('region', { name: 'Exobiology Intelligence', exact: true });
      await inspector.getByRole('button', { name: 'Expeditions', exact: true }).click();
      await inspector.getByLabel('Expedition name').fill('Fixture expedition');
      await inspector.getByRole('button', { name: 'Start expedition', exact: true }).click();
      await inspector.getByRole('button', { name: 'Pause expedition', exact: true }).waitFor();
      surface(179.99);
      const species = {
        event: 'ScanOrganic',
        Genus: '$Codex_Ent_Bacterial_Genus_Name;',
        Species: '$Codex_Ent_Bacterial_01_Name;',
        Species_Localised: 'Bacterium Aurasus',
        Variant: '$Codex_Ent_Bacterial_01_A_Name;',
        SystemAddress: 42,
        Body: 3,
      };
      const exoStart = performance.now();
      appendFileSync(journal, lines({ ...species, ScanType: 'Log' }));
      const logged = await until(async () => {
        const value = await production();
        return (
          value.exobiology?.chain?.progress === 1 && value.exobiology.chain.positions[0] && value
        );
      }, 'journal sample confirmation and safe position association');
      productionFixture.exoAppendToObservationMs = performance.now() - exoStart;
      productionFixture.exoProcessingMs = logged.diagnostics.processingMs;
      surface(-179.975, 6);
      await until(async () => {
        const value = await status();
        return !value.visible && value.reason === 'Galaxy map suppression';
      }, 'on-foot menu suppression');
      assert.equal(
        (await production()).exobiology.chain.progress,
        1,
        'suppression retains sampling',
      );
      surface(-179.975);
      await until(
        async () => (await production()).exobiology?.guidance?.status === 'outsideRecorded',
        'antimeridian clearance',
      );
      if (process.env.FRAMESHIFT_HUD_SCREENSHOTS) {
        await inspector.getByRole('button', { name: 'Navigation', exact: true }).click();
        await inspector.getByText('Outside recorded sample ranges', { exact: true }).waitFor();
        await ui
          .getByRole('group', { name: 'Preview activity' })
          .getByRole('button', { name: 'Exobiology', exact: true })
          .click();
        const dismiss = page.getByRole('button', { name: 'Dismiss popup' }).first();
        if (await dismiss.isVisible()) await dismiss.click();
        await dismiss.waitFor({ state: 'hidden' });
        await page.screenshot({
          path: join(process.env.FRAMESHIFT_HUD_SCREENSHOTS, 'phase-3-navigation.png'),
        });
      }
      appendFileSync(journal, lines({ ...species, ScanType: 'Sample' }));
      await until(
        async () => (await production()).exobiology?.chain?.progress === 2,
        'second sample',
      );
      surface(-179.935);
      appendFileSync(journal, lines({ ...species, ScanType: 'Analyse' }));
      await until(async () => {
        const value = (await production()).exobiology;
        return value?.chain?.status === 'analysed' && value?.trip?.analyses === 1;
      }, 'completed organic analysis');
      appendFileSync(
        journal,
        lines({
          event: 'SellOrganicData',
          BioData: [
            { Species: species.Species, Variant: species.Variant, Value: 1000000, Bonus: 4000000 },
          ],
        }),
      );
      await until(async () => {
        const value = (await production()).exobiology;
        return (
          value?.baseSales === 1000000 &&
          value?.bonuses === 4000000 &&
          value?.inventory?.unsold === 0
        );
      }, 'Vista Genomics proceeds separate from unsold records');
      await inspector.getByRole('button', { name: 'Ledger', exact: true }).click();
      await inspector.getByRole('heading', { name: 'Vista Genomics sales', exact: true }).waitFor();
    }
    updateStatus(0);
    await until(
      async () => (await production()).facts['player.context']?.value === 'Cockpit',
      'restored cockpit status',
    );
    const combatView = () =>
      page.evaluate(() => window.__TAURI_INTERNALS__.invoke('tactical_hud_combat'));
    appendFileSync(
      journal,
      lines(
        {
          event: 'ShipTargeted',
          TargetLocked: true,
          ScanStage: 3,
          Ship: 'Federal Gunship',
          LegalStatus: 'Wanted',
          Bounty: 2_460_000,
          HullHealth: 78,
          ShieldHealth: 42,
          Subsystem: 'Power Plant',
          SubsystemHealth: 63,
        },
        { event: 'HullDamage', Fighter: false, PlayerPilot: true, Health: 0.38 },
        { event: 'HullDamage', Fighter: true, PlayerPilot: false, Health: 0.19 },
        {
          event: 'Bounty',
          Target: 'federation_gunship',
          VictimFaction: 'QA Raiders',
          TotalReward: 4100,
          Rewards: [{ Faction: 'QA Authority', Reward: 4100 }],
        },
        {
          event: 'FactionKillBond',
          AwardingFaction: 'QA Authority',
          VictimFaction: 'QA Raiders',
          Reward: 2500,
        },
        {
          event: 'RedeemVoucher',
          Type: 'bounty',
          Amount: 4100,
          Factions: [{ Faction: 'QA Authority', Amount: 4100 }],
        },
      ),
    );
    const combat = await until(async () => {
      const state = await combatView();
      return state?.totals.bountiesRedeemed === 4100 && state;
    }, 'Phase 4 ledger and voucher reconciliation');
    assert.equal(combat.totals.bountiesEarned, 4100);
    assert.equal(combat.totals.bondsEarned, 2500);
    assert.equal(combat.estimatedPendingCredits, 2500);
    assert.equal(combat.hull.value, 0.38);
    assert.equal(combat.crew.fighterHullPercent, 19);
    const scan = (await production()).facts['combat.target']?.value;
    assert.equal(scan?.subsystem, 'Power Plant');
    assert.equal(scan?.bounty, 2_460_000);
    await ui.getByRole('button', { name: 'Combat Intelligence', exact: true }).click();
    const combatInspector = ui.getByRole('region', { name: 'Combat Intelligence', exact: true });
    await combatInspector.getByRole('button', { name: 'Reward ledger', exact: true }).click();
    await combatInspector.getByText('Matched redemption · 4,100 Cr', { exact: true }).waitFor();
    if (process.env.FRAMESHIFT_COMBAT_SCREENSHOT) {
      await combatInspector.screenshot({ path: process.env.FRAMESHIFT_COMBAT_SCREENSHOT });
    }
    appendFileSync(
      journal,
      lines({ event: 'ShipTargeted', TargetLocked: true, ScanStage: 0, Ship: 'Federal Gunship' }),
    );
    await until(async () => {
      const target = (await production()).facts['combat.target']?.value;
      return target?.stage === 0 && target.legalStatus === null && target.bounty === null;
    }, 'same-type target change clears previous scan');
    appendFileSync(journal, lines({ event: 'ShipTargeted', TargetLocked: false }));
    await until(
      async () => !(await production()).facts['combat.target'],
      'target release clears scan',
    );
    if (args.includes('--readiness-fixture')) {
      await ui
        .getByRole('navigation', { name: 'Tactical HUD settings' })
        .getByRole('button', { name: 'Diagnostics', exact: true })
        .click();
      await ui.getByRole('button', { name: 'Review support report' }).click();
      const reviewed = ui.getByRole('textbox', { name: 'Redacted diagnostic JSON' });
      await reviewed.waitFor();
      const contents = await reviewed.inputValue();
      const report = JSON.parse(contents);
      assert.equal(report.applicationVersion, '2.1.0-rc.1');
      assert.equal(report.schemaVersion, 3);
      assert.equal(report.platform.os, 'windows');
      assert.equal(report.renderer.backend, 'D3D11/DirectComposition');
      assert.ok(report.telemetry.events.some((event) => event.kind === 'Bounty'));
      assert.doesNotMatch(contents, /QA Raiders|QA Authority|Journal\.|VictimFaction|rawPayload/);
      assert.equal(await ui.getByRole('button', { name: 'Download support report' }).count(), 0);
      console.log(JSON.stringify({ supportReportFixturePassed: true }));
    }
    if (args.includes('--elite-intel-fixture')) {
      integration = await eliteIntelServer();
      await page.getByRole('button', { name: 'Integrations', exact: true }).click();
      await page.getByRole('button', { name: 'Elite Intel', exact: true }).click();
      const panel = page.locator('.elite-intel-settings');
      await panel.getByText('Advanced connection settings').click();
      await panel.getByLabel('Elite Intel socket address').fill(integration.address);
      await panel.getByRole('button', { name: 'Apply address' }).click();
      const enabled = panel.getByRole('checkbox', { name: 'Enable Elite Intel connection' });
      await until(() => enabled.isEnabled(), 'saved local socket address');
      await enabled.press('Space');
      await until(() => enabled.isChecked(), 'persisted Elite Intel enablement');
      await panel.locator('[data-phase="connected"]').waitFor();
      const speech = panel.getByRole('checkbox', {
        name: 'Speak through Elite Intel',
      });
      await until(() => speech.isEnabled(), 'speech consent available');
      await speech.check();
      await until(() => speech.isChecked(), 'persisted speech consent');
      await panel.getByRole('button', { name: 'Test Elite Intel speech' }).click();
      await panel.getByText('Elite Intel accepted the test line for speech.').waitFor();
      if (process.env.FRAMESHIFT_ELITE_INTEL_SCREENSHOT) {
        await panel.screenshot({ path: process.env.FRAMESHIFT_ELITE_INTEL_SCREENSHOT });
      }
      await page.evaluate(async () => {
        const key = 'tactical_hud_v1';
        const hud = await window.__TAURI_INTERNALS__.invoke('get_preference', { key });
        hud.notifications.voice = true;
        hud.notifications.categories.combat.voice = true;
        await window.__TAURI_INTERNALS__.invoke('set_preference', { key, value: hud });
      });
      await until(async () => (await status()).visible, 'eligible renderer before HUD speech');
      appendFileSync(journal, lines({ event: 'UnderAttack', Target: 'Mothership' }));
      await until(
        () => integration.messages.some((m) => m.type === 'announce' && m.text === 'under attack'),
        'live HUD speech over the packaged socket',
      );
      assert.equal(integration.messages.filter((m) => m.text === 'under attack').length, 1);
      await panel.getByText('Local Tactical HUD action console').click();
      await panel
        .getByRole('combobox', { name: 'Action', exact: true })
        .selectOption('combat.status');
      await panel.getByRole('button', { name: 'Run local action' }).click();
      await panel
        .getByText('Combat intelligence from recorded observations.', { exact: true })
        .waitFor();
      assert.equal(
        JSON.parse(await panel.locator('.elite-intel-action-result').innerText()).readings
          .estimatedPendingCredits,
        2500,
      );
      integration.send({
        ...openPage('settings', 'phase6-settings'),
        arguments: { page: 'settings', tab: 'tactical-hud' },
      });
      await until(
        () =>
          integration.messages.some(
            (m) => m.id === 'phase6-settings' && m.ok && m.data?.tab === 'tactical-hud',
          ),
        'packaged Tactical HUD page control',
      );
      await enterConfiguration.click();
      await until(
        async () => (await status()).configuration && (await status()).visible,
        'configuration active during Elite Intel controls',
      );
      integration.send({
        version: 1,
        type: 'tool_call',
        id: 'hud-settings-hide',
        target: 'frameshift-command',
        tool: 'frameshift_tactical_hud',
        arguments: { action: 'hide' },
      });
      await until(
        () =>
          integration.messages.some(
            (m) =>
              m.id === 'hud-settings-hide' &&
              m.ok &&
              m.data?.enabled === false &&
              m.data?.visible === false,
          ),
        'Elite Intel hide succeeds during configuration',
      );
      await until(
        async () => !(await status()).configuration && !(await status()).visible,
        'Elite Intel hide releases the configuration preview',
      );
      await enterConfiguration.click();
      await until(
        async () => (await status()).configuration && (await status()).visible,
        'configuration active with gameplay HUD disabled',
      );
      integration.send({
        version: 1,
        type: 'tool_call',
        id: 'hud-settings-show',
        target: 'frameshift-command',
        tool: 'frameshift_tactical_hud',
        arguments: { action: 'show' },
      });
      await until(
        () =>
          integration.messages.some(
            (m) => m.id === 'hud-settings-show' && m.ok && m.data?.enabled === true,
          ),
        'Elite Intel show restores gameplay HUD',
      );
      await cancelConfiguration.click();
      await until(
        async () => (await status()).visible && !(await status()).configuration,
        'gameplay HUD visible after Elite Intel show',
      );
      console.log(JSON.stringify({ eliteIntelFixturePassed: true }));
    }
    appendFileSync(journal, JSON.stringify({ timestamp: timestamp(), event: 'Shutdown' }) + '\n');
    await until(async () => {
      const value = await status();
      return !value.visible && value.reason === 'Essential game state unknown';
    }, 'shutdown journal invalidation');
    fixture.kill();
    await until(async () => !(await status()).gameDetected, 'closed synthetic game window');
  }
  await optIn.uncheck();
  await until(async () => (await status()).process === 'Stopped', 'runtime disabled');
  const stored = await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke('get_preference', { key: 'tactical_hud_v1' }),
  );
  assert.equal(stored.enabled, false);
  powershell('(Get-Process -Id ' + app.pid + ').CloseMainWindow()');
  const [code] = await Promise.race([
    ended,
    pause(5000).then(() => {
      throw Error('FrameShift did not exit');
    }),
  ]);
  assert.equal(code, 0);
  assert.equal(hudPid(), 0, 'FrameShift exit leaves no renderer child');
  console.log(
    JSON.stringify(
      {
        backend: running.backend,
        frameMs: running.frameMs,
        acknowledgementMs: restarted.ackMs,
        memoryMiB: running.memoryMib,
        journalFixturePassed: checkJournal,
        productionFixture,
        cleanExit: true,
      },
      null,
      2,
    ),
  );
} finally {
  if (integration) await integration.close();
  if (fixture?.exitCode === null) fixture.kill();
  if (app.exitCode === null) app.kill();
  if (browser) await browser.close().catch(() => undefined);
}
