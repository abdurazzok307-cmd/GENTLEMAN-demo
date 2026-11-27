import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_PROXY_TARGET || 'http://localhost:5000';
  return {
    plugins: [react()],
    server: {
      port: 5173,
      host: true,
      // Allows opening the dev server through an HTTPS tunnel (ngrok / cloudflared) for Telegram.
      allowedHosts: true,
      // The browser talks only to Vite; API calls and images are proxied to the backend.
      proxy: {
        '/api': { target, changeOrigin: true },
        '/uploads': { target, changeOrigin: true },
      },
    },
  };
});
