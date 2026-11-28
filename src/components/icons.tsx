import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'menu' | 'chevronDown' | 'chevronUp' | 'checklist' | 'plus' | 'chat' | 'mic' | 'stop' | 'close' | 'closeUp' | 'fullBody' | 'body' | 'comb' | 'eyes' | 'glasses' | 'mustache' | 'hat' | 'hanger' | 'dice' | 'back' | 'chevronRight' | 'book' | 'people' | 'bookmark' | 'sliders' | 'pin' | 'trash' | 'search' | 'check' | 'phone' | 'message' | 'wind' | 'heart' | 'arrowUp' | 'face' | 'smile' | 'lock' | 'gem' | 'speaker' | 'pencil' | 'dictate';

/** Simple rounded line icons (24px grid). */
export function Icon({ name, size = 26, color = '#ffffff', strokeWidth = 2.2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const p = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'menu' && (
        <>
          <Path d="M4 6.5h15" {...p} />
          <Path d="M4 12h11" {...p} />
          <Path d="M4 17.5h7" {...p} />
        </>
      )}
      {name === 'dictate' && (
        <>
          <Path d="M14 4H7.5A2.5 2.5 0 005 6.5v11A2.5 2.5 0 007.5 20h9a2.5 2.5 0 002.5-2.5V9" {...p} />
          <Path d="M8.5 10h4M8.5 13.5h7M8.5 17h5" {...p} />
          <Path d="M17.5 3.2v3.6M15.7 5h3.6" {...p} />
        </>
      )}
      {name === 'pencil' && (
        <>
          <Path d="M15.5 5.5l3 3L9 18l-4 1 1-4z" {...p} />
          <Path d="M13.5 7.5l3 3" {...p} />
        </>
      )}
      {name === 'speaker' && (
        <>
          <Path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" {...p} />
          <Path d="M15.5 9.2a4 4 0 010 5.6" {...p} />
          <Path d="M18.2 6.6a7.6 7.6 0 010 10.8" {...p} />
        </>
      )}
      {name === 'chevronDown' && <Path d="M6.5 9.5l5.5 5.5 5.5-5.5" {...p} />}
      {name === 'chevronUp' && <Path d="M6.5 14.5L12 9l5.5 5.5" {...p} />}
      {name === 'checklist' && (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={4} {...p} />
          <Path d="M8.5 12.2l2.4 2.4 4.6-5" {...p} />
        </>
      )}
      {name === 'plus' && (
        <>
          <Path d="M12 5v14" {...p} />
          <Path d="M5 12h14" {...p} />
        </>
      )}
      {name === 'chat' && <Path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17H11l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z" {...p} />}
      {name === 'mic' && (
        <>
          <Rect x={9} y={3.5} width={6} height={11} rx={3} {...p} />
          <Path d="M6 11.5a6 6 0 0 0 12 0" {...p} />
          <Path d="M12 17.5v3" {...p} />
        </>
      )}
      {name === 'stop' && <Rect x={7} y={7} width={10} height={10} rx={2.5} fill={color} />}
      {name === 'closeUp' && (
        <>
          <Path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5" {...p} />
          <Circle cx={12} cy={10.5} r={3} {...p} />
          <Path d="M7.8 17.5c.9-2 2.4-3 4.2-3s3.3 1 4.2 3" {...p} />
        </>
      )}
      {name === 'fullBody' && (
        <>
          <Circle cx={12} cy={5} r={2.4} {...p} />
          <Path d="M8 15v-3.5a4 4 0 0 1 8 0V15" {...p} />
          <Path d="M10 15v5.5M14 15v5.5" {...p} />
        </>
      )}
      {name === 'body' && (
        <>
          <Circle cx={12} cy={7.5} r={3.4} {...p} />
          <Path d="M5 20.5c.5-4.2 3.3-6.5 7-6.5s6.5 2.3 7 6.5" {...p} />
        </>
      )}
      {name === 'comb' && (
        <>
          <Rect x={3.5} y={7.5} width={17} height={4.5} rx={1.5} {...p} />
          <Path d="M6 12v6M9.3 12v6M12.6 12v6M15.9 12v6M19 12v4" {...p} />
        </>
      )}
      {name === 'eyes' && (
        <>
          <Rect x={4} y={6} width={7} height={12} rx={3.5} {...p} />
          <Rect x={13} y={6} width={7} height={12} rx={3.5} {...p} />
          <Circle cx={8.2} cy={13} r={1.4} fill={color} />
          <Circle cx={17.2} cy={13} r={1.4} fill={color} />
        </>
      )}
      {name === 'glasses' && (
        <>
          <Circle cx={7} cy={13.5} r={3.6} {...p} />
          <Circle cx={17} cy={13.5} r={3.6} {...p} />
          <Path d="M10.6 13.2q1.4-1.2 2.8 0M3.4 13l-1-3M20.6 13l1-3" {...p} />
        </>
      )}
      {name === 'mustache' && <Path d="M3 11.5c2 3.2 5.8 3.6 9 .3 3.2 3.3 7 2.9 9-.3" {...p} />}
      {name === 'hat' && (
        <>
          <Path d="M5 15.5a7 7 0 0 1 14 0" {...p} />
          <Rect x={4} y={15.5} width={16} height={3.8} rx={1.6} {...p} />
          <Circle cx={12} cy={5.8} r={1.6} {...p} />
        </>
      )}
      {name === 'hanger' && <Path d="M10 6.2a2 2 0 1 1 2 2c-.6 0-.9.5-.9 1v.6M12 10L3.8 16.2a1 1 0 0 0 .6 1.8h15.2a1 1 0 0 0 .6-1.8z" {...p} />}
      {name === 'dice' && (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={4} {...p} />
          <Circle cx={8.6} cy={8.6} r={1.3} fill={color} />
          <Circle cx={12} cy={12} r={1.3} fill={color} />
          <Circle cx={15.4} cy={15.4} r={1.3} fill={color} />
        </>
      )}
      {name === 'back' && <Path d="M15 5.5L8.5 12l6.5 6.5" {...p} />}
      {name === 'chevronRight' && <Path d="M9.5 6l6 6-6 6" {...p} />}
      {name === 'book' && (
        <>
          <Path d="M5 4.5h10.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z" {...p} />
          <Path d="M5 16.5a3 3 0 0 1 3-3h10.5M9 8.5h5.5" {...p} />
        </>
      )}
      {name === 'people' && (
        <>
          <Circle cx={9} cy={8.5} r={3.2} {...p} />
          <Path d="M3 19.5c.4-3.3 2.8-5.3 6-5.3s5.6 2 6 5.3" {...p} />
          <Path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.6c2 .6 3.2 2.3 3.5 4.9" {...p} />
        </>
      )}
      {name === 'bookmark' && <Path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" {...p} />}
      {name === 'sliders' && (
        <>
          <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" {...p} />
          <Circle cx={15} cy={7} r={2} {...p} />
          <Circle cx={9} cy={17} r={2} {...p} />
        </>
      )}
      {name === 'pin' && <Path d="M9 4h6l-1 5 3 3v1.5H7V12l3-3zM12 13.5V20" {...p} />}
      {name === 'trash' && (
        <>
          <Path d="M4.5 7h15M9.5 7V5h5v2M6.5 7l1 12.5h9l1-12.5" {...p} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx={11} cy={11} r={6} {...p} />
          <Path d="M15.5 15.5L20 20" {...p} />
        </>
      )}
      {name === 'check' && <Path d="M5.5 12.5l4.2 4.2 8.8-9.2" {...p} />}
      {name === 'phone' && <Path d="M6.5 4h3l1.5 4-2 1.3a10 10 0 0 0 5.7 5.7l1.3-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 4.5 6a2 2 0 0 1 2-2z" {...p} />}
      {name === 'message' && <Path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z" {...p} />}
      {name === 'wind' && <Path d="M3.5 9h11a2.5 2.5 0 1 0-2.5-2.5M3.5 13h15a2.5 2.5 0 1 1-2.5 2.5M3.5 17h7" {...p} />}
      {name === 'heart' && <Path d="M12 19.5s-7.5-4.3-7.5-9.6A4 4 0 0 1 12 7.6a4 4 0 0 1 7.5 2.3c0 5.3-7.5 9.6-7.5 9.6z" {...p} />}
      {name === 'arrowUp' && <Path d="M12 19V5.5M6 11.5l6-6 6 6" {...p} />}
      {name === 'face' && (
        <>
          <Path d="M6 9.5C6 6.5 8.5 4 12 4s6 2.5 6 5.5v3c0 4-2.7 7.5-6 7.5s-6-3.5-6-7.5z" {...p} />
          <Circle cx={9.6} cy={11} r={0.9} fill={color} />
          <Circle cx={14.4} cy={11} r={0.9} fill={color} />
          <Path d="M10 15.2q2 1.4 4 0" {...p} />
        </>
      )}
      {name === 'smile' && (
        <>
          <Path d="M12 5.5v6.5l-1.6 1" {...p} />
          <Path d="M7 16.2q5 3.6 10 0" {...p} />
        </>
      )}
      {name === 'lock' && (
        <>
          <Rect x={5.5} y={10.5} width={13} height={10} rx={2.5} {...p} />
          <Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" {...p} />
        </>
      )}
      {name === 'gem' && (
        <>
          <Path d="M7 5h10l3.5 4.5L12 20 3.5 9.5z" {...p} />
          <Path d="M3.5 9.5h17M9 5l3 4.5L15 5M12 9.5V20" {...p} />
        </>
      )}
      {name === 'close' && (
        <>
          <Path d="M6.5 6.5l11 11" {...p} />
          <Path d="M17.5 6.5l-11 11" {...p} />
        </>
      )}
    </Svg>
  );
}
