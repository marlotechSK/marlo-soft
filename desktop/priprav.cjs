// Skopíruje zostavenú webovú aplikáciu (app/dist) do desktopovej verzie.
const fs = require('node:fs');
const path = require('node:path');
const ciel = path.join(__dirname, 'dist');
fs.rmSync(ciel, { recursive: true, force: true });
fs.cpSync(path.join(__dirname, '..', 'app', 'dist'), ciel, { recursive: true });
fs.rmSync(path.join(ciel, 'api'), { recursive: true, force: true }); // PHP server sa do .exe nedáva
fs.copyFileSync(path.join(__dirname, '..', 'app', 'public', 'icon-512.png'), path.join(__dirname, 'icon.png'));
console.log('Pripravené:', ciel);
