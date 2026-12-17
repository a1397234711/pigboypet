const { app, BrowserWindow, ipcMain, screen, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');

const APP_ID = 'PigBoyPet.DesktopPet';
const DEFAULT_PET_SIZE = 220;
const MIN_PET_SIZE = 160;
const MAX_PET_SIZE = 300;

let win = null;
let quitting = false;
let hook = null;
let hookListenersAttached = false;
let hookStarted = false;
const pressedKeys = new Set();
let hookStatus = { ok: false, message: '后台键鼠监听尚未启动' };
let networkBlockInstalled = false;
let autoStartEnabled = false;
let visibilityTimer = null;

if (process.env.PIGBOYPET_USER_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.PIGBOYPET_USER_DATA_DIR));
}

function writeLog(line) {
  try {
    const logDir = app.getPath('userData');
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(
      path.join(logDir, 'app.log'),
      `[${new Date().toISOString()}] ${line}\n`,
      'utf8'
    );
  } catch (_) {}
}

function quitApp() {
  if (quitting) return;
  quitting = true;

  if (win && !win.isDestroyed()) win.hide();
  app.quit();

  // Make sure a stalled renderer can never leave a frameless app running.
  const forceExit = setTimeout(() => app.exit(0), 1500);
  forceExit.unref();
}

function isTrustedSender(event) {
  return Boolean(
    win &&
    !win.isDestroyed() &&
    event.sender.id === win.webContents.id
  );
}

function sendHookStatus() {
  if (win && !win.isDestroyed()) {
    win.webContents.send('hook-status', hookStatus);
  }
}

function sendAutoStartStatus() {
  if (win && !win.isDestroyed()) {
    win.webContents.send('auto-start-status', autoStartEnabled);
  }
}

function readAutoStartStatus() {
  try {
    autoStartEnabled = Boolean(app.getLoginItemSettings().openAtLogin);
  } catch (_) {
    autoStartEnabled = false;
  }
}

function setAutoStart(enabled) {
  if (!app.isPackaged) {
    autoStartEnabled = false;
    sendAutoStartStatus();
    return;
  }

  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      path: process.execPath,
      args: []
    });
    readAutoStartStatus();
  } catch (error) {
    writeLog(`auto-start update failed: ${error}`);
    readAutoStartStatus();
  }
  sendAutoStartStatus();
}

function syncAutoStartPath() {
  readAutoStartStatus();
  if (autoStartEnabled) setAutoStart(true);
}

function installNetworkIsolation(session) {
  if (networkBlockInstalled) return;
  networkBlockInstalled = true;

  session.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_details, callback) => callback({ cancel: true })
  );
}

function setupGlobalHook() {
  try {
    const { uIOhook, UiohookKey } = require('uiohook-napi');
    if (!hookListenersAttached) {
      const codeToName = {};
      for (const [name, code] of Object.entries(UiohookKey)) codeToName[code] = name;

      let lastKey = { code: 0, time: 0 };
      let lastMove = 0;

      uIOhook.on('keydown', (event) => {
        if (!win || win.isDestroyed()) return;
        if (pressedKeys.has(event.keycode)) return;
        pressedKeys.add(event.keycode);

        const now = Date.now();
        if (lastKey.code === event.keycode && now - lastKey.time < 70) return;
        lastKey = { code: event.keycode, time: now };

        win.webContents.send('global-keydown', {
          name: codeToName[event.keycode] || '',
          keycode: event.keycode
        });
      });

      uIOhook.on('keyup', (event) => {
        pressedKeys.delete(event.keycode);
      });

      uIOhook.on('mousedown', () => {
        if (!win || win.isDestroyed()) return;
        win.webContents.send('global-mousedown');
      });

      uIOhook.on('mousemove', () => {
        if (!win || win.isDestroyed()) return;

        const now = Date.now();
        if (now - lastMove < 70) return;
        lastMove = now;
        win.webContents.send('global-mousemove');
      });

      hookListenersAttached = true;
    }

    if (!hookStarted) {
      uIOhook.start();
      hookStarted = true;
    }
    hook = uIOhook;
    hookStatus = { ok: true, enabled: true, message: '后台键鼠监听已开启' };
    writeLog('global input hook started');
  } catch (error) {
    hook = null;
    hookStatus = {
      ok: false,
      enabled: false,
      message: `后台键鼠监听不可用：${String((error && error.message) || error)}`
    };
    writeLog(hookStatus.message);
  }

  sendHookStatus();
}

function stopGlobalHook() {
  if (!hook) return;
  try { hook.stop(); } catch (_) {}
  hook = null;
  hookStarted = false;
}

function windowSizeForPet(petSize) {
  return {
    width: Math.round(petSize + 80),
    height: Math.round(petSize + 100)
  };
}

function placeBottomRight(width, height) {
  const area = screen.getPrimaryDisplay().workArea;
  win.setBounds({
    width,
    height,
    x: area.x + area.width - width - 20,
    y: area.y + area.height - height - 20
  });
}

function hasVisibleArea(bounds) {
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    const width = Math.max(0, Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x));
    const height = Math.max(0, Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y));
    return width >= 24 && height >= 24;
  });
}

function keepPetVisible() {
  if (quitting || !win || win.isDestroyed()) return;

  try {
    if (!hasVisibleArea(win.getBounds())) {
      const bounds = win.getBounds();
      placeBottomRight(bounds.width, bounds.height);
    }
    if (!win.isVisible()) win.showInactive();
    win.setAlwaysOnTop(true, 'screen-saver');
    win.moveTop();
  } catch (error) {
    writeLog(`keep-visible failed: ${error}`);
  }
}

function startVisibilityGuard() {
  if (visibilityTimer) clearInterval(visibilityTimer);
  visibilityTimer = setInterval(keepPetVisible, 2500);
  visibilityTimer.unref();
}

function installIpcHandlers() {
  ipcMain.on('pet:close', (event) => {
    if (isTrustedSender(event)) quitApp();
  });

  ipcMain.on('pet:set-interactive', (event, interactive) => {
    if (!isTrustedSender(event) || !win || win.isDestroyed()) return;
    win.setIgnoreMouseEvents(!interactive, { forward: true });
  });

  ipcMain.on('pet:set-auto-start', (event, enabled) => {
    if (!isTrustedSender(event)) return;
    setAutoStart(Boolean(enabled));
  });

  ipcMain.on('pet:move-window', (event, delta) => {
    if (!isTrustedSender(event) || !win || win.isDestroyed()) return;

    const dx = Math.round(Number(delta && delta.dx));
    const dy = Math.round(Number(delta && delta.dy));
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    if (dx === 0 && dy === 0) return;

    const [x, y] = win.getPosition();
    win.setPosition(x + dx, y + dy, false);
  });

  ipcMain.on('pet:resize-window', (event, petSize) => {
    if (!isTrustedSender(event) || !win || win.isDestroyed()) return;

    const parsed = Number(petSize);
    if (!Number.isFinite(parsed)) return;

    const size = Math.max(MIN_PET_SIZE, Math.min(MAX_PET_SIZE, Math.round(parsed)));
    const next = windowSizeForPet(size);
    const current = win.getBounds();
    const right = current.x + current.width;
    const bottom = current.y + current.height;
    const display = screen.getDisplayMatching(current);
    const area = display.workArea;

    const x = Math.max(
      area.x,
      Math.min(right - next.width, area.x + area.width - next.width)
    );
    const y = Math.max(
      area.y,
      Math.min(bottom - next.height, area.y + area.height - next.height)
    );

    win.setBounds({ x, y, ...next }, true);
  });
}

function createWindow() {
  const initialSize = windowSizeForPet(DEFAULT_PET_SIZE);

  win = new BrowserWindow({
    ...initialSize,
    ...(process.platform === 'darwin' ? { type: 'panel' } : {}),
    ...(process.platform === 'win32' ? { skipTaskbar: true } : {}),
    transparent: true,
    frame: false,
    resizable: false,
    fullscreenable: false,
    maximizable: false,
    minimizable: false,
    alwaysOnTop: true,
    focusable: true,
    hasShadow: false,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: false,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  if (process.platform === 'darwin') {
    win.setAlwaysOnTop(true, 'floating');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setHiddenInMissionControl(true);
  }

  placeBottomRight(initialSize.width, initialSize.height);
  win.setMenuBarVisibility(false);

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-attach-webview', (event) => event.preventDefault());
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  installNetworkIsolation(win.webContents.session);
  win.webContents.session.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false)
  );

  win.once('ready-to-show', () => {
    if (win && !win.isDestroyed()) {
      win.setIgnoreMouseEvents(true, { forward: true });
      win.setAlwaysOnTop(true, 'screen-saver');
      win.showInactive();
      setImmediate(keepPetVisible);
    }
  });

  win.webContents.on('did-finish-load', () => {
    sendHookStatus();
    sendAutoStartStatus();
    win.webContents.executeJavaScript('typeof window.petHook')
      .then((type) => writeLog(`renderer bridge: ${type}`))
      .catch((error) => writeLog(`renderer bridge check failed: ${error}`));
  });

  win.on('closed', () => {
    win = null;
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    writeLog(`renderer gone: ${details.reason} (${details.exitCode})`);
    quitApp();
  });

  win.loadFile('renderer.html');
  startVisibilityGuard();
}

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

  app.on('second-instance', () => {
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });

  app.whenReady().then(() => {
    installIpcHandlers();
    syncAutoStartPath();
    setupGlobalHook();
    createWindow();
    screen.on('display-metrics-changed', keepPetVisible);
    powerMonitor.on('resume', keepPetVisible);
    powerMonitor.on('unlock-screen', keepPetVisible);
    if (process.platform === 'darwin' && app.dock) app.dock.hide();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('before-quit', () => {
  quitting = true;
  if (visibilityTimer) clearInterval(visibilityTimer);
  visibilityTimer = null;
  stopGlobalHook();
});

app.on('window-all-closed', () => {
  app.quit();
});
