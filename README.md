# OpenClaw 实时回复补丁

让用户在等待回复时看到确认、公开进度和最终使用的模型。两个插件可独立构建，无需修改 OpenClaw 核心。这里提供按顺序编号的源码差异、测试与构建说明，官方源码和 npm 包由读者直接从上游获取。

| 插件与构建指南 | 固定基线 | 会话体验 |
| --- | --- | --- |
| [飞书](feishu/) | OpenClaw 与 @openclaw/feishu 2026.12.12-beta.3 | 逐条 Typing 表情、流式卡片、可展开的用时与进度、应用专属加载图标 |
| [企业微信](wecom/) | @wecom/wecom-openclaw-plugin 2026.12.14，SDK 1.0.7 | WebSocket 流、群聊回调关联、单聊短引用、分页和超时降级 |

先下载本仓库，在仓库根目录按对应指南操作。每个补丁都有独立提交，移植时可逐项查看依赖。两端只应显示允许公开的内容，自动过滤无法覆盖所有敏感信息。请用测试应用验证权限、群聊提及规则和客户端显示。动图的使用权和上传由各应用自行管理，本仓库不提供图片或访问凭据。

## 安装、升级与恢复

1. 在隔离环境构建，用 `openclaw plugins inspect feishu --json` 或 `openclaw plugins inspect wecom --json` 核对实际加载路径、版本和来源。以下步骤仅适用于同版本、从独立插件目录加载编译产物的安装方式。
2. 先在测试实例停服，备份插件目录和配置。保留原包的清单及依赖，完整替换插件的 `dist`，包含隐藏目录。启动后确认加载路径、插件健康状态及单聊和群聊收发，按分目录说明验收。
3. 若异常，停服后恢复完整备份或重装校验过的同版官方包，恢复原配置并重启，再检查收发。自行添加的加载图标配置也可移除。
4. 重装和升级会覆盖这些改动。升级时从新官方版本重新比对接口和已合并修复，逐项移植并重跑测试。不要把旧版产物直接覆盖到新版。

## 来源与许可

遵循 [MIT](LICENSE)。飞书差异基于 [OpenClaw Foundation 的 OpenClaw](https://github.com/openclaw/openclaw/tree/81a976ffa537a84d83a7e2c20615ebff3495be55/extensions/feishu)，飞书包注明社区维护者 @m1heng。企微差异基于 [WecomTeam 的官方 npm 包](https://www.npmjs.com/package/@wecom/wecom-openclaw-plugin/v/2026.12.14)，其 package.json 声明 MIT。感谢 Eric Cai 的四项上游修复，详见[移植记录](wecom/#移植记录)。其他依赖沿用各自许可。本项目由 star8ks 整理，独立于官方发行版。
