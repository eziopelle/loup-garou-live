// Génère les icônes PNG de la PWA à partir de public/icon.svg (Chrome et iPhone exigent du PNG).
//   node apps/web/scripts/icons.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const pub = path.join(__dirname, '..', 'public');
const svg = fs.readFileSync(path.join(pub, 'icon.svg'), 'utf8');
const ICONS = [
  { file: 'icon-192.png', size: 192, pad: 0 },
  { file: 'icon-512.png', size: 512, pad: 0 },
  // « maskable » : Android découpe l'icône en cercle ou en goutte, on garde une marge de sécurité.
  { file: 'icon-maskable-512.png', size: 512, pad: 0.12, bg: true },
  { file: 'apple-touch-icon.png', size: 180, pad: 0, bg: true },
];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const i of ICONS) {
    const inner = Math.round(i.size * (1 - 2 * i.pad));
    await page.setViewportSize({ width: i.size, height: i.size });
    await page.setContent(
      `<body style="margin:0;background:${i.bg ? '#12121a' : 'transparent'};display:grid;place-items:center;height:${i.size}px">` +
        `<div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body>`,
    );
    await page.screenshot({ path: path.join(pub, i.file), omitBackground: !i.bg });
    console.log(i.file);
  }
  await browser.close();
})();
