// Expo config plugin: lets the local "packless-nav" module (Ferrostar + Jetpack Compose) build.
// - raises the project's Kotlin to 2.2 (the Ferrostar libraries are built with Kotlin 2.3,
//   which React Native's default Kotlin 2.1 can't read), and adds the matching Compose compiler plugin
// - raises minSdk to 29 (Android 10), which the car-screen navigation library needs
// - turns on Java library desugaring in the app, which the Ferrostar libraries require
const { withAppBuildGradle, withProjectBuildGradle, withGradleProperties } = require('expo/config-plugins');

// Kotlin 2.2.20: the newest Expo SDK 54 supports, and it can read the Kotlin 2.3 libraries Ferrostar ships.
const KOTLIN = '2.2.20';

function setProperty(props, key, value) {
  const existing = props.find(p => p.type === 'property' && p.key === key);
  if (existing) existing.value = value;
  else props.push({ type: 'property', key, value });
}

module.exports = function withPacklessNav(config) {
  config = withProjectBuildGradle(config, cfg => {
    const line = `classpath('org.jetbrains.kotlin:compose-compiler-gradle-plugin:${KOTLIN}')`;
    if (!cfg.modResults.contents.includes('compose-compiler-gradle-plugin')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /classpath\(['"]org\.jetbrains\.kotlin:kotlin-gradle-plugin[^)]*\)/,
        `classpath('org.jetbrains.kotlin:kotlin-gradle-plugin:${KOTLIN}')\n    ${line}`,
      );
    }
    return cfg;
  });
  config = withAppBuildGradle(config, cfg => {
    let g = cfg.modResults.contents;
    if (!g.includes('coreLibraryDesugaringEnabled')) {
      g = g.replace(
        /android\s*\{/,
        'android {\n    compileOptions {\n        coreLibraryDesugaringEnabled true\n    }\n' +
          "    packaging {\n        resources {\n            excludes += ['META-INF/versions/9/OSGI-INF/MANIFEST.MF']\n        }\n    }",
      );
      g = g.replace(/dependencies\s*\{/, "dependencies {\n    coreLibraryDesugaring 'com.android.tools:desugar_jdk_libs:2.1.5'");
    }
    cfg.modResults.contents = g;
    return cfg;
  });
  config = withGradleProperties(config, cfg => {
    setProperty(cfg.modResults, 'android.minSdkVersion', '29');
    setProperty(cfg.modResults, 'android.kotlinVersion', KOTLIN);
    return cfg;
  });
  return config;
};
