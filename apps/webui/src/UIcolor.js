/*
[INPUT]  ：index.css, theme.js
[OUTPUT] ：Unified UI Color System
[POS]    ：Global Color Definition
[DECISION]：Centralized color management using hierarchical Chinese naming.
            Theme: "Vintage Tool Manual" (复古工具手册) - Sage Green, Warm Paper, Soft Black.
*/

// 1. 基础色族 (Palette Definition)
// 1. 基础色族 (Palette Definition)
/*
[INPUT]  ：index.css (CSS Variables)
[OUTPUT] ：Unified UI Color System pointing to CSS Vars
[POS]    ：Global Color Definition
[DECISION]：Delegating values to CSS variables for Theme support (Dark Mode).
*/

// 1. 基础色族 (Palette Definition - References)
// 注意：返回的是 'var(--variable-name)' 字符串，React/CSS 均可解析
const 基础色 = {
    // 基础
    纯黑: 'var(--color-black)',
    纯白: 'var(--color-white)',

    // 纸张色系
    纸张底: 'var(--color-paper-1)',
    纸张底2: 'var(--color-paper-2)',
    纸张底3: 'var(--color-paper-3)',

    // 灰色系
    灰: {
        一级: 'var(--gray-1)',
        二级: 'var(--gray-2)',
        三级: 'var(--gray-3)',
        四级: 'var(--gray-4)',
        五级: 'var(--gray-5)',
        六级: 'var(--gray-6)',
        七级: 'var(--gray-7)',
        八级: 'var(--gray-8)',
        九级: 'var(--gray-9)',
        十级: 'var(--gray-10)',
        深色: '#1C1C1E', // 保留硬编码后备
    },

    // 品牌色
    绿: {
        主: 'var(--green-main)',
        高亮: 'var(--green-highlight)',
        弱化: 'var(--green-muted)',
    },
    红: {
        主: 'var(--red-main)',
        高亮: 'var(--red-highlight)',
        弱化: 'var(--red-muted)',
    },
    蓝: {
        主: 'var(--blue-main)',
        高亮: 'var(--blue-highlight)',
        弱化: 'var(--blue-muted)',
    },
    黄: {
        主: 'var(--yellow-main)',
        高亮: 'var(--yellow-highlight)',
        弱化: 'var(--yellow-muted)',
    },
    紫: {
        主: 'var(--purple-main)',
        弱化: 'var(--purple-muted)',
    }
};

// 2. 语义别名 (Semantic Token Mapping)
export const UIcolor = {
    基础色,

    容器: {
        应用背景: {
            默认: 基础色.纸张底,
        },
        面板: {
            默认: 基础色.纸张底2,
            柔和: 基础色.纸张底3,
        },
        卡片: {
            默认: 基础色.纸张底2,
        },
    },

    文字: {
        主: 基础色.灰.一级,
        次: 基础色.灰.三级,
        禁用: 基础色.灰.四级,
        主色上的文字: 'var(--text-on-primary)',
        强调色上的文字: 'var(--text-on-accent)',
    },

    语义色: {
        主色: 基础色.绿.主,
        强调色: 基础色.绿.主,
        信息: 基础色.蓝.主,
        成功: 基础色.绿.主,
        警告: 基础色.黄.主,
        危险: 基础色.红.主,
    },

    描边: {
        边框: {
            默认: 'var(--border-color)',
            强烈: 'var(--border-color)',
            柔和: 'var(--border-soft)',
        },
        分割线: {
            默认: 'var(--divider)',
            柔和: 'var(--divider)',
        },
        聚焦环: 基础色.绿.主,
    },

    阴影: {
        硬阴影: {
            xs: `2px 2px 0 0 var(--shadow-color)`,
            sm: `3px 3px 0 0 var(--shadow-color)`,
            md: `5px 5px 0 0 var(--shadow-color)`,
            lg: `8px 8px 0px var(--shadow-color)`,
            color: 'var(--shadow-color)'
        },
        柔阴影: {
            // Note: alpha values in CSS vars are tricky if not using color-mix() or hsl components.
            // keeping this minimal for now.
            sm: '0 1px 2px 0 var(--border-soft)',
        },
    },

    状态: {
        悬浮: {
            背景: 'var(--hover-bg)',
        },
        按下: {
            背景: 'var(--active-bg)',
        },
        选中: {
            背景: 基础色.绿.主,
            文字: 基础色.纯黑,
        },
        禁用: {
            背景: 基础色.灰.八级,
            文字: 基础色.灰.四级,
            描边: 基础色.灰.六级,
        },
    },

    图表: {
        序列: {
            1: 'var(--chart-seq-1)',
            2: 'var(--chart-seq-2)',
            3: 'var(--chart-seq-3)',
            4: 'var(--chart-seq-4)',
            5: 'var(--chart-seq-5)',
        },
        网格线: 'var(--chart-grid)',
        坐标轴: 'var(--chart-axis)',
    },

    // 3. 组件族 (Component Tokens)
    组件: {
        卡片: {
            背景: 基础色.纸张底2,
            边框: 'var(--border-color)',
        },
        KPI大卡: {
            类型1: { 背景: 基础色.蓝.弱化 },
            类型2: { 背景: 基础色.红.弱化 },
            类型3: { 背景: 基础色.黄.弱化 },
            文字: 基础色.纯黑,
        },
        标签: {
            背景: 基础色.纸张底2,
            文字: 基础色.纯黑,
            边框: 'var(--border-color)',
        },
        Tab: {
            默认: {
                背景: 'transparent',
                文字: 基础色.灰.三级,
            },
            选中: {
                背景: 基础色.绿.主,
                文字: 基础色.纯黑,
                边框: 'var(--border-color)',
            }
        },
        按钮: {
            默认: {
                背景: 基础色.纸张底2,
                文字: 基础色.纯黑,
                边框: 'var(--border-color)',
            },
            主按钮: {
                背景: 基础色.绿.主,
                文字: 基础色.纯黑,
            },
            危险: {
                背景: 基础色.红.主,
                文字: 基础色.纯黑,
            }
        },
        图表容器: {
            背景: 基础色.纸张底2,
            边框: 'var(--border-color)',
        },
        开关: {
            轨道: {
                默认: 基础色.纸张底3,
                激活: 基础色.绿.主,
            },
            滑块: 基础色.纯白,
            边框: 'var(--border-color)'
        }
    }
};

// Backwards compatibility alias for shadow
UIcolor.阴影.硬阴影.xs = `2px 2px 0 0 var(--shadow-color)`; // Re-assign with correct variable
UIcolor.阴影.硬阴影.sm = `3px 3px 0 0 var(--shadow-color)`;
UIcolor.阴影.硬阴影.md = `5px 5px 0 0 var(--shadow-color)`;
UIcolor.阴影.硬阴影.lg = `8px 8px 0px var(--shadow-color)`;


export default UIcolor;
