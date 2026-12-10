// Size of src/: code lines (no blanks or comments) and total cyclomatic complexity.
// Run: node scripts/metrics.mjs [--files]   (--files: the 20 most complex files)
import { ESLint } from 'eslint';
import { readFileSync } from 'node:fs';

const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser: (await import('typescript-eslint')).parser },
    rules: { complexity: ['warn', 0] },
  },
});
const results = await eslint.lintFiles(['src/**/*.{ts,tsx}']);
let loc = 0, cyclomatic = 0, functions = 0;
const perFile = [];
for (const r of results) {
  const text = readFileSync(r.filePath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  loc += text.split('\n').filter((l) => l.trim() && !l.trim().startsWith('//')).length;
  let fileTotal = 0;
  for (const m of r.messages) {
    const n = /complexity of (\d+)/.exec(m.message);
    if (n) { functions++; fileTotal += Number(n[1]); }
  }
  cyclomatic += fileTotal;
  perFile.push([fileTotal, r.filePath.slice(process.cwd().length + 1)]);
}
if (process.argv.includes('--files')) {
  perFile.sort((a, b) => b[0] - a[0]).slice(0, 20).forEach(([n, f]) => console.log(String(n).padStart(5), f));
}
console.log(`files ${results.length}  code lines ${loc}  functions ${functions}  branches ${cyclomatic - functions}  cyclomatic ${cyclomatic}`);
