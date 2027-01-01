const { app, BrowserWindow, session, shell, systemPreferences } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Enable Chromium Web Speech API support flags in Electron desktop builds
app.commandLine.appendSwitch('enable-features', 'WebSpeechAPI');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const DIST_DIR = path.join(__dirname, '..', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

let localServer = null;

function startLocalBundleServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let pathname = decodeURIComponent(reqUrl.pathname || '/');
        if (pathname === '/') pathname = '/index.html';

        const candidate = path.normalize(path.join(DIST_DIR, pathname));
        const isSafe =
          candidate === DIST_DIR || candidate.startsWith(DIST_DIR + path.sep);

        let filePath = isSafe ? candidate : path.join(DIST_DIR, 'index.html');

        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          // SPA fallback for client routes
          if (!path.extname(pathname)) {
            filePath = path.join(DIST_DIR, 'index.html');
          } else {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not found');
            return;
          }
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const data = fs.readFileSync(filePath);
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000',
        });
        res.end(data);
      } catch {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Internal error');
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        resolve({ server, port: addr.port });
      } else {
        reject(new Error('Failed to bind local loopback server'));
      }
    });
  });
}

function createWindow(port) {
  const preferredIcon =
    process.platform === 'win32'
      ? path.join(DIST_DIR, 'favicon.ico')
      : path.join(DIST_DIR, 'pwa-512x512.png');
  const iconPath = fs.existsSync(preferredIcon)
    ? preferredIcon
    : path.join(DIST_DIR, 'pwa-512x512.png');

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 560,
    title: 'Quranim',
    backgroundColor: '#141414',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Open external links in system browser instead of navigating away from bundled app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://127.0.0.1')) return { action: 'allow' };
    shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });

  win.loadURL(`http://127.0.0.1:${port}/`);
}

app.whenReady().then(async () => {
  // On macOS, explicitly trigger system microphone access dialog when needed
  if (process.platform === 'darwin' && typeof systemPreferences.askForMediaAccess === 'function') {
    try {
      await systemPreferences.askForMediaAccess('microphone');
    } catch {
      // Ignore if denied or unavailable in headless environment
    }
  }

  // Automatically allow microphone access for Quran recitation & Taklit studio
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    if (
      permission === 'media' ||
      permission === 'audioCapture' ||
      permission === 'notifications' ||
      permission === 'speech-recognition'
    ) {
      return true;
    }
    return false;
  });

  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    if (
      permission === 'media' ||
      permission === 'audioCapture' ||
      permission === 'notifications' ||
      permission === 'speech-recognition'
    ) {
      callback(true);
      return;
    }
    callback(false);
  });

  const started = await startLocalBundleServer();
  localServer = started.server;
  createWindow(started.port);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(started.port);
    }
  });
});

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
    localServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
