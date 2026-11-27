// Opens a free Cloudflare quick tunnel to the store and connects it to the Telegram bot.
//
//   npm run tunnel          (from the project root; the backend must already be running)
//
// 1. starts `cloudflared tunnel --url http://localhost:5000` (install: winget install --id Cloudflare.cloudflared)
// 2. reads the new https://….trycloudflare.com address
// 3. writes it to backend/.env (WEB_APP_URL) and tells the running backend about it,
//    which updates the bot's "Open store" buttons — no restart needed
//
// Keep this window open: closing it (or the computer sleeping) stops the tunnel.
// Quick tunnels get a NEW address every time; just run this command again.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const BACKEND = process.env.BACKEND_URL || 'http://localhost:5000';
const ENV_FILE = path.join(__dirname, '..', 'backend', '.env');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function backendUp() {
  try {
    return (await fetch(`${BACKEND}/api/health`)).ok;
  } catch (_) {
    return false;
  }
}

function saveToEnv(url) {
  if (!fs.existsSync(ENV_FILE)) return;
  let text = fs.readFileSync(ENV_FILE, 'utf8');
  text = /^WEB_APP_URL=.*$/m.test(text) ? text.replace(/^WEB_APP_URL=.*$/m, `WEB_APP_URL=${url}`) : `${text}\nWEB_APP_URL=${url}\n`;
  fs.writeFileSync(ENV_FILE, text);
}

async function waitReachable(url) {
  for (let i = 0; i < 40; i += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      if ((await fetch(`${url}/api/health`)).ok) return true;
    } catch (_) {
      /* DNS for a new tunnel can take a few seconds */
    }
    // eslint-disable-next-line no-await-in-loop
    await sleep(2000);
  }
  return false;
}

async function connect(url) {
  console.log(`\n[tunnel] Address: ${url}`);
  saveToEnv(url);
  process.stdout.write('[tunnel] Waiting until the address is reachable');
  const timer = setInterval(() => process.stdout.write('.'), 2000);
  const reachable = await waitReachable(url);
  clearInterval(timer);
  console.log(reachable ? ' ok' : ' (not confirmed yet, continuing)');
  try {
    const res = await fetch(`${BACKEND}/api/internal/web-app-url`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || res.status);
    console.log(`[tunnel] Bot updated: ${data.bot ? `@${data.bot} — "Open store" buttons now use the new address` : 'bot is not running (check BOT_TOKEN)'}`);
  } catch (err) {
    console.log(`[tunnel] Could not update the running backend (${err.message}). Restart the backend to use the new address.`);
  }
  console.log('\n✅ Ready. Open the bot in Telegram and send /start.\n   Keep this window open. Press Ctrl+C to stop the tunnel.\n');
}

(async () => {
  if (!(await backendUp())) {
    console.error(`[tunnel] The backend is not running at ${BACKEND}. Start it first (npm run dev) and run this again.`);
    process.exit(1);
  }
  const child = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', BACKEND], { shell: process.platform === 'win32' });
  let done = false;
  const onData = (chunk) => {
    const match = String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (match && !done) {
      done = true;
      connect(match[0]);
    }
    if (/ERR|error/i.test(String(chunk)) && !/precheck/i.test(String(chunk))) process.stderr.write(chunk);
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('error', () => {
    console.error('[tunnel] "cloudflared" was not found. Install it:  winget install --id Cloudflare.cloudflared  (then open a new terminal)');
    process.exit(1);
  });
  child.on('exit', (code) => {
    console.log(`[tunnel] Tunnel stopped (code ${code}). Run "npm run tunnel" again for a new address.`);
    process.exit(code || 0);
  });
  process.on('SIGINT', () => child.kill());
  console.log('[tunnel] Starting Cloudflare quick tunnel…');
})();
