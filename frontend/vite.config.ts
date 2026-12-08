import { defineConfig, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

const services = {
  auth: 'http://localhost:4001',
  organization: 'http://localhost:4002',
  project: 'http://localhost:4003',
  document: 'http://localhost:4004',
  notification: 'http://localhost:4005',
};

/**
 * Dev-only proxy: keeps every request same-origin, so the refresh cookie scoped
 * to /api/auth behaves exactly as it does behind the gateway.
 *
 * Two modes:
 *  - `VITE_DEV_GATEWAY=http://localhost:8080` — everything goes to the nginx
 *    gateway from `docker compose up`.
 *  - unset — each path goes straight to the service that owns it, for running
 *    the services with `npm run dev`.
 *
 * KEEP IN SYNC with gateway/nginx.conf and vercel.json. Order matters (first match wins): the
 * document route must come before the general projects route.
 */
function devProxy(): Record<string, ProxyOptions> {
  const gateway = process.env.VITE_DEV_GATEWAY;
  if (gateway) {
    return {
      '/api': { target: gateway, changeOrigin: true },
      '/socket.io': { target: gateway, changeOrigin: true, ws: true },
    };
  }

  return {
    '^/api/auth': { target: services.auth, changeOrigin: true },
    '^/api/invitations': { target: services.organization, changeOrigin: true },
    '^/api/organizations/[^/]+/projects/[^/]+/document': {
      target: services.document,
      changeOrigin: true,
    },
    '^/api/organizations/[^/]+/(projects|dashboard)': {
      target: services.project,
      changeOrigin: true,
    },
    '^/api/organizations/[^/]+/notifications': {
      target: services.notification,
      changeOrigin: true,
    },
    '^/api/organizations': { target: services.organization, changeOrigin: true },
    '/socket.io': { target: services.project, changeOrigin: true, ws: true },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: devProxy(),
  },
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return undefined;
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/react-router') ||
            id.includes('/scheduler/')
          ) {
            return 'react-vendor';
          }
          if (id.includes('/@radix-ui/') || id.includes('/cmdk/') || id.includes('/sonner/')) {
            return 'ui-vendor';
          }
          if (
            id.includes('/@tanstack/') ||
            id.includes('/zustand/') ||
            id.includes('/socket.io-client/')
          ) {
            return 'state-vendor';
          }
          if (id.includes('/lucide-react/')) return 'icons';
          if (id.includes('/zod/') || id.includes('/react-hook-form/')) return 'forms';
          return undefined;
        },
      },
    },
  },
});
