const { contextBridge, ipcRenderer } = require('electron');

function moveWindow(delta) {
  const dx = Number(delta && delta.dx);
  const dy = Number(delta && delta.dy);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
  ipcRenderer.send('pet:move-window', { dx, dy });
}

function resizeWindow(petSize) {
  const size = Number(petSize);
  if (!Number.isFinite(size)) return;
  ipcRenderer.send('pet:resize-window', size);
}

function closePet() {
  ipcRenderer.send('pet:close');
}

function setInteractive(interactive) {
  ipcRenderer.send('pet:set-interactive', Boolean(interactive));
}

function setAutoStart(enabled) {
  ipcRenderer.send('pet:set-auto-start', Boolean(enabled));
}

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('petHook', {
  moveWindow,
  resizeWindow,
  close: closePet,
  setInteractive,
  setAutoStart,
  onKeydown: (callback) => subscribe('global-keydown', callback),
  onMousedown: (callback) => subscribe('global-mousedown', callback),
  onMousemove: (callback) => subscribe('global-mousemove', callback),
  onHookStatus: (callback) => subscribe('hook-status', callback),
  onAutoStartStatus: (callback) => subscribe('auto-start-status', callback)
});
