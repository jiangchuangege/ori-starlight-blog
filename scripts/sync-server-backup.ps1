# 每天从腾讯云服务器拉取博客数据库备份到本机 G:\情侣\数据备份
# 同步内容：/home/admin/backups/*.sql.gz —— MySQL 每日备份（服务器上 03:30 生成）
# 已存在且大小一致的文件会跳过，只下载新产生的备份。
# 依赖：本机已配置免密 SSH（ssh admin@49.233.130.136 可直接登录）。

$ErrorActionPreference = 'Stop'
$Remote = 'admin@49.233.130.136'
$Target = 'G:\情侣\数据备份'
$Log = Join-Path $Target 'sync.log'

function Write-Log([string]$message, [string]$level = 'INFO') {
  $line = '[{0}] [{1}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $level, $message
  Write-Host $line
  if (Test-Path -LiteralPath (Split-Path -Parent $Log)) {
    Add-Content -LiteralPath $Log -Value $line -Encoding utf8
  }
}

# 目标目录不存在时先创建，避免移动硬盘没插导致静默失败
if (-not (Test-Path -LiteralPath $Target)) {
  try { New-Item -ItemType Directory -Path $Target -Force | Out-Null }
  catch { Write-Host "目标目录不可用：$Target"; exit 1 }
}

Write-Log '===== 开始同步 ====='

$listCmd = "find /home/admin/backups -maxdepth 1 -type f -name '*.sql.gz' -printf '%s\t%p\n' 2>/dev/null"
try {
  $rows = & ssh -o BatchMode=yes -o ConnectTimeout=15 $Remote $listCmd
  if ($LASTEXITCODE -ne 0) { throw "ssh 退出码 $LASTEXITCODE" }
} catch {
  Write-Log "连接服务器失败：$($_.Exception.Message)" 'ERROR'
  exit 1
}

if (-not $rows) { Write-Log '服务器上没有可同步的文件' 'WARN'; exit 0 }

$downloaded = 0
$skipped = 0
$failed = 0

foreach ($row in $rows) {
  $row = $row.Trim()
  if (-not $row) { continue }
  $parts = $row -split "`t", 2
  if ($parts.Count -ne 2) { continue }
  $remoteSize = [int64]$parts[0]
  $remotePath = $parts[1].Trim()
  $name = ($remotePath -split '/')[-1]
  if (-not $name) { continue }
  $localPath = Join-Path $Target $name

  if ((Test-Path -LiteralPath $localPath) -and ((Get-Item -LiteralPath $localPath).Length -eq $remoteSize)) {
    $skipped++
    continue
  }

  Write-Log ("下载 {0} ({1:N0} 字节)" -f $name, $remoteSize)
  & scp -q -p ("{0}:{1}" -f $Remote, $remotePath) $localPath
  if ($LASTEXITCODE -ne 0) {
    Write-Log "下载失败：$name" 'ERROR'
    $failed++
    continue
  }
  if ((Get-Item -LiteralPath $localPath).Length -ne $remoteSize) {
    Write-Log "大小校验不一致：$name" 'ERROR'
    $failed++
    continue
  }
  $downloaded++
}

Write-Log ("===== 同步结束：新增/更新 {0}，跳过 {1}，失败 {2} =====" -f $downloaded, $skipped, $failed)
if ($failed -gt 0) { exit 1 }
exit 0
