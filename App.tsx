import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  ActivityIndicator,
  Text,
  AppState,
  AppStateStatus
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import * as ScreenOrientation from 'expo-screen-orientation';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { copyGameAssets, getGameIndexPath } from './src/lib/copyAssets';

interface WebViewMessage {
  type: string;
  [key: string]: any;
}

export default function App() {
  const webViewRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gameUri, setGameUri] = useState<string | null>(null);
  const [copyProgress, setCopyProgress] = useState({ current: 0, total: 0 });

  // Lock orientation to portrait on mount (if supported)
  useEffect(() => {
    async function setupOrientation() {
      try {
        await ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.PORTRAIT_UP
        );
      } catch (err) {
        console.warn('Orientation lock not supported on this device, allowing any orientation:', err);
        // Don't fail if orientation lock isn't supported (e.g., on iPad)
        // The app will still work, just without the lock
      }
    }

    setupOrientation();

    return () => {
      // Unlock orientation on unmount
      ScreenOrientation.unlockAsync().catch(() => {});
    };
  }, []);

  // Keep screen awake during gameplay
  useEffect(() => {
    activateKeepAwakeAsync();

    return () => {
      deactivateKeepAwake();
    };
  }, []);

  // Copy assets on first run
  useEffect(() => {
    async function initAssets() {
      try {
        console.log('Initializing game assets...');

        const indexPath = await copyGameAssets((current, total) => {
          setCopyProgress({ current, total });
        });

        // indexPath already includes file:// from FileSystem.documentDirectory
        // Don't add it again
        const uri = indexPath.startsWith('file://') ? indexPath : 'file://' + indexPath;
        console.log('Game URI:', uri);

        setGameUri(uri);
        setLoading(false);
      } catch (err) {
        console.error('Failed to copy assets:', err);
        setError(err instanceof Error ? err.message : 'Failed to load game assets');
        setLoading(false);
      }
    }

    initAssets();
  }, []);

  // Handle app state changes (background/foreground)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription.remove();
    };
  }, []);

  const handleAppStateChange = (nextAppState: AppStateStatus) => {
    if (nextAppState === 'active') {
      postToGame({ type: 'RESUME' });
    } else if (nextAppState === 'background' || nextAppState === 'inactive') {
      postToGame({ type: 'PAUSE' });
    }
  };

  /**
   * Send a message to the WebView (React Native -> WebView)
   */
  const postToGame = (payload: WebViewMessage) => {
    if (webViewRef.current) {
      webViewRef.current.postMessage(JSON.stringify(payload));
      console.log('[RN->Web]:', payload);
    }
  };

  /**
   * Handle messages from the WebView (WebView -> React Native)
   */
  const handleMessage = (event: any) => {
    try {
      const message: WebViewMessage = JSON.parse(event.nativeEvent.data);
      console.log('[Web->RN]:', message);

      switch (message.type) {
        case 'READY':
          console.log('Game is ready!');
          break;
        case 'GAME_LOADED':
          console.log('Game has loaded!');
          break;
        case 'DEBUG':
          console.log('🔍 [DEBUG]:', message.message, message);
          break;
        case 'ERROR':
          console.error('❌ [ERROR from WebView]:', message.message, message);
          break;
        default:
          console.log('Unknown message from game:', message);
      }
    } catch (err) {
      console.error('Error parsing message from WebView:', err);
    }
  };

  /**
   * Handle WebView load start
   */
  const handleLoadStart = () => {
    console.log('WebView loading started...');
  };

  /**
   * Handle WebView load completion
   */
  const handleLoad = () => {
    console.log('WebView loaded successfully!');

    // Send initialization message to the game
    postToGame({
      type: 'INIT',
      platform: 'expo',
      version: '1.0.0'
    });
  };

  /**
   * Handle WebView load end
   */
  const handleLoadEnd = () => {
    console.log('WebView load ended');
  };

  // Injected JavaScript to disable scrolling and handle touch events
  const injectedJavaScript = `
    (function() {
      // Execute the Vue code from the script tag
      // iOS WKWebView doesn't execute inline scripts from file:// URLs
      try {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'DEBUG',
          message: 'InjectedJS: Looking for vue-code script tag'
        }));

        const vueCodeElement = document.getElementById('vue-code');
        if (vueCodeElement) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'DEBUG',
            message: 'InjectedJS: Found vue-code, decoding...'
          }));

          // Decode base64
          const base64Code = vueCodeElement.value || vueCodeElement.textContent;
          const vueCode = atob(base64Code);

          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'DEBUG',
            message: 'InjectedJS: Decoded, executing ' + vueCode.length + ' chars...'
          }));

          eval(vueCode);

          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'DEBUG',
            message: 'InjectedJS: Vue code executed via eval'
          }));
        } else {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'ERROR',
            message: 'InjectedJS: vue-code script tag not found!'
          }));
        }
      } catch(e) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'ERROR',
          message: 'InjectedJS error: ' + e.message,
          stack: e.stack
        }));
      }

      // Disable scrolling and overscroll
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      document.documentElement.style.position = 'fixed';
      document.documentElement.style.width = '100%';
      document.documentElement.style.height = '100%';

      // Disable pull-to-refresh
      document.body.style.overscrollBehavior = 'none';

      // Make #app fill the screen and scale canvas to fit
      const appElement = document.getElementById('app');
      if (appElement) {
        appElement.style.width = '100vw';
        appElement.style.height = '100vh';
        appElement.style.display = 'flex';
        appElement.style.alignItems = 'center';
        appElement.style.justifyContent = 'center';
        appElement.style.overflow = 'hidden';
      }

      // Scale canvas to fit screen while maintaining aspect ratio
      function scaleCanvas() {
        const canvas = document.querySelector('canvas');
        if (canvas) {
          const container = canvas.parentElement;
          if (container) {
            container.style.width = '100%';
            container.style.height = '100%';
            container.style.display = 'flex';
            container.style.alignItems = 'center';
            container.style.justifyContent = 'center';
          }

          const canvasWidth = canvas.width;
          const canvasHeight = canvas.height;
          const screenWidth = window.innerWidth;
          const screenHeight = window.innerHeight;

          // Calculate scale to fit
          const scaleX = screenWidth / canvasWidth;
          const scaleY = screenHeight / canvasHeight;
          const scale = Math.min(scaleX, scaleY);

          canvas.style.width = (canvasWidth * scale) + 'px';
          canvas.style.height = (canvasHeight * scale) + 'px';
          canvas.style.maxWidth = '100vw';
          canvas.style.maxHeight = '100vh';
          canvas.style.objectFit = 'contain';

          console.log('[Injected] Canvas scaled:', {
            canvasSize: canvasWidth + 'x' + canvasHeight,
            screenSize: screenWidth + 'x' + screenHeight,
            scale: scale,
            displaySize: (canvasWidth * scale) + 'x' + (canvasHeight * scale)
          });
        }
      }

      // Debug: Send info to React Native via bridge
      window.sendToNative({
        type: 'DEBUG',
        message: 'Injected JS started',
        hasBody: !!document.body,
        hasApp: !!document.getElementById('app'),
        bodyHTMLLength: document.body ? document.body.innerHTML.length : 0
      });

      // Wait for canvas to be available
      let attempts = 0;
      const checkCanvas = setInterval(() => {
        attempts++;
        const canvas = document.querySelector('canvas');
        const appEl = document.getElementById('app');

        // Send debug info every 10 attempts
        if (attempts % 10 === 0 || canvas) {
          window.sendToNative({
            type: 'DEBUG',
            message: 'Canvas check attempt ' + attempts,
            hasCanvas: !!canvas,
            hasApp: !!appEl,
            appChildren: appEl ? appEl.children.length : 0,
            canvasWidth: canvas ? canvas.width : 0,
            canvasHeight: canvas ? canvas.height : 0
          });
        }

        if (canvas || attempts > 50) {
          clearInterval(checkCanvas);
          if (canvas) {
            window.sendToNative({
              type: 'DEBUG',
              message: 'Canvas found!',
              size: canvas.width + 'x' + canvas.height
            });
            scaleCanvas();
            // Re-scale on resize
            window.addEventListener('resize', scaleCanvas);
          } else {
            window.sendToNative({
              type: 'DEBUG',
              message: 'Canvas NOT found after 50 attempts',
              bodyHTML: document.body ? document.body.innerHTML.substring(0, 500) : 'no body',
              appHTML: appEl ? appEl.innerHTML.substring(0, 500) : 'no app'
            });
          }
        }
      }, 100);

      // Prevent default touch behaviors that might interfere with game
      document.addEventListener('touchmove', function(e) {
        if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
          // Allow game to handle touches
        }
      }, { passive: false });

      console.log('[Injected] WebView setup complete');
    })();
    true; // Required for injectedJavaScript
  `;

  // Loading screen
  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color="#fff" />
        <Text style={styles.loadingText}>
          Loading Genetic Racing...
        </Text>
        {copyProgress.total > 0 && (
          <Text style={styles.progressText}>
            {copyProgress.current} / {copyProgress.total} files
          </Text>
        )}
      </View>
    );
  }

  // Error screen
  if (error) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <Text style={styles.errorText}>Error: {error}</Text>
      </View>
    );
  }

  // Game screen
  return (
    <View style={styles.container}>
      <StatusBar style="light" hidden />
      {gameUri && (
        <WebView
          ref={webViewRef}
          source={{ uri: gameUri }}
          originWhitelist={['*']}
          allowFileAccess={true}
          allowFileAccessFromFileURLs={true}
          allowUniversalAccessFromFileURLs={true}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={false}
          scalesPageToFit={false}
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          androidHardwareAccelerationEnabled={true}
          androidLayerType="hardware"
          mixedContentMode="never"
          cacheEnabled={false}
          onLoadStart={handleLoadStart}
          onLoad={handleLoad}
          onLoadEnd={handleLoadEnd}
          onMessage={handleMessage}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.error('WebView error:', nativeEvent);
            setError(`WebView error: ${nativeEvent.description || 'Unknown error'}`);
          }}
          onHttpError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.error('HTTP error:', nativeEvent);
          }}
          onContentProcessDidTerminate={() => {
            console.warn('WebView content process terminated, reloading...');
          }}
          injectedJavaScript={injectedJavaScript}
          style={styles.webview}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  webview: {
    flex: 1,
    backgroundColor: '#000',
  },
  loadingText: {
    color: '#fff',
    fontSize: 18,
    marginTop: 20,
    textAlign: 'center',
  },
  progressText: {
    color: '#888',
    fontSize: 14,
    marginTop: 10,
    textAlign: 'center',
  },
  errorText: {
    color: '#f00',
    fontSize: 16,
    margin: 20,
    textAlign: 'center',
  },
});
