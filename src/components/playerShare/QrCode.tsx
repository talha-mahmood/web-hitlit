import { useMemo } from "react";
import Svg, { Path, Rect } from "react-native-svg";
// The encoder core only (pure JS) — the package's main entry pulls in
// Node/canvas renderers React Native doesn't have.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const QRCodeCore = require("qrcode/lib/core/qrcode") as {
  create: (text: string, opts: { errorCorrectionLevel: "L" | "M" | "Q" | "H" }) => { modules: { size: number; data: Uint8Array } };
};

// A real, scannable QR code drawn as one SVG path (crisp at any capture
// resolution). `quiet` is the white margin scanners need, in modules.
export default function QrCode({ value, size, color = "#0B0B14", background = "#FFFFFF", quiet = 2 }: {
  value: string;
  size: number;
  color?: string;
  background?: string;
  quiet?: number;
}) {
  const { path, total } = useMemo(() => {
    const { modules } = QRCodeCore.create(value, { errorCorrectionLevel: "M" });
    const n = modules.size;
    let d = "";
    // One rectangle per horizontal run of dark modules.
    for (let y = 0; y < n; y++) {
      let x = 0;
      while (x < n) {
        if (!modules.data[y * n + x]) {
          x++;
          continue;
        }
        let run = 1;
        while (x + run < n && modules.data[y * n + x + run]) run++;
        d += `M${x + quiet} ${y + quiet}h${run}v1h-${run}z`;
        x += run;
      }
    }
    return { path: d, total: n + quiet * 2 };
  }, [value, quiet]);

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}>
      <Rect x={0} y={0} width={total} height={total} fill={background} />
      <Path d={path} fill={color} stroke={color} strokeWidth={0.06} />
    </Svg>
  );
}
