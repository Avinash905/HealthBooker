// Renders the app icons and the social share image from small HTML pages.
// Run with: node scripts/make-icons.mjs   (uses the installed Edge, or PW_CHANNEL)
import { chromium } from '@playwright/test';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../client/public/', import.meta.url));
await mkdir(out, { recursive: true });

const mark = (size) => `
<svg viewBox="0 0 32 32" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="32" height="32" rx="9" fill="#0F766E"/>
  <path d="M12.5 7.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z" fill="#fff"/>
  <circle cx="23.5" cy="9" r="3.5" fill="#F97362"/>
</svg>`;

const icon = (
  size,
  pad,
) => `<body style="margin:0;background:#0F766E;display:grid;place-items:center;width:${size}px;height:${size}px">
<div style="width:${size - pad * 2}px;height:${size - pad * 2}px">${mark(size - pad * 2)}</div></body>`;

const chip = (text, tone) =>
  `<span style="display:inline-block;margin:0 12px 12px 0;padding:10px 22px;border-radius:999px;font:600 26px Inter,Segoe UI,sans-serif;${tone}">${text}</span>`;

const og = `<body style="margin:0;width:1200px;height:630px;background:#F4FAF8;font-family:Segoe UI,Inter,sans-serif;color:#10211F;display:flex;align-items:center">
  <div style="padding:0 90px;width:100%">
    <div style="display:flex;align-items:center;gap:20px">${mark(84)}<span style="font:800 54px Segoe UI,sans-serif;letter-spacing:-1px">HealthBooker</span></div>
    <h1 style="margin:40px 0 28px;font:800 76px/1.05 Segoe UI,sans-serif;letter-spacing:-2px;max-width:900px">See a doctor at a time that suits you</h1>
    <div>${['9:00 AM', '9:30 AM', '11:00 AM', '4:30 PM'].map((t) => chip(t, 'background:#CCF5EC;color:#0B4F49;border:2px solid #7FD8C6')).join('')}${chip('Demo project', 'background:#FDEBC8;color:#7A4A00')}</div>
  </div>
</body>`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
async function shot(html, w, h, file) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(html);
  await page.screenshot({ path: out + file });
  await page.close();
}
await shot(icon(192, 24), 192, 192, 'icon-192.png');
await shot(icon(512, 64), 512, 512, 'icon-512.png');
await shot(icon(180, 20), 180, 180, 'apple-touch-icon.png');
await shot(og, 1200, 630, 'og.png');

// favicon.ico for anything that ignores the SVG: an .ico is a 22-byte header in front of a PNG.
await shot(icon(48, 0), 48, 48, 'favicon.png');
const png = await readFile(out + 'favicon.png');
await rm(out + 'favicon.png');
const head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); // type: icon
head.writeUInt16LE(1, 4); // one image
head.writeUInt8(48, 6);
head.writeUInt8(48, 7);
head.writeUInt16LE(1, 10);
head.writeUInt16LE(32, 12);
head.writeUInt32LE(png.length, 14);
head.writeUInt32LE(22, 18);
await writeFile(out + 'favicon.ico', Buffer.concat([head, png]));
await browser.close();
console.log('Wrote icons and og.png to', out);
