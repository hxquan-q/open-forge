# Copyright The Open Forge contributors.
#requires -Version 5.1
<#
.SYNOPSIS
  Register an AIMES CustomDev menu for an eform prototype.

.DESCRIPTION
  Runtime parameters: menu name, route path, username, password.
  Without -Apply the script only prints the planned write.
  With -Apply it logs in and creates the menu directly.

  No duplicate lookup: the route is fixed during development, and the AIMES menu
  form itself allows repeats. Running again with -Apply creates another entry.
  Register once per form; later prototype rounds only overwrite the frontend
  package and must not re-run this script.

  Fixed values:
    base URL   = http://192.168.1.193:16200
    API prefix = /@server/api
    parentId   = 332 (electronic batch record / new form)
    type       = 2 (function)
    action     = 2 (qiankun micro-app)

.PARAMETER MenuName
  Menu name shown in the AIMES menu tree.

.PARAMETER RoutePath
  Route path, for example /home/custom-dev/clearance-record.

.PARAMETER Username
  AIMES account supplied by the user for this run.

.PARAMETER Password
  AIMES password supplied by the user for this run.

.PARAMETER Apply
  Actually write to the AIMES test environment. Omit for a dry run.

.EXAMPLE
  .\aimes-add-menu.ps1 -MenuName "Clearance record" -RoutePath "/home/custom-dev/clearance-record" -Username user -Password pass

.EXAMPLE
  .\aimes-add-menu.ps1 -MenuName "Clearance record" -RoutePath "/home/custom-dev/clearance-record" -Username user -Password pass -Apply

.NOTES
  This script writes the AIMES test database only when -Apply is present.
  It does not check for an existing menu; rerunning creates a duplicate entry.
  Do not store credentials in the script or in any committed file.
  Kept identical to the eform-demo copy; change both together.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$MenuName,

  [Parameter(Mandatory = $true)]
  [string]$RoutePath,

  [Parameter(Mandatory = $true)]
  [string]$Username,

  [Parameter(Mandatory = $true)]
  [string]$Password,

  [switch]$Apply
)

$ErrorActionPreference = "Stop"

# ---- fixed environment ----
$Base = "http://192.168.1.193:16200"
$Api = "$Base/@server/api"
$ParentId = 332            # electronic batch record / new form (formerly chai-gai-pei)
$MenuType = 2              # function
$Action = 2                # qiankun micro-app

function Invoke-Api {
  param(
    [Parameter(Mandatory = $true)][string]$Method,
    [Parameter(Mandatory = $true)][string]$Path,
    $Body,
    [string]$Token
  )

  $headers = @{}
  if ($Token) { $headers["Authorization"] = "Bearer $Token" }

  if ($null -ne $Body) {
    # Send UTF-8 bytes with an explicit charset. PowerShell 5.1 encodes a string body
    # as ISO-8859-1 when Content-Type carries no charset, which turns every non-ASCII
    # character into "?" in the created menu name.
    $json = $Body | ConvertTo-Json -Depth 12 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    return Invoke-RestMethod -Uri "$Api$Path" -Method $Method -Body $bytes `
      -ContentType "application/json; charset=utf-8" -Headers $headers -TimeoutSec 30
  }
  return Invoke-RestMethod -Uri "$Api$Path" -Method $Method -Headers $headers -TimeoutSec 30
}

function Find-Token($obj, $depth) {
  if ($null -eq $obj -or $depth -gt 2) { return $null }
  if ($obj -is [string]) { return $null }

  foreach ($p in $obj.PSObject.Properties) {
    if ($p.Name -match "(?i)token" -and $p.Value -is [string] -and $p.Value.Length -gt 20) {
      return $p.Value
    }
  }
  foreach ($p in $obj.PSObject.Properties) {
    if ($p.Value -isnot [string] -and $null -ne $p.Value) {
      $found = Find-Token $p.Value ($depth + 1)
      if ($found) { return $found }
    }
  }
  return $null
}

Write-Host "[plan] base=$Base parentId=$ParentId type=$MenuType action=$Action"
Write-Host "[plan] menu=$MenuName route=$RoutePath"

if (-not $Apply) {
  Write-Host "[plan] dry run only; add -Apply to write."
  exit 0
}

# ---- login (handles confirmRequired) ----
$loginBody = @{ username = $Username; password = $Password }
$resp = Invoke-Api -Method Post -Path "/platform/auth/login" -Body $loginBody
if ($resp.code -ne 200) { throw "Login failed: $($resp.msg)" }

if ($resp.data -and $resp.data.confirmRequired) {
  $loginBody["confirmLogin"] = $true
  $resp = Invoke-Api -Method Post -Path "/platform/auth/login" -Body $loginBody
  if ($resp.code -ne 200) { throw "Login confirmation failed: $($resp.msg)" }
}

$token = Find-Token $resp.data 0
if (-not $token) {
  throw "Login response did not expose a token field."
}

# ---- create ----
# No duplicate lookup: the route is fixed during development and the menu form
# itself allows repeats. Each -Apply run creates a new entry.
$createBody = @{
  parentId            = $ParentId
  name                = $MenuName
  type                = $MenuType
  icon                = ""
  path                = $RoutePath
  routeName           = ""
  component           = ""
  permission          = ""
  localPath           = ""
  displayStatus       = 1
  mobileDisplayStatus = 1
  status              = 1
  action              = $Action
  isCache             = 1
  sort                = 0
  startNewRow         = 0
}

$created = Invoke-Api -Method Post -Path "/platform/menu/create" -Body $createBody -Token $token
if ($created.code -ne 200) { throw "Menu creation failed: $($created.msg)" }

$newId = $null
if ($created.data) {
  if ($created.data -is [string]) { $newId = $created.data }
  elseif ($created.data.id) { $newId = $created.data.id }
}

Write-Host "[created] $MenuName -> $RoutePath (id=$newId)"
