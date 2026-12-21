import React, {useMemo} from 'react';

// Authentic Code 39 encoding table (each char = 9 elements: bar, space, bar, space, bar, space, bar, space, bar; w=wide(3), n=narrow(1))
const CODE39_MAP: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  '$': 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn',
};

interface BarcodeGraphicProps {
  value: string;
  height?: number;
  className?: string;
  showText?: boolean;
}

export const BarcodeGraphic: React.FC<BarcodeGraphicProps> = ({
  value,
  height = 42,
  className = '',
  showText = true,
}) => {
  const sanitized = useMemo(() => {
    const upper = (value || 'NG0000')
      .toUpperCase()
      .replace(/[^0-9A-Z\-. $/+%]/g, '');
    return upper || 'NG0000';
  }, [value]);

  const {bars, totalWidth} = useMemo(() => {
    const encoded = `*${sanitized}*`;
    const rects: {x: number; w: number}[] = [];
    let cursor = 4; // quiet zone left
    const narrow = 1.6;
    const wide = 3.8;

    for (let c = 0; c < encoded.length; c++) {
      const pattern = CODE39_MAP[encoded[c]] || CODE39_MAP['-'];
      for (let i = 0; i < pattern.length; i++) {
        const w = pattern[i] === 'w' ? wide : narrow;
        if (i % 2 === 0) {
          rects.push({x: cursor, w});
        }
        cursor += w;
      }
      cursor += narrow; // inter-character gap
    }
    return {bars: rects, totalWidth: cursor + 4};
  }, [sanitized]);

  return (
    <div className={`inline-flex flex-col items-center select-none ${className}`}>
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full max-w-[220px] h-auto bg-white"
        role="img"
        aria-label={`Código de barras ${sanitized}`}
      >
        <rect x={0} y={0} width={totalWidth} height={height} fill="#FFFFFF" />
        {bars.map((b, idx) => (
          <rect key={idx} x={b.x} y={2} width={b.w} height={height - 4} fill="#1F171A" />
        ))}
      </svg>
      {showText && (
        <span className="mt-1 font-mono text-[11px] tracking-[0.14em] text-[#2D2226] font-semibold">
          {sanitized}
        </span>
      )}
    </div>
  );
};
