// Optional server-side PDF: turns a report (built by the same generator as the HTML download) into a PDF with a locked-down headless browser.
// Works when Chrome, Edge or Chromium is installed. Without one, the browser's own "Print to PDF" is used instead.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const CANDIDATES = {
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'],
  linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge', '/snap/bin/chromium', '/usr/lib/chromium/chromium'],
  win32: ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'],
};

export function findBrowser(preferred) {
  const list = [preferred, ...(CANDIDATES[process.platform] || [])].filter(Boolean);
  return list.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || '';
}

const LOCK_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">`;

export function createPdfMaker({ browserPath, noSandbox = false, maxConcurrent = 2, timeoutMs = 30_000 }) {
  const exe = findBrowser(browserPath);
  let active = 0;

  async function htmlToPdf(html) {
    if (!exe) throw Object.assign(new Error('No Chrome, Edge or Chromium was found on the server. Use the browser Print option to save a PDF, or set ORACLE_PDF_BROWSER.'), { status: 501, code: 'no_browser' });
    if (active >= maxConcurrent) throw Object.assign(new Error('The server is busy making other PDFs. Try again in a moment.'), { status: 429, code: 'busy' });
    active++;
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'oracle-pdf-'));
    try {
      const input = path.join(dir, `${crypto.randomBytes(6).toString('hex')}.html`);
      const output = path.join(dir, 'out.pdf');
      const locked = /<head[^>]*>/i.test(html) ? html.replace(/<head([^>]*)>/i, `<head$1>${LOCK_CSP}`) : `${LOCK_CSP}${html}`;
      await fsp.writeFile(input, locked, { mode: 0o600 });
      const args = [
        '--headless=new', '--disable-gpu', '--disable-extensions', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
        '--no-pdf-header-footer', '--hide-scrollbars', `--user-data-dir=${path.join(dir, 'profile')}`,
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost', `--print-to-pdf=${output}`,
        ...(noSandbox ? ['--no-sandbox'] : []), `file://${input}`,
      ];
      await new Promise((resolve, reject) => {
        const child = spawn(exe, args, { stdio: 'ignore', env: { PATH: process.env.PATH, HOME: dir, TMPDIR: dir } });
        const timer = setTimeout(() => { child.kill('SIGKILL'); reject(Object.assign(new Error('Making the PDF took too long.'), { status: 504 })); }, timeoutMs);
        child.on('error', (e) => { clearTimeout(timer); reject(e); });
        child.on('exit', () => { clearTimeout(timer); resolve(); });
      });
      const pdf = await fsp.readFile(output).catch(() => null);
      if (!pdf || pdf.length < 200) throw Object.assign(new Error('The browser did not produce a PDF. If the server runs in a container as root, set ORACLE_PDF_NO_SANDBOX=1.'), { status: 500, code: 'pdf_failed' });
      return pdf;
    } finally {
      active--;
      fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }

  return { available: Boolean(exe), browser: exe ? path.basename(exe) : '', htmlToPdf };
}
