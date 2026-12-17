# 让 AI 协助安装 PigBoyPet

这份说明给有终端权限的 AI 编程助手使用。目标是在用户自己的 Mac 上从源码构建并安装，避免直接运行 Windows 文件。

## 安全边界

- 不要索取或使用 GitHub 密码、恢复代码、邮箱验证码。
- 不要下载并运行仓库中的 `.exe` 文件。
- 不要静默执行 `xattr -dr com.apple.quarantine`。
- 如果出现 Gatekeeper 或隐私权限弹窗，应先向用户解释，再由用户确认。

## 第一步：检查环境

在仓库根目录执行：

```bash
uname -s
uname -m
node --version
```

预期结果是 `Darwin`，架构为 `arm64` 或 `x86_64`，Node.js 版本至少为 20。

如果缺少 Node.js，可以使用官方安装包、Homebrew 或用户已有的版本管理工具。安装系统工具前先征得用户同意。

## 第二步：构建并安装

```bash
bash scripts/install-macos.sh
```

脚本会：

1. 执行 `npm ci`。
2. 根据芯片类型构建 Intel 或 Apple 芯片版本。
3. 复制到 `~/Applications/PigBoyPet.app`。
4. 进行本地 ad-hoc 签名。
5. 启动应用并打开 macOS 权限设置。

## 第三步：检查权限

全局键盘和鼠标反馈需要用户在以下位置手动开启权限：

- `系统设置 → 隐私与安全性 → 辅助功能`
- `系统设置 → 隐私与安全性 → 输入监控`

授权后必须完全退出并重新打开 PigBoyPet。

AI 不应声称能够绕过这些系统权限。用户必须亲自确认。

## 第四步：验证

1. 在其他应用中敲击键盘，确认角色有按键反馈。
2. 移动和点击鼠标，确认姿态切换。
3. 右键检查“切换形态”是否能在握鼠标和托下巴之间切换。
4. 右键检查“按键反馈”开关是否正常显示，并在关闭后确认手指仍会按动。
5. 如果完全没有键盘或鼠标反馈，检查程序日志：`~/Library/Application Support/PigBoyPet/app.log`。

## 卸载

```bash
rm -rf "$HOME/Applications/PigBoyPet.app"
```

删除应用后，可以在系统设置的隐私列表中移除残留的 PigBoyPet 权限记录。
