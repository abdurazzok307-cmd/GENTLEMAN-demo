// Keeps the whole demo online for days on this computer:   npm run demo
//
//  • builds the frontend once, then runs the backend in single-port mode (http://localhost:5000)
//  • restarts the backend automatically if it crashes or stops answering /api/health
//  • opens a Cloudflare quick tunnel, re-opens it if it drops or stops answering,
//    and points the Telegram bot at the new https address (saved to backend/.env too)
//  • keeps Windows from going to sleep while it runs (the screen may still turn off)
//  • writes everything to logs/demo.log
//
// Options:  --no-build  skip the frontend build (use the existing frontend/dist)
// Stop with Ctrl+C (or close the window).
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BACKEND_DIR = path.join(ROOT, 'backend');
const ENV_FILE = path.join(BACKEND_DIR, '.env');
const PORT = Number(readEnv('PORT')) || 5000;
const LOCAL = `http://localhost:${PORT}`;
const LOG_DIR = path.join(ROOT, 'logs');
fs.mkdirSync(LOG_DIR, { recursive: true });
const logFile = fs.createWriteStream(path.join(LOG_DIR, 'demo.log'), { flags: 'a' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = () => new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' });
function log(source, text) {
  String(text)
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .forEach((line) => {
      const out = `[${stamp()}] [${source}] ${line}`;
      console.log(out);
      logFile.write(`${out}\n`);
    });
}

function readEnv(key) {
  try {
    const m = fs.readFileSync(ENV_FILE, 'utf8').match(new RegExp(`^${key}=(.*)$`, 'm'));
    return m ? m[1].trim() : '';
  } catch (_) {
    return '';
  }
}
function writeEnv(key, value) {
  if (!fs.existsSync(ENV_FILE)) return;
  let text = fs.readFileSync(ENV_FILE, 'utf8');
  const rx = new RegExp(`^${key}=.*$`, 'm');
  text = rx.test(text) ? text.replace(rx, `${key}=${value}`) : `${text}\n${key}=${value}\n`;
  fs.writeFileSync(ENV_FILE, text);
}

async function ok(url, timeoutMs = 10000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch (_) {
    return false;
  }
}

let shuttingDown = false;

// PIDs of our child processes, so a demo that was killed abruptly can be cleaned up on the next start.
const PID_FILE = path.join(LOG_DIR, 'demo.pids.json');
const savePids = () => {
  try {
    fs.writeFileSync(PID_FILE, JSON.stringify([backend, tunnel, awake].filter(Boolean).map((c) => c.pid)));
  } catch (_) {
    /* not important */
  }
};
function cleanupLeftovers() {
  let pids = [];
  try {
    pids = JSON.parse(fs.readFileSync(PID_FILE, 'utf8'));
  } catch (_) {
    return;
  }
  for (const pid of pids) {
    // Only kill a PID that still belongs to one of our programs (PIDs can be reused by Windows).
    const r = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' });
    if (/"(node|cloudflared|powershell).exe"/i.test(r.stdout || '')) {
      try {
        process.kill(pid);
        log('demo', `Stopped a leftover process from the previous run (pid ${pid}).`);
      } catch (_) {
        /* already gone */
      }
    }
  }
  fs.rmSync(PID_FILE, { force: true });
}

// ───────────────────────────── Keep Windows awake ─────────────────────────────

let awake = null;
function keepAwake() {
  if (process.platform !== 'win32') return;
  // ES_CONTINUOUS | ES_SYSTEM_REQUIRED: no sleep while this process lives; released automatically on exit.
  const ps = `
    $sig = '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);';
    $k = Add-Type -MemberDefinition $sig -Name Power -Namespace Demo -PassThru;
    while ($true) { [void]$k::SetThreadExecutionState([uint32]2147483649); Start-Sleep -Seconds 50 }`;
  awake = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore', windowsHide: true });
  awake.on('error', () => log('demo', '⚠️  Could not block sleep mode — set "Sleep: Never" in Windows power settings.'));
  savePids();
  log('demo', 'Sleep mode is blocked while the demo runs.');
}

// ───────────────────────────── Backend ─────────────────────────────

let backend = null;
let backendRestarts = 0;

function startBackend() {
  if (shuttingDown) return;
  log('demo', `Starting backend on ${LOCAL} …`);
  backend = spawn(process.execPath, ['src/server.js'], { cwd: BACKEND_DIR, env: { ...process.env, RUN_BOT_IN_SERVER: 'true', DEMO_SUPERVISOR_PID: String(process.pid) }, windowsHide: true });
  savePids();
  backend.stdout.on('data', (d) => log('api', d));
  backend.stderr.on('data', (d) => log('api', d));
  const child = backend;
  child.on('exit', (code, signal) => {
    if (backend === child) backend = null;
    if (shuttingDown) return;
    backendRestarts += 1;
    const wait = Math.min(30, 3 * backendRestarts);
    log('demo', `❌ Backend stopped (${signal || code}). Restarting in ${wait} s (restart #${backendRestarts}).`);
    setTimeout(startBackend, wait * 1000);
  });
}

async function watchBackend() {
  let fails = 0;
  for (;;) {
    await sleep(30000);
    if (shuttingDown) return;
    if (!backend) continue; // restart already scheduled
    if (await ok(`${LOCAL}/api/health`)) {
      fails = 0;
      backendRestarts = 0;
      continue;
    }
    fails += 1;
    log('demo', `⚠️  Backend health check failed (${fails}/3).`);
    if (fails >= 3) {
      fails = 0;
      log('demo', 'Backend is not answering — killing it so it restarts.');
      backend.kill();
    }
  }
}

// ───────────────────────────── Tunnel ─────────────────────────────

let tunnel = null;
let publicUrl = '';
let announced = false; // health checks start only after the new address has propagated

function cloudflaredPath() {
  const candidates = ['C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe'];
  return candidates.find((p) => fs.existsSync(p)) || 'cloudflared';
}

async function announce(url) {
  writeEnv('WEB_APP_URL', url);
  for (let i = 0; i < 30 && !(await ok(`${url}/api/health`)); i += 1) await sleep(2000);
  try {
    const res = await fetch(`${LOCAL}/api/internal/web-app-url`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
    const data = await res.json();
    log('demo', res.ok ? `Bot updated${data.bot ? ` (@${data.bot})` : ' (bot not running yet — it will read the address on start)'}.` : `Bot update failed: ${data.message}`);
  } catch (err) {
    log('demo', `Bot update failed (${err.message}); the backend reads the new address from .env on its next start.`);
  }
  if (url === publicUrl) announced = true;
  log('demo', `✅ PUBLIC ADDRESS: ${url}`);
}

function startTunnel() {
  if (shuttingDown) return;
  log('demo', 'Opening Cloudflare tunnel …');
  publicUrl = '';
  announced = false;
  tunnel = spawn(cloudflaredPath(), ['tunnel', '--no-autoupdate', '--url', LOCAL], { windowsHide: true });
  const child = tunnel;
  savePids();
  const onData = (chunk) => {
    const text = String(chunk);
    const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !publicUrl && tunnel === child) {
      publicUrl = m[0];
      announce(publicUrl);
    }
    if (/\bERR\b|error/i.test(text)) log('tunnel', text);
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('error', () => {
    log('demo', '❌ cloudflared not found. Install it:  winget install --id Cloudflare.cloudflared');
  });
  child.on('exit', (code) => {
    if (tunnel === child) tunnel = null;
    if (shuttingDown) return;
    log('demo', `❌ Tunnel closed (code ${code}). Reopening in 10 s …`);
    setTimeout(startTunnel, 10000);
  });
}

async function watchTunnel() {
  let fails = 0;
  for (;;) {
    await sleep(60000);
    if (shuttingDown) return;
    if (!tunnel || !publicUrl || !announced) continue;
    if (await ok(`${publicUrl}/api/health`, 20000)) {
      fails = 0;
      continue;
    }
    // A failing local backend is handled by watchBackend; only blame the tunnel when the backend is fine.
    if (!(await ok(`${LOCAL}/api/health`))) continue;
    fails += 1;
    log('demo', `⚠️  Public address not reachable (${fails}/4).`);
    if (fails >= 4) {
      fails = 0;
      log('demo', 'Tunnel looks dead — reopening it (the address will change, the bot follows automatically).');
      tunnel.kill();
    }
  }
}

// ───────────────────────────── Main ─────────────────────────────

async function main() {
  log('demo', '════════ GENTLEMAN demo supervisor ════════');
  cleanupLeftovers();
  if (await ok(`${LOCAL}/api/health`, 3000)) await sleep(3000); // give killed leftovers a moment to free the port
  if (await ok(`${LOCAL}/api/health`, 3000)) {
    log('demo', `❌ Something is already running on port ${PORT}. Stop it (close the other "npm run dev" window) and run again.`);
    process.exit(1);
  }
  if (!process.argv.includes('--no-build')) {
    log('demo', 'Building the frontend (1–2 min) …');
    const build = spawnSync('npm', ['run', 'build'], { cwd: path.join(ROOT, 'frontend'), shell: true, encoding: 'utf8' });
    if (build.status !== 0) {
      log('build', build.stdout + build.stderr);
      log('demo', '❌ Frontend build failed.');
      process.exit(1);
    }
    log('demo', 'Frontend built.');
  }

  keepAwake();
  startBackend();
  for (let i = 0; i < 90 && !(await ok(`${LOCAL}/api/health`, 3000)); i += 1) await sleep(2000);
  startTunnel();
  watchBackend();
  watchTunnel();

  const stop = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    log('demo', 'Stopping …');
    tunnel?.kill();
    awake?.kill();
    if (backend) {
      backend.kill('SIGINT');
      setTimeout(() => process.exit(0), 5000);
      backend.on('exit', () => process.exit(0));
    } else process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((err) => {
  log('demo', `fatal: ${err.stack || err.message}`);
  process.exit(1);
});
