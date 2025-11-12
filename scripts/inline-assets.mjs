#!/usr/bin/env node

/**
 * Inline JS and CSS into the HTML file for iOS WebView compatibility
 * iOS WKWebView has issues loading ES modules from file:// protocol
 */

import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');
const gameDir = join(projectRoot, 'assets', 'game');

console.log('📦 Inlining assets into HTML...');

try {
  // Read the HTML file
  const htmlPath = join(gameDir, 'index.html');
  let html = readFileSync(htmlPath, 'utf-8');

  // Find the JS file dynamically (filename changes with each build)
  const assetsDir = join(gameDir, 'assets');
  const files = readdirSync(assetsDir);
  const jsFile = files.find(f => f.endsWith('.js') && !f.endsWith('.txt'));

  if (!jsFile) {
    throw new Error('No JS file found in assets directory');
  }

  // Read the JS file
  const jsPath = join(assetsDir, jsFile);
  const jsContent = readFileSync(jsPath, 'utf-8');

  // Add bridge setup code and error catching
  const bridgeCode = `// Setup bridge for React Native WebView
window.sendToNative = function(message) {
  if (window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }
};

// Catch all errors
window.onerror = function(message, source, lineno, colno, error) {
  console.error('[Game Error]', message, 'at', source, lineno, colno);
  window.sendToNative({
    type: 'ERROR',
    message: 'Global error: ' + message,
    source: source,
    lineno: lineno,
    colno: colno,
    stack: error ? error.stack : 'no stack'
  });
  return false;
};

window.addEventListener('unhandledrejection', function(event) {
  console.error('[Game Promise Rejection]', event.reason);
  window.sendToNative({
    type: 'ERROR',
    message: 'Unhandled promise rejection: ' + event.reason
  });
});

console.log('[Game] Bridge and error handlers setup complete');
`;

  // Wrap the Vue code in a try-catch
  const wrappedJs = `
try {
${jsContent}
  console.log('[Game] Vue code executed successfully');
  window.sendToNative({type: 'DEBUG', message: 'Vue code executed'});
} catch (error) {
  console.error('[Game] Vue initialization error:', error);
  window.sendToNative({
    type: 'ERROR',
    message: 'Vue init failed: ' + error.message,
    stack: error.stack
  });
}
`;

  // Prepend bridge code to JS content
  const fullJs = bridgeCode + '\n' + wrappedJs;

  // Move script to end of body and remove external script tag from head
  html = html.replace(
    /<script[^>]*src="\.\/assets\/[^"]+\.js"[^>]*><\/script>/,
    ''
  );

  // Add script at end of body (before </body>)
  html = html.replace(
    '</body>',
    `  <script>\n${fullJs}\n  </script>\n</body>`
  );

  // Write the updated HTML
  writeFileSync(htmlPath, html, 'utf-8');

  // Update the manifest version to force re-copy on device
  const manifestPath = join(gameDir, 'asset-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  manifest.version = manifest.version + '-' + Date.now();
  manifest.generatedAt = new Date().toISOString();
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

  console.log('✅ Assets inlined successfully!');
  console.log(`📄 Updated: ${htmlPath}`);
  console.log(`📏 New HTML size: ${(html.length / 1024).toFixed(2)} KB`);
  console.log(`🔄 Updated manifest version: ${manifest.version}`);
} catch (error) {
  console.error('❌ Failed to inline assets:', error.message);
  process.exit(1);
}
