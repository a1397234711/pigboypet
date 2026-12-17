const path = require('path');
const packager = require('@electron/packager');

const root = path.resolve(__dirname, '..');
const target = process.argv[2];

const targets = {
  win: {
    platform: 'win32',
    arch: 'x64',
    electronVersion: '45.6.0',
    out: 'dist',
    description: '小猪男孩悬浮桌宠'
  },
  win7: {
    platform: 'win32',
    arch: 'x64',
    electronVersion: '22.3.27',
    out: 'dist-win7',
    description: '小猪男孩悬浮桌宠 Win7版'
  },
  'mac-arm64': {
    platform: 'darwin',
    arch: 'arm64',
    electronVersion: '45.6.0',
    out: 'dist'
  },
  'mac-x64': {
    platform: 'darwin',
    arch: 'x64',
    electronVersion: '45.6.0',
    out: 'dist'
  }
};

const config = targets[target];
if (!config) {
  console.error('Usage: node scripts/build.js <win|win7|mac-arm64|mac-x64>');
  process.exit(1);
}

const excludedRoots = new Set(['dist', 'dist-win7', '.git', 'build']);

function shouldIgnore(file) {
  const relative = String(file).replace(/\\/g, '/').replace(/^\/+/, '');
  const [first] = relative.split('/');
  return excludedRoots.has(first);
}

async function run() {
  const options = {
    dir: root,
    name: 'PigBoyPet',
    platform: config.platform,
    arch: config.arch,
    out: path.join(root, config.out),
    overwrite: true,
    electronVersion: config.electronVersion,
    asar: target === 'win7' ? false : { unpack: '*.node' },
    prune: true,
    ignore: shouldIgnore,
    appCopyright: 'Copyright (C) 2026 PigBoyPet'
  };

  if (process.env.ELECTRON_ZIP_DIR) {
    options.electronZipDir = process.env.ELECTRON_ZIP_DIR;
  }

  if (config.platform === 'win32') {
    options.win32metadata = {
      CompanyName: 'PigBoyPet',
      FileDescription: config.description,
      ProductName: 'PigBoyPet'
    };
  }

  if (config.platform === 'darwin') {
    options.appBundleId = 'com.pigboypet.desktop';
    options.appCategoryType = 'public.app-category.entertainment';
  }

  await packager(options);
  console.log(`Built ${target} with Electron ${config.electronVersion}`);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
