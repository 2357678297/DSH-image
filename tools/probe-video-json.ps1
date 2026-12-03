<#
  用真视频文件直接对中转站发 JSON 请求，验证它到底认哪种视频写法。
  用法：
    pwsh -File tools/probe-video-json.ps1 -File "H:\path\to\a.mp4"
    pwsh -File tools/probe-video-json.ps1 -File "a.mp4" -Model gemini-3.8-flash -BaseUrl https://api.velapi.cc/v1
  会依次试三种请求体，并告诉你是 JSON 业务错误还是网关 HTML 页。
#>
param(
  [Parameter(Mandatory = $true)][string]$File,
  [string]$BaseUrl = "https://api.velapi.cc/v1",
  [string]$Model = "gemini-3.8-flash",
  [string]$Key = "",
  [int]$MaxKB = 24000
)

$ErrorActionPreference = "Stop"
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

if (-not (Test-Path -LiteralPath $File)) { Write-Output "文件不存在：$File"; exit 1 }
if (-not $Key) {
  $cfgPath = "H:\DSH-生图工作台\providers.json"
  if (Test-Path -LiteralPath $cfgPath) {
    $providers = Get-Content -LiteralPath $cfgPath -Raw | ConvertFrom-Json
    $Key = ($providers | Where-Object { $_.apiKey } | Select-Object -First 1).apiKey
  }
}
if (-not $Key) { Write-Output "没有可用的 API Key：请用 -Key 传，或确认 providers.json 里有 key"; exit 1 }

$info = Get-Item -LiteralPath $File
$sizeMB = [math]::Round($info.Length / 1MB, 1)
Write-Output ("文件：{0}（{1} MB）" -f $info.Name, $sizeMB)
if ($info.Length -gt $MaxKB * 1024) {
  Write-Output ("超过 {0} MB 上限：先压缩（ffmpeg -i in.mp4 -vf scale=640:-2 -c:v libx264 -crf 30 -an out.mp4）再试" -f $MaxKB / 1024)
  exit 2
}

$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($File))
$dataUrl = "data:video/mp4;base64,$b64"
Write-Output ("base64 体积：{0:N1} MB" -f ($b64.Length / 1MB))
$headers = @{ Authorization = "Bearer $Key"; "content-type" = "application/json" }

function Send-Probe([string]$name, $body) {
  $json = $body | ConvertTo-Json -Depth 12 -Compress
  try {
    $r = Invoke-WebRequest -Uri "$BaseUrl/chat/completions" -Method Post -Headers $headers -Body $json -TimeoutSec 180 -UseBasicParsing -SkipHttpErrorCheck
    $text = ($r.Content -replace "\s+", " ")
    $kind = if ($text -match "^\s*<") { "网关 HTML（不是业务响应）" } else { "JSON" }
    Write-Output ("[{0}] HTTP {1} · {2}" -f $name, $r.StatusCode, $kind)
    Write-Output ("    " + $text.Substring(0, [Math]::Min(300, $text.Length)))
  } catch {
    Write-Output ("[{0}] 请求失败：{1}" -f $name, $_.Exception.Message)
  }
}

$prompt = "这段视频里在做什么？一两句话描述画面和动作。"
Send-Probe "纯文本（连通性基线）" @{ model = $Model; max_tokens = 32; messages = @(@{ role = "user"; content = "ping" }) }
Send-Probe "video_url 对象写法" @{ model = $Model; max_tokens = 200; messages = @(@{ role = "user"; content = @(@{ type = "text"; text = $prompt }, @{ type = "video_url"; video_url = @{ url = $dataUrl } }) }) }
Send-Probe "video_url 字符串写法" @{ model = $Model; max_tokens = 200; messages = @(@{ role = "user"; content = @(@{ type = "text"; text = $prompt }, @{ type = "video_url"; video_url = $dataUrl }) }) }
Send-Probe "image_url 塞视频（部分中转发法）" @{ model = $Model; max_tokens = 200; messages = @(@{ role = "user"; content = @(@{ type = "text"; text = $prompt }, @{ type = "image_url"; image_url = @{ url = $dataUrl } }) }) }

Write-Output ""
Write-Output "判读："
Write-Output "  · 三条全 503 且都是 HTML → 中转站网关挂了，跟视频写法无关，等它恢复再跑。"
Write-Output "  · 纯文本 200、视频条 400 → 看 400 里那句 message：unsupported/failed to parse 就是该模型不吃视频；"
Write-Output "    只有 Gemini 原生（:generateContent + inline_data）才保证原生视频输入。"
