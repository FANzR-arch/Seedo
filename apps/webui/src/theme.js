import { UIcolor } from './UIcolor';

export const THEME_COLORS = {
    // Earth Tones (Matching index.css E-Ink Theme)
    primary: UIcolor.基础色.绿.主,      // var(--color-mint) - Main Action / Dev
    secondary: UIcolor.基础色.红.主,    // var(--color-pink) - Warn / Work
    tertiary: UIcolor.基础色.黄.主,     // var(--color-yellow) - Highlight / Entertainment
    quaternary: UIcolor.基础色.蓝.主,   // var(--color-blue) - Info / Other

    // Backgrounds
    bgPrimary: UIcolor.基础色.纸张底,
    bgSecondary: UIcolor.基础色.纸张底2,

    // Text
    textMain: UIcolor.基础色.灰.一级,
    textDim: UIcolor.基础色.灰.三级,

    // Semantic Mapping for Charts
    Dev: UIcolor.基础色.绿.主,          // Olive Green
    Work: UIcolor.基础色.红.主,         // Terracotta
    Entertainment: UIcolor.基础色.黄.主,// Sand
    Other: UIcolor.基础色.蓝.主,        // Wash Blue
    Social: '#b7b7a4'        // Concrete
};
