import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    background: 'src/background.ts',
    devtools: 'src/devtools.ts',
    panel: 'src/panel.ts',
    sidebar: 'src/sidebar.ts',
    'page-agent': 'src/page-agent.ts',
  },
  format: ['iife'],
  target: 'es2022',
  clean: true,
  noExternal: [/.*/],
  minify: true,
});
