# Roda os testes do Cofre, todos ao mesmo tempo.
# Precisa de: ELECTRON (electron.exe 64 bits de teste, com testes\abridor.js em resources\app\main.js), PGLITE (pacote @electric-sql/pglite) SAIDA (pasta temporária),
# ANTIGA e ANTIGA2 (código de duas versões anteriores, para provar a atualização a partir das duas). equipe.mjs usa o Playwright com Chromium.
$projeto = Split-Path $PSScriptRoot
$trabalhos = 'partes.test.mjs', 'permissoes.test.mjs', 'duas-pessoas.mjs', 'atualizacao.mjs', 'atualizacao.mjs 2', 'equipe.mjs' | ForEach-Object {
  Start-Job -Name $_ -ArgumentList $projeto, $_ -ScriptBlock {
    param($projeto, $teste)
    if ($teste -like '* 2') { $teste = $teste -replace ' 2$'; $env:ANTIGA = $env:ANTIGA2; $env:PORTA = '8992' }
    Set-Location $projeto; $env:ELECTRON_RUN_AS_NODE = '1'; [Console]::OutputEncoding = [Text.Encoding]::UTF8
    & $env:ELECTRON --no-warnings "testes/$teste" | ForEach-Object { if ($_.Length -gt 1500) { $_.Substring(0, 1500) } else { $_ } } | Select-Object -Last 60
  }
}
foreach ($t in $trabalhos) { "== $($t.Name)"; $r = @(Receive-Job $t -Wait -AutoRemoveJob); $r; if (-not ($r -match 'TUDO CERTO|fail 0')) { 'NÃO PASSOU' } }