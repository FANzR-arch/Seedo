/*
[INPUT]  : None
[OUTPUT] : Array of Activity Objects (Historic)
[POS]    : 测试数据生成器
*/
const uuidv4 = () => Math.random().toString(36).substr(2, 9);

function generateMockData() {
    const activities = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const apps = [
        { name: 'Code', category: 'Dev', weight: 0.4 },
        { name: 'Chrome', category: 'Work', weight: 0.3 },
        { name: 'WeChat', category: 'Work', weight: 0.1 },
        { name: 'Steam', category: 'Entertainment', weight: 0.1 },
        { name: 'Spotify', category: 'Entertainment', weight: 0.05 },
        { name: 'Notion', category: 'Work', weight: 0.05 }
    ];

    // Generate for past 30 days
    for (let i = 30; i >= 1; i--) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);

        // Skip some weekends randomly (50% chance of low usage)
        const isWeekend = date.getDay() === 0 || date.getDay() === 6;
        if (isWeekend && Math.random() > 0.5) continue;

        // Work day: 9am - 6pm (plus overtime)
        // Weekend: 10am - 10pm (entertainment focused)
        let hour = isWeekend ? 10 : 9;
        const endHour = isWeekend ? 22 : 19; // simulate 7pm finish

        while (hour < endHour) {
            // Pick an app
            let app = isWeekend
                ? (Math.random() > 0.7 ? apps[3] : apps[4]) // Steam or Spotify
                : apps[Math.floor(Math.random() * apps.length)]; // Random mix

            // Adjust weights for work days manually if needed, but random is fine for mock
            if (!isWeekend && (app.name === 'Steam' || app.name === 'Spotify')) {
                if (Math.random() > 0.2) app = apps[0]; // Back to code
            }

            const duration = Math.floor(Math.random() * 1800) + 300; // 5m to 30m sessions

            // Create timestamps
            const startTime = new Date(date);
            startTime.setHours(hour);
            startTime.setMinutes(Math.floor(Math.random() * 60));

            // Log it
            activities.push({
                id: Date.now() - Math.floor(Math.random() * 10000000), // Random ID
                processName: app.name,
                title: `Mock Session - ${app.name}`,
                startTime: startTime.toISOString(),
                duration: duration, // seconds
                category: app.category,
                mock: true // flag
            });

            // Advance time
            hour += duration / 3600;
        }
    }

    return activities;
}

module.exports = { generateMockData };
