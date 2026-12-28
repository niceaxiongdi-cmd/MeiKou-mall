# AI Mall 0.2 — 第二、第三阶段

## 已编写的模块

- 认证：手机号+密码（开发环境，不校验手机号归属）、scrypt、JWT 15 分钟、Redis 会话最长 7 天、刷新令牌原子轮换、注销、登录限流。
- 平台/商户：本地命令初始化平台管理员；用户申请入驻，平台审核、驳回、停用、恢复，审核审计；店主增加成员；授权从数据库读取真实商户成员关系。
- 商品：商户创建多 SKU 商品、发布/下架、公共检索与详情；库存维护。MinIO 私有桶图片上传，5MB 限制，校验 JPEG/PNG/WebP 文件头；仅营业中商户的已发布商品图片公开。
- 交易：购物袋最多 50 项，数量 1–99；结算按商户拆单，服务器重新计算人民币分价格，唯一请求键支持重复请求，Serializable 事务与条件更新保证最后一件库存不被重复预留。待支付开发订单 15 分钟超时（API 运行时每 30 秒扫描），可取消，取消/超时事务归还预留。
- 前端：新版靛紫极简设计；用户商城支持真实 API 模式及显式设计预览；管理后台支持预览、真实登录、商户审核、申请、单 SKU 建品、库存更新、上传及发布。API 支持多 SKU。界面令牌仅保存在组件内存，刷新页面需要重新登录，API 提供 refresh 接口但前端尚未自动刷新。

## 本地运行

先安装完整的 Node.js（含 npm）、pnpm 10，启动 Docker Desktop。不要在公网运行本开发版。

```powershell
pnpm setup
pnpm install
pnpm infra:up
pnpm db:generate
pnpm db:deploy
pnpm check
pnpm typecheck
pnpm build
npm run dev:apps
```

首次初始化管理员前，在另一个 PowerShell 窗口设置自己的本地管理员手机号和强密码（不要使用真实生产账号密码；不要提交环境变量文件），运行：

```powershell
$env:ADMIN_PHONE = Read-Host "开发管理员手机号"
$sec = Read-Host "开发管理员密码，至少12字符" -AsSecureString
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", $sec).Password
pnpm db:admin
Remove-Item Env:ADMIN_PASSWORD
Remove-Item Env:ADMIN_PHONE
```

如果该手机号已注册，此命令拒绝自动提升权限。普通顾客在商城注册并登录；商户使用同一账号登录后台申请，管理员使用另一账号批准，然后商户重新登录，进入商品管理发布商品。

## 验收

静态检查不代表实际 TypeScript 编译或数据库运行成功。待服务安装后运行上文 typecheck/build。集成脚本将创建测试用户、商户、商品及订单，不自动删除数据，只能在空或可丢弃的本地开发库使用。

```powershell
$env:RUN_LOCAL_INTEGRATION = "1"
$env:ADMIN_PHONE = Read-Host "本地测试管理员手机号"
$sec = Read-Host "密码" -AsSecureString
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", $sec).Password
pnpm test:integration
Remove-Item Env:RUN_LOCAL_INTEGRATION,Env:ADMIN_PHONE,Env:ADMIN_PASSWORD
```

脚本涵盖未经授权审核、跨商户操作、商品上下架、并发抢最后一件库存、幂等、取消释放、刷新令牌轮换。需真实 Redis、PostgreSQL、API；测试未执行之前不应称其全部通过。

## 尚未完成

- 真实手机号短信验证、账号找回、管理员细分权限、商户资质文件审核、完整平台审计与成员变更/删除；生产级密钥管理、Redis 身份认证、TLS、跨商户安全测试。
- 完整商品编辑、多规格编辑及图库、分类字典、图片解码/重新编码、安全扫描/孤儿清理、运营视图、用户地址及配送、支付/退款/履约，未实现真实收款或成交。
- 订单超时服务为进程内轮询，后续改为 BullMQ/可靠异步任务，并补充可观测性和恢复测试。无独立支付状态机，不得用于真实交易。
- 真正 RAG、AI 推荐、LangChain、LangGraph、Milvus、Flutter，后续阶段接入。UI 中搜索目前为关键词检索，AI 入口仅展示规划。
- 真实环境安装、编译、迁移及集成测试依赖 npm/pnpm 和允许连接 Docker 引擎的运行环境。


> 统一启动入口已更新：日常在根目录执行 `npm run dev` 可自动执行基础环境启动、Prisma 生成与迁移。上方手动步骤仅供排错及单独启动应用时使用。
