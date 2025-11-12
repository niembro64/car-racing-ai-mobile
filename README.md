# Car Racing AI Mobile

A fully offline React Native (Expo) mobile wrapper for the Genetic Racing HTML5 canvas game. This app bundles the web game locally and runs entirely offline with no internet connection required.

## ⚠️ Important: Orientation Lock Requires Development Build

**The portrait orientation lock requires a development build and will NOT work in Expo Go.**

To run the app properly with portrait orientation:

```bash
# iOS (recommended)
npm run ios

# Android
npm run android
```

**Do NOT use** `npm start` then scan the QR code in Expo Go - the orientation lock won't work.

## Features

- **100% Offline**: All game assets bundled in the app, no network requests
- **Cross-Platform**: Works on iOS and Android
- **Portrait Mode**: Locked to portrait orientation
- **Full-Screen**: Immersive gaming experience with hidden status bar
- **Keep Awake**: Screen stays on during gameplay
- **Touch Controls**: Full touch and multi-touch support for game controls
- **JS Bridge**: Two-way communication between React Native and WebView
- **Performance**: Hardware acceleration enabled, smooth 60fps gameplay
- **Asset Management**: Automatic first-run asset copying with version checking

## Prerequisites

- Node.js 18+ (Node 20+ recommended for React Native 0.81+)
- npm or yarn
- For iOS: Xcode and iOS Simulator (Mac only)
- For Android: Android Studio and Android SDK
- **Important**: You need the Vue game project (`car-racing-ai`) in the parent directory

## Project Structure

```
/parent
  /car-racing-ai              # Web game (Vite + Vue + TypeScript)
  /car-racing-ai-mobile       # This mobile app (Expo + React Native)
```

## Installation

### First Time Setup (Important!)

1. **Clone both repositories** (the Vue game and this mobile wrapper):

```bash
# Parent directory structure should be:
# /parent
#   /car-racing-ai              # Vue game
#   /car-racing-ai-mobile       # This React Native app
```

2. **Install dependencies for the mobile app**:

```bash
cd car-racing-ai-mobile
npm install
```

3. **Build the web game assets** (REQUIRED before first run):

```bash
npm run build:web
```

This command will:
- Build the Vue game in `../car-racing-ai/dist`
- Generate an asset manifest with file hashes
- Copy all assets to `assets/game/` in the mobile app
- Inline the assets into the HTML file

### Windows/WSL Users

If you're on Windows using WSL, you may encounter permission issues with `npm install`. Run npm commands from PowerShell or Windows Command Prompt instead:

```powershell
# From Windows PowerShell (not WSL)
cd C:\Users\YourName\Code\car-racing-ai-mobile
npm install
npm run build:web
```

You can still run the actual React Native commands from either environment.

## Building the Web Game

The web game needs to be built before running the mobile app. This happens automatically via the `prestart` script, but you can also do it manually:

```bash
# Build web game and copy assets
npm run build:web
```

This command:
1. Builds the web game in `../car-racing-ai/dist`
2. Generates an asset manifest with file hashes
3. Copies all assets to `assets/game/` in the mobile app

## Running the App

### Quick Start: Using Expo Go (No Xcode Required!)

**You can run this app without Xcode or Android Studio using Expo Go:**

1. Install Expo Go on your phone:
   - [iOS App Store](https://apps.apple.com/app/expo-go/id982107779)
   - [Android Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent)

2. Start the development server:
```bash
npm start
```

3. Scan the QR code with:
   - **iOS**: Use the Camera app
   - **Android**: Use the Expo Go app

**Note:** The orientation lock won't work in Expo Go (it requires native code), but the game will function perfectly. Just rotate your device to portrait orientation manually.

### Advanced: Development Build (with Portrait Lock)

If you want the orientation lock to work automatically, you'll need to create a development build:

**iOS (requires Mac with Xcode):**
```bash
npm run ios
```

**Android (requires Android Studio):**
```bash
npm run android
```

These commands will:
1. Automatically build the web game assets
2. Generate native iOS/Android projects
3. Install the app on simulator/emulator
4. Enable portrait orientation lock

## How It Works

### Asset Copying

On first run, the app copies all web game assets from the bundled `assets/game/` folder to the device's document directory. This is necessary because:

- iOS WKWebView requires local files to be in the document directory to load with proper relative path resolution
- The asset manifest tracks file versions to avoid unnecessary re-copying

The copier (`src/lib/copyAssets.ts`):
- Reads `asset-manifest.json` to get the list of files and their hashes
- Checks if assets need updating by comparing manifest versions
- Copies files preserving directory structure
- Writes a `.version` file to track the current manifest version

### WebView Loading

The app uses `react-native-webview` to load the game from a `file://` URL pointing to the copied assets in the document directory.

Key WebView props:
- `allowFileAccess`: Enables file:// protocol
- `allowFileAccessFromFileURLs`: Allows AJAX from file://
- `allowUniversalAccessFromFileURLs`: Allows cross-origin requests from file://
- `javaScriptEnabled`: Required for the game
- `domStorageEnabled`: Enables localStorage
- `androidHardwareAccelerationEnabled`: Better performance on Android
- `scrollEnabled={false}`: Disables scrolling
- `overScrollMode="never"`: Disables overscroll glow on Android

### Bridge Communication

The app establishes a two-way message bridge between React Native and the WebView:

#### React Native → WebView

```typescript
const postToGame = (payload: WebViewMessage) => {
  webViewRef.current?.postMessage(JSON.stringify(payload));
};

// Example: Send INIT message
postToGame({
  type: 'INIT',
  platform: 'expo',
  version: '1.0.0'
});
```

#### WebView → React Native

In the game's HTML (`assets/game/index.html`):

```javascript
window.sendToNative({ type: 'GAME_LOADED' });
```

Handled in App.tsx:

```typescript
const handleMessage = (event: any) => {
  const message = JSON.parse(event.nativeEvent.data);
  console.log('[Web->RN]:', message);
};
```

### Message Types

**From RN to WebView:**
- `INIT`: Sent when app initializes, includes platform and version
- `PAUSE`: Sent when app goes to background
- `RESUME`: Sent when app comes to foreground

**From WebView to RN:**
- `READY`: Game has received INIT and is ready
- `GAME_LOADED`: Game has finished loading

You can extend this with custom message types for:
- Haptic feedback
- Native share dialogs
- Analytics events
- Game state persistence
- Etc.

## Mobile UX Features

### Orientation Lock

The app locks to portrait mode using `expo-screen-orientation`:

```typescript
await ScreenOrientation.lockAsync(
  ScreenOrientation.OrientationLock.PORTRAIT_UP
);
```

### Keep Awake

Screen stays on during gameplay using `expo-keep-awake`:

```typescript
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

activateKeepAwakeAsync(); // Keep screen on
deactivateKeepAwake();     // Allow screen to sleep
```

### Scroll Prevention

Injected JavaScript disables scrolling and overscroll behaviors:

```javascript
document.documentElement.style.overflow = 'hidden';
document.body.style.overscrollBehavior = 'none';
```

## Adding New Assets

When you add new files to the web game:

1. Rebuild the web game:
   ```bash
   cd ../car-racing-ai
   npm run build
   ```

2. Regenerate the manifest:
   ```bash
   cd ../car-racing-ai-mobile
   node scripts/make-manifest.mjs
   ```

3. Copy new assets:
   ```bash
   npm run copy:assets
   ```

Or simply run:
```bash
npm run build:web
```

The asset copier will detect the new manifest version and copy all files on next app launch.

## Offline Testing

To verify the app works completely offline:

1. Build and run the app on a device or simulator
2. Enable airplane mode
3. Force quit and restart the app
4. The game should load and play normally

**Checklist:**
- ✅ App launches without network
- ✅ Game loads and renders
- ✅ Touch controls work
- ✅ No console errors about failed network requests
- ✅ Audio plays (if applicable)
- ✅ Game runs at 60fps

## Configuration

### app.json

Key settings:

```json
{
  "expo": {
    "orientation": "portrait",
    "assetBundlePatterns": ["assets/**"],
    "ios": {
      "requiresFullScreen": true,
      "bundleIdentifier": "com.yourcompany.geneticracing"
    },
    "android": {
      "softwareKeyboardLayoutMode": "pan",
      "package": "com.yourcompany.geneticracing"
    }
  }
}
```

Update `bundleIdentifier` and `package` with your own identifiers before building for production.

## Building for Production

### iOS

1. Update `ios.bundleIdentifier` in `app.json`
2. Run: `npx expo build:ios`
3. Or use EAS Build: `eas build --platform ios`

### Android

1. Update `android.package` in `app.json`
2. Run: `npx expo build:android`
3. Or use EAS Build: `eas build --platform android`

## Troubleshooting

### Assets not found error on first run (Windows)

If you see errors like:
```
Unable to resolve "../../assets/game/asset-manifest.json"
ENOENT: no such file or directory, scandir 'C:\Users\...\assets\images'
```

**Solution**: You need to build the web game assets first:
```bash
npm run build:web
```

This creates:
- `assets/game/` directory with all game files
- `assets/images/` directory (placeholder for future use)

### Package version warnings

You may see warnings about package versions (e.g., `react-native-webview@13.16.0 - expected version: 13.15.0`). These are usually safe to ignore unless you encounter specific compatibility issues.

### WSL permission issues with npm

If you're on Windows and get `EACCES: permission denied` errors when running npm commands in WSL:

**Solution**: Run npm commands from PowerShell or Command Prompt instead:
```powershell
# Use Windows PowerShell, not WSL
cd C:\Users\YourName\Code\car-racing-ai-mobile
npm install
npm run build:web
```

### WebView shows blank screen

- Check that assets were copied correctly to the document directory
- Look for errors in the console
- Verify the game's index.html has relative paths (no absolute URLs)
- Ensure you ran `npm run build:web` before starting the app

### Game doesn't load offline

- Ensure all asset references in HTML/JS/CSS are relative
- Check for hardcoded `http://` or `https://` URLs in the game code
- Verify `asset-manifest.json` includes all files

### Touch events not working

- Check if RN gestures are interfering - adjust `scrollEnabled` and `bounces` props
- Verify touch event handlers in the game code
- Check console for touch event errors

### Performance issues

- Enable Android hardware acceleration (already enabled in App.tsx)
- Check if assets are too large
- Profile the game in Chrome DevTools (connect remote debugger)
- Consider reducing canvas resolution for lower-end devices

### Assets not updating

- Delete the app and reinstall to force fresh asset copy
- Check that manifest version changed after rebuilding
- Manually call `clearGameAssets()` from the copier utility

## NPM Scripts

- `npm run build:web` - Build web game, generate manifest, copy assets
- `npm run copy:assets` - Copy web assets to mobile app
- `npm start` - Start Expo dev server (auto-builds web first)
- `npm run ios` - Run on iOS simulator
- `npm run android` - Run on Android emulator
- `npm run web` - Run in web browser (uses Expo web, not the actual game)

## File Structure

```
car-racing-ai-mobile/
├── App.tsx                      # Main app component with WebView
├── app.json                     # Expo configuration
├── package.json                 # Dependencies and scripts
├── assets/
│   ├── game/                    # Copied web game assets (gitignored in production)
│   │   ├── index.html           # Game entry point with bridge code
│   │   ├── asset-manifest.json  # File list with hashes
│   │   └── assets/              # Built JS, CSS, images, etc.
│   ├── icon.png                 # App icon
│   ├── splash-icon.png          # Splash screen
│   └── adaptive-icon.png        # Android adaptive icon
├── src/
│   └── lib/
│       └── copyAssets.ts        # Asset copying utility
├── scripts/
│   └── make-manifest.mjs        # Manifest generation script
└── README.md                    # This file
```

## Extending the Bridge

To add custom native features accessible from the game:

1. **Add a message handler in App.tsx:**

```typescript
const handleMessage = (event: any) => {
  const message = JSON.parse(event.nativeEvent.data);

  switch (message.type) {
    case 'HAPTIC_FEEDBACK':
      // Trigger haptic feedback
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      break;
    case 'SHARE_SCORE':
      // Native share dialog
      Share.share({ message: `I scored ${message.score}!` });
      break;
  }
};
```

2. **Call from the game:**

```javascript
// In the game code
window.sendToNative({
  type: 'HAPTIC_FEEDBACK'
});

window.sendToNative({
  type: 'SHARE_SCORE',
  score: 12345
});
```

## Performance Tips

- Keep asset sizes reasonable (<150 MB total for good UX)
- Use hardware acceleration (already enabled)
- Avoid `injectedJavaScript` for high-frequency operations
- Use `postMessage` for bridge communication instead
- Ensure game uses `requestAnimationFrame` for render loop
- Consider using a fixed timestep for physics updates

## License

[Your License Here]

## Credits

Created for the Genetic Racing AI game.
