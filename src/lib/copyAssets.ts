/**
 * Asset copier utility for car-racing-ai-mobile
 * Copies bundled web game assets to the device's document directory
 * for reliable offline file:// loading in WKWebView/WebView
 */

import * as FileSystem from 'expo-file-system/legacy';
import { Asset } from 'expo-asset';

// Import the asset manifest
const manifestAsset = require('../../assets/game/asset-manifest.json');

// Import all game assets so they get bundled
const indexHtml = require('../../assets/game/index.html');

interface ManifestFile {
  path: string;
  hash: string;
  size: number;
}

interface Manifest {
  version: string;
  generatedAt: string;
  totalFiles: number;
  totalSize: number;
  files: ManifestFile[];
}

const GAME_DIR = FileSystem.documentDirectory + 'game/';
const VERSION_FILE = GAME_DIR + '.version';

/**
 * Get the path to a bundled asset file
 */
function getAssetPath(relativePath: string): string {
  // Map relative paths to require statements
  const assetMap: { [key: string]: any } = {
    'index.html': require('../../assets/game/index.html'),
    'asset-manifest.json': require('../../assets/game/asset-manifest.json'),
  };

  // Dynamically get asset paths for files in assets/ subdirectory
  if (relativePath.startsWith('assets/')) {
    const fileName = relativePath.replace('assets/', '');

    // Try to match known asset files
    if (fileName.endsWith('.js')) {
      try {
        assetMap[relativePath] = require(`../../assets/game/assets/index-9RqOhDdu.js`);
      } catch (e) {
        console.warn(`Could not require ${relativePath}:`, e);
      }
    } else if (fileName.endsWith('.css')) {
      try {
        assetMap[relativePath] = require(`../../assets/game/assets/index-C4nXGsdW.css`);
      } catch (e) {
        console.warn(`Could not require ${relativePath}:`, e);
      }
    }
  }

  return assetMap[relativePath];
}

/**
 * Check if assets need to be copied (version mismatch or missing)
 */
async function needsCopy(manifest: Manifest): Promise<boolean> {
  try {
    // Check if version file exists
    const fileInfo = await FileSystem.getInfoAsync(VERSION_FILE);
    if (!fileInfo.exists) {
      return true;
    }

    // Read current version
    const currentVersion = await FileSystem.readAsStringAsync(VERSION_FILE);

    // Compare versions
    return currentVersion.trim() !== manifest.version;
  } catch (error) {
    console.error('Error checking version:', error);
    return true;
  }
}

/**
 * Ensure directory exists
 */
async function ensureDir(dir: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
}

/**
 * Get asset module for a given path
 * For JS files, we use .txt versions which can be loaded as assets
 */
function getAssetModule(relativePath: string): any {
  const assetMap: { [key: string]: any } = {
    'index.html': require('../../assets/game/index.html'),
    'asset-manifest.json': require('../../assets/game/asset-manifest.json'),
    // Load .txt version of JS file which can be treated as asset
    'assets/index-697VrIl3.js': require('../../assets/game/assets/index-697VrIl3.js.txt'),
    'assets/index-BeX_dBeK.css': require('../../assets/game/assets/index-BeX_dBeK.css.txt'),
  };

  return assetMap[relativePath] || null;
}

/**
 * Copy a single asset file to the document directory
 */
async function copyAsset(
  relativePath: string,
  progress: (current: number, total: number) => void,
  current: number,
  total: number
): Promise<void> {
  try {
    const destPath = GAME_DIR + relativePath;

    // Ensure parent directory exists
    const parentDir = destPath.substring(0, destPath.lastIndexOf('/'));
    await ensureDir(parentDir);

    const assetModule = getAssetModule(relativePath);

    if (assetModule) {
      // Load the asset
      const asset = Asset.fromModule(assetModule);
      await asset.downloadAsync();
      const assetUri = asset.localUri || asset.uri;

      // For .txt version of JS, we need to read and write the content
      // to preserve the original file extension
      if (relativePath.endsWith('.js')) {
        // Read the content
        const content = await FileSystem.readAsStringAsync(assetUri);
        // Write with the correct extension
        await FileSystem.writeAsStringAsync(destPath, content);
      } else {
        // For other files, just copy
        await FileSystem.copyAsync({
          from: assetUri,
          to: destPath
        });
      }

      console.log(`Copied: ${relativePath}`);
      progress(current + 1, total);
    } else {
      console.warn(`No asset module found for: ${relativePath}`);
      progress(current + 1, total);
    }
  } catch (error) {
    console.error(`Error copying ${relativePath}:`, error);
    throw error;
  }
}

/**
 * Copy all game assets to document directory
 */
export async function copyGameAssets(
  onProgress?: (current: number, total: number) => void
): Promise<string> {
  const manifest: Manifest = manifestAsset;

  console.log('Checking if assets need to be copied...');
  console.log('Manifest version:', manifest.version);

  // TEMPORARY: Always force copy to ensure fresh assets
  // Check if we need to copy
  const shouldCopy = true; // await needsCopy(manifest);

  if (!shouldCopy) {
    console.log('Assets are up to date, skipping copy');
    return GAME_DIR + 'index.html';
  }

  // Delete old assets to ensure clean copy
  try {
    const info = await FileSystem.getInfoAsync(GAME_DIR);
    if (info.exists) {
      await FileSystem.deleteAsync(GAME_DIR, { idempotent: true });
      console.log('Cleared old assets');
    }
  } catch (error) {
    console.warn('Error clearing old assets:', error);
  }

  console.log('Copying game assets...');
  console.log(`Total files to copy: ${manifest.totalFiles}`);

  // Ensure game directory exists
  await ensureDir(GAME_DIR);

  // Copy all files
  const total = manifest.files.length;
  for (let i = 0; i < manifest.files.length; i++) {
    const file = manifest.files[i];
    await copyAsset(file.path, onProgress || (() => {}), i, total);
  }

  // Write version file
  await FileSystem.writeAsStringAsync(VERSION_FILE, manifest.version);

  console.log('All assets copied successfully!');
  console.log('Game directory:', GAME_DIR);

  return GAME_DIR + 'index.html';
}

/**
 * Get the path to the game's index.html
 */
export function getGameIndexPath(): string {
  return GAME_DIR + 'index.html';
}

/**
 * Clear all copied game assets (useful for debugging)
 */
export async function clearGameAssets(): Promise<void> {
  try {
    const info = await FileSystem.getInfoAsync(GAME_DIR);
    if (info.exists) {
      await FileSystem.deleteAsync(GAME_DIR, { idempotent: true });
      console.log('Game assets cleared');
    }
  } catch (error) {
    console.error('Error clearing assets:', error);
  }
}
