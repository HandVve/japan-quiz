import { useId } from 'react';

export type MascotMood = 'idle' | 'happy' | 'gentle';

/**
 * 原创的 Q 版暹罗猫小助手（纯 SVG，不依赖图片素材）。
 * 颜色：奶油色身体 + 深棕“重点色”耳朵/面罩/尾巴/爪子 + 蓝眼睛 + 红色项圈。
 * 动画在 styles.css（.mascot ...），受「界面动效」和系统「减弱动态效果」控制。
 */
export function Mascot({
  mood = 'idle',
  size = 96,
  className = '',
}: {
  mood?: MascotMood;
  size?: number;
  className?: string;
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const fur = `cat-fur-${uid}`;
  const mask = `cat-mask-${uid}`;
  const iris = `cat-iris-${uid}`;

  return (
    <svg
      className={`mascot mascot-${mood} ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 180 180"
      role="img"
      aria-label={
        mood === 'happy' ? '开心的暹罗猫小助手' : mood === 'gentle' ? '安慰你的暹罗猫小助手' : '暹罗猫小助手'
      }
    >
      <defs>
        <linearGradient id={fur} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FBF1E2" />
          <stop offset="1" stopColor="#EBD6B9" />
        </linearGradient>
        <radialGradient id={mask} cx="50%" cy="46%" r="56%">
          <stop offset="0" stopColor="#5E4032" stopOpacity="1" />
          <stop offset="0.68" stopColor="#6B4A3A" stopOpacity="0.94" />
          <stop offset="1" stopColor="#6B4A3A" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={iris} cx="42%" cy="36%" r="68%">
          <stop offset="0" stopColor="#A6DEFB" />
          <stop offset="0.55" stopColor="#4E9FE0" />
          <stop offset="1" stopColor="#2D6FB4" />
        </radialGradient>
      </defs>

      <ellipse cx="90" cy="166" rx="44" ry="7" fill="#3C2A1B" opacity="0.12" />

      {/* 尾巴 */}
      <g className="cat-tail">
        <path
          d="M130 147 C161 151 170 113 153 92 C148 85 139 88 138 96"
          fill="none"
          stroke="#6B4A3A"
          strokeWidth="14"
          strokeLinecap="round"
        />
      </g>

      {/* 身体 */}
      <g className="cat-body">
        <path
          d="M45 162 C39 128 50 101 90 100 C130 101 141 128 135 162 Z"
          fill={`url(#${fur})`}
          stroke="#DDC7AA"
          strokeWidth="2"
        />
        <path
          d="M67 160 C67 139 78 128 90 128 C102 128 113 139 113 160 Z"
          fill="#FFF8EC"
          opacity="0.88"
        />
        {/* 前腿和重点色爪子 */}
        <rect
          x="64"
          y="132"
          width="18"
          height="28"
          rx="9"
          fill={`url(#${fur})`}
          stroke="#E2CFB4"
          strokeWidth="1.5"
        />
        <rect
          x="98"
          y="132"
          width="18"
          height="28"
          rx="9"
          fill={`url(#${fur})`}
          stroke="#E2CFB4"
          strokeWidth="1.5"
        />
        <ellipse cx="73" cy="158" rx="10.5" ry="7.5" fill="#6B4A3A" />
        <ellipse cx="107" cy="158" rx="10.5" ry="7.5" fill="#6B4A3A" />
      </g>

      {/* 项圈和铃铛 */}
      <g className="cat-collar">
        <path
          d="M58 108 C72 118 108 118 122 108"
          fill="none"
          stroke="#C95232"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <circle cx="90" cy="121" r="6.2" fill="#F2C66D" stroke="#D8A64E" strokeWidth="1.5" />
        <path d="M87 121 h6" stroke="#B98A3B" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />
      </g>

      {/* 头 */}
      <g className="cat-head">
        <g className="cat-ears">
          <path d="M50 60 L44 18 L82 40 Z" fill="#6B4A3A" />
          <path d="M53 52 L49 29 L70 42 Z" fill="#D99B8C" opacity="0.75" />
          <path d="M130 60 L136 18 L98 40 Z" fill="#6B4A3A" />
          <path d="M127 52 L131 29 L110 42 Z" fill="#D99B8C" opacity="0.75" />
        </g>

        <ellipse
          cx="90"
          cy="72"
          rx="48"
          ry="38"
          fill={`url(#${fur})`}
          stroke="#DDC7AA"
          strokeWidth="2"
        />
        <ellipse cx="90" cy="78" rx="30" ry="24" fill={`url(#${mask})`} />

        {/* 腮红 */}
        <ellipse cx="60" cy="86" rx="6" ry="3.2" fill="#E9A48C" opacity="0.5" />
        <ellipse cx="120" cy="86" rx="6" ry="3.2" fill="#E9A48C" opacity="0.5" />

        {/* 眼睛：开心时弯成月牙；平时蓝眼睛会眨 */}
        {mood === 'happy' ? (
          <g
            className="cat-happy-eyes"
            fill="none"
            stroke="#2F211A"
            strokeWidth="3.4"
            strokeLinecap="round"
          >
            <path d="M64 75 Q72 66 80 75" />
            <path d="M100 75 Q108 66 116 75" />
          </g>
        ) : (
          <>
            <g className="cat-eye">
              <ellipse cx="72" cy="73" rx="9.7" ry="11.7" fill="#FFFDF6" />
              <ellipse cx="72" cy="74" rx="7.9" ry="9.8" fill={`url(#${iris})`} />
              <ellipse cx="72" cy="74" rx="3.4" ry="6.4" fill="#232A33" />
              <circle cx="69" cy="69" r="2.5" fill="#fff" />
              <circle cx="75" cy="78" r="1.3" fill="#fff" opacity="0.8" />
            </g>
            <g className="cat-eye">
              <ellipse cx="108" cy="73" rx="9.7" ry="11.7" fill="#FFFDF6" />
              <ellipse cx="108" cy="74" rx="7.9" ry="9.8" fill={`url(#${iris})`} />
              <ellipse cx="108" cy="74" rx="3.4" ry="6.4" fill="#232A33" />
              <circle cx="105" cy="69" r="2.5" fill="#fff" />
              <circle cx="111" cy="78" r="1.3" fill="#fff" opacity="0.8" />
            </g>
          </>
        )}

        {/* 嘴套、鼻子、嘴 */}
        <ellipse cx="90" cy="90" rx="15" ry="10.5" fill="#FFF6E8" opacity="0.9" />
        <path d="M86.5 86 L93.5 86 L90 90.5 Z" fill="#B57668" />
        {mood === 'happy' ? (
          <path
            d="M82.5 94 Q90 101.5 97.5 94"
            fill="none"
            stroke="#5B3A31"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M90 90.5 Q87 95 83.5 93 M90 90.5 Q93 95 96.5 93"
            fill="none"
            stroke="#5B3A31"
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}

        {/* 胡须 */}
        <g fill="none" stroke="#6B4A3A" strokeWidth="1.5" strokeLinecap="round" opacity="0.45">
          <path d="M61 88 L43 84" />
          <path d="M61 93 L41 93" />
          <path d="M61 97 L44 102" />
          <path d="M119 88 L137 84" />
          <path d="M119 93 L139 93" />
          <path d="M119 97 L136 102" />
        </g>
      </g>
    </svg>
  );
}
