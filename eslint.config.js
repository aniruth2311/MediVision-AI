import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'ml/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
