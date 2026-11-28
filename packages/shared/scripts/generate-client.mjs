#!/usr/bin/env node
/**
 * Codama IDL -> TypeScript Client Generator (M2 stub).
 *
 * Once Lane C produces Anchor IDLs in `target/idl/*.json` during Milestone M2,
 * this script converts them into Kit-native typed clients under `src/generated/`.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');
const idlPath = existsSync(resolve(repoRoot, 'idl/sassol_escrow.json'))
  ? resolve(repoRoot, 'idl/sassol_escrow.json')
  : resolve(repoRoot, 'target/idl/sassol_escrow.json');
const outDir = resolve(__dirname, '../src/generated');

async function main() {
  if (!existsSync(idlPath)) {
    console.log(
      `[codama] No IDL found at ${idlPath}. Skipping codegen (expected in M1 before M2 'anchor build').`
    );
    return;
  }

  const { createFromRoot } = await import('codama');
  const { rootNodeFromAnchor } = await import('@codama/nodes-from-anchor');
  const { renderVisitor } = await import('@codama/renderers-js');

  const idl = JSON.parse(readFileSync(idlPath, 'utf8'));
  const codama = createFromRoot(rootNodeFromAnchor(idl));

  mkdirSync(outDir, { recursive: true });
  await codama.accept(renderVisitor(outDir));
  console.log(`[codama] Generated TypeScript client in ${outDir}`);
}

main().catch((err) => {
  console.error('[codama] Codegen failed:', err);
  process.exit(1);
});
