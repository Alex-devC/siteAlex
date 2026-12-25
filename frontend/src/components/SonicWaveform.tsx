import type {WaveformVariant} from '../types/api';

interface SonicWaveformProps {
  variant: WaveformVariant;
  accent: string;
  secondary: string;
  borderColor: string;
  className?: string;
}

const ENDYX_BARS = [
  14, 24, 38, 18, 52, 68, 34, 80, 92, 46, 28, 72, 96, 54, 40, 86, 62, 22, 48, 76, 30, 58, 84, 36,
  64, 26, 44, 18,
];

export function SonicWaveform({
  variant,
  accent,
  secondary,
  borderColor,
  className = '',
}: SonicWaveformProps) {
  if (variant === 'BARS') {
    return (
      <svg
        viewBox="0 0 360 110"
        className={`w-full h-24 md:h-28 ${className}`}
        role="img"
        aria-label="Representação visual da assinatura sonora"
      >
        <line x1="0" y1="55" x2="360" y2="55" stroke={borderColor} strokeWidth="1" />
        {ENDYX_BARS.map((height, index) => {
          const x = 10 + index * 12.2;
          const y = (110 - height) / 2;
          const fill = index % 4 === 0 ? secondary : accent;
          return (
            <rect
              key={index}
              x={x}
              y={y}
              width="6"
              height={height}
              fill={fill}
              opacity={0.7 + (index % 3) * 0.12}
            />
          );
        })}
      </svg>
    );
  }

  if (variant === 'ORGANIC') {
    return (
      <svg
        viewBox="0 0 360 110"
        className={`w-full h-24 md:h-28 ${className}`}
        role="img"
        aria-label="Ondas sonoras orgânicas"
      >
        <path
          d="M0,58 C30,18 60,96 90,54 C120,12 150,94 180,52 C210,10 240,94 270,54 C300,14 330,90 360,52"
          fill="none"
          stroke={accent}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M0,62 C40,92 80,28 120,62 C160,96 200,26 240,60 C280,94 320,30 360,60"
          fill="none"
          stroke={secondary}
          strokeWidth="2"
          strokeDasharray="6 6"
          strokeLinecap="round"
          opacity="0.85"
        />
        {[24, 72, 120, 168, 216, 264, 312].map((cx, i) => (
          <circle
            key={cx}
            cx={cx}
            cy={i % 2 === 0 ? 55 : 44}
            r={i % 3 === 0 ? 5 : 3.5}
            fill={i % 2 === 0 ? accent : secondary}
          />
        ))}
      </svg>
    );
  }

  if (variant === 'MELODY') {
    return (
      <svg
        viewBox="0 0 360 110"
        className={`w-full h-24 md:h-28 ${className}`}
        role="img"
        aria-label="Onda melódica infantil"
      >
        <path
          d="M0,64 Q45,18 90,64 T180,64 T270,64 T360,64"
          fill="none"
          stroke={accent}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M0,48 Q45,88 90,48 T180,48 T270,48 T360,48"
          fill="none"
          stroke={secondary}
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity="0.9"
        />
        <circle cx="90" cy="24" r="5" fill={accent} />
        <circle cx="180" cy="86" r="4" fill={secondary} />
        <circle cx="270" cy="26" r="5" fill={accent} />
      </svg>
    );
  }

  // PUNK variant (GRITO 220)
  return (
    <svg
      viewBox="0 0 360 110"
      className={`w-full h-24 md:h-28 ${className}`}
      role="img"
      aria-label="Forma de onda distorcida punk"
    >
      <polyline
        points="0,55 14,55 24,18 36,92 48,12 62,98 76,26 88,82 104,8 118,100 132,32 146,74 162,16 178,94 192,22 208,88 224,14 240,96 254,30 268,78 282,18 296,92 310,36 324,72 338,44 360,55"
        fill="none"
        stroke={accent}
        strokeWidth="3.5"
        strokeLinejoin="miter"
      />
      <polyline
        points="0,55 22,38 44,72 68,28 92,80 116,34 140,76 164,24 188,82 212,30 236,78 260,36 284,74 308,42 360,55"
        fill="none"
        stroke={secondary}
        strokeWidth="1.5"
        strokeDasharray="4 4"
        opacity="0.85"
      />
    </svg>
  );
}
