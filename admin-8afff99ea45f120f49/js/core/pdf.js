// Minimal PDF writer: each page is one JPEG image scaled to the page (sizes in millimetres).
const enc = new TextEncoder(), MM = 72 / 25.4;
export async function imagesToPdf(pages /* [{canvas, wMm, hMm}] */, quality = 0.92) {
  const jpgs = await Promise.all(pages.map(p => new Promise(r => p.canvas.toBlob(b => b.arrayBuffer().then(a => r(new Uint8Array(a))), 'image/jpeg', quality))));
  const parts = [], offs = []; let len = 0;
  const push = d => { const u = typeof d === 'string' ? enc.encode(d) : d; parts.push(u); len += u.length; };
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); if (typeof body === 'string') push(body); else body(); push('\nendobj\n'); };
  const N = pages.length; push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${N} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach((p, i) => {
    const w = +(p.wMm * MM).toFixed(2), h = +(p.hMm * MM).toFixed(2), pg = 3 + i * 3, im = pg + 1, ct = pg + 2, jp = jpgs[i];
    obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
    obj(im, () => { push(`<< /Type /XObject /Subtype /Image /Width ${p.canvas.width} /Height ${p.canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jp.length} >>\nstream\n`); push(jp); push('\nendstream'); });
    const cs = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`; obj(ct, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
  });
  const xr = len, total = 3 + N * 3; push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
