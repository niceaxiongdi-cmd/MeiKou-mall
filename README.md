# AI Mall · 多商户私域商城

面向中国大陆市场的多商户实物商品商城。平台审核商户入驻，商户独立经营店铺、商品、库存和订单，消费者通过商城及私域分享链路交易。

## 当前进度 · v0.3 第四阶段 UI 与联调源码

- 第一阶段 Monorepo 基础及初始数据库迁移已建立。
- 第二阶段：JWT + Redis 登录会话、平台管理员初始化、商户申请与审核、成员权限及审核记录。
- 第三阶段：商品及 SKU、库存、MinIO 商品封面、购物袋、分商户订单预留与取消/超时归还；新版靛紫极简前端。
- 仍是开发版本，未接入支付、物流、真实手机号验证及 RAG。安装、编译、迁移和集成测试须在可连接 Docker 的环境验收。
- 第四阶段：多规格商品编辑、独立店铺/商品分享路由、店铺订单视图、购物袋选中结算及自动刷新会话。
- 详见 [第二、第三阶段文档](docs/stage-2-3.md) 与 [第四阶段文档](docs/stage-4.md)。

## Windows 启动

在项目根目录打开 PowerShell。先安装完整 Node.js 22 LTS 或 24 LTS（包含 npm），启动 Docker Desktop 并切换 Linux 容器。

**首次安装依赖：**

```powershell
node --version
npm --version
docker info
npm install -g pnpm@10.15.1
pnpm install
```

**日常开发只需要：**

```powershell
npm run dev
```

该命令依次初始化环境变量、校验本地数据库地址、启动基础容器、生成 Prisma Client、应用已提交迁移，最后启动 API、商城与运营后台。任何前置步骤失败都会停止后续启动，不执行清库或重置。可通过 npm run dev -- --plan 查看顺序。如果已手动准备好基础设施和迁移，仅启动应用使用 npm run dev:apps。

首次安装会生成 pnpm-lock.yaml，后续应提交该锁文件并在 CI 使用 pnpm install --frozen-lockfile。项目仍使用 pnpm 管理 workspace，不要使用 npm install 安装项目依赖。
重复执行 npm run setup 不会覆盖已有环境配置。修改根目录 .env 的端口或数据库连接时，同时更新 DATABASE_URL、REDIS_URL、MINIO_ENDPOINT 和前端公开配置。
Ctrl+C 停止开发服务；使用 npm run infra:down 停止基础容器（不删除数据卷）。真实密钥不得提交。

收货地址支持高德地图选点。将高德开放平台 Web 端（JS API）的 Key 和安全密钥分别配置为根目录 `.env` 中的 `AMAP_JS_API_KEY` 和 `AMAP_JS_SECURITY_CODE`，由 `npm run dev` 加载。独立部署商城时，这两个变量应由商城服务端加载。缺少配置时仍可手填收货地址。

核心文档：

- [需求文档.md](docs/需求文档.md)
- [技术文档.md](docs/技术文档.md)

| 服务 | 本地地址 |
| --- | --- |
| 用户商城 | http://localhost:3000 |
| 管理后台（含真实登录与设计预览） | http://localhost:3001 |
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
2. 验证平台管理员、商户成员和顾客鉴权；商户 ID 必须经过服务端成员关系校验。
3. 执行商户申请、审核、停用及跨商户越权集成测试。
4. 验证商品 SPU/SKU、库存、MinIO 图片及发布/下架；补齐完整商品编辑和公开分享路由。
5. 交易拆单、支付和履约；中国大陆微信支付与支付宝的商户资质、结算方式和合规流程待正式确定，未接入前不开放真实收款。
6. 私域营销、会员权益、Flutter 和 AI 导购。

详细约束见 docs/architecture.md。原有单商户计划保留在 docs/legacy-single-merchant-plan.md，仅作历史参考。
