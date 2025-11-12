# Quick Setup Guide

## The Orientation Issue

If the orientation lock isn't working, it's because you're running in **Expo Go**, which doesn't support the `expo-screen-orientation` plugin.

### Solution: Use a Development Build

You need to create a development build to use native plugins:

```bash
# For iOS Simulator
npx expo run:ios

# For Android Emulator
npx expo run:android
```

This will:
1. Generate the native iOS/Android projects
2. Apply the screen orientation plugin configuration
3. Build and run on the simulator/emulator
4. Lock the app to portrait mode

### Why Expo Go Doesn't Work

Expo Go is a pre-built app that supports a limited set of libraries. Custom native plugins like `expo-screen-orientation` require native code modifications, which only work in development builds.

## Testing the Fixed App

1. **Stop the current Expo server** (Ctrl+C)

2. **Run on iOS:**
   ```bash
   cd car-racing-ai-mobile
   npx expo run:ios
   ```

3. **Run on Android:**
   ```bash
   cd car-racing-ai-mobile
   npx expo run:android
   ```

The app should now:
- Load in portrait mode ✅
- Copy assets (HTML/JS/CSS) without FileSystem errors ✅
- Run the game properly ✅

## Alternative: Test Without Orientation Lock

If you just want to test quickly without a dev build, you can:

1. Use Expo Go (the orientation just won't be locked)
2. The game will render correctly in portrait orientation
3. The WebView and game will work fine, just without automatic orientation locking

## Production Builds

For production, use EAS Build:

```bash
npm install -g eas-cli
eas login
eas build --platform ios
eas build --platform android
```

These will properly include the native orientation lock.
