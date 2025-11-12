#!/usr/bin/env node

/**
 * Generate asset manifest for car-racing-ai web game
 * Walks the dist folder and creates a JSON manifest with file paths and hashes
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'fs';
import { join, relative, dirname } from 'path';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');
const webGameRoot = join(projectRoot, '..', 'car-racing-ai');
const distPath = join(webGameRoot, 'dist');
const outputPath = join(distPath, 'asset-manifest.json');

/**
 * Recursively walk a directory and return all file paths
 */
function walkDir(dir, fileList = []) {
  const files = readdirSync(dir);

  files.forEach(file => {
    const filePath = join(dir, file);
    const stat = statSync(filePath);

    if (stat.isDirectory()) {
      walkDir(filePath, fileList);
    } else {
      fileList.push(filePath);
    }
  });

  return fileList;
}

/**
 * Calculate MD5 hash of file content
 */
function hashFile(filePath) {
  const content = readFileSync(filePath);
  return createHash('md5').update(content).digest('hex');
}

console.log('📋 Generating asset manifest...');

try {
  // Get all files in dist
  const allFiles = walkDir(distPath);

  // Filter out the manifest itself if it exists
  const files = allFiles.filter(f => !f.endsWith('asset-manifest.json'));

  // Generate manifest entries
  const manifest = files.map(filePath => {
    const relativePath = relative(distPath, filePath);
    const hash = hashFile(filePath);
    const size = statSync(filePath).size;

    return {
      path: relativePath,
      hash,
      size
    };
  });

  // Calculate overall manifest hash
  const manifestHash = createHash('md5')
    .update(JSON.stringify(manifest.map(m => m.hash)))
    .digest('hex');

  const output = {
    version: manifestHash,
    generatedAt: new Date().toISOString(),
    totalFiles: manifest.length,
    totalSize: manifest.reduce((sum, m) => sum + m.size, 0),
    files: manifest
  };

  // Write manifest
  writeFileSync(outputPath, JSON.stringify(output, null, 2));

  console.log('✅ Asset manifest generated successfully!');
  console.log(`📦 Total files: ${output.totalFiles}`);
  console.log(`💾 Total size: ${(output.totalSize / 1024 / 1024).toFixed(2)} MB`);
  console.log(`🔑 Manifest hash: ${manifestHash}`);
  console.log(`📄 Output: ${outputPath}`);
} catch (error) {
  console.error('❌ Manifest generation failed:', error.message);
  process.exit(1);
}
