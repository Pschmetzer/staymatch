// ESLint: nur Regeln, die Fehler finden. Kein Stil (kein Prettier). Ohne no-undef, weil sich die klassischen
// Skripte in web/ und extension/ ihren globalen Bereich teilen. Aufruf: npm run lint (vorher npm ci --prefix tests).
const rules = {
  'constructor-super': 'error', 'for-direction': 'error', 'getter-return': 'error', 'no-async-promise-executor': 'error',
  'no-compare-neg-zero': 'error', 'no-cond-assign': 'error', 'no-const-assign': 'error', 'no-constant-binary-expression': 'error',
  'no-debugger': 'error', 'no-dupe-args': 'error', 'no-dupe-class-members': 'error', 'no-dupe-else-if': 'error', 'no-dupe-keys': 'error',
  'no-duplicate-case': 'error', 'no-empty-character-class': 'error', 'no-empty-pattern': 'error', 'no-ex-assign': 'error',
  'no-fallthrough': 'error', 'no-func-assign': 'error', 'no-import-assign': 'error', 'no-invalid-regexp': 'error',
  'no-loss-of-precision': 'error', 'no-obj-calls': 'error', 'no-self-assign': 'error', 'no-self-compare': 'error',
  'no-setter-return': 'error', 'no-sparse-arrays': 'error', 'no-this-before-super': 'error', 'no-unreachable': 'error',
  'no-unsafe-finally': 'error', 'no-unsafe-negation': 'error', 'no-unsafe-optional-chaining': 'error', 'use-isnan': 'error', 'valid-typeof': 'error',
};
export default [
  { ignores: ['**/node_modules/**', 'dist/**', 'web/vendor/**'] },
  { files: ['**/*.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'script' }, rules },
  { files: ['**/*.mjs'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module' }, rules },
];
