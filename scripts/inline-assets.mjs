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

  // Find the JS and CSS files dynamically (filenames change with each build)
  const assetsDir = join(gameDir, 'assets');
  const files = readdirSync(assetsDir);
  const jsFile = files.find(f => f.endsWith('.js') && !f.endsWith('.txt'));
  const cssFile = files.find(f => f.endsWith('.css') && !f.endsWith('.txt'));

  if (!jsFile) {
    throw new Error('No JS file found in assets directory');
  }

  // Read the JS file
  const jsPath = join(assetsDir, jsFile);
  const jsContent = readFileSync(jsPath, 'utf-8');

  // Read the CSS file if it exists
  let cssContent = '';
  if (cssFile) {
    const cssPath = join(assetsDir, cssFile);
    cssContent = readFileSync(cssPath, 'utf-8');
  }

  // Add bridge setup code and error catching
  const bridgeCode = `// Setup bridge for React Native WebView
console.log('[Game] Setting up bridge...');

// Queue messages until ReactNativeWebView is available
window._messageQueue = [];

window.sendToNative = function(message) {
  console.log('[Game] Sending to native:', message);
  if (window.ReactNativeWebView) {
    try {
      // Send any queued messages first
      while (window._messageQueue.length > 0) {
        const queued = window._messageQueue.shift();
        console.log('[Game] Sending queued message:', queued);
        window.ReactNativeWebView.postMessage(JSON.stringify(queued));
      }
      // Send current message
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    } catch (e) {
      console.error('[Game] Failed to post message:', e);
    }
  } else {
    console.warn('[Game] ReactNativeWebView not available yet, queuing message');
    window._messageQueue.push(message);
  }
};

// Catch all errors
window.onerror = function(message, source, lineno, colno, error) {
  console.error('[Game Error]', message, 'at', source, lineno, colno);
  const errorMsg = {
    type: 'ERROR',
    message: 'Global error: ' + String(message),
    source: String(source),
    lineno: lineno,
    colno: colno,
    stack: error ? String(error.stack) : 'no stack'
  };
  console.error('[Game] Error object:', errorMsg);
  window.sendToNative(errorMsg);
  return false;
};

window.addEventListener('unhandledrejection', function(event) {
  console.error('[Game Promise Rejection]', event.reason);
  window.sendToNative({
    type: 'ERROR',
    message: 'Unhandled promise rejection: ' + String(event.reason)
  });
});

console.log('[Game] Bridge and error handlers setup complete');
window.sendToNative({type: 'DEBUG', message: 'Bridge initialized'});
`;

  // Wrap the Vue code in a try-catch and wait for DOM ready
  const wrappedJs = `
console.log('[Game] About to execute Vue code...');
console.log('[Game] DOM ready state:', document.readyState);

function initVueApp() {
  console.log('[Game] Initializing Vue app...');
  const appDiv = document.getElementById('app');
  if (!appDiv) {
    console.error('[Game] #app div not found!');
    window.sendToNative({type: 'ERROR', message: '#app div not found'});
    return;
  }
  console.log('[Game] #app div found');

  try {
${jsContent}
    console.log('[Game] Vue code executed successfully');
    window.sendToNative({type: 'DEBUG', message: 'Vue code executed'});

    // Check if Vue mounted
    setTimeout(function() {
      const app = document.getElementById('app');
      if (app && app.children.length > 0) {
        console.log('[Game] Vue app mounted, children:', app.children.length);
        window.sendToNative({type: 'DEBUG', message: 'Vue mounted with ' + app.children.length + ' children'});
      } else {
        console.error('[Game] Vue app NOT mounted - #app is empty');
        window.sendToNative({type: 'ERROR', message: 'Vue app not mounted - #app is empty'});
      }
    }, 1000);
  } catch (error) {
    console.error('[Game] Vue initialization error:', error);
    const errorMsg = {
      type: 'ERROR',
      message: 'Vue init failed: ' + String(error.message),
      stack: String(error.stack)
    };
    console.error('[Game] Error details:', errorMsg);
    window.sendToNative(errorMsg);
  }
}

// Wait for DOM to be ready
if (document.readyState === 'loading') {
  console.log('[Game] Waiting for DOMContentLoaded...');
  document.addEventListener('DOMContentLoaded', initVueApp);
} else {
  console.log('[Game] DOM already loaded, initializing immediately');
  initVueApp();
}
`;

  // Prepend bridge code to JS content
  const fullJs = bridgeCode + '\n' + wrappedJs;

  // Remove external script tag from head
  html = html.replace(
    /<script[^>]*src="[^"]*\/assets\/[^"]+\.js"[^>]*><\/script>/g,
    ''
  );

  // Remove external CSS link from head
  html = html.replace(
    /<link[^>]*href="[^"]*\/assets\/[^"]+\.css"[^>]*>/g,
    ''
  );

  // Add inlined CSS to head (before </head>)
  if (cssContent) {
    // Add emoji font support to all font-family declarations
    const cssWithEmoji = cssContent.replace(
      /font-family:Courier New,Courier,monospace/g,
      'font-family:Courier New,Courier,monospace,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
    );

    html = html.replace(
      '</head>',
      `  <style>\n${cssWithEmoji}\n  </style>\n  </head>`
    );
  }

  // Store the JS in a textarea so HTML entities don't get encoded
  // We can't use inline <script> tags with file:// protocol on iOS
  const base64Code = Buffer.from(fullJs).toString('base64');
  html = html.replace(
    '<div id="app"></div>',
    `<div id="app"></div>\n    <textarea id="vue-code" style="display:none;">${base64Code}</textarea>`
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
