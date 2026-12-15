import { preflight } from './seller-photo-preflight.mjs';

// Hook the existing sequential photo converter / ZIP packer into processZip.
// After prepare resolves, render a real <a href={result.href} download={result.filename}>.
// Never auto-download at the end of the asynchronous conversion.
export function createPhotoZipSession({
  processZip,
  check = preflight,
  createUrl = blob => URL.createObjectURL(blob),
  revokeUrl = href => URL.revokeObjectURL(href),
  later = (fn, ms) => setTimeout(fn, ms),
}) {
  const maxFiles = 12, maxBytes = 32_000_000, maxZipBytes = 8_000_000;
  let generation = 0, pending = false, active = null, retiring = 0;
  function reset() {
    generation++;
    if (active) {
      const { href } = active;
      active = null;
      retiring++;
      // Give a download already started by Safari time to consume the URL.
      later(() => { try { revokeUrl(href); } finally { retiring--; } }, 60_000);
    }
  }

  async function prepare(selection) {
    if (pending) return { ok: false, reason: 'busy' };
    const files = Array.from(selection);
    if (files.length < 1 || files.length > maxFiles)
      return { ok: false, reason: 'count' };
    if (files.some(f => !Number.isSafeInteger(f.size) || f.size < 1 || f.size > 10_000_000) ||
        files.reduce((sum, f) => sum + f.size, 0) > maxBytes)
      return { ok: false, reason: 'bytes' };
    if (retiring >= 2) return { ok: false, reason: 'download-cooldown' };
    reset();
    const id = generation;
    pending = true;
    const canceled = { ok: false, reason: 'canceled' };
    try {
      for (const [index, file] of files.entries()) {
        const checked = await check(file);
        if (id !== generation) return canceled;
        if (!checked.ok) return { ...checked, index };
      }
      const zip = await processZip(files);
      if (id !== generation) return canceled;
      if (zip?.type !== 'application/zip' || !Number.isSafeInteger(zip.size) ||
          zip.size < 1 || zip.size > maxZipBytes) return { ok: false, reason: 'zip' };
      active = { ok: true, href: createUrl(zip), filename: 'base-product-photos.zip' };
      return active;
    } catch {
      return id === generation ? { ok: false, reason: 'processing' } : canceled;
    } finally {
      pending = false;
    }
  }
  return { prepare, reset };
}
