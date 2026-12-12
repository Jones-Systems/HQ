// Runs entirely in the tested renderer. Only the names, sizes and hashes leave it.
export async function dropImages({ target, batch, viewport }) {
  const hash = async bytes => 'sha256:' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map(n => n.toString(16).padStart(2, '0')).join('');
  const { w, h } = viewport;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  const transfer = new DataTransfer();
  const inputs = [];
  const cards = [
    ['Dawn.jpg', 'image/jpeg', '#e38059', '#4f2d3d'],
    ['Day.png', 'image/png', '#7acbcc', '#104659'],
    ['Dusk.webp', 'image/webp', '#8971bd', '#332c53'],
    ['Draft.png', 'image/png', '#a2b1a6', '#304641'],
  ];
  for (const [index, [name, type, sky, ink]] of cards.entries()) {
    ctx.fillStyle = '#fffaee';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, 360);
    ctx.fillStyle = '#ffdf97';
    ctx.beginPath();
    ctx.arc(84 + index * 70, 195 - index * 26, 53, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(0, 270);
    ctx.quadraticCurveTo(160, 320, w, 214);
    ctx.lineTo(w, 360);
    ctx.lineTo(0, 360);
    ctx.fill();
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('FIELD GUIDE     /     0' + (index + 1), 28, 412);
    ctx.font = '58px serif';
    ctx.fillText(name.split('.')[0], 26, 490);
    ctx.fillRect(28, 562, w - 56, 64);
    ctx.fillStyle = '#fffaee';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('View trail', 52, 602);

    const blob = await new Promise(resolve => canvas.toBlob(resolve, type, 0.92));
    if (blob?.type !== type) throw Error('Missing renderer encoder for ' + type);
    const file = new File([blob], name, { type, lastModified: Date.UTC(2026, 0, 1) });
    // Compare against the decoded file, since JPEG and WebP can change the drawn pixels.
    const decoded = await createImageBitmap(file);
    try {
      if (decoded.width !== w || decoded.height !== h) throw Error('Unexpected fixture size');
      ctx.drawImage(decoded, 0, 0);
      inputs.push({ name, type, bytes: file.size, digest: await hash(await file.arrayBuffer()),
        rgba: await hash(ctx.getImageData(0, 0, w, h).data) });
    } finally { decoded.close(); }
    transfer.items.add(file);
    if (batch !== 'mixed') break;
  }
  if (batch === 'invalid') transfer.items.add(new File(['broken'], 'Broken.png', { type: 'image/png' }));
  const surface = document.querySelector(target);
  surface.scrollIntoView({ block: 'center' });
  const paint = () => new Promise(resolve => requestAnimationFrame(resolve));
  await paint();
  const { x, y, width, height } = surface.getBoundingClientRect();
  const clientX = x + width / 2, clientY = y + height / 2;
  if (!surface.contains(document.elementFromPoint(clientX, clientY))) throw Error('Drop surface is covered');
  function dispatch(type) {
    const event = new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true, clientX, clientY });
    if (surface.dispatchEvent(event)) throw Error('Imports did not cancel ' + type);
  }
  dispatch('dragenter');
  dispatch('dragover');
  const deadline = performance.now() + 2000;
  while (batch !== 'blocked' && surface.dataset.active !== 'true' && performance.now() < deadline) await paint();
  const active = surface.dataset.active;
  dispatch('drop');
  return { inputs, active, files: transfer.files.length };
}
