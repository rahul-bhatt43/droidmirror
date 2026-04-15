'use strict';

// ── State ────────────────────────────────────────────────────
let devices = [];
let selectedDevice = null;
let isMirroring = false;

// ── DOM refs ─────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const deviceList     = $('device-list');
const deviceEmpty    = $('device-empty');
const startBtn       = $('start-btn');
const stopBtn        = $('stop-btn');
const refreshBtn     = $('refresh-btn');
const logBox         = $('log-box');
const clearLogBtn    = $('clear-log-btn');
const statusDot      = $('status-dot');
const statusText     = $('status-text');
const setupBanner    = $('setup-banner');
const setupBannerTxt = $('setup-banner-text');
const goSetupBtn     = $('go-setup-btn');

// ── Tab navigation ────────────────────────────────────────────
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    $(`tab-${tab}`)?.classList.add('active');
  });
});

// ── Window controls ────────────────────────────────────────────
$('btn-min').addEventListener('click', () => window.electronAPI.minimize());
$('btn-max').addEventListener('click', () => window.electronAPI.maximize());
$('btn-close').addEventListener('click', () => window.electronAPI.close());

// ── Titlebar drag (fallback) ────────────────────────────────────
// (handled by -webkit-app-region: drag in CSS)

// ── Status helpers ─────────────────────────────────────────────
function setStatus(state, label) {
  statusDot.className = 'status-dot ' + (state || '');
  statusText.textContent = label || 'Idle';
}

// ── Log helpers ────────────────────────────────────────────────
function appendLog(msg, type) {
  // remove hint
  const hint = logBox.querySelector('.log-hint');
  if (hint) hint.remove();

  const line = document.createElement('span');
  line.className = 'log-line' + (type ? ` ${type}` : '');
  line.textContent = msg.trim();
  logBox.appendChild(line);
  logBox.scrollTop = logBox.scrollHeight;
}

clearLogBtn.addEventListener('click', () => {
  logBox.innerHTML = '<span class="log-hint">Mirror activity will appear here…</span>';
});

// ── Device rendering ───────────────────────────────────────────
function renderDevices(devList) {
  // clear existing items (keep the empty div)
  deviceList.innerHTML = '';

  const usbDevices = devList.filter(d => d.connectionType === 'usb');

  if (devList.length === 0) {
    deviceList.innerHTML = `
      <div class="device-empty">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.3">
          <rect x="5" y="2" width="14" height="20" rx="2"/>
          <line x1="12" y1="18" x2="12.01" y2="18"/>
        </svg>
        <p>No devices connected</p>
        <small>Connect via USB or WiFi to start mirroring</small>
      </div>`;
    selectedDevice = null;
    startBtn.disabled = true;
    return;
  }

  devList.forEach(dev => {
    const isUsb = dev.connectionType === 'usb';
    const item = document.createElement('div');
    item.className = 'device-item' + (selectedDevice?.serial === dev.serial ? ' selected' : '');
    item.innerHTML = `
      <div class="device-icon">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <rect x="5" y="2" width="14" height="20" rx="2"/>
          <line x1="12" y1="18" x2="12.01" y2="18"/>
        </svg>
      </div>
      <div class="device-info">
        <div class="device-name">${dev.brand ? dev.brand + ' ' : ''}${dev.model}</div>
        <div class="device-serial">${dev.serial}</div>
      </div>
      <span class="device-badge ${isUsb ? 'usb' : 'wifi'}">${isUsb ? 'USB' : 'WiFi'}</span>
    `;
    item.addEventListener('click', () => {
      selectedDevice = dev;
      document.querySelectorAll('.device-item').forEach(el => el.classList.remove('selected'));
      item.classList.add('selected');
      startBtn.disabled = isMirroring;
    });
    deviceList.appendChild(item);
  });

  // auto-select if only one
  if (devList.length === 1 && !selectedDevice) {
    selectedDevice = devList[0];
    deviceList.querySelector('.device-item')?.classList.add('selected');
  }

  startBtn.disabled = !selectedDevice || isMirroring;
  updateWifiDeviceSelect(devList);
}

// ── WiFi device select ─────────────────────────────────────────
function updateWifiDeviceSelect(devList) {
  const sel = $('wifi-device-select');
  const current = sel.value;
  sel.innerHTML = '<option value="">Select USB device…</option>';
  devList.filter(d => d.connectionType === 'usb').forEach(dev => {
    const opt = document.createElement('option');
    opt.value = dev.serial;
    opt.textContent = `${dev.brand || ''} ${dev.model} (${dev.serial})`.trim();
    sel.appendChild(opt);
  });
  if (current) sel.value = current;

  // render wifi device list
  const wifiDevList = $('wifi-device-list');
  const wifiDevs = devList.filter(d => d.connectionType === 'wifi');
  if (wifiDevs.length === 0) {
    wifiDevList.innerHTML = `
      <div class="device-empty">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.3">
          <path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/>
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/>
        </svg>
        <p>No WiFi devices paired</p>
      </div>`;
    return;
  }
  wifiDevList.innerHTML = '';
  wifiDevs.forEach(dev => {
    const item = document.createElement('div');
    item.className = 'device-item';
    item.innerHTML = `
      <div class="device-icon" style="color:var(--accent2)">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M5 12.55a11 11 0 0 1 14.08 0"/>
          <path d="M1.42 9a16 16 0 0 1 21.16 0"/>
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/>
          <circle cx="12" cy="20" r="1" fill="currentColor"/>
        </svg>
      </div>
      <div class="device-info">
        <div class="device-name">${dev.model}</div>
        <div class="device-serial">${dev.serial}</div>
      </div>
      <span class="device-badge wifi">WiFi</span>
    `;
    item.addEventListener('click', () => {
      selectedDevice = dev;
      document.querySelectorAll('.device-item').forEach(el => el.classList.remove('selected'));
      item.classList.add('selected');
      // switch to mirror tab
      document.querySelector('[data-tab="mirror"]').click();
    });
    wifiDevList.appendChild(item);
  });
}

// ── Fetch & render devices ─────────────────────────────────────
async function refreshDevices() {
  try {
    const devs = await window.electronAPI.getDevices();
    devices = devs;
    renderDevices(devs);
  } catch (e) {
    appendLog('Failed to fetch devices: ' + e.message, 'err');
  }
}

refreshBtn.addEventListener('click', refreshDevices);

// ── Start / Stop ────────────────────────────────────────────────
startBtn.addEventListener('click', async () => {
  if (!selectedDevice) return;

  const options = {
    serial: selectedDevice.serial,
    bitrate: $('s-bitrate').value,
    maxFps: parseInt($('s-fps').value),
    maxSize: parseInt($('s-maxsize').value) || 0,
    stayAwake: $('opt-stay-awake').checked,
    turnScreenOff: $('opt-screen-off').checked,
    noAudio: $('opt-no-audio').checked,
    fullscreen: $('opt-fullscreen').checked,
    windowTitle: $('s-title').value || 'DroidMirror',
    rotation: parseInt($('s-rotation').value),
  };

  appendLog(`Starting mirror for ${selectedDevice.model}…`);
  await window.electronAPI.startMirror(options);
});

stopBtn.addEventListener('click', async () => {
  await window.electronAPI.stopMirror();
});

// ── scrcpy events ───────────────────────────────────────────────
window.electronAPI.onScrcpyStarted((data) => {
  isMirroring = true;
  startBtn.classList.add('hidden');
  stopBtn.classList.remove('hidden');
  setStatus('running', 'Live');
  appendLog('Mirror started!', 'ok');
});

window.electronAPI.onScrcpyStopped((data) => {
  isMirroring = false;
  startBtn.classList.remove('hidden');
  stopBtn.classList.add('hidden');
  startBtn.disabled = !selectedDevice;
  setStatus('', 'Idle');
  appendLog(`Mirror stopped (code ${data.code}).`);
});

window.electronAPI.onScrcpyError((msg) => {
  isMirroring = false;
  startBtn.classList.remove('hidden');
  stopBtn.classList.add('hidden');
  startBtn.disabled = !selectedDevice;
  setStatus('error', 'Error');
  appendLog('Error: ' + msg, 'err');
});

window.electronAPI.onScrcpyLog((msg) => {
  const lines = msg.split('\n').filter(l => l.trim());
  lines.forEach(l => {
    const isErr = /error|fail|denied/i.test(l);
    appendLog(l, isErr ? 'err' : '');
  });
});

// ── Device watcher ──────────────────────────────────────────────
window.electronAPI.onDevicesUpdated((devs) => {
  devices = devs;
  renderDevices(devs);
});

// ── WiFi ─────────────────────────────────────────────────────────
$('tcpip-btn').addEventListener('click', async () => {
  const serial = $('wifi-device-select').value;
  if (!serial) return;
  const res = await window.electronAPI.enableTcpip(serial, 5555);
  const msg = $('wifi-msg');
  if (res.success) {
    msg.className = 'msg-area ok';
    msg.textContent = '✓ TCP/IP mode enabled on port 5555. You can now unplug USB.';
    appendLog('TCP/IP enabled on ' + serial, 'ok');
  } else {
    msg.className = 'msg-area err';
    msg.textContent = '✗ ' + res.error;
  }
});

$('wifi-connect-btn').addEventListener('click', async () => {
  const ip = $('wifi-ip').value.trim();
  const port = parseInt($('wifi-port').value) || 5555;
  const msg = $('wifi-msg');
  if (!ip) { msg.className = 'msg-area err'; msg.textContent = 'Please enter an IP address.'; return; }
  msg.className = 'msg-area'; msg.textContent = 'Connecting…';
  const res = await window.electronAPI.connectWifi(ip, port);
  if (res.success) {
    msg.className = 'msg-area ok';
    msg.textContent = `✓ Connected to ${ip}:${port}`;
    appendLog(`WiFi connected: ${ip}:${port}`, 'ok');
    await refreshDevices();
  } else {
    msg.className = 'msg-area err';
    msg.textContent = '✗ ' + res.error;
  }
});

// ── NEW: Wireless Pairing (Android 11+) ─────────────────────────
$('pair-btn').addEventListener('click', async () => {
  const fullIp = $('pair-ip-full').value.trim();
  const code = $('pair-code').value.trim();
  const msg = $('pair-msg');

  if (!fullIp || !code) {
    msg.className = 'msg-area err';
    msg.textContent = 'Please fill in IP:Port and Pairing Code.';
    return;
  }

  // Split IP and Port if colon exists
  let ip, port;
  if (fullIp.includes(':')) {
    [ip, port] = fullIp.split(':');
  } else {
    msg.className = 'msg-area err';
    msg.textContent = 'Please use IP:Port format (e.g., 192.168.1.5:44321).';
    return;
  }

  msg.className = 'msg-area';
  msg.textContent = 'Pairing device… (Check log for details)';
  appendLog(`[Local] Starting pair-device IPC for ${ip}:${port}…`);

  try {
    const res = await window.electronAPI.pairDevice({ ip, port, code });
    appendLog(`[Local] IPC resolved: ${JSON.stringify(res)}`);

    if (res.success) {
      msg.className = 'msg-area ok';
      msg.textContent = '✓ Successfully paired!';
      appendLog('Device paired successfully!', 'ok');
      
      // Auto-fill connection fields (using IP from pairing)
      $('wifi-ip').value = ip;
      msg.innerHTML += '<br><small>Now enter the **Connection Port** (from main screen) below to connect.</small>';
    } else {
      msg.className = 'msg-area err';
      msg.textContent = '✗ Pairing failed. Verify IP:Port and Code.';
      appendLog('Pairing failed: ' + res.error, 'err');
    }
  } catch (err) {
    appendLog(`[Local] Error during IPC: ${err.message}`, 'err');
    msg.className = 'msg-area err';
    msg.textContent = '✗ Error calling pairing bridge.';
  }
});

// QR Modal logic
$('show-qr-btn').addEventListener('click', async () => {
  const modal = $('qr-modal');
  const img = $('qr-img');
  const loading = $('qr-loading');
  const code = Math.floor(100000 + Math.random() * 900000).toString(); // random 6 digits
  
  // Update the pairing code field with the one from QR
  $('pair-code').value = code;
  
  // Standard ADB QR format: WIFI:T:ADB;S:DroidMirror;P:[code];;
  const qrData = `WIFI:T:ADB;S:DroidMirror;P:${code};;`;
  
  modal.classList.remove('hidden');
  img.style.display = 'none';
  loading.style.display = 'block';
  loading.textContent = 'Generating locally...';
  
  try {
    const dataUrl = await window.electronAPI.generateQR(qrData);
    loading.style.display = 'none';
    img.src = dataUrl;
    img.style.display = 'block';
    appendLog(`QR Code generated with pairing code: ${code}`, 'ok');
  } catch (e) {
    loading.textContent = 'Failed to generate QR: ' + e.message;
    appendLog('QR Error: ' + e.message, 'err');
  }
});

$('close-qr-btn').addEventListener('click', () => {
  $('qr-modal').classList.add('hidden');
});

// ── Settings slider ─────────────────────────────────────────────
$('s-maxsize').addEventListener('input', function() {
  $('s-maxsize-val').textContent = this.value === '0' ? 'Native' : this.value + 'p';
});

// ── Setup check ─────────────────────────────────────────────────
async function runSetupCheck() {
  const res = await window.electronAPI.checkAdb();

  const adbItem  = $('chk-adb');
  const scrcItem = $('chk-scrcpy');

  const setChk = (item, pathEl, ok, pathStr) => {
    item.querySelector('.chk-icon').textContent = ok ? '✓' : '✗';
    item.querySelector('.chk-icon').className = 'chk-icon ' + (ok ? 'ok' : 'fail');
    pathEl.textContent = pathStr;
  };

  setChk(adbItem,  $('chk-adb-path'),    res.adb,    res.adbPath);
  setChk(scrcItem, $('chk-scrcpy-path'), res.scrcpy, res.scrcpyPath);

  const missing = [];
  if (!res.adb)    missing.push('adb.exe');
  if (!res.scrcpy) missing.push('scrcpy.exe');

  if (missing.length > 0) {
    setupBanner.style.display = 'flex';
    setupBannerTxt.textContent = `Missing: ${missing.join(', ')}. See Setup tab.`;
  } else {
    setupBanner.style.display = 'none';
  }
}

$('recheck-btn').addEventListener('click', runSetupCheck);
$('open-bin-btn').addEventListener('click', () => window.electronAPI.openBinFolder());
goSetupBtn.addEventListener('click', () => document.querySelector('[data-tab="setup"]').click());

// ── Init ────────────────────────────────────────────────────────
(async () => {
  await runSetupCheck();
  await refreshDevices();
})();
