# 飞书 · 实时回复卡片

适配 [OpenClaw v2026.12.12-beta.3](https://github.com/openclaw/openclaw/tree/81a976ffa537a84d83a7e2c20615ebff3495be55) 和同版 @openclaw/feishu。补丁 01–05 实现模型信息、即时确认、卡片更新和测试隔离，06–08 加入计时、进度折叠和模型切换，09–11 统一群聊准入、规范页脚并提前发送 Typing 表情。

## 从上游构建

准备 Git、Node 24.24.0、pnpm 12.15.0 和 shasum。在本仓库根目录执行。所有修改都在新建的临时目录中。

```sh
set -eu
patches="$PWD/feishu"
work=$(mktemp -d)
git clone --depth 1 --branch v2026.12.12-beta.3 https://github.com/openclaw/openclaw.git "$work/host"
cd "$work/host"
test "$(git rev-parse HEAD)" = 81a976ffa537a84d83a7e2c20615ebff3495be55
pnpm install --frozen-lockfile --ignore-scripts
for patch in "$patches"/patches/*.patch; do git apply "$patch"; done
pnpm protocol:validators:prepare
pnpm exec tsc -p packages/plugin-sdk/tsconfig.json --noCheck
pnpm exec tsc --noEmit -p extensions/feishu/tsconfig.json
OPENCLAW_TRACE_UPDATE=1 pnpm exec vitest run extensions/feishu/src/delivery-trace.test.ts
shasum -a 256 -c "$patches/fixtures.sha256"
pnpm exec vitest run extensions/feishu/ --maxWorkers=2
node --import ./scripts/tsx.mjs scripts/lib/plugin-npm-runtime-build.mts extensions/feishu
```

第一次运行用模拟 SDK 与模拟 HTTP 在本地更新测试样本，四份发生变化的样本须通过固定摘要校验。第二次按验证模式运行完整插件测试。输出目录是 `extensions/feishu/dist`，保留包括 `.setup` 和 `.source-module-urls` 在内的隐藏内容。安装、升级覆盖风险和回滚见[首页](../README.md#安装升级与恢复)。

## 配置与验收

在测试账号启用 `renderMode: "card"`、`streaming.mode: "partial"`、`streaming.block.enabled: false` 和 `typingIndicator: true`。

- 连发两条消息，确认通过去重与权限检查的消息分别出现 Typing 表情，结束后清理。检查需要提及时未提及的群消息不会误触发。接口延迟或失败会影响表情出现和清理。
- 卡片先显示“收到，正在处理…”，再更新公开文字和工具类别。终稿在折叠面板之外，用时从本批首条有效消息接收时算起，包含排队时间。点击三角展开历史。取消且无终稿时保留已显示的进度。超长进度可能截去开头，过长终稿可能改为静态分页。
- 切换模型后检查页脚的提供方、模型和思考强度。缺少模型时不显示页脚。实际卡片样式和速率限制取决于客户端与 CardKit。

## 可选动图

用接收消息的每个应用分别上传有权使用的动图。将实际域名配置值（默认 `feishu`）、竖线、应用 ID 拼成 `domain|appId`，按 UTF-8 且无末尾换行计算 SHA-256 小写十六进制摘要。将该应用返回的图片标识单独存入 `$OPENCLAW_STATE_DIR/feishu/loading/<摘要>.txt`，默认状态目录为 `~/.openclaw`。目录仅限服务账号访问，文件权限设为 0600。不要把图片、标识或应用配置提交到 Git。未配置或图标被拒绝时仍可用文字确认。
