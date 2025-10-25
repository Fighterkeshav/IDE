import { context, build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const entries = [
  { in: 'src/main/main.ts', out: 'dist/main/main.js', platform: 'node' },
  { in: 'src/preload/preload.ts', out: 'dist/preload/preload.js', platform: 'node' }
];

const watchMode = process.argv.includes('--watch');

async function bundleOne({ in: entry, out, platform }) {
  await mkdir(dirname(out), { recursive: true });
  return build({
    entryPoints: [entry],
    outfile: out,
    bundle: true,
    sourcemap: true,
    platform,
    target: 'node18',
    format: 'cjs',
    external: ['electron', 'node-pty']
  });
}

async function run() {
  if (watchMode) {
    const contexts = await Promise.all(
      entries.map(async cfg => {
        await mkdir(dirname(cfg.out), { recursive: true });
        return context({
          entryPoints: [cfg.in],
          outfile: cfg.out,
          bundle: true,
          sourcemap: true,
          platform: cfg.platform,
          target: 'node18',
          format: 'cjs',
          external: ['electron', 'node-pty']
        });
      })
    );
    
    // Start watching
    await Promise.all(contexts.map(ctx => ctx.watch()));
    console.log('esbuild watching main and preload...');
  } else {
    await Promise.all(entries.map(bundleOne));
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
