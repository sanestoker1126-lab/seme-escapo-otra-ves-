import { cp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = resolve(root, 'dist');

await mkdir(dist, { recursive: true });

// El runtime actual usa scripts clásicos y rutas de assets dinámicas.
// Se copian hasta completar la migración a módulos ES.
for (const directory of ['js', 'assets', 'css']) {
  await cp(resolve(root, directory), resolve(dist, directory), { recursive: true, force: true });
}

for (const file of ['sw.js', 'zona_cero.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png']) {
  await cp(resolve(root, file), resolve(dist, file), { force: true });
}

console.log('Runtime clásico y recursos copiados a dist/');
