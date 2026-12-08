# 主题系统（Theme）

工作台的主题是一份 JSON 配置，由宿主持久化、由前端实时套用。页面入口在 **供应商管理 → 主题**，同时提供完整的 REST 接口，方便脚本化下发、批量分发和版本管理。

- 落盘位置：`<素材目录>\theme.json`（默认 `H:\DSH-生图工作台\theme.json`）
- 生效范围：整个工作台面板 + 所有弹层（`document.documentElement` 与 `[data-vig-root="1"]` 同时写变量）
- 变更方式：页面保存，或直接调用 `POST /theme`（保存后下一次轮询/打开页面即生效）

---

## 1. 数据结构

```json
{
  "version": 1,
  "mode": "auto",
  "density": "cozy",
  "tokens": {
    "accent": "#3b82f6",
    "accentSoft": "#dbeafe",
    "accentLine": "#93c5fd",
    "surface": "#ffffff",
    "surfaceSoft": "#f8fafc",
    "surfaceSunken": "#f1f5f9",
    "line": "#e2e8f0",
    "text": "#0b0b0c",
    "textMuted": "#5b6472",
    "textFaint": "#8b95a5"
  },
  "shape": { "radius": 10, "radiusSm": 7, "gap": 8 },
  "typography": { "fontSize": 13, "lineHeight": 1.55, "monoFont": "" },
  "custom": {}
}
```

### 字段说明

| 字段 | 类型 | 取值 | 默认 | 说明 |
|---|---|---|---|---|
| `mode` | string | `auto` / `light` / `dark` | `auto` | `auto` 跟随宿主当前外观；会写到根节点 `data-vig-mode` |
| `density` | string | `compact` / `cozy` / `comfortable` | `cozy` | 密度档位，落到 `data-vig-density` |
| `tokens.*` | color | `#rgb` `#rrggbb` `#rrggbbaa` `rgb()` `rgba()` | 见上 | 色板，直接映射成 CSS 变量 |
| `shape.radius` | int | 0–32 | 10 | 主圆角（px） |
| `shape.radiusSm` | int | 0–24 | 7 | 小圆角（px） |
| `shape.gap` | int | 0–32 | 8 | 通用间距（px） |
| `typography.fontSize` | number | 11–20，步进 0.5 | 13 | 基础字号（px） |
| `typography.lineHeight` | number | 1.2–2.2 | 1.55 | 行高倍数 |
| `typography.monoFont` | string | ≤120 字符 | `""` | 等宽字体族，空则用系统默认 |
| `custom` | object | `--vig-*` → string | `{}` | 任意自定义 CSS 变量，值为空或含 `; { } < >` 会被拒绝 |
| `updatedAt` | string | ISO 时间 | — | 宿主持久化时自动写入，客户端只读 |

### token ⇒ CSS 变量映射

| token | CSS 变量 |
|---|---|
| `accent` | `--vig-accent` |
| `accentSoft` | `--vig-accent-soft` |
| `accentLine` | `--vig-accent-line` |
| `surface` | `--vig-surface` |
| `surfaceSoft` | `--vig-surface-soft` |
| `surfaceSunken` | `--vig-surface-sunken` |
| `line` | `--vig-line` |
| `text` | `--vig-text` |
| `textMuted` | `--vig-text-muted` |
| `textFaint` | `--vig-text-faint` |
| `shape.radius` | `--vig-theme-radius` |
| `shape.radiusSm` | `--vig-theme-radius-sm` |
| `shape.gap` | `--vig-theme-gap` |
| `typography.fontSize` | `--vig-theme-font-size` |
| `typography.lineHeight` | `--vig-theme-line-height` |
| `typography.monoFont` | `--vig-theme-mono` |
| `custom` 里的每一条 | 原样写入（键必须 `--vig-` 开头） |

---

## 2. 接口

所有接口都在插件前缀下：`/api/velapi-image-go`。示例里用 `$BASE` 代替：

```bash
BASE="http://127.0.0.1:<DSH 端口>/api/velapi-image-go"
```

### 2.1 读取

```http
GET /theme
```

```json
{
  "ok": true,
  "theme": { "...": "当前生效主题" },
  "defaults": { "...": "内置默认主题" },
  "schema": {
    "modes": ["auto", "light", "dark"],
    "densities": ["compact", "cozy", "comfortable"],
    "tokens": ["accent", "accentSoft", "accentLine", "surface", "surfaceSoft", "surfaceSunken", "line", "text", "textMuted", "textFaint"]
  }
}
```

`defaults` + `schema` 是给前端渲染配置界面用的，脚本里也可以据此做校验。

### 2.2 保存

```http
POST /theme
Content-Type: application/json

{ "theme": { "mode": "dark", "tokens": { "accent": "#22d3ee" } } }
```

也可以省略外层，直接传主题对象：`POST /theme` + `{ "mode": "dark" }`。

成功：

```json
{ "ok": true, "theme": { "...": "保存后的完整主题（含 updatedAt）" } }
```

失败（校验不过，见第 3 节）：

```json
{ "ok": false, "error": "色板 accent 不是合法颜色", "code": "invalid_theme" }
```

语义是**部分更新**：只传的字段会覆盖，没传的保持默认值（不是保留旧值）。想保留旧值请先 `GET /theme` 再合并后提交。

### 2.3 重置

```http
POST /theme/reset
```

返回内置默认主题，覆盖写入 `theme.json`。

### 2.4 导出

```http
GET /theme/export
```

`content-type: application/json`，`content-disposition: attachment; filename="vig-theme.json"`，响应体是格式化后的主题 JSON（适合直接存进仓库做版本管理）。

### 2.5 导入

```http
POST /theme/import
Content-Type: application/json

{ "text": "{\"mode\":\"dark\",\"tokens\":{\"accent\":\"#22d3ee\"}}" }
```

- `text` 是字符串形式的 JSON（从 `GET /theme/export` 拿到的内容可直接贴）
- 也接受 `{ "theme": {...} }` 直接传对象
- JSON 解析失败、或字段校验不过，统一 `400 invalid_theme`

---

## 3. 校验规则

| 规则 | 处理 |
|---|---|
| 颜色格式不是 `#rgb/#rrggbb/#rrggbbaa/rgb()/rgba()` | `400`，提示哪个 token |
| `shape.*` 越界（radius 0–32、radiusSm 0–24、gap 0–32） | `400`，提示允许区间 |
| `fontSize` 越界（11–20）、`lineHeight` 越界（1.2–2.2） | `400` |
| 自定义变量名不是 `--vig-[a-z0-9-]{1,40}` | `400`，提示需要 `--vig-` 前缀 |
| 自定义变量值为空或含 `; { } < >` | `400` |
| `tokens` 里出现未知键 | 忽略（不报错，兼容未来新增） |
| `mode` / `density` 不在枚举内 | 回落默认值 `auto` / `cozy` |

一次请求的多条问题会拼成一句话返回，例如：

```json
{ "ok": false, "error": "色板 accent 不是合法颜色；形状 radius 需在 0–32", "code": "invalid_theme" }
```

---

## 4. 示例

### 4.1 深色 + 青色强调（直接下发）

```bash
curl -s -X POST "$BASE/theme" -H 'content-type: application/json' -d '{
  "theme": {
    "mode": "dark",
    "density": "compact",
    "tokens": {
      "accent": "#22d3ee", "accentSoft": "#0e7490", "accentLine": "#155e75",
      "surface": "#0b0b0c", "surfaceSoft": "#121417", "surfaceSunken": "#171a1f",
      "line": "#262b33", "text": "#e5e7eb", "textMuted": "#9aa4b2", "textFaint": "#6b7280"
    },
    "shape": { "radius": 14, "radiusSm": 9, "gap": 10 },
    "typography": { "fontSize": 13.5, "lineHeight": 1.6, "monoFont": "Cascadia Code, monospace" },
    "custom": { "--vig-chart-1": "#ff8800", "--vig-chart-2": "#22d3ee" }
  }
}'
```

### 4.2 备份 / 还原（可进仓库）

```bash
# 备份
curl -s "$BASE/theme/export" -o theme.backup.json

# 还原
python - <<'PY'
import json, urllib.request
text = open("theme.backup.json", encoding="utf-8").read()
req = urllib.request.Request("$BASE/theme/import",
    data=json.dumps({"text": text}).encode(),
    headers={"content-type": "application/json"}, method="POST")
print(urllib.request.urlopen(req).read().decode())
PY
```

### 4.3 打包成可分发预设

把 `theme.backup.json` 放进项目的 `themes/` 目录，别人一条命令即可套用：

```bash
curl -s -X POST "$BASE/theme/import" -H 'content-type: application/json' \
  -d "$(python -c 'import json;print(json.dumps({"text":open("themes/dark-cyan.json",encoding="utf-8").read()}))')"
```

---

## 5. 页面操作

**供应商管理 → 主题**：

| 区块 | 能做什么 |
|---|---|
| 外观模式 | 跟随系统 / 浅色 / 深色，点了立即预览 |
| 色板 | 4 个常用色 + 「更多色阶」展开 6 个进阶色；右侧显示当前色值 |
| 形状与间距 | 三个滑杆（圆角 / 小圆角 / 间距），实时生效 |
| 排版 | 字号、行高滑杆 + 等宽字体输入框 |
| 密度 | 紧凑 / 标准 / 宽松 |
| 自定义变量 | 列表逐条编辑/删除；下方「变量名 + 值 + 添加」新增一条 |
| 导入 / 导出 | 导出写剪贴板并填入文本框；把 JSON 贴进文本框后点「导入」 |

未点「保存」前的一切改动都只是预览，刷新页面会回到已保存的主题。

---

## 6. 实现要点

- 前端启动时 `GET /theme`，用 `applyThemeVars()` 把主题写成 CSS 变量；同时写 `data-vig-mode` / `data-vig-density`，方便用属性选择器做模式特化样式。
- 变量写在 `document.documentElement` 与所有 `[data-vig-root="1"]` 节点上，保证弹层（portal 到 body）也吃到主题。
- 主题与素材目录绑定：切换素材目录时 `theme.json` 路径同步切换，旧目录里的主题不会被带过去。
- 形状/排版使用独立的 `--vig-theme-*` 变量，不与既有布局变量（如 `--vig-gap`）混用，避免主题一改就挤坏窄屏布局。

## 7. 排错

| 现象 | 原因 / 处理 |
|---|---|
| 改了 `theme.json` 但界面没变 | 主题在页面加载时读取；刷新页面，或重新进一次主题页 |
| `POST /theme` 返回 `invalid_theme` | 看 `error` 里点名的字段，按第 3 节改 |
| 窄屏下主题页拥挤 | `供应商管理 → 主题` 用的是面板宽度；窄面板下控制项会自动单列 |
| 自定义变量没生效 | 键必须以 `--vig-` 开头；值不能含 `; { } < >`；且要对应到实际使用该变量的样式 |
| 想彻底恢复出厂 | `POST /theme/reset`，或直接删掉 `theme.json` 后重启宿主 |
