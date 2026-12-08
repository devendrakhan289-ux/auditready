# TASK-DEPLOY — AuditReady Forge 部署（在本机 Mac 上执行）

你是在 Liu 的 Mac 上工作的 Antigravity agent。项目 AuditReady 已克隆到本文件夹。
目标：把 Forge app 部署到 Liu 的 Atlassian demo site 并完成种子数据验收。
全程用 Liu 的 Atlassian 账号 devendrakhan289@gmail.com。遇到需要人工点的弹窗
（如浏览器里确认授权），停下来在对话里说明，等人处理。

## 安全红线
- API token 只许输入到 `forge login` 的提示里，绝不写进任何文件、仓库、日志或对话输出。
- 不给 manifest.yml 增加任何权限 scopes，尤其不加 Teamwork Graph 相关 scopes。
- 不启用付费功能。

## 步骤

1. 环境检查：`node --version`（需 22+）与 `npm --version`。没有 Node 就先装
   （官方 LTS 安装包或 nvm，任选其一），装完再继续。
2. `npm install -g @forge/cli`，然后 `forge --version` 确认。
3. 拿 API token 并登录：
   - 在 Chrome 打开 https://id.atlassian.com/manage-profile/security/api-tokens
     （已登录 devendrakhan289@gmail.com），Create API token，标签填 `forge-cli`，
     创建后复制 token。
   - 回到终端执行 `forge login`，邮箱填 devendrakhan289@gmail.com，token 粘贴到提示处。
4. 开通 demo site：`forge site provision`，把输出里的站点名、URL、到期日记到
   本文件夹的 DEPLOY-RESULT.md（新建）。
5. 在本项目目录执行：`npm install`、`npm test`（应为 27/27 全过；不过先修再继续，
   修不动就把失败输出记进 DEPLOY-RESULT.md 并停下）。
6. `forge register`（会把真实 app id 写回 manifest.yml），然后 `forge lint`（应无 error）。
7. `forge deploy`，再 `forge install`：环境选 development，站点选第 4 步的 demo site。
8. 种子数据与验收（照 README 的「Seed data for a reproducible demo」一节做）：
   - Jira 建项目 key `FIN` + 3 个 Task（FIN-1/2/3），指派给 Liu 本人。
   - Confluence 建页面 "Payments Policy v1"，正文用 Jira issue macro 或 /browse/
     链接挂上 FIN-1/2/3。
   - 在页面 byline 点 AuditReady → Run impact check（建基线）→ Mark controls reviewed
     → 编辑页面存为 v2。
   - 验收标准：FIN-1/2/3 被打上 `auditready-stale` 标签 + 评论，且各生成 1 个复核任务；
     再触发一次不重复建任务。
   - Generate evidence pack → 子页面生成，含时间线/状态表/审批轨迹。
   - 在 Rovo 里 @AuditReady Auditor 提一个问题验证 agent 能答（顺带看 actions 入参
     是否正常；异常就把现象记进 DEPLOY-RESULT.md）。
9. 把最终结果写进 DEPLOY-RESULT.md：demo site URL、app id、每步成败、验收结论、
   没做完的事项。然后在对话里汇报完成。
