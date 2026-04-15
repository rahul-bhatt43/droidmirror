const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Device management
  getDevices: () => ipcRenderer.invoke('get-devices'),
  onDevicesUpdated: (cb) => ipcRenderer.on('devices-updated', (_, data) => cb(data)),

  // Mirror control
  startMirror: (options) => ipcRenderer.invoke('start-mirror', options),
  stopMirror: () => ipcRenderer.invoke('stop-mirror'),

  // scrcpy events
  onScrcpyStarted: (cb) => ipcRenderer.on('scrcpy-started', (_, data) => cb(data)),
  onScrcpyStopped: (cb) => ipcRenderer.on('scrcpy-stopped', (_, data) => cb(data)),
  onScrcpyError: (cb) => ipcRenderer.on('scrcpy-error', (_, msg) => cb(msg)),
  onScrcpyLog: (cb) => ipcRenderer.on('scrcpy-log', (_, msg) => cb(msg)),

  // WiFi
  connectWifi: (ip, port) => ipcRenderer.invoke('connect-wifi', { ip, port }),
  enableTcpip: (serial, port) => ipcRenderer.invoke('enable-tcpip', { serial, port }),
  pairDevice: ({ ip, port, code }) => ipcRenderer.invoke('pair-device', { ip, port, code }),
  generateQR: (data) => ipcRenderer.invoke('generate-qr', data),

  // Setup
  checkAdb: () => ipcRenderer.invoke('check-adb'),
  openBinFolder: () => ipcRenderer.invoke('open-bin-folder'),
  adbCommand: (args) => ipcRenderer.invoke('adb-command', { args }),

  // Window controls
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
});
