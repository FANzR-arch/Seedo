# 调试步骤

## 观察终端输出

重启应用后，请在浏览器中访问几个网站（如 bilibili.com, github.com），然后观察终端中的日志输出。

### 期望看到的日志：

1. **HTTP服务器接收数据**：
```
[HTTP Server] Received: https://www.bilibili.com - 哔哩哔哩
```

2. **采集器使用URL**：
```
[Collector] Using browser URL: https://www.bilibili.com
```

3. **记录网站**：
```
[Collector] Recording website: bilibili.com (path cleared)
```

### 诊断方式：

- **如果看不到 [HTTP Server] 日志**：扩展没有正确发送数据，需要检查扩展
- **如果看到 [HTTP Server] 但没有 [Collector]**：时间窗口问题或浏览器进程名不匹配
- **如果都看到但前端没显示**：前端判断逻辑问题

## 检查扩展状态

1. 打开浏览器扩展管理页
2. 找到 Seedo 扩展
3. 点击"详细信息"
4. 点击"查看视图：Service Worker"
5. 在弹出的控制台中查看是否有网络请求错误
