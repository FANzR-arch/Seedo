/*
[INPUT]  ：v8 module
[OUTPUT] ：Memory usage logs, auto GC trigger
[POS]    ：Diagnostic tool for memory monitoring
[DECISION]：10-minute interval monitoring with auto-GC at 500MB threshold to prevent runaway growth
*/
const v8 = require('v8');

function startMonitoring() {
    console.log('[MEMORY-MONITOR] Started (interval: 10min)');

    setInterval(() => {
        const stats = v8.getHeapStatistics();
        const used = Math.round(stats.used_heap_size / 1024 / 1024);
        const total = Math.round(stats.heap_size_limit / 1024 / 1024);
        const percent = Math.round((used / total) * 100);

        console.log(`[MEMORY] ${used}MB / ${total}MB (${percent}%)`);

        // Auto-GC trigger at 500MB threshold
        if (used > 500) {
            console.warn(`[MEMORY] High usage detected (${used}MB). Forcing GC...`);
            if (global.gc) {
                global.gc();
                const afterStats = v8.getHeapStatistics();
                const afterUsed = Math.round(afterStats.used_heap_size / 1024 / 1024);
                console.log(`[MEMORY] GC done. New usage: ${afterUsed}MB (freed ${used - afterUsed}MB)`);
            } else {
                console.warn('[MEMORY] global.gc not available. Run with --expose-gc flag.');
            }
        }
    }, 600000); // Every 10 minutes
}

module.exports = { startMonitoring };
