/*
[INPUT]  ：text (加载文案), caption (副标题文案，可选)
[OUTPUT] ：UI 组件 - 种子生长动画
[POS]    ：AI 悬浮窗 / 仪表盘全局加载提示区
[DECISION]：采用纯正的新粗野主义（Neubrutalism）美学：去除花盆，使用高纯度色块，辅以纯黑色的硬边复制阴影。动画保留弹簧般的回弹与顿挫感。
*/
import React from "react";

const SeedGrowthLoader = ({
  text = "正在解析数据...",
  caption = "连接 AI 大脑中...",
}) => {
  return (
    <div className="seed-growth-container" role="status" aria-live="polite">
      <div className="svg-wrapper" aria-hidden="true">
        <svg viewBox="0 0 500 500" xmlns="http://www.w3.org/2000/svg">
          {/* 1. 种子 (seed) */}
          <g id="seed" className="seed-anim">
            {/* 黑色硬阴影 */}
            <ellipse
              cx="258"
              cy="413"
              rx="20"
              ry="14"
              fill="var(--border-color, #000)"
            />
            {/* 本体 */}
            <ellipse
              cx="250"
              cy="405"
              rx="20"
              ry="14"
              fill="var(--yellow-main, #FFCC00)"
              stroke="var(--border-color, #000)"
              strokeWidth="4"
            />
            <path
              d="M 235 405 L 265 405"
              stroke="var(--border-color, #000)"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>

          {/* 幼苗整体 */}
          <g id="seedling" className="seedling-anim">
            {/* 2. 主茎 (stem) */}
            {/* 粗野主义：不画阴影，只用极粗的描边和极亮的内填色对比 */}
            <g id="stem-group">
              <path
                className="stem-anim"
                d="M 250 405 C 265 305 265 205 245 110"
                fill="none"
                stroke="var(--border-color, #000)"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <path
                className="stem-anim"
                d="M 250 405 C 265 305 265 205 245 110"
                fill="none"
                stroke="var(--green-main, #00FF66)"
                strokeWidth="6"
                strokeLinecap="round"
              />
            </g>

            {/* 3. 左叶 (leaf-left) */}
            <g id="leaf-left" className="leaf-left-anim">
              <g className="leaf-container">
                {/* 黑色硬阴影减半并变浅 */}
                <path
                  d="M 261 280 Q 150 280 140 180 Q 200 150 261 280 Z"
                  fill="var(--border-color, rgba(0,0,0,0.4))"
                  transform="translate(4, 4)"
                />
                {/* 本体 */}
                <path
                  d="M 261 280 Q 150 280 140 180 Q 200 150 261 280 Z"
                  fill="var(--green-main, #00FF66)"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
                <path
                  d="M 261 280 L 155 190"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </g>
            </g>

            {/* 4. 右叶 (leaf-right) */}
            <g id="leaf-right" className="leaf-right-anim">
              <g className="leaf-container">
                {/* 黑色硬阴影减半并变浅 */}
                <path
                  d="M 256 170 Q 270 80 350 70 Q 370 140 256 170 Z"
                  fill="var(--border-color, rgba(0,0,0,0.4))"
                  transform="translate(4, 4)"
                />
                {/* 本体 */}
                <path
                  d="M 256 170 Q 270 80 350 70 Q 370 140 256 170 Z"
                  fill="var(--green-main, #00FF66)"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
                <path
                  d="M 256 170 L 340 85"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </g>
            </g>

            {/* 5. 顶端花朵与绽放星芒 */}
            <g id="flower-group">
              {/* 星芒火花 (Sparkles) */}
              <g
                className="sparkles-anim"
                stroke="var(--yellow-main, #FFCC00)"
                strokeWidth="5"
                strokeLinecap="round"
              >
                <line x1="245" y1="50" x2="245" y2="70" />
                <line x1="245" y1="170" x2="245" y2="150" />
                <line x1="185" y1="110" x2="205" y2="110" />
                <line x1="305" y1="110" x2="285" y2="110" />
                <line x1="202" y1="67" x2="216" y2="81" />
                <line x1="288" y1="153" x2="274" y2="139" />
                <line x1="288" y1="67" x2="274" y2="81" />
                <line x1="202" y1="153" x2="216" y2="139" />
              </g>

              {/* 花朵整体带有硬边阴影 */}
              <g id="flower" className="flower-anim">
                {/* 统一黑色硬阴影底层减半更透明 */}
                <g
                  transform="translate(3, 3)"
                  fill="var(--border-color, rgba(0,0,0,0.4))"
                >
                  <circle cx="245" cy="88" r="16" />
                  <circle cx="266" cy="103" r="16" />
                  <circle cx="258" cy="128" r="16" />
                  <circle cx="232" cy="128" r="16" />
                  <circle cx="224" cy="103" r="16" />
                  <circle cx="245" cy="110" r="14" />
                </g>

                {/* 放大后的花朵本体 */}
                <circle
                  cx="245"
                  cy="88"
                  r="16"
                  fill="var(--red-main, #FF3366)"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                />
                <circle
                  cx="266"
                  cy="103"
                  r="16"
                  fill="var(--red-main, #FF3366)"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                />
                <circle
                  cx="258"
                  cy="128"
                  r="16"
                  fill="var(--red-main, #FF3366)"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                />
                <circle
                  cx="232"
                  cy="128"
                  r="16"
                  fill="var(--red-main, #FF3366)"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                />
                <circle
                  cx="224"
                  cy="103"
                  r="16"
                  fill="var(--red-main, #FF3366)"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                />

                {/* 饱满的花芯 */}
                <circle
                  cx="245"
                  cy="110"
                  r="14"
                  fill="var(--yellow-main, #FFCC00)"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                />

                {/* 花芯细节(笑脸/纹理) */}
                <path
                  d="M 238 112 Q 245 120 252 112"
                  fill="none"
                  stroke="var(--border-color, #000)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </g>
            </g>
          </g>
        </svg>
      </div>

      <div className="loading-text-stack">
        <h3 className="loading-title">{text}</h3>
        {caption && <span className="loading-sub">{caption}</span>}
      </div>

      <style>{`
        .seed-growth-container {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 16px;
            padding: 32px;
            --anim-duration: 6s; /* 减慢动画 */
            --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
            --ease-linear: linear;
            --ease-step: steps(2, end);
        }

        .seed-growth-container .svg-wrapper {
            width: 140px;
            height: 140px;
            position: relative;
            /* 减轻整体粗野主义外透阴影底色 */
            filter: drop-shadow(4px 4px 0px var(--border-color, rgba(0,0,0,0.4)));
        }

        .seed-growth-container .svg-wrapper > svg {
            width: 100%;
            height: 100%;
            overflow: visible;
        }

        /* 动画关键帧 - 增强爆发力 */
        @keyframes seed-growth-seed-action {
            0%, 8% { transform: translate(0, 0) scale(1); opacity: 1; }
            10% { transform: translate(-8px, 8px) scale(1); }
            12% { transform: translate(8px, -4px) scale(1); }
            14% { transform: translate(-4px, -8px) scale(1); }
            16% { transform: translate(8px, 8px) scale(1); }
            18% { transform: translate(0, 0) scale(1.4); opacity: 1; animation-timing-function: var(--ease-spring); }
            22%, 88% { transform: scale(0); opacity: 0; }
            94%, 100% { transform: scale(1); opacity: 1; animation-timing-function: var(--ease-spring); }
        }

        @keyframes seed-growth-stem-grow {
            0%, 20% { stroke-dashoffset: 360; }
            40%, 90% { stroke-dashoffset: 0; }
            95%, 100% { stroke-dashoffset: 360; }
        }

        @keyframes seed-growth-pop-bounce-left {
            0%, 40% { transform: scale(0) rotate(30deg); }
            45%, 90% { transform: scale(1) rotate(0deg); }
            95%, 100% { transform: scale(0) rotate(30deg); }
        }

        @keyframes seed-growth-pop-bounce-right {
            0%, 45% { transform: scale(0) rotate(-30deg); }
            50%, 90% { transform: scale(1) rotate(0deg); }
            95%, 100% { transform: scale(0) rotate(-30deg); }
        }

        @keyframes seed-growth-sway-steps {
            0%, 65% { transform: rotate(0deg); }
            70% { transform: rotate(8deg); }
            75% { transform: rotate(-5deg); }
            80% { transform: rotate(4deg); }
            85%, 100% { transform: rotate(0deg); }
        }

        @keyframes seed-growth-pop-bounce-flower {
            0%, 55% { transform: scale(0); }
            60%, 90% { transform: scale(2); } /* 放大一倍 */
            95%, 100% { transform: scale(0); }
        }

        @keyframes seed-growth-pop-burst {
            0%, 55% { transform: scale(0.5); opacity: 0; stroke-width: 5px; }
            60% { transform: scale(1.6); opacity: 1; stroke-width: 6px; } /* 爆炸幅度匹配两倍大小的蕾 */
            65%, 100% { transform: scale(2.4); opacity: 0; stroke-width: 0px; }
        }

        /* 元素绑定与原点 */
        .seed-growth-container .seed-anim {
            transform-origin: 250px 405px;
            animation: seed-growth-seed-action var(--anim-duration) var(--ease-step) infinite;
        }

        .seed-growth-container .stem-anim {
            stroke-dasharray: 360;
            stroke-dashoffset: 360;
            animation: seed-growth-stem-grow var(--anim-duration) var(--ease-linear) infinite forwards;
        }

        .seed-growth-container .leaf-left-anim {
            transform-origin: 261px 280px;
            animation: seed-growth-pop-bounce-left var(--anim-duration) cubic-bezier(0.175, 0.885, 0.32, 1.275) infinite;
        }

        .seed-growth-container .leaf-right-anim {
            transform-origin: 256px 170px;
            animation: seed-growth-pop-bounce-right var(--anim-duration) cubic-bezier(0.175, 0.885, 0.32, 1.275) infinite;
        }

        .seed-growth-container .flower-anim {
            transform-origin: 245px 110px;
            animation: seed-growth-pop-bounce-flower var(--anim-duration) cubic-bezier(0.34, 1.56, 0.64, 1.5) infinite;
        }

        .seed-growth-container .sparkles-anim {
            transform-origin: 245px 110px;
            animation: seed-growth-pop-burst var(--anim-duration) ease-out infinite;
        }

        .seed-growth-container .seedling-anim {
            transform-origin: 250px 420px;
            animation: seed-growth-sway-steps var(--anim-duration) var(--ease-step) infinite;
        }

        /* Loading 文本动画 */
        .seed-growth-container .loading-text-stack {
            text-align: center;
            animation: seed-growth-fade-in 1s ease-out 0.5s both;
            /* 粗野主义：文字更硬朗 */
            font-family: inherit; 
        }
        .seed-growth-container .loading-title {
            font-size: 1.1rem;
            font-weight: 900;
            letter-spacing: 0.1em;
            margin-bottom: 8px;
            text-transform: uppercase;
            color: var(--text-main, #000);
            text-shadow: 2px 2px 0px var(--bg-secondary, rgba(0,0,0,0.1));
        }
        .seed-growth-container .loading-sub {
            font-size: 0.8rem;
            /* Dark text on the yellow chip in both themes */
            color: var(--text-on-accent, #111);
            font-weight: 800;
            animation: seed-growth-pulse-text 1.5s steps(2, end) infinite;
            background: var(--yellow-main, #FFCC00);
            padding: 4px 8px;
            border: 2px solid var(--border-color, #000);
            box-shadow: 2px 2px 0px var(--border-color, #000);
            display: inline-block;
        }

        @keyframes seed-growth-fade-in {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
        }
        @keyframes seed-growth-pulse-text {
            0%, 100% { transform: scale(1); }
            50% { transform: scale(1.05); }
        }

        /* Respect reduced-motion: show the grown plant as a static frame */
        @media (prefers-reduced-motion: reduce) {
            .seed-growth-container *,
            .seed-growth-container .loading-text-stack {
                animation: none !important;
            }
            .seed-growth-container .seed-anim,
            .seed-growth-container .sparkles-anim { opacity: 0; }
            .seed-growth-container .stem-anim { stroke-dashoffset: 0; }
            .seed-growth-container .flower-anim { transform: scale(2); }
        }
            `}</style>
    </div>
  );
};

export default SeedGrowthLoader;
