/**
 * ESLint 9 代码规范配置（基于 @uni-helper/eslint-config，忽略生成产物与清单）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import uniHelper from '@uni-helper/eslint-config'

export default uniHelper({
  unocss: true,
  vue: true,
  markdown: false,
  ignores: [
    'dist',
    'node_modules',
    'src/pages.json',
    'src/manifest.json',
    'src/types/auto-import.d.ts',
    'src/types/components.d.ts',
    'src/types/uni-pages.d.ts',
    'scripts/customize/**',
    'docs/**',
    '*.md',
  ],
  rules: {
    'no-console': 'off',
    'perfectionist/sort-imports': 'off',
    'eslint-comments/no-unlimited-disable': 'off',
    'vue/block-order': ['error', {
      order: [['script', 'template'], 'style'],
    }],
    'vue/singleline-html-element-content-newline': [
      'error',
      {
        externalIgnores: ['text'],
      },
    ],
  },
  formatters: {
    css: true,
    html: true,
  },
})
