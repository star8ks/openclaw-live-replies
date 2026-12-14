# 企业微信 · 实时回复

基于 [WecomTeam](https://github.com/WecomTeam/wecom-openclaw-plugin) 的 **npm 2026.12.14**，配套 @wecom/aibot-node-sdk 1.0.7。宿主参考 OpenClaw 2026.12.12-beta.3。基线取自 npm 发布包的 JavaScript，不能用上游 main 分支替换。补丁 01–05 加入显示、流控制和模型页脚，06–09 移植上游修复，10–11 处理会话、终态与群聊关联。

## 在独立目录构建

使用 Node 24.24.0、npm、Git 和 shasum，从本仓库根目录执行。每次使用新目录，构建脚本会重建当前目录的 dist。

```sh
set -eu
work=$(mktemp -d)
cp -R wecom/. "$work/"
cd "$work"
npm ci --ignore-scripts --no-audit --no-fund
mkdir src
while read -r hash file; do
  cp "node_modules/@wecom/wecom-openclaw-plugin/dist/$file" "$file"
done < release.sha256
for patch in patches/*.patch; do git apply "$patch"; done
npm test
find dist -type f | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256
```

脚本核对七个上游模块的 SHA-256、检查 JS 语法、编译 TS 并运行 19 项模拟测试。输出为当前目录的 `dist`，上述汇总摘要应为 `34dde0e7ad38ec19f4364963522ee5d9aca7eba977db61e1ee3437451698037d`。未修改的声明文件仅描述原版接口。

## 行为与验收

- 机器人长连接通过授权检查后，用 `sendThinkingMessage` 控制处理中提示，默认开启。关闭后仍允许必要提问与结束帧。进度显示公开文字和工具类别，成功时由终稿替换，附用时和已知的模型信息。此路径用文字确认，没有飞书式动图或表情。
- 群聊首个流使用原始回调及同一流 ID，不拼接触发文本。是否显示可点击引用由客户端决定。单聊用 Markdown 模拟短引用，检查只取本次消息、保留作者原有引用、不同会话互不串流。
- 测试取消、失败、附件回执缺失、排队提问和长文本。每页最多 20480 UTF-8 字节，Markdown 可能跨页。约 9 分 30 秒或流失效后尝试主动投递。后续分页、主动消息及独立附件没有首流的关联。限流、断线或回执不明可能影响送达。
- 本地测试使用模拟传输，无法证明客户端显示或真实权限。安装、升级覆盖风险及回滚见[首页](../README.md#安装升级与恢复)。

## 移植记录

以下补丁改编自 Eric Cai（[ericcaiwx-star](https://github.com/ericcaiwx-star)）在 WecomTeam 的工作。

| 补丁 | 上游 PR | 来源提交 |
| --- | --- | --- |
| 06 附件全部失败提示 | [#201](https://github.com/WecomTeam/wecom-openclaw-plugin/pull/201) | `b04237091aa71a61a2eb681a69787eddf1e8d16e`，含 `9160e1a315c0f99782437f7a1fa35a1ab1af99ad` |
| 07 认证连接状态 | [#198](https://github.com/WecomTeam/wecom-openclaw-plugin/pull/198) | `9730f381233f2babfd966e6442144ab2403ef898` |
| 08 媒体与说明分别确认 | [#203](https://github.com/WecomTeam/wecom-openclaw-plugin/pull/203) | `9ee753f87ed342bd9e55b63e1627d17ea8688328` |
| 09 队列与 ask_user | [#188](https://github.com/WecomTeam/wecom-openclaw-plugin/pull/188) | `e1c9dcbeed1555bfc04f479fff28fe9a0a8b9156` |
