# DEPLOY-TODO — AuditReady 上线清单（父代理执行）

> 代码与文档已由开发侧完成（本地 27 项单元测试全过）。以下每一步都需要
> Liu 的账号或浏览器操作，按顺序执行。比赛：Codegeist 2026（Devpost），
> 提交截止 **北京时间 2026-12-23 04:00**，视频与材料须英文、视频须 YouTube 公开。
> 登录规则：Liu 的账号优先 Continue with Google（Google 账号 devendrakhan289@gmail.com）。

## 1. 注册 Atlassian 账号（免费、无需绑卡）

- [ ] 打开 id.atlassian.com，用 Google 登录（devendrakhan289@gmail.com）。
- [ ] 接受 Atlassian Developer Terms（首次进 developer.atlassian.com 时会弹出）。

## 2. 生成 API token（给 Forge CLI 登录用）

- [ ] id.atlassian.com → Manage account → Security → **Create API token**。
- [ ] token 只给部署时 `forge login` 用（邮箱 + token），**不要写进任何仓库文件**，
      用完可在同一页面撤销。

## 3. 开通 demo site（关键：普通免费站点没有 Rovo）

- [ ] 按 Atlassian 官方 Demo sites 说明开通 CLI demo site（developer.atlassian.com
      → Platform → Forge → Demo sites；开通当下以页面实际入口为准）。
      demo site 自带企业版 Jira + Confluence + JSM + **Rovo** + 种子数据。
- [ ] 记下 demo site 的域名（形如 `xxx.atlassian.net`），后面 install 和演示都用它。

## 4. 在部署机器上装工具并注册 app

> 开发侧按约束没有在 Liu 的机器上装全局 CLI，这步在部署时做。

- [ ] 装 Node.js 22+（已装则跳过）：`node --version` 确认。
- [ ] `npm install -g @forge/cli`
- [ ] 把本目录（~/workspace/codegeist/auditready）同步到部署机器。
- [ ] `forge login`（输入 Liu 的 Atlassian 邮箱 + 第 2 步的 API token）。
- [ ] 在项目目录执行 `npm install`，再 `forge register`
      → 会把真实 app id 写回 manifest.yml（替换掉占位 id）。
- [ ] `npm test` 复跑一遍（应为 27/27），`forge lint` 应无 error。

## 5. 部署并安装到 demo site

- [ ] `forge deploy`
- [ ] `forge install`（选 development 环境 + demo site 域名）。
- [ ] 若之后改过 manifest 权限：`forge deploy` 后再 `forge install --upgrade`。

## 6. 造种子数据并验收核心链路

按 README「Seed data for a reproducible demo」一节：

- [ ] Jira 建项目（示例 key `FIN`）+ 3 个 Task（FIN-1/2/3），指派给 Liu 本人。
- [ ] Confluence 建页面 "Payments Policy v1"，正文用 Jira issue macro 或
      /browse/ 链接挂上 FIN-1/2/3。
- [ ] 页面 byline 出现 AuditReady → Run impact check（建基线）
      → Mark controls reviewed → 编辑页面存为 v2。
- [ ] 验收：FIN-1/2/3 被打上 `auditready-stale` 标签 + 评论，且各生成 1 个
      复核任务（重复触发不重复建任务）。
- [ ] Generate evidence pack → 子页面生成，含时间线/状态表/审批轨迹。
- [ ] Rovo 里 @AuditReady Auditor 提问验证 agent（顺带确认 actions.js 里
      TODO 标注的入参信封形状，必要时回填修代码）。
- [ ] `forge tunnel` 挂着复测一轮页面编辑触发，确认日志无错误。

## 7. 生成 installation link（评委安装入口）

- [ ] 打开 developer.atlassian.com/console → 选中 AuditReady app
      → Distribution → **Sharing** → 生成 installation link 并复制。
- [ ] 自测：换一个测试站点/无痕环境打开链接，确认能装上且不需要组织管理员权限
      （本 app 无 Teamwork Graph scopes，预期零摩擦）。

## 8. 录制并上传演示视频

- [ ] 按 README 的走查表录屏（<5 分钟，英文旁白或字幕，只录屏可不露脸，
      不用第三方音乐/商标素材）。
- [ ] 上传 YouTube 并设为 **Public**（不是 Unlisted，规则硬性要求）。
- [ ] 打开无痕窗口确认视频可公开播放。

## 9. Devpost 提交（devpost.com，需 Devpost 账号）

- [ ] 注册/登录 Devpost（可用 Google 登录），进入 Codegeist 2026 比赛页提交。
- [ ] 字段清单（全部英文）：
  - Project name: **AuditReady**
  - Tagline: 一句话 — "When a Confluence policy changes, AuditReady flags every
    stale Jira control approval and generates the audit evidence pack."
  - Description: 问题（金融合规团队的证据链痛点）/ 方案 / 怎么做的
    （Forge trigger + byline + Rovo agent）— 可直接改写 README 前两节。
  - Category: **Apps for Specialized Industries**
  - Bonus tracks: 勾 **Best Agents**（Rovo agent + actions）；其余不勾
    （未上架 Marketplace、未用 MCP/TWG 核心依赖）。
  - Built with: forge, rovo, jira, confluence, nodejs
  - Installation link: 第 7 步的链接（必填，这是评委实测入口）
  - Video: 第 8 步的 YouTube 公开链接
  - Testing instructions: 复制 README「Judges' quickstart」一节
  - Screenshots: byline 面板、证据包页面、Rovo 对话各 1 张
- [ ] 提交后在截止前（12-23 04:00）回页面确认状态为 Submitted。

## 10. 获奖后（如中奖，规则提醒）

- [ ] 获奖通知后 **10 个工作日内**交回 affidavit 等 Required Forms，逾期没收。
- [ ] 非美居民大概率要填 **W-8BEN**；主办方可能预扣税款，60 天内付款；
      中国侧结汇/个税 Liu 自行处理。

## 红线备忘

- 不付费：Forge 免费额度内开发部署；不启用 Forge LLM（agent 走 Rovo）。
- API token、任何密钥绝不进仓库/聊天/投稿材料。
- 不给 manifest 加 Teamwork Graph scopes（会让评委安装需要组织管理员，直接掉分）。
