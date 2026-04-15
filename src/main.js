const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const { spawn, exec } = require('child_process');
const os = require('os');
const fs = require('fs');
const QRCode = require('qrcode');

let mainWindow;
let scrcpyProcess = null;
let adbWatchInterval = null;

// ─── Resolve binary paths ────────────────────────────────────────────────────
function getBinDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'bin');
  }
  return path.join(__dirname, '..', 'bin');
}

function getAdbPath() {
  return path.join(getBinDir(), 'adb.exe');
}

function getScrcpyPath() {
  return path.join(getBinDir(), 'scrcpy.exe');
}

// ─── Window ──────────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 680,
    minWidth: 800,
    minHeight: 580,
    frame: false,
    transparent: false,
    backgroundColor: '#0f0f13',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    stopScrcpy();
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  startAdbWatch();
});

app.on('window-all-closed', () => {
  stopScrcpy();
  stopAdbWatch();
  app.quit();
});

// ─── ADB helpers ────────────────────────────────────────────────────────────
function runAdb(args) {
  return new Promise((resolve, reject) => {
    const adb = getAdbPath();
    if (!fs.existsSync(adb)) {
      return reject(new Error('adb.exe not found in bin/. Please add ADB to the bin folder.'));
    }
    exec(`"${adb}" ${args}`, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      resolve(stdout.trim());
    });
  });
}

async function getConnectedDevices() {
  try {
    const output = await runAdb('devices -l');
    const lines = output.split('\n').slice(1);
    const devicePromises = lines.map(async (line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('*')) return null;
      const parts = trimmed.split(/\s+/);
      if (parts.length < 2 || parts[1] !== 'device') return null;
      
      const serial = parts[0];
      const [model, brand] = await Promise.all([
        runAdb(`-s ${serial} shell getprop ro.product.model`).catch(() => serial),
        runAdb(`-s ${serial} shell getprop ro.product.brand`).catch(() => ''),
      ]);

      const connectionType = serial.includes(':') ? 'wifi' : 'usb';
      return { serial, state: 'device', model: model.trim(), brand: brand.trim(), connectionType };
    });

    const results = await Promise.all(devicePromises);
    return results.filter(d => d !== null);
  } catch (e) {
    return [];
  }
}

// ─── ADB device watcher ──────────────────────────────────────────────────────
function startAdbWatch() {
  let lastDeviceList = '';
  adbWatchInterval = setInterval(async () => {
    const devices = await getConnectedDevices();
    const key = JSON.stringify(devices);
    if (key !== lastDeviceList) {
      lastDeviceList = key;
      if (mainWindow) mainWindow.webContents.send('devices-updated', devices);
    }
  }, 2000);
}

function stopAdbWatch() {
  if (adbWatchInterval) {
    clearInterval(adbWatchInterval);
    adbWatchInterval = null;
  }
}

// ─── scrcpy ─────────────────────────────────────────────────────────────────
function startScrcpy(options = {}) {
  const {
    serial,
    maxSize = 0,
    bitrate = '8M',
    maxFps = 60,
    stayAwake = true,
    turnScreenOff = false,
    noAudio = false,
    fullscreen = false,
    windowTitle = 'DroidMirror',
    rotation = 0,
  } = options;

  stopScrcpy(); // kill any existing session

  const scrcpy = getScrcpyPath();
  if (!fs.existsSync(scrcpy)) {
    if (mainWindow) mainWindow.webContents.send('scrcpy-error', 'scrcpy.exe not found in bin/. Please add scrcpy to the bin folder.');
    return;
  }

  const args = [];
  if (serial) args.push('-s', serial);
  if (maxSize > 0) args.push('--max-size', String(maxSize));
  args.push('--video-bit-rate', bitrate);
  args.push('--max-fps', String(maxFps));
  if (stayAwake) args.push('--stay-awake');
  if (turnScreenOff) args.push('--turn-screen-off');
  if (noAudio) args.push('--no-audio');
  if (fullscreen) args.push('--fullscreen');
  if (windowTitle) args.push('--window-title', windowTitle);
  if (rotation) args.push('--rotation', String(rotation));

  scrcpyProcess = spawn(`"${scrcpy}"`, args, {
    shell: true,
    detached: false,
  });

  if (mainWindow) mainWindow.webContents.send('scrcpy-started', { serial });

  scrcpyProcess.stdout.on('data', (data) => {
    if (mainWindow) mainWindow.webContents.send('scrcpy-log', data.toString());
  });

  scrcpyProcess.stderr.on('data', (data) => {
    const msg = data.toString();
    if (mainWindow) mainWindow.webContents.send('scrcpy-log', msg);
  });

  scrcpyProcess.on('close', (code) => {
    scrcpyProcess = null;
    if (mainWindow) mainWindow.webContents.send('scrcpy-stopped', { code });
  });

  scrcpyProcess.on('error', (err) => {
    scrcpyProcess = null;
    if (mainWindow) mainWindow.webContents.send('scrcpy-error', err.message);
  });
}

function stopScrcpy() {
  if (scrcpyProcess) {
    try { scrcpyProcess.kill(); } catch (_) {}
    scrcpyProcess = null;
  }
}

// ─── WiFi connect via TCP/IP ─────────────────────────────────────────────────
async function connectWifi(ip, port = 5555) {
  try {
    await runAdb(`connect ${ip}:${port}`);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function enableTcpip(serial, port = 5555) {
  try {
    await runAdb(`-s ${serial} tcpip ${port}`);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function pairDevice(ip, port, code) {
  return new Promise((resolve) => {
    const adb = getAdbPath();
    if (!fs.existsSync(adb)) {
      return resolve({ success: false, error: 'adb.exe not found' });
    }

    if (mainWindow) mainWindow.webContents.send('scrcpy-log', `[Pair] Starting: ${ip}:${port} with code ${code}`);

    const child = spawn(adb, ['pair', `${ip}:${port}`, code]);

    let output = '';
    const timeout = setTimeout(() => {
      try { child.kill(); } catch (e) {}
      resolve({ success: false, error: 'Timed out (30s). Verify IP and Pairing Port.' });
    }, 30000);

    child.stdout.on('data', (data) => {
      const msg = data.toString();
      output += msg;
      if (mainWindow) mainWindow.webContents.send('scrcpy-log', `[ADB Out] ${msg}`);
    });

    child.stderr.on('data', (data) => {
      const msg = data.toString();
      output += msg;
      if (mainWindow) mainWindow.webContents.send('scrcpy-log', `[ADB Err] ${msg}`);
    });

    child.on('close', (exitCode) => {
      clearTimeout(timeout);
      if (output.toLowerCase().includes('successfully paired')) {
        resolve({ success: true, output });
      } else {
        resolve({ success: false, error: output.trim() || `Exited with code ${exitCode}` });
      }
    });

    child.on('error', (err) => {
      clearTimeout(timeout);
      resolve({ success: false, error: `Launch Error: ${err.message}` });
    });
  });
}

// ─── IPC handlers ────────────────────────────────────────────────────────────
ipcMain.handle('get-devices', async () => {
  return await getConnectedDevices();
});

ipcMain.handle('start-mirror', async (event, options) => {
  startScrcpy(options);
  return { success: true };
});

ipcMain.handle('stop-mirror', async () => {
  stopScrcpy();
  return { success: true };
});

ipcMain.handle('connect-wifi', async (event, { ip, port }) => {
  return await connectWifi(ip, port);
});

ipcMain.handle('enable-tcpip', async (event, { serial, port }) => {
  return await enableTcpip(serial, port);
});

ipcMain.handle('pair-device', async (event, { ip, port, code }) => {
  return await pairDevice(ip, port, code);
});

ipcMain.handle('generate-qr', async (event, data) => {
  try {
    return await QRCode.toDataURL(data, {
      color: {
        dark: '#00e5ff',
        light: '#16161e'
      },
      margin: 1,
      width: 200
    });
  } catch (err) {
    throw err;
  }
});

ipcMain.handle('check-adb', async () => {
  const adbPath = getAdbPath();
  const scrcpyPath = getScrcpyPath();
  return {
    adb: fs.existsSync(adbPath),
    scrcpy: fs.existsSync(scrcpyPath),
    adbPath,
    scrcpyPath,
    binDir: getBinDir(),
  };
});

ipcMain.handle('open-bin-folder', async () => {
  const binDir = getBinDir();
  if (!fs.existsSync(binDir)) fs.mkdirSync(binDir, { recursive: true });
  shell.openPath(binDir);
});

ipcMain.handle('adb-command', async (event, { args }) => {
  try {
    const out = await runAdb(args);
    return { success: true, output: out };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// Window controls
ipcMain.on('window-minimize', () => mainWindow?.minimize());
ipcMain.on('window-maximize', () => {
  if (mainWindow?.isMaximized()) mainWindow.unmaximize();
  else mainWindow?.maximize();
});
ipcMain.on('window-close', () => mainWindow?.close());
