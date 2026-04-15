# DroidMirror

**Mirror and control your Android phone from Windows — USB first, WiFi optional.**

Built with Electron + scrcpy. Zero cloud. Everything runs locally.

---

## ⚡ Quick Start

### 1. Install Node.js
Download from https://nodejs.org (v18+ recommended)

### 2. Install app dependencies
```bash
npm install
```

### 3. Add scrcpy + ADB to the `bin/` folder

Download the latest scrcpy Windows release from:
👉 https://github.com/Genymobile/scrcpy/releases

Grab `scrcpy-win64-vX.X.zip`, extract it, and copy **all files** into the `bin/` folder:
- `scrcpy.exe`
- `adb.exe`
- `scrcpy-server`
- All `.dll` files

### 4. Enable USB Debugging on your Android phone
- Settings → About Phone → tap **Build Number** 7 times
- Settings → **Developer Options** → turn on **USB Debugging**

### 5. Connect and run
```bash
npm start
```

Connect your phone via USB, approve the RSA fingerprint prompt on your phone, then hit **Start Mirroring** in the app.

---

## 🎮 Controls (while mirroring)

| Action | Shortcut |
|--------|----------|
| Home | `Ctrl+H` |
| Back | `Ctrl+B` |
| App switcher | `Ctrl+S` |
| Notifications | `Ctrl+N` |
| Power | `Ctrl+P` |
| Toggle fullscreen | `Ctrl+F` |
| Tap | Mouse click |
| Swipe | Mouse drag |
| Scroll | Scroll wheel |
| Pinch/zoom | Right-click drag |
| Type text | Just type (keyboard forwarded) |

---

## 📶 WiFi Mirroring (same hotspot)

1. Connect via USB first
2. Go to **WiFi** tab → select your device → click **Enable TCP/IP**
3. Go to your phone: **Settings → About Phone → Status → IP Address**
4. Enter the IP in the WiFi tab and click **Connect**
5. Unplug USB — you're wireless!

---

## 🏗️ Project Structure

```
droidmirror/
├── bin/              ← Place scrcpy.exe + adb.exe + DLLs here
├── src/
│   ├── main.js       ← Electron main process (ADB + scrcpy control)
│   ├── preload.js    ← Secure IPC bridge
│   └── renderer/
│       ├── index.html
│       ├── style.css
│       └── app.js
├── assets/           ← App icons
└── package.json
```

---

## 📦 Build a distributable .exe

```bash
npm run build
```

Output will be in the `dist/` folder as an NSIS installer.

> **Note:** The `bin/` folder (with scrcpy + adb) is automatically bundled into the installer via `extraResources` in `package.json`.

---

## 🔧 Requirements

- Windows 10/11 (64-bit)
- Node.js 18+
- Android phone with USB Debugging enabled
- Android 5.0+ (API 21+)

---

## 🙏 Credits

- [scrcpy](https://github.com/Genymobile/scrcpy) by Genymobile — the magic engine behind it all
- [Electron](https://www.electronjs.org/)
