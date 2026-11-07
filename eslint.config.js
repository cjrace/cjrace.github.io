import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import astro from 'eslint-plugin-astro';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['node_modules/**', 'dist/**', '.astro/**', '.local/**', '.husky/_/**'] },
  {
    files: ['**/*.{js,mjs,ts,astro}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },
  ...astro.configs['flat/recommended'],
  {
    files: ['**/*.astro'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    files: ['*.{js,mjs}', 'tests/**/*.mjs', 'src/pages/*.{ts,js}'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/scripts/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
);
