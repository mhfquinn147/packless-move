const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['android/*', 'ios/*', 'dist/*'] },
  // React Native <Text> shows apostrophes as typed; HTML escaping does not apply.
  { rules: { 'react/no-unescaped-entities': 'off' } },
]);
