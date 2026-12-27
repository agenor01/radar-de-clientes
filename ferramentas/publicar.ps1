# Envia a versão nova do Radar para o GitHub pela API (não precisa do git instalado).
# O GitHub monta o instalador sozinho e cria o Release; quem já tem o app recebe o pop-up.
#
# Antes, uma vez só:
#   1. github.com → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token
#   2. Marque só "public_repo" e gere. (Para mudar algo em .github\workflows, marque também "workflow".)
#   3. Cole o token num arquivo  chave\github.txt  (na raiz do projeto). Essa pasta nunca é enviada.
#
# Uso:  .\publicar.ps1 -simular     → só mostra o que mudaria, sem token e sem enviar nada
#       .\publicar.ps1              → envia
param([switch]$simular)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$repo = '/repos/agenor01/radar-de-clientes'
$raiz = Split-Path $PSScriptRoot
$cab = @{ Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28'; 'User-Agent' = 'radar-publicar' }
if (-not $simular) {
  $arqToken = Join-Path $raiz 'chave\github.txt'
  if (-not (Test-Path $arqToken)) { Write-Host 'Falta o token em chave\github.txt (veja as instruções no topo deste arquivo).'; exit 1 }
  $cab.Authorization = 'Bearer ' + (Get-Content $arqToken -Raw).Trim()
}
function Api([string]$metodo, [string]$caminho, $corpo = $null) {
  $p = @{ Method = $metodo; Uri = "https://api.github.com$caminho"; Headers = $cab }
  if ($corpo) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($corpo | ConvertTo-Json -Depth 8 -Compress)); $p.ContentType = 'application/json; charset=utf-8' }
  Invoke-RestMethod @p
}
$sha1 = [Security.Cryptography.SHA1]::Create(); $sha256 = [Security.Cryptography.SHA256]::Create()
function Get-Hex($bytes) { -join ($bytes | ForEach-Object { $_.ToString('x2') }) }
function Get-Blob([byte[]]$b) { Get-Hex $sha1.ComputeHash([Text.Encoding]::ASCII.GetBytes("blob $($b.Length)`0") + $b) }

# 1) o app/versao.json precisa bater com os arquivos, senão a atualização é recusada em todos os PCs
$manifesto = [IO.File]::ReadAllText("$raiz\app\versao.json") | ConvertFrom-Json
foreach ($a in $manifesto.arquivos.PSObject.Properties) {
  if ((Get-Hex $sha256.ComputeHash([IO.File]::ReadAllBytes("$raiz\app\$($a.Name)"))) -ne $a.Value) { throw "app/$($a.Name) mudou depois do manifesto. Rode: node scripts/manifest.js <versão> `"o que mudou`"" }
}

# 2) ninguém pode ter publicado outra coisa desde a cópia usada aqui (base-github.txt)
$pai = (Api GET "$repo/git/ref/heads/main").object.sha
$base = [IO.File]::ReadAllText("$PSScriptRoot\base-github.txt").Trim()
if ($pai -ne $base) { throw "O GitHub tem mudanças que não estão nesta pasta ($($pai.Substring(0,7))). Junte antes de publicar, para não apagar nada." }
$la = @{}; $arvoreLa = Api GET "$repo/git/trees/$($pai)?recursive=1"
foreach ($x in $arvoreLa.tree) { if ($x.type -eq 'blob') { $la[$x.path] = $x.sha } }

# 3) só o que mudou, e nunca segredo
$fora = '^(chave|release|dist|node_modules|instalador|\.git|\.claude)/|(^|/)config\.json$|^ferramentas/base-github\.txt$'
$segredo = 'gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AIza[A-Za-z0-9_-]{30,}|sk-[A-Za-z0-9_-]{30,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ'
$mudou = @(); $aqui = @{}
foreach ($a in Get-ChildItem $raiz -Recurse -File -Force) {
  $rel = $a.FullName.Substring($raiz.Length + 1).Replace('\', '/'); if ($rel -match $fora) { continue }
  $aqui[$rel] = 1; $bytes = [IO.File]::ReadAllBytes($a.FullName)
  if ($la[$rel] -eq (Get-Blob $bytes)) { continue }
  if ($rel -notmatch '\.(woff2|png|ico)$' -and [Text.Encoding]::UTF8.GetString($bytes) -match $segredo) { throw "Parece ter uma chave em $rel. Nada foi enviado." }
  $mudou += @{ rel = $rel; bytes = $bytes }
  Write-Host ("  {0,-6} {1}" -f $(if ($la[$rel]) { 'mudou' } else { 'novo' }), $rel)
}
foreach ($x in $la.Keys) { if (-not $aqui[$x]) { Write-Host "  só no GitHub (continua lá): $x" } }
Write-Host "versão $($manifesto.versao), $($mudou.Count) arquivos"
if ($simular -or -not $mudou) { exit 0 }

# 4) envia tudo num commit só
$arvore = @(foreach ($m in $mudou) { @{ path = $m.rel; mode = '100644'; type = 'blob'; sha = (Api POST "$repo/git/blobs" @{ content = [Convert]::ToBase64String($m.bytes); encoding = 'base64' }).sha } })
$t = (Api POST "$repo/git/trees" @{ base_tree = $arvoreLa.sha; tree = $arvore }).sha
$c = (Api POST "$repo/git/commits" @{ message = "Versão $($manifesto.versao): $($manifesto.notas)"; tree = $t; parents = @($pai) }).sha
Api PATCH "$repo/git/refs/heads/main" @{ sha = $c } | Out-Null
[IO.File]::WriteAllText("$PSScriptRoot\base-github.txt", $c)
Write-Host "enviado (commit $($c.Substring(0,7))). O Release sai em alguns minutos:"
Write-Host 'https://github.com/agenor01/radar-de-clientes/releases/latest'
