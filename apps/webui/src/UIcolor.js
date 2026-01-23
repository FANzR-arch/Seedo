/*
[INPUT]  ：index.css, theme.js
[OUTPUT] ：Unified UI Color System
[POS]    ：Global Color Definition
[DECISION]：Centralized color management using hierarchical Chinese naming.
            Theme: "Vintage Tool Manual" (复古工具手册) - Sage Green, Warm Paper, Soft Black.
*/

// 1. 基础色族 (Palette Definition)
// 1. 基础色族 (Palette Definition)
const 基础色 = {
    纯黑: '#111111', // Soft Black for strokes and text
    纯白: '#FFFFFF',

    // 纸张色系 (复古纸张感)
    纸张底: '#F5F1E8',  // 复古纸张背景
    纸张底2: '#FFFFFF', // 卡片/面板白底
    纸张底3: '#EFE9DD', // 分区底色/强调底

    // 灰色系 (温和的中性灰)
    灰: {
        一级: '#111111', // 主文本
        二级: '#4B4B4B', // 次级
        三级: '#6B6B6B', // 次要文本/说明
        四级: '#999999', // 禁用/非常弱的文本
        五级: '#111111', // 边框通常用纯黑，这里保留引用
        六级: '#D1D5DB', // 禁用边框
        七级: '#E5E5E5', // 分割线
        八级: '#F4F4F5', // 禁用背景
        九级: '#F0F0F0', // 悬浮
        十级: '#E5E5E5', // 按下
        深色: '#1C1C1E', // 暗黑模式备用
    },

    // 品牌色 / 功能色 (Morandi / Muted Earth Tones)
    绿: {
        主: '#4ECDC4',    // 活力绿 (Tiffany Green) - Vibrant & Modern
        高亮: '#71D7D0',  // 较浅的活力绿 (Light Tiffany)
        弱化: '#E0F7F6',  // 极浅活力绿 (Feather Tiffany)
    },
    红: {
        主: '#CC7A73',    // 陶土红 (Muted Clay)
        高亮: '#E09892',
        弱化: '#F8ECEA',
    },
    蓝: {
        主: '#8E9CB0',    // 钢蓝灰 (Steel Blue)
        高亮: '#B0BACF',
        弱化: '#EEF1F6',
    },
    黄: {
        主: '#D9C688',    // 亚麻黄 (Harvest Gold)
        高亮: '#E8D9AB',
        弱化: '#F9F6EB',
    },
    紫: {
        主: '#B5AEC4',    // 雾灰紫 (Muted Lavender)
        弱化: '#F6F5F9',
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
        主色上的文字: 基础色.纯白, // 鼠尾草绿较深，配白字更好？或者配深黑。复古风格通常配白或深棕。这里用白试一下，或者保持黑。
        // User didn't specify text on primary. Sage Green #7BAA7A is mid-tone. Black text is safer for contrast (AAA). White might be AA.
        // Let's stick to Soft Black for "Tool Manual" feel (ink on paper).
        // Actually, usually tool manuals have black text on colored labels.
        强调色上的文字: 基础色.纯黑,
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
            默认: 基础色.纯黑, // #111111
            强烈: 基础色.纯黑,
            柔和: 基础色.灰.六级,
        },
        分割线: {
            默认: 基础色.纯黑,
            柔和: 基础色.灰.七级,
        },
        聚焦环: 基础色.绿.主,
    },

    阴影: {
        硬阴影: {
            xs: `2px 2px 0 0 ${基础色.纯黑}`,
            sm: `3px 3px 0 0 ${基础色.纯黑}`,
            md: `5px 5px 0 0 ${基础色.纯黑}`,
            lg: `8px 8px 0px ${基础色.纯黑}`,
        },
        柔阴影: {
            sm: '0 1px 2px 0 rgba(17, 17, 17, 0.05)',
        },
    },

    状态: {
        悬浮: {
            背景: 基础色.灰.九级,
        },
        按下: {
            背景: 基础色.绿.弱化,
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
            1: 基础色.绿.主,
            2: 基础色.红.主,
            3: 基础色.蓝.主,
            4: 基础色.黄.主,
            5: 基础色.紫.主,
        },
        网格线: 基础色.灰.七级,
        坐标轴: 基础色.灰.三级,
    },

    // 3. 组件族 (Component Tokens)
    组件: {
        卡片: {
            背景: 基础色.纸张底2, // 白卡片
            边框: 基础色.纯黑,   // 黑边框
        },
        KPI大卡: {
            类型1: { 背景: 基础色.蓝.弱化 },
            类型2: { 背景: 基础色.红.弱化 },
            类型3: { 背景: 基础色.黄.弱化 },
            文字: 基础色.纯黑,
        },
        标签: {
            背景: 基础色.纸张底2, // 白底
            文字: 基础色.纯黑,
            边框: 基础色.纯黑,
        },
        Tab: {
            默认: {
                背景: 'transparent',
                文字: 基础色.灰.三级,
            },
            选中: {
                背景: 基础色.绿.主,
                文字: 基础色.纯黑,
                边框: 基础色.纯黑,
            }
        },
        按钮: {
            默认: {
                背景: 基础色.纸张底2, // 白按钮
                文字: 基础色.纯黑,
                边框: 基础色.纯黑,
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
            边框: 基础色.纯黑,
        },
        开关: {
            轨道: {
                默认: 基础色.纸张底3,
                激活: 基础色.绿.主, // Unified with Primary Sage Green
            },
            滑块: 基础色.纯白,
            边框: 基础色.纯黑
        }
    }
};

export default UIcolor;
