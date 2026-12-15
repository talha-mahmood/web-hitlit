import { useMemo } from "react";
// The encoder core only: the package's main entry pulls in renderers.
import { create } from "qrcode/lib/core/qrcode";

// Port of the app's QrCode: a scannable code drawn as one SVG path.
export default function QrCode({ value, size, quiet = 2 }: { value: string; size: number; quiet?: number }) {
  const { path, total } = useMemo(() => {
    const { modules } = create(value, { errorCorrectionLevel: "M" });
    const n = modules.size;
    let d = "";
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (modules.data[y * n + x]) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
      }
    }
    return { path: d, total: n + quiet * 2 };
  }, [value, quiet]);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${total} ${total}`} role="img" aria-label="QR code" shapeRendering="crispEdges">
      <rect width={total} height={total} fill="#FFFFFF" />
      <path d={path} fill="#0B0B14" />
    </svg>
  );
}
