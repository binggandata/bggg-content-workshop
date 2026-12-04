#!/bin/bash

# HTML 转 PNG 脚本
# 使用系统 Chrome 的 headless 模式进行高质量截图

if [ $# -lt 1 ]; then
    echo "Usage: $0 <input.html> [output.png] [width] [height]"
    echo "Example: $0 infographic.html [infographic.png] [900] [1200]"
    echo "If output.png not provided, will use same name as input with .png extension"
    exit 1
fi

INPUT_HTML="$1"

# 如果没有指定输出文件，使用与输入文件同名（改扩展名为.png）
if [ -z "$2" ]; then
    # 获取输入文件的目录和基础名称
    INPUT_DIR=$(dirname "$INPUT_HTML")
    INPUT_BASE=$(basename "$INPUT_HTML" .html)
    OUTPUT_PNG="$INPUT_DIR/$INPUT_BASE.png"
else
    OUTPUT_PNG="$2"
fi

WIDTH="${3:-900}"
HEIGHT="${4:-1200}"

# 检查输入文件是否存在
if [ ! -f "$INPUT_HTML" ]; then
    echo "Error: HTML file '$INPUT_HTML' not found"
    exit 1
fi

# 获取绝对路径
INPUT_PATH=$(realpath "$INPUT_HTML")
OUTPUT_DIR=$(dirname "$(realpath "$OUTPUT_PNG" 2>/dev/null || echo "$OUTPUT_PNG")")
OUTPUT_FILE=$(basename "$OUTPUT_PNG")
OUTPUT_PATH="$OUTPUT_DIR/$OUTPUT_FILE"

# 如果输出目录不存在，使用当前目录
if [ ! -d "$OUTPUT_DIR" ]; then
    OUTPUT_PATH="$(pwd)/$(basename "$OUTPUT_PNG")"
fi

# Chrome 路径：可用环境变量 CHROME_PATH 覆盖；否则按 macOS / Linux / Windows（Git Bash）常见位置找
if [ -z "$CHROME_PATH" ]; then
    for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
             "/usr/bin/google-chrome" "/usr/bin/chromium" "/usr/bin/chromium-browser" \
             "/c/Program Files/Google/Chrome/Application/chrome.exe" \
             "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe"; do
        if [ -f "$c" ]; then CHROME_PATH="$c"; break; fi
    done
fi

# 检查 Chrome 是否存在
if [ ! -f "$CHROME_PATH" ]; then
    echo "Error: Google Chrome not found at $CHROME_PATH"
    echo "Please install Google Chrome or update the CHROME_PATH variable"
    exit 1
fi

echo "Converting HTML to PNG..."
echo "Input: $INPUT_PATH"
echo "Output: $OUTPUT_PATH"
echo "Dimensions: ${WIDTH}x${HEIGHT}"

# 使用 Chrome headless 模式截图
"$CHROME_PATH" \
    --headless \
    --disable-gpu \
    --disable-web-security \
    --disable-features=VizDisplayCompositor \
    --disable-background-timer-throttling \
    --disable-backgrounding-occluded-windows \
    --disable-renderer-backgrounding \
    --window-size="$WIDTH,$HEIGHT" \
    --virtual-time-budget=8000 \
    --run-all-compositor-stages-before-draw \
    --dump-dom \
    --screenshot="$OUTPUT_PATH" \
    "file://$INPUT_PATH" \
    2>/dev/null

# 等待一点时间确保文件写入完成
sleep 1

# 检查输出文件是否生成
if [ -f "$OUTPUT_PATH" ]; then
    FILE_SIZE=$(wc -c < "$OUTPUT_PATH")
    echo "✅ Screenshot generated successfully"
    echo "📁 File: $OUTPUT_PATH"
    echo "📏 Size: $FILE_SIZE bytes"

    # 验证是否为有效的 PNG 文件
    if file "$OUTPUT_PATH" | grep -q "PNG image"; then
        echo "✅ Valid PNG image format confirmed"
    else
        echo "⚠️  Warning: Generated file may not be a valid PNG"
    fi
else
    echo "❌ Failed to generate screenshot"
    exit 1
fi