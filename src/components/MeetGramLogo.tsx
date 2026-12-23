import React from 'react';

interface MeetGramLogoProps {
  size?: number;
  className?: string;
}

/**
 * Generates the raw SVG markup for the official Meet Gram AI logo mark
 * so it can be reused both in React JSX and embedded inside downloaded PDF reports.
 */
export function getMeetGramLogoSvgMarkup(size = 128): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="mgGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0D9488" />
      <stop offset="100%" stop-color="#115E59" />
    </linearGradient>
    <linearGradient id="mgAccent" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" />
      <stop offset="100%" stop-color="#CCFBF1" />
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="16" fill="url(#mgGrad)" />
  <rect x="3" y="3" width="58" height="58" rx="13.5" stroke="#5EEAD4" stroke-opacity="0.32" stroke-width="1.5" />
  <path d="M16 44V22.5C16 20.6 18.2 19.6 19.6 20.9L32 32.6L44.4 20.9C45.8 19.6 48 20.6 48 22.5V44" stroke="url(#mgAccent)" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M23.5 45.5C26.5 49 37.5 49 40.5 45.5" stroke="#99F6E4" stroke-width="2.6" stroke-linecap="round" opacity="0.9" />
  <circle cx="32" cy="15" r="3.4" fill="#99F6E4" />
</svg>`;
}

/**
 * Renders the official Meet Gram AI logo SVG to a high-resolution PNG Data URL
 * suitable for embedding inside jsPDF reports.
 */
export async function getMeetGramLogoPngDataUrl(size = 256): Promise<string> {
  const svgMarkup = getMeetGramLogoSvgMarkup(size);
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load Meet Gram AI logo SVG'));
      el.src = blobUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(img, 0, 0, size, size);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export const MeetGramLogo: React.FC<MeetGramLogoProps> = ({ size = 28, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mgLogoGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#115E59" />
        </linearGradient>
        <linearGradient id="mgLogoAccent" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CCFBF1" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#mgLogoGrad)" />
      <rect x="3" y="3" width="58" height="58" rx="13.5" stroke="#5EEAD4" strokeOpacity="0.32" strokeWidth="1.5" />
      <path
        d="M16 44V22.5C16 20.6 18.2 19.6 19.6 20.9L32 32.6L44.4 20.9C45.8 19.6 48 20.6 48 22.5V44"
        stroke="url(#mgLogoAccent)"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M23.5 45.5C26.5 49 37.5 49 40.5 45.5"
        stroke="#99F6E4"
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.9"
      />
      <circle cx="32" cy="15" r="3.4" fill="#99F6E4" />
    </svg>
  );
};
