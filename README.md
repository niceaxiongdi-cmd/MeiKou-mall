# AI Mall · 多商户私域商城

面向中国大陆市场的多商户实物商品商城。平台审核商户入驻，商户独立经营店铺、商品、库存和订单，消费者通过商城及私域分享链路交易。

## 第一阶段：工程与数据基础（进行中）

- pnpm + Turborepo Monorepo，TypeScript 严格模式。
- NestJS API（4000）、Next.js 商城（3000）、Next.js 管理后台（3001）。
- PostgreSQL、Redis、MinIO 使用 Docker Compose，开发端口仅绑定本机。
- Prisma 初始模型：用户、商户、商户成员、商品、SKU、库存。
- 商户关联使用复合外键，价格以人民币分存储。数据库约束不是接口鉴权的替代。
- 当前仅提供开发占位页面和健康检查；登录、商户审核、商品 CRUD、上传、发布与分享尚未实现，不可用于生产。

## Windows 启动

在项目根目录打开 PowerShell。先安装完整 Node.js 22 LTS 或 24 LTS（包含 npm），启动 Docker Desktop 并切换 Linux 容器。

```powershell
node --version
npm --version
docker info
docker compose version
npm install -g pnpm@10.15.1
pnpm --version
pnpm setup
pnpm install
pnpm infra:up
pnpm db:generate
pnpm db:deploy
pnpm check
pnpm typecheck
pnpm build
pnpm dev
```

首次安装会生成 pnpm-lock.yaml，后续应提交该锁文件并在 CI 使用 pnpm install --frozen-lockfile。
重复执行 pnpm setup 不会覆盖已有环境配置。修改根目录 .env 的端口或数据库密码时，同时更新 DATABASE_URL、REDIS_URL、MINIO_ENDPOINT 和前端对应端口配置；不要将真实密钥提交到版本库。
当前 MinIO 管理员账户仅供本地开发，未创建业务存储桶。关闭基础服务使用 pnpm infra:down（不删除数据卷）。

| 服务 | 本地地址 |
| --- | --- |
| 用户商城 | http://localhost:3000 |
| 管理后台（角色预览） | http://localhost:3001 |
| API 存活检查 | http://localhost:4000/api/health |
| API 数据库就绪检查 | http://localhost:4000/api/health/ready |
| Swagger | http://localhost:4000/docs |
| MinIO 控制台 | http://localhost:9001 |
| PostgreSQL | 127.0.0.1:5432 |
| Redis | 127.0.0.1:6379 |

## 工程模块

- apps/api：NestJS 模块化单体，后续引入 JWT、RBAC、业务模块和 Swagger API 契约。
- apps/storefront：Next.js 商城，支持移动优先和商品分享。
- apps/admin：Next.js 管理后台，平台运营与商户工作台最终必须独立鉴权。
- packages/database：Prisma schema、迁移、共享客户端。
- apps/mobile：后续 Flutter，复用 OpenAPI 生成 Dart 客户端。
- AI 模块：后续引入 LangChain、LangGraph、RAG、Embedding 与 Milvus。

## 后续验收顺序

1. 验证完整依赖安装、构建、迁移及全部服务启动。
2. 实现平台管理员、商户成员和顾客鉴权；商户 ID 从认证后的服务端上下文获取，不信任请求体。
3. 实现商户申请、审核、停用；商户只能访问自己的数据，编写跨商户越权测试。
4. 商品 SPU/SKU、库存、MinIO 图片、发布/下架和公开分享详情（只显示已审核且营业商户的已发布商品）。
5. 交易拆单、支付和履约；中国大陆微信支付与支付宝的商户资质、结算方式和合规流程待正式确定，未接入前不开放真实收款。
6. 私域营销、会员权益、Flutter 和 AI 导购。

详细约束见 docs/architecture.md。原有单商户计划保留在 docs/legacy-single-merchant-plan.md，仅作历史参考。
