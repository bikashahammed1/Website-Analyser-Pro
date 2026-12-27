import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const staticDir = path.resolve('extension-static');
const distDir = path.resolve('extension-dist');
const outPackageDir = path.resolve('extension-package');
const publicZip = path.resolve('public', 'website-analyser-pro-extension.zip');

function addDirToZip(zip, dir, base = '') {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    const relPath = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDirToZip(zip, fullPath, relPath);
    } else if (entry.isFile()) {
      const content = fs.readFileSync(fullPath);
      zip.file(relPath, content);
    }
  }
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

async function main() {
  if (!fs.existsSync(distDir)) {
    throw new Error('extension-dist not found. Run vite build --config vite.config.extension.ts first.');
  }

  // Merge into clean unpacked extension-package directory
  fs.rmSync(outPackageDir, { recursive: true, force: true });
  fs.mkdirSync(outPackageDir, { recursive: true });
  copyDir(staticDir, outPackageDir);
  copyDir(distDir, outPackageDir);
  const iconSvg = path.resolve('public', 'icon.svg');
  if (fs.existsSync(iconSvg)) {
    fs.copyFileSync(iconSvg, path.join(outPackageDir, 'icon.svg'));
  }

  // Build downloadable ZIP
  const zip = new JSZip();
  addDirToZip(zip, outPackageDir);
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  fs.mkdirSync(path.dirname(publicZip), { recursive: true });
  fs.writeFileSync(publicZip, buffer);
  console.log(`Packaged Website Analyser Pro Chrome Extension ZIP: ${publicZip} (${(buffer.length / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
