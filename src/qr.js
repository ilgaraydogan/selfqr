import QRCodeStyling from 'qr-code-styling';

/**
 * Creates a styled QR code. With a logo, error correction goes up to H so the
 * code still scans with the middle covered.
 */
export function makeQr({ data, logo, fg = '#111111', bg = '#ffffff', size = 320, type = 'canvas' }) {
  return new QRCodeStyling({
    width: size,
    height: size,
    type,
    data,
    margin: Math.round(size / 18),
    image: logo || undefined,
    qrOptions: { errorCorrectionLevel: logo ? 'H' : 'M' },
    dotsOptions: { color: fg, type: 'rounded' },
    cornersSquareOptions: { color: fg, type: 'extra-rounded' },
    cornersDotOptions: { color: fg, type: 'dot' },
    backgroundOptions: { color: bg },
    imageOptions: { margin: Math.round(size / 60), imageSize: 0.32, hideBackgroundDots: true, crossOrigin: 'anonymous' },
  });
}

/** High-resolution PNG or SVG blob for downloading. */
export async function qrBlob(opts, extension) {
  const qr = makeQr({ ...opts, size: 1200, type: extension === 'svg' ? 'svg' : 'canvas' });
  return qr.getRawData(extension);
}
