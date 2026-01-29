# 重启应用并检查监控线程

## 步骤 1: 停止当前应用
在运行 `npm run dev` 的终端按 `Ctrl+C`

## 步骤 2: 重新启动
```powershell
npm run dev
```

## 步骤 3: 等待 20 秒
让监控线程有时间启动并输出心跳日志

## 步骤 4: 检查日志
```powershell
Get-Content sidecar.log -Tail 20
```

**预期看到**:
```
[INFO] Starting Seedo Sidecar...
[INFO] [Monitor] Thread started successfully
[INFO] [Monitor] Entering monitoring loop
[INFO] [Monitor] Heartbeat: iteration 10
[INFO] [Monitor] Heartbeat: iteration 20
```

如果看到这些日志,说明监控线程正常工作。
如果只看到前两行,说明线程在进入循环前崩溃。
如果一条都没有,说明线程根本没启动。
