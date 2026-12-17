// Marlo-Soft pre Windows: tá istá aplikácia ako na webe, ale súbory sú v počítači,
// takže ide aj bez internetu. Údaje sa ukladajú v počítači (IndexedDB) a keď je
// internet a obsluha je prihlásená na server, samy sa zosynchronizujú.
const { app, BrowserWindow, Menu, net, protocol, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SERVER = 'https://palenica.marlotech.eu';
const SCHEMA = 'app';
const HOST = 'marlo';
const KOREN = path.join(__dirname, 'dist');

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEMA, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

function json(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function obsluz(req) {
  const url = new URL(req.url);
  // Volania servera (api/) idú cez aplikáciu na palenica.marlotech.eu, aby nevadilo CORS.
  if (url.pathname.startsWith('/api/')) {
    try {
      const headers = new Headers(req.headers);
      headers.delete('origin');
      const metoda = req.method;
      const body = metoda === 'GET' || metoda === 'HEAD' ? undefined : await req.arrayBuffer();
      return await net.fetch(SERVER + url.pathname + url.search, { method: metoda, headers, body, bypassCustomProtocolHandlers: true });
    } catch {
      return json(503, { chyba: 'Bez internetu. Údaje sú uložené v počítači a odošlú sa neskôr.' });
    }
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const subor = path.normalize(path.join(KOREN, rel));
  if (!subor.startsWith(KOREN)) return new Response('Nenájdené', { status: 404 });
  // Service worker v desktopovej verzii netreba, súbory sú v počítači.
  if (rel === '/registerSW.js') return new Response('', { headers: { 'Content-Type': 'text/javascript' } });
  return net.fetch(pathToFileURL(subor).toString());
}

function otvorOkno() {
  const okno = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: '#f5f2ec',
    title: 'Marlo-Soft',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: true },
  });
  okno.once('ready-to-show', () => {
    okno.maximize();
    okno.show();
  });
  // Odkazy von (napr. na web) otvoriť v prehliadači, nie v aplikácii.
  okno.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  okno.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${SCHEMA}://${HOST}/`)) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });
  okno.webContents.session.setSpellCheckerLanguages(['sk']);
  okno.loadURL(`${SCHEMA}://${HOST}/index.html`);
  return okno;
}

app.on('second-instance', () => {
  const [okno] = BrowserWindow.getAllWindows();
  if (okno) {
    if (okno.isMinimized()) okno.restore();
    okno.focus();
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle(SCHEMA, obsluz);
  otvorOkno();
});

app.on('window-all-closed', () => app.quit());
