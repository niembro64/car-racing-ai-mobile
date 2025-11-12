const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Treat .mjs files as source code (for scripts)
if (!config.resolver.sourceExts.includes('mjs')) {
  config.resolver.sourceExts.push('mjs');
}

// Add .txt as an asset extension so we can bundle JS/CSS files as .txt
config.resolver.assetExts.push('txt');

module.exports = config;
