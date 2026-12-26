// Exporta la app Expo a web y la empaqueta en un único index.html autocontenido
// (JS en línea), que usan la app de escritorio (Electron) y la vista previa.
// Uso (desde la raíz del proyecto): node desktop/scripts/build-web.mjs
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const desktop = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(desktop, '..');
const out = join(root, 'dist-web');

execSync(`npx expo export --platform web --output-dir "${out}"`, { cwd: root, stdio: 'inherit' });

const jsDir = join(out, '_expo', 'static', 'js', 'web');
const jsFile = readdirSync(jsDir).find((f) => f.endsWith('.js'));
const js = readFileSync(join(jsDir, jsFile), 'utf8').replace(/<\/script/gi, '<\\/script');
const icon = readFileSync(join(desktop, 'build', 'icon.png')).toString('base64');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Battery Strip Calculator</title>
<meta name="claude:search" content="Battery pack conductor and spot-weld calculator. Pick a tabless 18650, 21700 or 46xx cell from a database with sources, enter the SxP pack and its current, and get the strip thickness and layers, how many weld pairs each terminal needs and where to put them, with the step-by-step math. In English, Spanish, French, German, Portuguese and Italian, inside a phone-sized frame.">
<link rel="icon" href="data:image/png;base64,${icon}">
<style>
:root{color-scheme:light dark;--bg:light-dark(#e6e0d6,#15130f)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
html,body{height:100%;margin:0}
body{background:var(--bg);display:flex;align-items:center;justify-content:center;overflow:hidden;font-family:system-ui,sans-serif}
#phone{width:min(400px,100vw);height:min(860px,100vh);border-radius:34px;overflow:hidden;box-shadow:0 0 0 10px #1d1b18,0 18px 50px rgba(0,0,0,.35);background:#F3EFE8}
#root{display:flex;height:100%;flex:1}
@media(max-width:460px),(max-height:700px){#phone{width:100vw;height:100vh;border-radius:0;box-shadow:none}}
</style>
</head>
<body>
<div id="phone"><div id="root"></div></div>
<script>
${js}
</script>
</body>
</html>`;

mkdirSync(join(desktop, 'app'), { recursive: true });
writeFileSync(join(desktop, 'app', 'index.html'), html);
console.log(`desktop/app/index.html (${(html.length / 1024).toFixed(0)} KB)`);
