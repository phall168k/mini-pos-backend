// Publish the static files referenced by Nest's Swagger UI under /api/docs/.
// swagger-ui-init.js stays in Nest because it contains the generated API spec.
const fs = require('node:fs');
const path = require('node:path');

const destination = path.join(process.cwd(), 'public', 'api', 'docs');
fs.mkdirSync(destination, { recursive: true });

for (const file of [
  'swagger-ui.css',
  'swagger-ui-bundle.js',
  'swagger-ui-standalone-preset.js',
  'favicon-16x16.png',
  'favicon-32x32.png',
]) {
  fs.copyFileSync(require.resolve(`swagger-ui-dist/${file}`), path.join(destination, file));
}
