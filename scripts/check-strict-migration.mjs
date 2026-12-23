import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const budgetPath = path.join(root, 'scripts', 'ts-strict-migration-budget.json');
const budget = JSON.parse(fs.readFileSync(budgetPath, 'utf8')).maxDiagnostics;
const result = spawnSync(
  process.execPath,
  [
    path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'),
    '--project',
    path.join(root, 'tsconfig.strict-migration.json'),
    '--pretty',
    'false',
  ],
  { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
);

const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
const diagnostics = output.split(/\r?\n/).filter((line) => /error TS\d+:/.test(line));
if (result.error || (result.status !== 0 && diagnostics.length === 0)) {
  process.stderr.write(output || `${result.error ?? 'TypeScript migration check failed'}\n`);
  process.exit(1);
}

console.log(`Strict migration: ${diagnostics.length} diagnostics (budget ${budget}).`);
if (diagnostics.length > budget) {
  console.error(diagnostics.slice(0, 20).join('\n'));
  console.error(`Diagnostic budget exceeded by ${diagnostics.length - budget}.`);
  process.exit(1);
}
