---
name: bggg-creator-banana
description: 内容流水线 AI 图片生成。调用 Tuzi API 中转 Nano Banana 2 模型，生成文章 AI 插画和封面图。
version: 1.0.0
metadata:
  author: bggg
  category: content-pipeline
  phase: 5
  requires: bun
  output: Pipeline/assets/*.png
---

# bggg-creator-banana — AI 图片生成技能

## 触发条件

- bggg-creator-illustrator 需要生成 AI 插画时调用
- bggg-creator-cover 需要生成封面图时调用
- 用户直接调用 `/bggg-creator-banana`

## 技术架构

### API
- **端点**: `https://api.tu-zi.com/v1/chat/completions`（OpenAI chat completions 兼容格式）
- **默认模型**: `gemini-3.1-flash-image-preview`（Nano Banana 2）
- **可选模型**: `gemini-3-pro-image-preview`、`gemini-3-pro-image-preview-hd`

### 配置
密钥不放在 skill 目录里（skill 升级时整个替换）。脚本按优先级读，先找到的为准：

1. 进程环境变量
2. `$CW_SECRETS_DIR/banana.env`；没设 `CW_SECRETS_DIR` 时是家目录下的 `.content-workbench/secrets/banana.env`（Windows 是 `%USERPROFILE%\.content-workbench\secrets\banana.env`）
3. 本 skill 目录的 `.env`（兼容旧用法，格式见 `.env.example`）

| 变量 | 必填 | 说明 |
|------|------|------|
| `BANANA_API_KEY` | 是 | 中转服务的 API key |
| `BANANA_API_URL` | 否 | OpenAI chat completions 兼容的端点，默认 `https://api.tu-zi.com/v1/chat/completions` |
| `BANANA_MODEL` | 否 | 默认模型，默认 `gemini-3.1-flash-image-preview` |

没配 key 时告诉用户去配，不要让用户把 key 贴进对话。

### 核心脚本
`scripts/generate.ts`（307 行 TypeScript，bun 运行）

## CLI 用法

命令里的 `{skills}` 换成内置 skill 根目录（本 SKILL.md 所在目录的上一级）的绝对路径，路径有空格时加引号。

```bash
# 基础生成
bun {skills}/bggg-creator-banana/scripts/generate.ts \
  --prompt "描述内容" \
  --output Pipeline/assets/img-01-ai.png

# 带参考图
bun {skills}/bggg-creator-banana/scripts/generate.ts \
  --prompt "类似风格的场景" \
  --ref ./reference.png \
  --output Pipeline/assets/img-02-ai.png

# 指定模型
bun {skills}/bggg-creator-banana/scripts/generate.ts \
  --prompt "高清插画" \
  --model gemini-3-pro-image-preview-hd \
  --output Pipeline/assets/cover.png
```

### 参数说明

| 参数 | 必填 | 默认值 | 说明 |
|------|------|--------|------|
| `--prompt` | 是 | - | 图片描述（中英文均可，脚本自动追加「以图片输出」） |
| `--output` | 否 | `./generated.png` | 输出 PNG 路径 |
| `--ref` | 否 | - | 参考图片路径或 URL（自动转 base64） |
| `--model` | 否 | `BANANA_MODEL`，没配就是 `gemini-3.1-flash-image-preview` | 模型名称 |
| `--key` | 否 | 读 `BANANA_API_KEY`（见上面的配置） | API 密钥 |
| `--stream` | 否 | `true` | 是否 SSE 流式调用 |

### 输出格式
```json
{ "success": true, "path": "/absolute/path/to/output.png", "size": 123456 }
```

## 执行流程

1. 构建 OpenAI chat completions 格式消息，prompt 追加「以图片输出」
2. 如有 `--ref`，将参考图转为 base64 data URL 嵌入消息
3. 先尝试 stream 模式调用 API
4. stream 没返回图片 → 回退到 non-stream 模式
5. 从响应中提取 base64 图片数据（支持 inline_data、image_url、data URI、markdown 图片语法、纯 URL）
6. 将 base64 解码写入 PNG 文件

### 降级策略
- stream 失败 → non-stream
- non-stream 失败 → 报错退出

## 使用约束

配图风格铁律：

- **每篇文章最多 1 张 AI 插画**，大多数情况不需要
- Prompt 用**浅色明亮风格**
- **不能生成中文文字**（AI 生图会乱码）
- 仅在需要**情感共鸣/氛围/视觉锤**时使用
- 在选型决策树中排最后：`抽象+情感共鸣 → AI 插画（极少用）`

## 被调用方

| 调用者 | 场景 | 典型尺寸 |
|--------|------|----------|
| bggg-creator-cover | 封面图生成 | 1800x766 (2.35:1) |
| bggg-creator-illustrator | 正文 AI 插画 | 1920x1080 (16:9) 或自定义 |

## 与 baoyu-imagine 的关系

完全独立。banana 是自研轻量级封装，专走 Tuzi API 中转；baoyu-imagine 是第三方通用多 provider 图片生成 skill，二者不互相调用。
