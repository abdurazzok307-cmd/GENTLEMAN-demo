// Starts the backend (port 5000) and the frontend dev server (port 5173) together.
// Usage: npm run dev   (from the project root). Stop both with Ctrl+C.
const { spawn } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..');
const run = (name, cwd) => {
  const child = spawn('npm', ['run', 'dev'], { cwd: path.join(root, cwd), stdio: 'inherit', shell: true });
  child.on('exit', (code) => {
    console.log(`[dev] ${name} stopped (code ${code})`);
    process.exit(code || 0);
  });
  return child;
};

const children = [run('backend', 'backend'), run('frontend', 'frontend')];
const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
