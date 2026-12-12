// Expo config plugin: lets the local "packless-nav" module (Ferrostar + Jetpack Compose) build.
// - adds the Kotlin Compose compiler Gradle plugin, at the same version as React Native's Kotlin
// - raises minSdk to 26, which the navigation libraries need
const fs = require('fs');
const path = require('path');
const { withProjectBuildGradle, withGradleProperties } = require('expo/config-plugins');

function reactNativeKotlinVersion(projectRoot) {
  try {
    const rnDir = path.dirname(require.resolve('react-native/package.json', { paths: [projectRoot] }));
    const toml = fs.readFileSync(path.join(rnDir, 'gradle', 'libs.versions.toml'), 'utf8');
    const m = toml.match(/^kotlin\s*=\s*"([^"]+)"/m);
    if (m) return m[1];
  } catch {
    // fall through
  }
  return '2.1.20';
}

function setProperty(props, key, value) {
  const existing = props.find(p => p.type === 'property' && p.key === key);
  if (existing) existing.value = value;
  else props.push({ type: 'property', key, value });
}

module.exports = function withPacklessNav(config) {
  config = withProjectBuildGradle(config, cfg => {
    const kotlin = reactNativeKotlinVersion(cfg.modRequest.projectRoot);
    const line = `classpath('org.jetbrains.kotlin:compose-compiler-gradle-plugin:${kotlin}')`;
    if (!cfg.modResults.contents.includes('compose-compiler-gradle-plugin')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /classpath\(['"]org\.jetbrains\.kotlin:kotlin-gradle-plugin['"][^)]*\)/,
        match => `${match}\n    ${line}`,
      );
    }
    return cfg;
  });
  config = withGradleProperties(config, cfg => {
    setProperty(cfg.modResults, 'android.minSdkVersion', '26');
    return cfg;
  });
  return config;
};
