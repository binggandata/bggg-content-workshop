#!/usr/bin/env bun
/**
 * Nano Banana 2 Image Generator
 * Uses Tuzi API (OpenAI-compatible) with gemini-3.1-flash-image-preview
 *
 * Usage:
 *   bun generate.ts --prompt "a cat" --output ./cat.png
 *   bun generate.ts --prompt "similar style" --ref ./photo.png --output ./result.png
 *   bun generate.ts --prompt "画一只猫" --output ./cat.png --model gemini-3-pro-image-preview-hd
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve, extname, join, dirname } from "path";
import { homedir } from "os";
import { fileURLToPath } from "url";

// 配置按优先级（高 → 低）：进程环境变量 > $CW_SECRETS_DIR/banana.env（默认 ~/.content-workbench/secrets/banana.env）> 本 skill 目录的 .env
function loadEnvFile(file: string): Record<string, string> {
  const env: Record<string, string> = {};
  if (!existsSync(file)) return env;
  for (const line of readFileSync(file, "utf-8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i <= 0) continue;
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    env[t.slice(0, i).trim()] = v;
  }
  return env;
}
const SKILL_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
const SECRETS_DIR = process.env.CW_SECRETS_DIR || join(homedir(), ".content-workbench", "secrets");
const CONFIG: Record<string, string> = {
  ...loadEnvFile(join(SKILL_DIR, ".env")),
  ...loadEnvFile(join(SECRETS_DIR, "banana.env")),
  ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => typeof v === "string" && v !== "")) as Record<string, string>,
};

// OpenAI chat completions 兼容的中转地址，默认 Tuzi API，可用 BANANA_API_URL 换成别的兼容服务
const API_URL = CONFIG.BANANA_API_URL || "https://api.tu-zi.com/v1/chat/completions";
const DEFAULT_MODEL = CONFIG.BANANA_MODEL || "gemini-3.1-flash-image-preview";

function parseArgs() {
  const args = process.argv.slice(2);
  const result: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--") && i + 1 < args.length) {
      result[args[i].slice(2)] = args[i + 1];
      i++;
    }
  }
  return result;
}

function imageToDataUrl(filePath: string): string {
  const abs = resolve(filePath);
  if (!existsSync(abs)) throw new Error(`Reference image not found: ${abs}`);
  const buf = readFileSync(abs);
  const ext = extname(abs).toLowerCase();
  const mime =
    ext === ".png" ? "image/png" :
    ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" :
    ext === ".gif" ? "image/gif" :
    ext === ".webp" ? "image/webp" : "image/png";
  return `data:${mime};base64,${buf.toString("base64")}`;
}

function buildMessages(prompt: string, refImage?: string) {
  const content: any[] = [
    { type: "text", text: prompt + "，以图片输出" }
  ];
  if (refImage) {
    // Support both URL and local file
    const url = refImage.startsWith("http") ? refImage : imageToDataUrl(refImage);
    content.push({ type: "image_url", image_url: { url } });
  }
  return [{ role: "user", content }];
}

function extractBase64FromChunks(chunks: string[]): string | null {
  // SSE stream: look for base64 image data in the accumulated response
  const full = chunks.join("");

  // Try to find inline_data with base64
  const inlineMatch = full.match(/"data"\s*:\s*"([A-Za-z0-9+/=]{100,})"/);
  if (inlineMatch) return inlineMatch[1];

  // Try to find base64 image in content parts
  const b64Match = full.match(/data:image\/[^;]+;base64,([A-Za-z0-9+/=]{100,})/);
  if (b64Match) return b64Match[1];

  // Try raw base64 block in content text (some APIs return it directly)
  // Look in delta content
  const contentParts: string[] = [];
  const deltaRegex = /"delta"\s*:\s*\{[^}]*"content"\s*:\s*"([^"]*)"/g;
  let m;
  while ((m = deltaRegex.exec(full)) !== null) {
    contentParts.push(m[1]);
  }
  const joined = contentParts.join("");
  // Check if accumulated content has a base64 image block
  const imgTagMatch = joined.match(/data:image\/[^;]+;base64,([A-Za-z0-9+/=]{100,})/);
  if (imgTagMatch) return imgTagMatch[1];

  return null;
}

async function generateNonStream(apiKey: string, model: string, prompt: string, refImage?: string): Promise<string | null> {
  const body = {
    model,
    stream: false,
    messages: buildMessages(prompt, refImage),
  };

  console.error(`[banana] Calling API (non-stream)...`);
  console.error(`[banana] Model: ${model}`);
  console.error(`[banana] Prompt: ${prompt}`);
  if (refImage) console.error(`[banana] Reference: ${refImage}`);

  const resp = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`API error ${resp.status}: ${errText}`);
  }

  const json: any = await resp.json();

  // Extract image from response
  // Format 1: choices[0].message.content is array with image parts
  const msg = json.choices?.[0]?.message;
  if (!msg) throw new Error(`Unexpected response: ${JSON.stringify(json).slice(0, 500)}`);

  if (Array.isArray(msg.content)) {
    for (const part of msg.content) {
      if (part.type === "image_url" && part.image_url?.url) {
        const url = part.image_url.url;
        if (url.startsWith("data:image")) {
          const b64 = url.replace(/^data:image\/[^;]+;base64,/, "");
          return b64;
        }
        // It's a URL, download it
        const imgResp = await fetch(url);
        const buf = Buffer.from(await imgResp.arrayBuffer());
        return buf.toString("base64");
      }
      if (part.inline_data?.data) {
        return part.inline_data.data;
      }
    }
  }

  // Format 2: content is string
  if (typeof msg.content === "string") {
    // Check for base64 data URI
    const b64Match = msg.content.match(/data:image\/[^;]+;base64,([A-Za-z0-9+/=]{100,})/);
    if (b64Match) return b64Match[1];

    // Check for markdown image syntax ![alt](url) or plain image URL
    const mdImgMatch = msg.content.match(/!\[.*?\]\((https?:\/\/[^\s)]+)\)/);
    const plainUrlMatch = msg.content.match(/(https?:\/\/[^\s"<>]+\.(png|jpg|jpeg|webp|gif))/i);
    const imgUrl = mdImgMatch?.[1] || plainUrlMatch?.[1];
    if (imgUrl) {
      console.error(`[banana] Downloading image from: ${imgUrl}`);
      const imgResp = await fetch(imgUrl);
      if (!imgResp.ok) throw new Error(`Failed to download image: ${imgResp.status}`);
      const buf = Buffer.from(await imgResp.arrayBuffer());
      return buf.toString("base64");
    }

    // Maybe the content itself is raw base64
    if (msg.content.length > 1000 && /^[A-Za-z0-9+/=\s]+$/.test(msg.content.trim())) {
      return msg.content.trim();
    }
  }

  console.error(`[banana] Response (no image found): ${JSON.stringify(json).slice(0, 1000)}`);
  return null;
}

async function generateStream(apiKey: string, model: string, prompt: string, refImage?: string): Promise<string | null> {
  const body = {
    model,
    stream: true,
    messages: buildMessages(prompt, refImage),
  };

  console.error(`[banana] Calling API (stream)...`);
  console.error(`[banana] Model: ${model}`);
  console.error(`[banana] Prompt: ${prompt}`);
  if (refImage) console.error(`[banana] Reference: ${refImage}`);

  const resp = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`API error ${resp.status}: ${errText}`);
  }

  // Read SSE stream
  const reader = resp.body!.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let textContent = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    chunks.push(chunk);

    // Parse SSE to extract text for progress
    const lines = chunk.split("\n");
    for (const line of lines) {
      if (line.startsWith("data: ") && line !== "data: [DONE]") {
        try {
          const data = JSON.parse(line.slice(6));
          const delta = data.choices?.[0]?.delta?.content;
          if (typeof delta === "string") {
            textContent += delta;
          }
        } catch {}
      }
    }
  }

  // Try to extract base64 from accumulated chunks
  const raw = chunks.join("");

  // Check text content for base64 image
  const b64Match = textContent.match(/data:image\/[^;]+;base64,([A-Za-z0-9+/=]{100,})/);
  if (b64Match) return b64Match[1];

  // Check raw SSE data
  const rawB64 = extractBase64FromChunks(chunks);
  if (rawB64) return rawB64;

  // Check for markdown image syntax in text content
  const mdImgMatch2 = textContent.match(/!\[.*?\]\((https?:\/\/[^\s)]+)\)/);
  if (mdImgMatch2) {
    console.error(`[banana] Found markdown image URL: ${mdImgMatch2[1]}`);
    const imgResp = await fetch(mdImgMatch2[1]);
    const buf = Buffer.from(await imgResp.arrayBuffer());
    return buf.toString("base64");
  }

  // If text content looks like it might contain a URL to an image
  const urlMatch = textContent.match(/https:\/\/[^\s"<>)]+\.(png|jpg|jpeg|webp|gif)/i);
  if (urlMatch) {
    console.error(`[banana] Found image URL, downloading: ${urlMatch[0]}`);
    const imgResp = await fetch(urlMatch[0]);
    const buf = Buffer.from(await imgResp.arrayBuffer());
    return buf.toString("base64");
  }

  console.error(`[banana] Stream text content (no image found): ${textContent.slice(0, 500)}`);
  return null;
}

async function main() {
  const args = parseArgs();
  const prompt = args.prompt;
  const output = args.output || "./generated.png";
  const refImage = args.ref;
  const model = args.model || DEFAULT_MODEL;
  const apiKey = args.key || CONFIG.BANANA_API_KEY || "";
  const useStream = args.stream !== "false"; // default true

  if (!prompt) {
    console.error("Usage: bun generate.ts --prompt 'description' [--ref image.png] [--output out.png] [--model name] [--key apikey]");
    process.exit(1);
  }
  if (!apiKey) {
    console.error(`Error: No API key. 设置环境变量 BANANA_API_KEY，或写进 ${join(SECRETS_DIR, "banana.env")}，或传 --key`);
    process.exit(1);
  }

  let b64: string | null = null;

  // Try stream first, fall back to non-stream
  try {
    if (useStream) {
      b64 = await generateStream(apiKey, model, prompt, refImage);
    }
    if (!b64) {
      console.error("[banana] Stream didn't return image, trying non-stream...");
      b64 = await generateNonStream(apiKey, model, prompt, refImage);
    }
  } catch (err: any) {
    console.error(`[banana] First attempt failed: ${err.message}`);
    // Retry with opposite mode
    try {
      if (useStream) {
        b64 = await generateNonStream(apiKey, model, prompt, refImage);
      } else {
        b64 = await generateStream(apiKey, model, prompt, refImage);
      }
    } catch (err2: any) {
      console.error(`[banana] Both attempts failed: ${err2.message}`);
      process.exit(1);
    }
  }

  if (!b64) {
    console.error("[banana] Failed to extract image from API response");
    process.exit(1);
  }

  const outPath = resolve(output);
  writeFileSync(outPath, Buffer.from(b64, "base64"));
  console.log(JSON.stringify({ success: true, path: outPath, size: b64.length }));
}

main().catch((err) => {
  console.error(`[banana] Fatal: ${err.message}`);
  process.exit(1);
});
