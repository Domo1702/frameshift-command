import { createServer } from 'vite';

const server = await createServer({
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
});
try {
  const { terminologyCoverage, validateTerminology, terminologyGlossary } =
    await server.ssrLoadModule('/src/localization/terminology/coverage.ts');
  const problems = validateTerminology();
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    process.exitCode = 1;
  } else if (process.argv.includes('--glossary')) {
    console.log(terminologyGlossary());
  } else {
    console.log(JSON.stringify(terminologyCoverage(), null, 2));
  }
} finally {
  await server.close();
}
