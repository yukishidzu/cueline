import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/devtools.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  splitting: true,
  minify: true,
  external: ['@cueline/schema'],
  esbuildOptions(options) {
    options.mangleProps = /^_[a-zA-Z]/;
  },
});
