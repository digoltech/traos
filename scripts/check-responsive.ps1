[CmdletBinding()]
param(
  [string]$BaseUrl = "http://localhost:3000",
  [switch]$PublicOnly,
  [switch]$SkipDiscovery,
  [string]$Session = "workspace-qa",
  [string[]]$Paths,
  [string]$Output,
  [int[]]$Viewports = @(320, 375, 390, 768, 1024, 1440),
  [int]$Height = 900,
  [int]$DelayMilliseconds = 350,
  [int]$MaxRoutes = 180
)

$ErrorActionPreference = "Stop"
$BaseUrl = $BaseUrl.TrimEnd("/")

if (-not (Get-Command agent-browser -ErrorAction SilentlyContinue)) {
  throw "agent-browser is required. Install it with: npm install --global agent-browser"
}

function Invoke-AgentBrowser {
  param([Parameter(Mandatory)][string[]]$Arguments)

  $result = & agent-browser --session $Session --session-name $Session @Arguments 2>&1
  if ($LASTEXITCODE -ne 0) {
    throw "agent-browser $($Arguments -join ' ') failed: $($result -join "`n")"
  }
  return (($result | ForEach-Object { $_.ToString() }) -join "`n").Trim()
}

function Convert-AgentJson {
  param([Parameter(Mandatory)][string]$Value)

  $decoded = ConvertFrom-Json -InputObject $Value
  if ($decoded -is [string]) {
    return ConvertFrom-Json -InputObject $decoded
  }
  return $decoded
}

function Get-DashboardRoutes {
  $routeRoots = @(
    (Join-Path $PSScriptRoot "../apps/web/app/(workspace)/dashboard"),
    (Join-Path $PSScriptRoot "../apps/web/app/(platform)/super-admin/dashboard")
  )
  $routes = [System.Collections.Generic.SortedSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)

  foreach ($routeRoot in $routeRoots) {
    if (-not (Test-Path -LiteralPath $routeRoot)) { continue }
    foreach ($page in Get-ChildItem -LiteralPath $routeRoot -Recurse -Filter "page.tsx") {
      $relative = [System.IO.Path]::GetRelativePath($routeRoot, $page.DirectoryName)
      $segments = @()
      if ($relative -ne ".") { $segments = $relative -split "[\\/]" }
      if ($segments | Where-Object { $_ -match '^\[.+\]$' }) { continue }

      $prefix = if ($routeRoot -like "*super-admin*") { "/super-admin/dashboard" } else { "/dashboard" }
      $route = if ($segments.Count) { "$prefix/$($segments -join '/')" } else { $prefix }
      [void]$routes.Add($route)
    }
  }
  return @($routes)
}

function Get-RequestedRoutes {
  if ($Paths -and $Paths.Count -gt 0) {
    $requested = foreach ($entry in $Paths) {
      $entry -split "," | ForEach-Object { $_.Trim() }
    }
    return @($requested | Where-Object { $_ } | Select-Object -Unique)
  }
  if ($PublicOnly) {
    return @("/", "/features", "/pricing", "/auth/login", "/super-admin/auth/login")
  }
  return Get-DashboardRoutes
}

function Add-DiscoveredRoutes {
  param(
    [Parameter(Mandatory)][System.Collections.Generic.Queue[string]]$Queue,
    [Parameter(Mandatory)][System.Collections.Generic.HashSet[string]]$Known,
    [Parameter(Mandatory)][AllowEmptyCollection()][string[]]$Candidates
  )

  foreach ($candidate in $Candidates) {
    try {
      $uri = [System.Uri]::new($candidate)
      if ($uri.Host -ne ([System.Uri]$BaseUrl).Host) { continue }
      $path = $uri.AbsolutePath.TrimEnd("/")
      if (-not $path) { $path = "/" }
      if ($path -notmatch '^/dashboard(?:/|$)|^/super-admin/dashboard(?:/|$)') { continue }
      if ($Known.Add($path)) { $Queue.Enqueue($path) }
    } catch {
      continue
    }
  }
}

$routes = @(Get-RequestedRoutes)
if (-not $routes.Count) { throw "No routes were found to audit." }

$results = [System.Collections.Generic.List[object]]::new()
$authenticationBlocked = $false
$started = Get-Date

foreach ($width in $Viewports) {
  [void](Invoke-AgentBrowser @("open", $BaseUrl))
  [void](Invoke-AgentBrowser @("set", "viewport", "$width", "$Height"))

  $queue = [System.Collections.Generic.Queue[string]]::new()
  $known = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
  foreach ($route in $routes) {
    if ($known.Add($route)) { $queue.Enqueue($route) }
  }

  while ($queue.Count -gt 0) {
    if ($known.Count -gt $MaxRoutes) {
      throw "Route discovery exceeded MaxRoutes=$MaxRoutes. Use -Paths to audit smaller batches."
    }

    $route = $queue.Dequeue()
    $url = if ($route -eq "/") { $BaseUrl } else { "$BaseUrl$route" }
    [void](Invoke-AgentBrowser @("goto", $url))
    if ($DelayMilliseconds -gt 0) { [void](Invoke-AgentBrowser @("wait", "$DelayMilliseconds")) }

    $finalUrl = Invoke-AgentBrowser @("get", "url")
    $finalPath = ([System.Uri]$finalUrl).AbsolutePath.TrimEnd("/")
    if (-not $finalPath) { $finalPath = "/" }
    $expectedPath = $route.TrimEnd("/")
    if (-not $expectedPath) { $expectedPath = "/" }
    $expectedRedirect = $expectedPath -eq "/dashboard" -and $finalPath -eq "/dashboard/home"
    $isProtectedRoute = $route -match '^/dashboard(?:/|$)|^/super-admin/dashboard(?:/|$)'
    $loginRedirect = -not $PublicOnly -and $isProtectedRoute -and $finalPath -match '^/(?:auth|super-admin/auth)/login$'
    $unexpectedRedirect = $finalPath -ne $expectedPath -and -not $expectedRedirect

    $metricsJson = Invoke-AgentBrowser @("eval", 'JSON.stringify((() => { const visible = (el) => { const s = getComputedStyle(el); return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) !== 0 && el.getClientRects().length > 0; }; const errors = [...document.querySelectorAll("[role=alert], .form-error, .admin-error")].filter(visible).map((el) => (el.innerText || el.textContent || "").trim()).filter(Boolean); const withinScrollRegion = (el) => { for (let parent = el.parentElement; parent; parent = parent.parentElement) { if (parent.getAttribute("role") === "region" && parent.hasAttribute("aria-label") && parent.tabIndex >= 0 && /auto|scroll/.test(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth + 1) return true; } return false; }; const outside = [...document.querySelectorAll("button, a[href], input, select, textarea, [role=button]")].filter((el) => visible(el) && !withinScrollRegion(el)).map((el) => { const r = el.getBoundingClientRect(); return {label: (el.getAttribute("aria-label") || el.innerText || el.getAttribute("name") || el.tagName).trim().slice(0, 80), left: Math.round(r.left), right: Math.round(r.right)}; }).filter((r) => r.left < -1 || r.right > innerWidth + 1).slice(0, 8); return {viewport: innerWidth, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth, title: document.title, errors, outside}; })())')
    $metrics = Convert-AgentJson $metricsJson
    $pageError = @($metrics.errors | Where-Object { $_ -match '(?i)error|failed|unable|invalid|unexpected|try again' }).Count -gt 0
    $overflow = $metrics.documentWidth -gt $metrics.viewport + 1 -or $metrics.bodyWidth -gt $metrics.viewport + 1
    $clippedControl = @($metrics.outside).Count -gt 0
    $failed = $loginRedirect -or $unexpectedRedirect -or $overflow -or $clippedControl -or $pageError

    $results.Add([pscustomobject]@{
      route = $route
      finalPath = $finalPath
      viewport = $width
      documentWidth = $metrics.documentWidth
      bodyWidth = $metrics.bodyWidth
      overflow = $overflow
      clippedControls = @($metrics.outside)
      visibleErrors = @($metrics.errors)
      unexpectedRedirect = $unexpectedRedirect
      authenticationRequired = $loginRedirect
      failed = $failed
    })

    if ($loginRedirect) {
      $authenticationBlocked = $true
      break
    }

    if (-not $PublicOnly -and -not $SkipDiscovery -and -not $unexpectedRedirect) {
      $linksJson = Invoke-AgentBrowser @("eval", 'JSON.stringify(Array.from(document.querySelectorAll("a[href]"), (link) => link.href))')
      $links = Convert-AgentJson $linksJson
      Add-DiscoveredRoutes -Queue $queue -Known $known -Candidates @($links)
    }
  }

  if ($authenticationBlocked) { break }
}

$report = [pscustomobject]@{
  baseUrl = $BaseUrl
  startedAt = $started.ToUniversalTime().ToString("o")
  completedAt = (Get-Date).ToUniversalTime().ToString("o")
  viewports = $Viewports
  requestedRoutes = $routes
  checked = $results.Count
  failed = @($results | Where-Object failed).Count
  authenticationBlocked = $authenticationBlocked
  results = @($results)
}

if ($Output) {
  $outputPath = if ([System.IO.Path]::IsPathRooted($Output)) { $Output } else { Join-Path (Get-Location) $Output }
  $outputDirectory = Split-Path -Parent $outputPath
  if ($outputDirectory -and -not (Test-Path -LiteralPath $outputDirectory)) {
    New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
  }
  $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $outputPath -Encoding utf8
  Write-Output "Report written to $outputPath"
}

$results | Select-Object route, viewport, overflow, unexpectedRedirect, authenticationRequired, failed | Format-Table -AutoSize
Write-Output "Checked $($report.checked) route/viewport combinations; $($report.failed) failed."
if ($authenticationBlocked) {
  Write-Error "Protected route audit stopped because this browser session redirected to sign-in. Authenticate the named session and rerun."
}
if ($report.failed -gt 0) { exit 1 }
