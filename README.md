# CHRONO//BDAY — 二次元生日 Z 型时间线工坊

面向二次元生日礼物（900×400mm 定制桌垫 / 鼠标垫 / 海报 / 壁纸）的通用 **Z 型生日时间线** 可视化设计工具。

## 核心特性

- **严格前后 ±7 天连续日期引擎**：输入任意朋友生日（默认内置 `11.17` 示例，严格生成 `11.10–11.16` 前置 7 天 + `11.17` 主角中心 + `11.18–11.24` 后续 7 天），自动处理跨月与跨年连续日期。
- **高浓度二次元视觉风格**：
  - `新艾利都 // ZZZ`：绝区零式黑黄撞色、警戒斜纹、半调网点与工业 HUD 元素
  - `基沃托斯 // SKY`：蔚蓝档案 / SANKOU! 爽朗蓝白光环与日系杂志排版
  - `原宿波普 // POP`：EWS 高饱和撞色与硬质漫画网点阴影
- **AI 角色检索 + 在线立绘补全**：支持配置 Gemini / OpenAI / DeepSeek / OpenRouter 或任意 OpenAI 兼容接口一键检索前后 7 天角色，并联动 AniList / Jikan 自动匹配角色头像，同时内置 `11.10–11.24` 等高人气角色候选库。
- **节点二次编辑**：点击任意圆框节点即可上传本地头像（支持拖拽）、微调圆形构图（缩放/水平/垂直偏移）、在线搜索角色头像、修改姓名/作品/印象色、同日角色一键切换或 AI 单日换一批。
- **自由尺寸 + 高清印制导出**：默认 `900 × 400 mm` 鼠标垫（支持自由切换 `mm`/`px`、自定义宽高、100~300 DPI、5mm 锁边出血安全线预览），纯 Canvas 2D 原生像素渲染导出高清 PNG / JPG。

## 本地运行

```bash
npm install
npm run dev
```

## Docker 部署上线

项目已内置多阶段构建 [Dockerfile](./Dockerfile)、[docker-compose.yml](./docker-compose.yml)、环境变量模板 [.env.example](./.env.example) 及生产静态与图片代理服务 [server.mjs](./server.mjs)（保留 `/api/img-proxy` 无跨域图片导出能力，支持子路径路由挂载，并内置 SSRF 防护与 `/healthz` 健康检查）。

### 方式一：Docker Compose（推荐）

```bash
# 1. 复制环境变量模板并按需修改端口、监听地址或子路径路由
cp .env.example .env
vim .env

# 2. 构建并后台启动
docker compose up -d --build
```

> 修改 `.env` 中的 `APP_PORT`、`APP_BIND_HOST`、`APP_BASE_PATH` 后，直接执行 `docker compose up -d` 即可生效，无需重新构建镜像。

### 方式二：原生 Docker 命令

```bash
docker build -t anime-birthday-timeline:latest .
docker run -d \
  --name anime-birthday-timeline \
  --restart unless-stopped \
  -p 3000:3000 \
  -e APP_BASE_PATH=/ \
  anime-birthday-timeline:latest
```

### 常用环境变量（详见 `.env.example`）

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `APP_BIND_HOST` | `0.0.0.0` | 宿主机监听地址（前面挂本机 Nginx 时建议改为 `127.0.0.1`） |
| `APP_PORT` | `3000` | `docker-compose.yml` 映射到宿主机的端口 |
| `PORT` | `3000` | 容器内服务监听端口 |
| `APP_BASE_PATH` | `/` | 访问路由前缀（如 `/anime-bday`，自动重定向并挂载对应子路径下的 `/api/img-proxy`） |
| `ALLOWED_IMAGE_HOSTS` | *(空，允许所有公网图片)* | 可选，逗号分隔的允许代理图片域名白名单（如 `s4.anilist.co,cdn.myanimelist.net`） |
| `MAX_IMAGE_BYTES` | `15728640` (15MB) | `/api/img-proxy` 单张图片最大字节数限制 |
| `PROXY_TIMEOUT_MS` | `15000` | 图片代理上游请求超时时间（毫秒） |

### 反向代理示例（Nginx）

**根路径部署**（`.env` 中 `APP_BASE_PATH=/`）：

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

**子路径部署**（`.env` 中 `APP_BASE_PATH=/anime-bday`）：

```nginx
location /anime-bday {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```
