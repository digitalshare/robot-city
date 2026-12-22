import { defineConfig } from 'vite';
import { aiProxyPlugin } from './scripts/ai-proxy-plugin.js';
import { apiPlugin } from './scripts/api-plugin.js';
import { robotAgentPlugin } from './scripts/robot-agent-plugin.js';

export default defineConfig({
  optimizeDeps: { include: ['@dimforge/rapier3d-compat', 'three/addons/loaders/GLTFLoader.js'] },
  server: { port: 5173, strictPort: true },
  plugins: [aiProxyPlugin(), robotAgentPlugin(), apiPlugin()],
});
