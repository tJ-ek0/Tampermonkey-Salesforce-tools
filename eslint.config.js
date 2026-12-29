'use strict';
const browser = 'window document location history navigator localStorage console setTimeout clearTimeout setInterval clearInterval requestAnimationFrame getComputedStyle fetch URL Blob DOMParser MutationObserver Node NodeFilter Element Event InputEvent MouseEvent Notification AbortController CustomEvent FileReader XPathResult HTMLInputElement HTMLTextAreaElement ShadowRoot'.split(' ');
const rules = {
  'no-undef': 'error', 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_unused', ignoreRestSiblings: true }],
  'no-empty': ['error', { allowEmptyCatch: true }], 'no-redeclare': 'error', 'no-dupe-keys': 'error', 'no-dupe-else-if': 'error', 'no-unreachable': 'error',
  'no-const-assign': 'error', 'no-func-assign': 'error', 'no-self-assign': 'error', 'no-unsafe-negation': 'error', 'use-isnan': 'error', 'no-eval': 'error', 'no-implied-eval': 'error', 'no-alert': 'error',
};
const node = 'require module process console setTimeout __dirname'.split(' ');
const g = list => Object.fromEntries(list.map(n => [n, 'readonly']));
module.exports = [
  { files: ['*.user.js'], languageOptions: { sourceType: 'script', globals: g(browser) }, rules },
  { ignores: ['src/**', 'node_modules/**'] },
  { files: ['tests/**/*.js', 'build.js', 'eslint.config.js'], languageOptions: { sourceType: 'commonjs', globals: g([...node, ...browser, 'top', 'Buffer', 'getSelection']) }, rules },
];
