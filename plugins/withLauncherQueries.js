// (plain JS config plugin)
/**
 * Lets the app see (and so open) the apps on the phone's home screen, so "open Instagram" works.
 * Android 11+ hides other apps unless the manifest declares what it looks for; this declares
 * "apps that appear in the launcher", the standard, Play-Store-friendly way.
 */
const { withAndroidManifest } = require('expo/config-plugins');

/** @type {import('expo/config-plugins').ConfigPlugin} */
module.exports = function withLauncherQueries(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.queries = manifest.queries ?? [];
    const has = manifest.queries.some((q) =>
      (q.intent ?? []).some((i) => i.action?.[0]?.$?.['android:name'] === 'android.intent.action.MAIN' && i.category?.[0]?.$?.['android:name'] === 'android.intent.category.LAUNCHER'),
    );
    if (!has) {
      manifest.queries.push({
        intent: [{ action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }], category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }] }],
      });
    }
    return cfg;
  });
};
