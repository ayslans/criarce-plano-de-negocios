<#
.SYNOPSIS
  Gera a fixture golden de um cenario recalculando a planilha de referencia no Excel.
.DESCRIPTION
  Abre uma copia temporaria de reference/planilha/Plano-de-Negocios-2026.xlsx via COM, aplica as
  entradas de reference/cenarios/<Cenario>.json, executa CalculateFull() e grava as celulas e nomes
  listados em reference/cenarios/saidas.json em src/engine/__tests__/fixtures/<Cenario>.json.
  Nunca salva a planilha. Datas nas entradas usam ISO (aaaa-mm-dd) e viram serial do Excel.
.EXAMPLE
  pwsh -File scripts/gerar-golden.ps1 -Cenario simples-servicos
#>
param([Parameter(Mandatory)][string]$Cenario)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot -Parent
$planilha = Join-Path $raiz 'reference/planilha/Plano-de-Negocios-2026.xlsx'
$dadosCenario = Get-Content (Join-Path $raiz "reference/cenarios/$Cenario.json") -Raw -Encoding utf8 | ConvertFrom-Json -AsHashtable -DateKind String
$saidas = Get-Content (Join-Path $raiz 'reference/cenarios/saidas.json') -Raw -Encoding utf8 | ConvertFrom-Json -AsHashtable -DateKind String
$destino = Join-Path $raiz "src/engine/__tests__/fixtures/$Cenario.json"

$errosExcel = @{
  -2146826288 = '#NULL!'; -2146826281 = '#DIV/0!'; -2146826273 = '#VALUE!'; -2146826265 = '#REF!'
  -2146826259 = '#NAME?'; -2146826252 = '#NUM!'; -2146826246 = '#N/A'
}

function Separar-Referencia([string]$ref) {
  $i = $ref.LastIndexOf('!')
  return $ref.Substring(0, $i).Trim("'"), $ref.Substring($i + 1)
}

function Converter-Valor($valor, $celula) {
  if ($null -eq $valor) { return $null }
  if ($valor -is [int]) { return $errosExcel.ContainsKey($valor) ? $errosExcel[$valor] : $celula.Text }
  if ($valor -is [bool]) { return $valor ? 'TRUE' : 'FALSE' }
  if ($valor -is [string]) { return $valor -eq '' ? $null : $valor }
  return [double]$valor
}

function Valor-Entrada($valor) {
  if ($valor -is [string] -and $valor -match '^\d{4}-\d{2}-\d{2}$') { return ([datetime]$valor).ToOADate() }
  return $valor -is [string] ? $valor : [double]$valor
}

$temporario = Join-Path ([IO.Path]::GetTempPath()) "golden-$Cenario-$([guid]::NewGuid()).xlsx"
Copy-Item $planilha $temporario
$xl = $null; $wb = $null
try {
  $xl = New-Object -ComObject Excel.Application
  $xl.Visible = $false
  $xl.DisplayAlerts = $false
  $xl.ScreenUpdating = $false
  $xl.AutomationSecurity = 3
  $wb = $xl.Workbooks.Open($temporario, 0, $false)

  foreach ($ref in $dadosCenario.entradas.Keys) {
    $aba, $endereco = Separar-Referencia $ref
    $valor = Valor-Entrada $dadosCenario.entradas[$ref]
    $celula = $wb.Worksheets.Item($aba).Range($endereco)
    # O binder COM do PowerShell fixa Value2 como Double apos a primeira gravacao numerica; texto vai por .Value.
    if ($valor -is [string]) { $celula.Value = $valor } else { $celula.Value2 = $valor }
  }
  $xl.CalculateFull()

  $resultado = [ordered]@{}
  foreach ($intervalo in $saidas.intervalos) {
    $aba, $endereco = Separar-Referencia $intervalo
    $faixa = $wb.Worksheets.Item($aba).Range($endereco)
    foreach ($celula in $faixa.Cells) {
      $resultado["$aba!$($celula.Address($false, $false))"] = Converter-Valor $celula.Value2 $celula
    }
  }
  foreach ($nome in $saidas.nomes) {
    $alvo = $null
    try { $alvo = $wb.Names.Item($nome).RefersToRange } catch { $alvo = $null }
    $resultado[$nome] = $null -ne $alvo ? (Converter-Valor $alvo.Value2 $alvo) : (Converter-Valor $xl.Evaluate($nome) $null)
  }

  $fixture = [ordered]@{ cenario = $Cenario; entradas = $dadosCenario.entradas; saidas = $resultado }
  $json = $fixture | ConvertTo-Json -Depth 5
  [IO.File]::WriteAllText($destino, $json + "`n", [Text.UTF8Encoding]::new($false))
  $erros = @($resultado.Values | Where-Object { $_ -is [string] -and $_.StartsWith('#') }).Count
  Write-Host "$Cenario`: $($resultado.Count) saidas, $erros erros -> $destino"
}
finally {
  if ($wb) { $wb.Close($false); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($wb) }
  if ($xl) { $xl.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl) }
  [GC]::Collect(); [GC]::WaitForPendingFinalizers()
  Remove-Item $temporario -ErrorAction SilentlyContinue
}
