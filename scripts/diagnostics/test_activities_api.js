// 测试新的 get_activities_by_date API
// 这个 API 返回详细的活动列表,包含 URL 和 page_type

const { invoke } = window.__TAURI__.core;

async function testActivitiesAPI() {
    console.log('=== 测试 get_activities_by_date API ===\n');

    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    console.log(`查询日期: ${today}\n`);

    try {
        const activities = await invoke('get_activities_by_date', { date: today });

        console.log(`✅ 获取到 ${activities.length} 条活动\n`);

        // 统计各种类型
        const withUrl = activities.filter(a => a.url && a.url !== '');
        const withPageType = activities.filter(a => a.page_type && a.page_type !== 'unknown');

        console.log(`📊 统计:`);
        console.log(`  - 包含 URL: ${withUrl.length} 条`);
        console.log(`  - 包含 page_type: ${withPageType.length} 条\n`);

        // 显示前 5 条包含 URL 的活动
        if (withUrl.length > 0) {
            console.log('🌐 前 5 条浏览器活动:\n');
            withUrl.slice(0, 5).forEach((activity, i) => {
                const time = new Date(activity.start_ts).toLocaleTimeString('zh-CN');
                const duration = Math.round((activity.end_ts - activity.start_ts) / 1000);
                console.log(`[${i + 1}] ${time} (${duration}秒)`);
                console.log(`    域名: ${activity.app_or_domain}`);
                console.log(`    标题: ${activity.title.substring(0, 50)}`);
                console.log(`    URL: ${activity.url.substring(0, 70)}`);
                console.log(`    类型: ${activity.page_type || 'unknown'}\n`);
            });
        }

        return activities;
    } catch (error) {
        console.error('❌ API 调用失败:', error);
        throw error;
    }
}

// 如果在浏览器控制台运行,自动执行
if (typeof window !== 'undefined' && window.__TAURI__) {
    testActivitiesAPI().then(activities => {
        console.log('✅ 测试完成!');
        console.log('活动数据已存储在变量中,可以进一步检查');
        window.testActivities = activities;
    });
}
