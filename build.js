'use strict';
// Setzt die Teile aus src/ zu der einen Datei zusammen, die Tampermonkey lädt.
//   node build.js          schreibt sfautorefreshhighlights.user.js
//   node build.js --check  prüft nur, ob sie zu src/ passt
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, 'src'), out = path.join(__dirname, 'sfautorefreshhighlights.user.js');
const code = fs.readdirSync(src).filter(f => f.endsWith('.js')).sort().map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('');
const inHeader = (code.match(/^\/\/ @version\s+(\S+)/m) || [])[1], inCode = (code.match(/const VERSION = '([^']+)'/) || [])[1];
if (!inHeader || inHeader !== inCode) { console.error(`Versionen passen nicht zusammen: @version ${inHeader}, VERSION ${inCode}`); process.exit(1); }
if (process.argv.includes('--check')) {
  if (fs.readFileSync(out, 'utf8') !== code) { console.error('Die fertige Datei passt nicht zu src/. Bitte „npm run build" ausführen.'); process.exit(1); }
  console.log('In Ordnung, Version ' + inCode);
} else { fs.writeFileSync(out, code); console.log('Geschrieben, Version ' + inCode); }
