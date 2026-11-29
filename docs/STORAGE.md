# 文件存储与对象存储接入（腾讯云 COS）

本文档覆盖三件事：

1. **对象存储（腾讯云 COS）的开通方式** —— 从建桶到拿到可用的最小权限密钥。
2. **大文件（mp4 视频等）直传对象存储的实现原理** —— 为什么小文件走服务器中转、大文件走浏览器直传，以及完整链路。
3. **跨域访问（CORS）的配置方式** —— 直传必须的前置条件、具体填什么、如何验证是否生效。

> 适用版本：v1.1.0 起。相关源码：[storage.ts](../src/lib/storage.ts)、[presign/route.ts](../src/app/api/v1/media/presign/route.ts)、[complete/route.ts](../src/app/api/v1/media/complete/route.ts)、[admin/api.ts](../src/components/admin/api.ts)、[cover-media.tsx](../src/components/cover-media.tsx)。

---

## 1. 为什么需要对象存储

博客的媒体（图片、封面视频、音乐、附件）默认可以放在本地磁盘（`STORAGE_DRIVER=local`）。但部署到托管平台时，本地磁盘是**临时且不持久**的：容器重启、重新部署都会丢文件，也不适合存放较大的 mp4。

对象存储（S3 兼容协议）解决这个问题：

- 文件持久保存，独立于应用容器生命周期；
- 通过公网 URL 直接访问，不占用应用带宽；
- 任意 S3 兼容服务都能用：AWS S3、腾讯云 COS、Cloudflare R2、阿里云 OSS、MinIO。本项目实测使用**腾讯云 COS**。

本项目的存储层（[storage.ts](../src/lib/storage.ts)）对上层屏蔽了差异，通过 `STORAGE_DRIVER` 在 `local` 与 `s3` 之间切换，业务代码无需改动。

---

## 2. 对象存储开通流程（腾讯云 COS）

以下步骤只需要做一次。

### 2.1 开通 COS 服务

1. 登录 [腾讯云控制台](https://console.cloud.tencent.com/)，完成**实名认证**（个人或企业，未实名无法开通）。
2. 进入 [对象存储 COS 控制台](https://console.cloud.tencent.com/cos)，按提示**开通服务**（免费额度足够个人博客起步）。

### 2.2 创建存储桶

1. 控制台左侧 → **存储桶列表** → **创建存储桶**。
2. 按下面填：

| 项目 | 建议值 | 说明 |
| --- | --- | --- |
| 名称 | 如 `111-1310044549` | 全局唯一，创建后不可改；记下来，后面 `S3_BUCKET` 要用 |
| 地域 | `ap-guangzhou`（广州） | 就近选择，记下来，`S3_REGION` 要用 |
| 访问权限 | **公有读私有写** | 前台要能直接显示图片/视频，所以对象需可匿名读；写入仍走密钥 |
| 版本控制 / 日志 | 关闭 | 个人博客可不开 |
| 服务端加密 | 关闭 | 可选 |

> 为什么是「公有读私有写」：前台 `<img>` / `<video>` 直接引用 COS 公网 URL，不做签名；写操作由服务端用密钥完成。若你希望所有媒体都走签名（例如私密内容），需在此基础上改成私有读，并调整前台取图逻辑——当前前台默认按公有读设计。

创建完成后，桶的访问域名形如：

```
https://<桶名>.cos.ap-guangzhou.myqcloud.com
```

这正是 `S3_PUBLIC_URL` 的取值。

### 2.3 创建子账号与密钥（最小权限）

**不要用主账号密钥（SecretId/SecretKey）**，一旦泄露等于整个腾讯云账号失守。正确做法是创建一个**只能读写单个桶**的子账号（CAM 用户）。

1. 控制台 → **访问管理 CAM** → **用户** → **用户列表** → **新建用户** → **自定义创建**。
2. 访问方式勾选 **编程访问**（会生成 API 密钥）。
3. 权限策略：**不用**给它「AdministratorAccess」。选择**新建自定义策略**或直接关联一条限定到具体桶的策略。最小权限策略 JSON 示例（把 `<APPID>`、`<桶名>` 换成你的）：

```json
{
  "version": "2.0",
  "statement": [
    {
      "effect": "allow",
      "action": [
        "cos:PutObject",
        "cos:PostObject",
        "cos:GetObject",
        "cos:HeadObject",
        "cos:DeleteObject",
        "cos:InitiateMultipartUpload",
        "cos:UploadPart",
        "cos:CompleteMultipartUpload"
      ],
      "resource": [
        "qcs::cos:ap-guangzhou:uid/<APPID>:<桶名>/*"
      ]
    }
  ]
}
```

> - `<APPID>` 是你的腾讯云 APPID（控制台右上角账号信息里能看到，也是桶名里那串数字）。
> - 只授予**对象级**读写权限即可满足上传/读取/删除。
> - **注意**：这条策略故意**不含桶级权限**（如 `cos:GetBucketCORS`、`cos:PutBucketCORS`）。这意味着子账号**无法通过 API 修改桶的 CORS 规则**，CORS 必须在控制台用主账号手动配置（见第 4 节）。这是有意的安全取舍。

4. 创建完成，保存生成的 **SecretId** 和 **SecretKey**（SecretKey 只显示一次）。

### 2.4 配置环境变量

把以下变量写进 `.env`（本地）或部署平台的运行时密钥（线上）：

```env
STORAGE_DRIVER=s3
S3_REGION=ap-guangzhou
S3_ENDPOINT=https://cos.ap-guangzhou.myqcloud.com
S3_BUCKET=111-1310044549
S3_PUBLIC_URL=https://111-1310044549.cos.ap-guangzhou.myqcloud.com
S3_FORCE_PATH_STYLE=false
S3_ACCESS_KEY_ID=你的SecretId
S3_SECRET_ACCESS_KEY=你的SecretKey
```

关键点：

- **`S3_FORCE_PATH_STYLE=false` 必须显式设置**。COS 只支持虚拟主机风格地址（`https://桶名.cos.地域.myqcloud.com/key`），不支持路径风格（`https://endpoint/桶名/key`）。留空时若设置了 `S3_ENDPOINT`，代码会默认走 path-style，导致 COS 返回 403/404。
- `S3_PUBLIC_URL` 末尾不要带斜杠，代码会自动规范化。
- 密钥只放环境变量或密钥管理，**绝不提交到 Git**、不写进文章/备份/日志。

### 2.5 验证

后台 `/admin/media` 上传一张图片：

- 桶里能看到文件；
- 返回的 URL 直接在浏览器打开返回 200。

如果这一步成功，基础的对象存储读写链路就通了。

---

## 3. 大文件上传的实现原理

### 3.1 问题背景：运行时请求体上限

托管平台的函数运行时（FaaS 网关）对**单个请求体**有硬上限，实测约 **10MB**。超过上限的请求不是返回一个错误 JSON，而是**连接被直接掐断**，前端拿到的是空响应，于是抛出「服务器返回了无法识别的响应」。

传统做法是前端把文件放进 `multipart/form-data` 一次性 POST 给服务器，服务器再转存到 COS。这条路径对 >10MB 的文件必然失败——**字节经过了服务器，就必然撞上这个上限**。

音乐（默认上限 50MB）、大封面视频（默认 200MB）都会踩到这个坑。

### 3.2 解决思路：让字节绕过服务器

核心思路：**大文件的字节不经过应用服务器**，由浏览器直接 PUT 到 COS，应用服务器只负责「发通行证」和「登记」。

```mermaid
sequenceDiagram
    participant B as 浏览器
    participant S as 应用服务器 (FaaS)
    participant C as 对象存储 (COS)

    Note over B: 文件 > 9MB 走直传
    B->>B: 计算 SHA-256（仅用于去重，失败可跳过）
    B->>S: POST /api/v1/media/presign（只传元数据：文件名/MIME/大小）
    S->>S: 校验类型/扩展名/大小 + 生成 key
    S-->>B: { direct:true, uploadUrl(预签名PUT), key, url, mimeType }
    B->>C: PUT uploadUrl（文件字节直传，带 Content-Type）
    C-->>B: 200（对象已写入桶）
    B->>S: POST /api/v1/media/complete（key/大小/checksum）
    S->>C: HeadObject 校验对象存在且大小一致
    S->>S: 按 checksum 去重，服务端重算 URL 防伪造，创建 Media 记录
    S-->>B: 201 { media 记录 }
```

关键设计点：

- **预签名 PUT**：服务端用密钥签发一个有时效（默认 900 秒）的上传地址，只签名了 `Content-Type`，请求体为 `UNSIGNED-PAYLOAD`，浏览器可以边读边传、无需先算 md5。
- **URL 由服务端重算**：`complete` 阶段不信任客户端传来的 URL，而是用 `publicUrlForKey(key)` 从 key 重新拼出公网地址，防止把任意外部地址登记成媒体。
- **大小二次校验**：`complete` 用 `HeadObject` 确认对象真的存在、大小与声明一致，避免「拿到通行证但没传成功」的脏记录。
- **checksum 去重**：与 multipart 路径共用同一套去重逻辑，重复文件复用已有媒体记录并清理刚传的对象。
- **失败清理**：`complete` 创建记录失败时，`deleteStoredUpload` 会尝试删除已上传对象，避免桶里留下孤儿文件。

### 3.3 前端分流策略

前端只有一个入口 `uploadFile()`（[admin/api.ts](../src/components/admin/api.ts)），内部按大小自动分流：

```ts
const MULTIPART_SAFE_BYTES = 9 * 1024 * 1024; // 9MB

export async function uploadFile(file, onProgress, endpoint = "/media", extra) {
  const isMedia = endpoint === "/media" || endpoint === "/api/v1/media";
  if (isMedia && file.size > MULTIPART_SAFE_BYTES) {
    return directUploadMedia(file, onProgress, extra); // 大文件：直传 COS
  }
  return uploadViaMultipart(file, onProgress, endpoint, extra); // 小文件：原 multipart
}
```

为什么阈值是 **9MB 而不是 10MB**：`multipart/form-data` 除了文件本体还有边界、请求头等开销，一个正好 10MB 的文件封装后会略微超过 10MB；留 1MB 余量保证仍走 multipart 的文件不会踩线。

分流的取舍：

- **≤ 9MB**：走原 multipart 经服务器。好处是**能触发服务端图片处理**（`sharp` 压缩、转 WebP/AVIF、水印、读宽高），GIF 等动图会保留原样。
- **> 9MB**：走浏览器直传 COS。因为字节不经过服务器，**不做服务端图片处理**，原样保存。大文件基本都是 mp4 视频，不需要图片处理。

### 3.4 涉及的两个新接口

#### `POST /api/v1/media/presign`

请求（JSON）：

```json
{ "fileName": "cover.mp4", "mimeType": "video/mp4", "size": 18454937 }
```

处理：

- 同源校验 + `requireRole("editor")` + 限流（每用户 10 分钟 60 次）；
- 调用 `validateUploadMeta()` 校验 MIME/扩展名/大小（不读字节，仅元数据）；
- 本地存储模式返回 `{ direct: false }`，前端自动回退 multipart；
- S3 模式生成 key、公网 URL 与预签名 PUT 地址。

成功响应：

```json
{
  "code": 0,
  "data": {
    "direct": true,
    "uploadUrl": "https://111-1310044549.cos.ap-guangzhou.myqcloud.com/2026/11/xxxx.mp4?<签名>",
    "key": "2026/11/xxxx.mp4",
    "url": "https://111-1310044549.cos.ap-guangzhou.myqcloud.com/2026/11/xxxx.mp4",
    "filename": "xxxx.mp4",
    "extension": "mp4",
    "mimeType": "video/mp4",
    "type": "video"
  }
}
```

#### `POST /api/v1/media/complete`

请求（JSON）：

```json
{
  "key": "2026/11/xxxx.mp4",
  "originalName": "cover.mp4",
  "mimeType": "video/mp4",
  "size": 18454937,
  "checksum": "sha256-...（可选）",
  "groupName": "default"
}
```

处理：

- 同源校验 + `requireRole("editor")` + 限流；
- `verifyUploadedObject(key, size)`：`HeadObject` 确认对象存在且大小一致（不存在 → 404，大小不符 → 409）；
- 按 `checksum` 查重，命中则复用现有记录并删除刚上传对象；
- 用 `publicUrlForKey(key)` 服务端重算 URL；
- 创建 `Media` 记录、写审计；
- 任一步失败 → 删除已上传对象，避免孤儿文件。

成功响应：`201`，`data` 为新建（或复用的）`Media` 记录。若命中重复，`data` 中带 `duplicate: true`。

### 3.5 封面视频的播放行为

封面统一由 [cover-media.tsx](../src/components/cover-media.tsx) 渲染：

- 视频（mp4/webm/ogg）→ `<video muted loop playsInline preload="metadata">`；
- 静态图 / GIF / WebP 动图 → `<img>`，动图由浏览器原生播放。

省流量设计：

- `preload="metadata"` 只预取文件头，不预加载整个视频；
- `IntersectionObserver` 控制播放：进入视口才 `play()`，离开视口 `pause()`，停止继续下载；
- `loop` 在已缓冲数据内循环，不会重新下载；
- 列表卡片 key 稳定，`<video>` 不会卸载重建，不触发重复请求。

> 注意：流量成本来自 COS 的**公网下行流量费**，不是「重复加载」。访客看一次视频就下载一次。要控制成本，应在上传前压缩视频（720p、合理码率、5–15MB），或在 COS 前面加 CDN 降低单价。具体见 [PERFORMANCE.md](PERFORMANCE.md)。

---

## 4. 跨域访问（CORS）配置

### 4.1 为什么直传需要 CORS

浏览器直传是「从你的站点域名 `https://你的域名` 的页面，向另一个域名 `https://桶名.cos.ap-guangzhou.myqcloud.com` 发起 PUT 请求」。这属于**跨域请求**。

因为方法不是简单请求（`PUT` + 自定义 `Content-Type`），浏览器会先发一个 `OPTIONS` 预检请求。**如果桶没有配置允许你站点的 CORS 规则，预检会返回 403 且不带任何 `Access-Control-*` 响应头，浏览器随后拦截真正的 PUT**，前端表现为：

```
直传存储失败：请检查网络，或确认对象存储已配置允许本站的 CORS 跨域规则
```

服务端中转（multipart）不涉及浏览器跨域，所以小文件不受影响——这也是为什么「图片能传、mp4 传不了」或「只有大文件失败」的典型现象。

### 4.2 配置步骤（腾讯云 COS 控制台）

CORS 需要**主账号或有桶级权限的账号**在控制台操作（第 2.3 节的子账号只有对象级权限，无法改 CORS）。

1. 打开 [COS 控制台存储桶列表](https://console.cloud.tencent.com/cos/bucket)，点开你的桶（如 `111-1310044549`）。
2. 左侧 → **安全管理** → **跨域访问 CORS 设置** → **添加规则**。
3. 按下表填写：

| 字段 | 填写值 | 说明 |
| --- | --- | --- |
| **来源 Origin** | `https://你的站点域名` | 例：`https://37mkhyttc0sxa1bnxr8.traesite.cn`；**末尾不要带 `/`**。本地开发可再加一条 `http://localhost:3000` |
| **操作 Methods** | 勾选 `PUT`、`GET`、`HEAD`、`POST` | **`PUT` 必须勾**，很多人只勾 GET 就白配了 |
| **允许的 Headers** | `*` | 前端会带 `Content-Type` |
| **暴露的 Headers** | `ETag` | 可选，便于前端读取 ETag |
| **超时 Max-Age（秒）** | `600` | 预检结果缓存时间 |

4. 点 **保存**。确认规则「状态」为**开启**。

> COS 的 CORS 规则修改后基本**秒级生效**，无需等待。

### 4.3 验证是否生效

用任意工具（浏览器 DevTools、curl、Postman）发一个**无鉴权**的预检请求：

```
OPTIONS https://111-1310044549.cos.ap-guangzhou.myqcloud.com/任何key
Origin: https://你的站点域名
Access-Control-Request-Method: PUT
Access-Control-Request-Headers: content-type
```

期望结果：HTTP **200 / 204**，且响应头包含：

```
Access-Control-Allow-Origin: https://你的站点域名
Access-Control-Allow-Methods: PUT,GET,DELETE,HEAD,POST
Access-Control-Allow-Headers: content-type
Access-Control-Expose-Headers: ETag,Content-Length,x-cos-request-id
```

PowerShell 验证脚本：

```powershell
$origin = 'https://你的站点域名'
$url = 'https://111-1310044549.cos.ap-guangzhou.myqcloud.com/cors-probe-key'
$resp = Invoke-WebRequest -Uri $url -Method Options -Headers @{
  'Origin' = $origin
  'Access-Control-Request-Method' = 'PUT'
  'Access-Control-Request-Headers' = 'content-type'
} -UseBasicParsing -TimeoutSec 30
"STATUS = $([int]$resp.StatusCode)"
"Allow-Origin = $($resp.Headers['Access-Control-Allow-Origin'])"
"Allow-Methods = $($resp.Headers['Access-Control-Allow-Methods'])"
```

### 4.4 常见错误排查

| 现象 | 可能原因 | 处理 |
| --- | --- | --- |
| 预检仍 403，无 CORS 头 | 没配规则 / 没保存 / 配到了别的桶 | 确认桶名正确、规则已开启并保存 |
| 预检 200 但无 `Access-Control-Allow-Origin` | Origin 不匹配 | 来源末尾带 `/`、带了路径、协议/端口不符都会不匹配；逐字符核对 |
| 预检通过，PUT 仍被拦 | Methods 没勾 `PUT` | 勾上 `PUT` 并保存 |
| PUT 报 `SignatureDoesNotMatch` | 前端 `Content-Type` 与服务端签名时不一致 | 直传时前端必须发送与 presign 返回完全相同的 `mimeType` |
| PUT 报 403 `AccessDenied` | 子账号缺少 `cos:PutObject` | 检查 2.3 的策略 |

---

## 5. 安全与成本要点

- **密钥最小权限**：子账号只授予单桶对象级读写，禁用主账号密钥。
- **URL 服务端重算**：`complete` 不信任客户端 URL，只能登记本桶内由服务端生成 key 的对象。
- **大小校验**：`complete` 用 `HeadObject` 比对实际大小，防伪造。
- **限流**：presign/complete 每用户 10 分钟 60 次。
- **流量成本**：媒体通过 COS 公网直接下发，按下行流量计费。控制手段：上传前压缩视频、热门站点加 CDN、必要时设置生命周期清理孤儿对象。
- **孤儿对象**：`complete` 失败会清理；但「拿到通行证后用户取消上传」仍可能在桶里留下未登记对象，可配置桶生命周期规则（如 1 天未完成的分片/未引用前缀自动清理）兜底。

---

## 6. 相关文档

- [架构总览（文件存储章节）](ARCHITECTURE-ZH.md#9-文件存储本地--s3-兼容)
- [部署手册](DEPLOYMENT.md)
- [性能优化](PERFORMANCE.md)
- [安全说明](SECURITY.md)
