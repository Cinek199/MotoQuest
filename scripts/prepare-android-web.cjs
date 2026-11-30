// Czysci eksport statyczny z plikow, ktore nie powinny trafic do APK
// (stare APK do pobrania, service worker PWA).
const fs = require("fs");
const path = require("path");

const out = path.resolve(__dirname, "..", "out");

if (!fs.existsSync(path.join(out, "index.html"))) {
  console.error("Brak out/index.html - uruchom najpierw `next build`.");
  process.exit(1);
}

const remove = ["downloads", "sw.js", "sw.js.map"];
for (const name of fs.readdirSync(out)) {
  if (remove.includes(name) || /^workbox-.*\.js(\.map)?$/.test(name) || /^fallback-.*\.js$/.test(name)) {
    fs.rmSync(path.join(out, name), { recursive: true, force: true });
    console.log(`usunieto z APK: ${name}`);
  }
}
