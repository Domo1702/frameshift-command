// Keep automated browser output out of committed design/reference screenshots.
const fs = require('node:fs'),
  path = require('node:path');
const original = fs.promises.writeFile.bind(fs.promises);
fs.promises.writeFile = async function (file, ...args) {
  const name = String(file).replaceAll('\\', '/'),
    marker = 'docs/screenshots/';
  const at = name.indexOf(marker);
  if (at >= 0 && name.endsWith('.png')) {
    const root = path.resolve('.tools/qa-browser-output') + path.sep;
    const destination = path.resolve(root, name.slice(at + marker.length));
    if (!destination.startsWith(root)) throw Error('Unexpected QA output path');
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    return original(destination, ...args);
  }
  return original(file, ...args);
};
require('node:module').syncBuiltinESMExports();
