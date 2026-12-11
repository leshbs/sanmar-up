# SANMAR UP! smoke test — register, login, session, actions, score, leaderboard.
# Start the server first (`npm run dev`), then run `npm run smoke`.

$ErrorActionPreference = 'Stop'
$base = if ($env:SANMAR_API_BASE) { $env:SANMAR_API_BASE } else { 'http://localhost:3000' }
$suffix = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$username = "smoke_$suffix"
$email = "$username@example.com"
$password = 'password123'

function Invoke-SanmarApi {
    param(
        [string]$Method,
        [string]$Path,
        [object]$Body = $null,
        [string]$Token = ''
    )
    $headers = @{}
    if ($Token) { $headers['Authorization'] = "Bearer $Token" }
    $params = @{
        Method      = $Method
        Uri         = "$base$Path"
        Headers     = $headers
        ContentType = 'application/json'
    }
    if ($null -ne $Body) {
        $params['Body'] = ($Body | ConvertTo-Json -Depth 20 -Compress)
    }
    return Invoke-RestMethod @params
}

Write-Host "SANMAR UP! smoke test against $base"

$health = Invoke-SanmarApi -Method GET -Path '/api/health'
Write-Host "1. health ......... ok (store=$($health.data.store))"

$null = Invoke-SanmarApi -Method POST -Path '/api/auth/register' -Body @{
    username = $username
    email    = $email
    password = $password
}
Write-Host "2. register ....... ok ($username)"

$login = Invoke-SanmarApi -Method POST -Path '/api/auth/login' -Body @{
    email    = $email
    password = $password
}
$token = $login.data.accessToken
Write-Host "3. login .......... ok (token issued)"

$session = Invoke-SanmarApi -Method POST -Path '/api/game/sessions' -Body @{
    rulesetId = 'standard'
} -Token $token
$sessionId = $session.data.sessionId
Write-Host "4. session ........ ok ($sessionId, chunk=$($session.data.config.chunkHeightM)m)"

$actions = @()
1..5 | ForEach-Object {
    $actions += @{
        seq     = $_
        tick    = $_ * 10
        kind    = 'move'
        payload = @{ xWorldPx = $_ }
    }
}
$actionsResult = Invoke-SanmarApi -Method POST -Path "/api/game/sessions/$sessionId/actions" -Body @{
    actions = $actions
} -Token $token
Write-Host "5. actions ........ ok (acceptedThroughSeq=$($actionsResult.data.acceptedThroughSeq))"

$score = Invoke-SanmarApi -Method POST -Path '/api/scores' -Body @{
    sessionId      = $sessionId
    heightM        = 120
    achievedAtTick = 50
    lastActionSeq  = 5
} -Token $token
Write-Host "6. score .......... ok (status=$($score.data.status), height=$($score.data.heightM)m)"
if ($score.data.status -ne 'pending') { throw 'Expected score to remain pending until replay verification' }

$board = Invoke-SanmarApi -Method GET -Path '/api/leaderboard/global?window=all_time&limit=5' -Token $token
$entry = $board.data.items | Where-Object { $_.userId -eq $login.data.userId } | Select-Object -First 1
if ($entry) { throw 'Pending score must not enter the leaderboard' }
Write-Host '7. leaderboard .... ok (pending score excluded)'

$profile = Invoke-SanmarApi -Method GET -Path '/api/player/profile' -Token $token
Write-Host "8. profile ........ ok (best=$($profile.data.verifiedPersonalBestM)m)"

Write-Host ''
Write-Host 'SMOKE TEST PASSED'
