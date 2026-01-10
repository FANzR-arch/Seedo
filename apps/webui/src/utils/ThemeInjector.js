/*
[INPUT]  ：UIcolor.js
[OUTPUT] ：Dynamic CSS Variables
[POS]    ：Utils / Theme Engine
[DECISION]：Recursively flatten the UIcolor object to generate CSS variables. 
            This allows pure JS control over styles and enables hot-reloading of colors.
*/

import { UIcolor } from '../UIcolor';

/**
 * Flattens a nested object into a single-depth object with dash-separated keys.
 * e.g., { 基础色: { 绿: { 主: '#fff' } } } -> { '基础色-绿-主': '#fff' }
 */
function flattenObject(obj, prefix = '') {
    return Object.keys(obj).reduce((acc, key) => {
        const value = obj[key];
        const newKey = prefix ? `${prefix}-${key}` : key;

        if (typeof value === 'object' && value !== null) {
            Object.assign(acc, flattenObject(value, newKey));
        } else {
            acc[newKey] = value;
        }
        return acc;
    }, {});
}

/**
 * Injects UIcolor tokens as CSS variables into the document root.
 */
export function injectThemeVariables() {
    const flatColors = flattenObject(UIcolor);
    const root = document.documentElement;

    // 1. Inject Semantic Tokens directly (Primary Source of Truth)
    Object.entries(flatColors).forEach(([key, value]) => {
        // CSS variable names should correspond to the path keys
        // e.g., var(--基础色-纯黑)
        root.style.setProperty(`--${key}`, value);
    });

    // 2. Map Legacy variable names to New Token paths (Backwards Compatibility)
    // This bridges the gap between old index.css names and new UIcolor structure
    const legacyMap = {
        '--bg-primary': flatColors['基础色-纸张底'],
        '--bg-secondary': flatColors['基础色-纸张底2'],
        '--bg-tertiary': flatColors['基础色-纸张底3'],

        '--text-main': flatColors['基础色-灰-一级'],
        '--text-dim': flatColors['基础色-灰-三级'],

        '--color-mint': flatColors['基础色-绿-主'],
        '--color-pink': flatColors['基础色-红-主'],
        '--color-yellow': flatColors['基础色-黄-主'],
        '--color-blue': flatColors['基础色-蓝-主'],
        '--color-purple': flatColors['基础色-紫-主'],

        '--border-color': flatColors['基础色-纯黑'],
        // Add more legacy mappings if needed
    };

    Object.entries(legacyMap).forEach(([key, value]) => {
        if (value) root.style.setProperty(key, value);
    });

    console.log('[ThemeInjector] Colors injected successfully:', Object.keys(flatColors).length);
}
