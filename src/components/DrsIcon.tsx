import React from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';
import { palette } from '../theme/theme';

// A redraw of the desktop's DrsIcon.qml: every glyph on a 16x16 grid, stroke-only with round caps
// and joins unless noted, coloured from the theme so a palette change reaches the icons too.
// The phone-only glyphs (keyboard, touch, trackpad, ...) follow the same grid and stroke.

export type IconName =
  | 'copy'
  | 'share'
  | 'gear'
  | 'history'
  | 'clock'
  | 'chevronDown'
  | 'chevronRight'
  | 'back'
  | 'arrowRight'
  | 'scan'
  | 'tiles'
  | 'compact'
  | 'list'
  | 'monitor'
  | 'globe'
  | 'user'
  | 'shield'
  | 'check'
  | 'logo'
  | 'close'
  | 'keyboard'
  | 'touch'
  | 'trackpad'
  | 'zoom'
  | 'power'
  | 'trash'
  | 'eye'
  | 'dot';

const HEX = Array.from({ length: 6 }, (_, i) => {
  const a = Math.PI / 6 + (i * Math.PI) / 3;
  return `${8 + 7 * Math.cos(a)},${8 + 7 * Math.sin(a)}`;
}).join(' ');
const SPOKES: [number, number][] = [
  [8, 4.2],
  [11.3, 6.1],
  [11.3, 9.9],
  [8, 11.8],
  [4.7, 9.9],
  [4.7, 6.1],
];

function gearPath() {
  const pts: string[] = [];
  for (let i = 0; i < 8; i++) {
    const a0 = (i * Math.PI) / 4;
    const a1 = a0 + Math.PI / 8;
    const p = (r: number, a: number) => `${8 + r * Math.cos(a)},${8 + r * Math.sin(a)}`;
    pts.push(p(6.6, a0 - 0.18), p(6.6, a0 + 0.18), p(5.0, a1 - 0.12), p(5.0, a1 + 0.12));
  }
  return `M${pts.join(' L')} Z`;
}
const GEAR = gearPath();

function arc(r: number, from: number, to: number) {
  const p = (a: number) => `${8 + r * Math.cos(a)} ${8 + r * Math.sin(a)}`;
  const large = Math.abs(to - from) > Math.PI ? 1 : 0;
  return `M${p(from)} A${r} ${r} 0 ${large} 1 ${p(to)}`;
}

export function DrsIcon({
  name,
  size = 16,
  color = palette.textSecondary,
  strokeWidth = 1.5,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const s = {
    stroke: color,
    strokeWidth,
    fill: 'none',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  const f = { fill: color } as const;
  let body: React.ReactNode;
  switch (name) {
    case 'copy':
      body = (
        <G>
          <Rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5" {...s} />
          <Path d="M10.5 3.5V3a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v6.5a1 1 0 0 0 1 1h.5" {...s} />
        </G>
      );
      break;
    case 'share':
      body = (
        <G>
          <Circle cx="4" cy="8" r="2" {...s} />
          <Circle cx="12" cy="3.5" r="2" {...s} />
          <Circle cx="12" cy="12.5" r="2" {...s} />
          <Path d="M5.8 7l4.4-2.5M5.8 9l4.4 2.5" {...s} />
        </G>
      );
      break;
    case 'gear':
      body = (
        <G>
          <Path d={GEAR} {...s} />
          <Circle cx="8" cy="8" r="2.2" {...s} />
        </G>
      );
      break;
    case 'history':
      body = (
        <G>
          <Path d={arc(6, 0.95 * Math.PI, 2.75 * Math.PI)} {...s} />
          <Polyline points="2.2,5 2.1,8.2 4.9,7.4" {...s} />
          <Polyline points="8,4.8 8,8.2 10.4,9.8" {...s} />
        </G>
      );
      break;
    case 'clock':
      body = (
        <G>
          <Circle cx="8" cy="8" r="6" {...s} />
          <Polyline points="8,4.6 8,8.2 10.6,9.8" {...s} />
        </G>
      );
      break;
    case 'chevronDown':
      body = <Polyline points="4,6 8,10 12,6" {...s} />;
      break;
    case 'chevronRight':
      body = <Polyline points="6,4 10,8 6,12" {...s} />;
      break;
    case 'back':
      body = <Polyline points="10,3.5 5.5,8 10,12.5" {...s} />;
      break;
    case 'arrowRight':
      body = (
        <G>
          <Line x1="2.5" y1="8" x2="13" y2="8" {...s} />
          <Polyline points="9,4 13.2,8 9,12" {...s} />
        </G>
      );
      break;
    case 'scan':
      body = (
        <G>
          <Path d={arc(6, -0.4 * Math.PI, 0.15 * Math.PI)} {...s} />
          <Path d={arc(6, 0.6 * Math.PI, 1.15 * Math.PI)} {...s} />
          <Circle cx="8" cy="8" r="1.3" {...f} />
        </G>
      );
      break;
    case 'tiles':
      body = (
        <G>
          {[
            [2, 2],
            [9, 2],
            [2, 9],
            [9, 9],
          ].map(([x, y]) => (
            <Rect key={`${x}${y}`} x={x} y={y} width="5" height="5" rx="1" {...s} />
          ))}
        </G>
      );
      break;
    case 'compact':
      body = <Path d="M2 3.5h12M2 6.5h12M2 9.5h12M2 12.5h12" {...s} />;
      break;
    case 'list':
      body = (
        <G>
          {[4, 8, 12].map(y => (
            <G key={y}>
              <Circle cx="2.8" cy={y} r=".9" {...f} />
              <Line x1="5.5" y1={y} x2="14" y2={y} {...s} />
            </G>
          ))}
        </G>
      );
      break;
    case 'monitor':
      body = (
        <G>
          <Rect x="1.5" y="2.5" width="13" height="9" rx="1.2" {...s} />
          <Path d="M8 11.5v2.3M5 13.8h6" {...s} />
        </G>
      );
      break;
    case 'globe':
      body = (
        <G>
          <Circle cx="8" cy="8" r="6.2" {...s} />
          <Ellipse cx="8" cy="8" rx="2.8" ry="6.2" {...s} />
          <Path d="M1.8 8h12.4M2.8 4.8h10.4M2.8 11.2h10.4" {...s} />
        </G>
      );
      break;
    case 'user':
      body = (
        <G>
          <Circle cx="8" cy="5.2" r="2.8" {...s} />
          <Path d="M2.5 14.2C3 10.2 13 10.2 13.5 14.2" {...s} />
        </G>
      );
      break;
    case 'shield':
      body = (
        <G>
          <Path d="M8 1.8L13.5 4C13.5 9 11.5 12.5 8 14.3 4.5 12.5 2.5 9 2.5 4Z" {...s} />
          <Polyline points="5.6,8 7.4,9.8 10.6,6.4" {...s} />
        </G>
      );
      break;
    case 'check':
      body = <Polyline points="3.5,8.4 6.6,11.4 12.5,4.8" {...s} />;
      break;
    case 'logo':
      body = (
        <G>
          <Polygon points={HEX} {...s} />
          {SPOKES.map(([x, y]) => (
            <G key={`${x}${y}`}>
              <Line x1="8" y1="8" x2={x} y2={y} {...s} strokeWidth={strokeWidth * 0.7} />
              <Circle cx={x} cy={y} r="1.1" {...f} />
            </G>
          ))}
          <Circle cx="8" cy="8" r="1.6" {...f} />
        </G>
      );
      break;
    case 'close':
      body = <Path d="M3.5 3.5l9 9M12.5 3.5l-9 9" {...s} />;
      break;
    case 'keyboard':
      body = (
        <G>
          <Rect x="1.5" y="4" width="13" height="8.5" rx="1.5" {...s} />
          <Path d="M4 6.8h.01M6.7 6.8h.01M9.3 6.8h.01M12 6.8h.01M5.5 9.8h5" {...s} />
        </G>
      );
      break;
    case 'touch':
      body = (
        <G>
          <Path d="M6.5 7.5V3.4a1.1 1.1 0 0 1 2.2 0v4l3 .6a1.4 1.4 0 0 1 1.1 1.6l-.6 3.2a1.8 1.8 0 0 1-1.8 1.4H7.6a1.8 1.8 0 0 1-1.4-.7L3.8 10.3a1.1 1.1 0 0 1 1.6-1.4l1.1 1" {...s} />
        </G>
      );
      break;
    case 'trackpad':
      body = (
        <G>
          <Rect x="1.5" y="2.5" width="13" height="11" rx="1.8" {...s} />
          <Path d="M1.5 10.5h13M8 10.5v3" {...s} />
        </G>
      );
      break;
    case 'zoom':
      body = (
        <G>
          <Circle cx="7" cy="7" r="4.6" {...s} />
          <Path d="M10.4 10.4l3.6 3.6M5 7h4M7 5v4" {...s} />
        </G>
      );
      break;
    case 'power':
      body = <Path d="M8 1.8v5.5M4.6 4.2a5.4 5.4 0 1 0 6.8 0" {...s} />;
      break;
    case 'trash':
      body = <Path d="M2.5 4.5h11M6 4.5V2.8h4v1.7M4 4.5l.8 9h6.4l.8-9" {...s} />;
      break;
    case 'eye':
      body = (
        <G>
          <Path d="M1.5 8S4 3.8 8 3.8 14.5 8 14.5 8 12 12.2 8 12.2 1.5 8 1.5 8Z" {...s} />
          <Circle cx="8" cy="8" r="2" {...s} />
        </G>
      );
      break;
    default:
      body = <Circle cx="8" cy="8" r="4" {...f} />;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16">
      {body}
    </Svg>
  );
}
