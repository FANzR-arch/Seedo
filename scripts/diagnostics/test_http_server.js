/*
[INPUT]  ：None
[OUTPUT] ：Console logs verifying HTTP server status
[POS]    ：scripts/diagnostics/test_http_server.js, Diagnostic Tool
[DECISION]：Standalone script to verify communication with the local Seedo HTTP server
*/
const http = require("http");

console.log("=== HTTP 服务器连接测试 ===\n");

// Test connection to localhost:16123
const options = {
  hostname: "127.0.0.1",
  port: 16123,
  path: "/activity",
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
};

const testData = JSON.stringify({
  url: "https://test.example.com",
  title: "Test Page",
  pageType: "other",
  timestamp: Date.now(),
});

const req = http.request(options, (res) => {
  console.log(`✅ HTTP 服务器响应: ${res.statusCode}`);

  if (res.statusCode === 200) {
    console.log("✅ 服务器工作正常!\n");
    console.log("问题可能在于:");
    console.log("  1. 浏览器扩展未安装");
    console.log("  2. 扩展未重新加载");
    console.log("  3. 扩展权限不足\n");
    console.log("请检查:");
    console.log("  - 打开 edge://extensions");
    console.log("  - 确认 Seedo 扩展已启用");
    console.log("  - 点击扩展图标,查看状态");
  }

  res.on("data", () => { });
});

req.on("error", (e) => {
  console.log(`❌ HTTP 服务器连接失败: ${e.message}\n`);
  console.log("问题诊断:");
  console.log("  - HTTP 服务器未运行");
  console.log("  - 端口 16123 被占用\n");
  console.log("解决方案:");
  console.log("  1. 检查 Seedo 应用是否正在运行");
  console.log(
    '  2. 查看终端输出是否有 "HTTP Server listening on 127.0.0.1:16123"',
  );
  console.log("  3. 如果没有,重启应用");
});

req.write(testData);
req.end();
