$body = '{"name":"Test User","email":"test1@example.com","password":"StrongPass123","role":"supporter"}'
$result = Invoke-RestMethod -Method Post -Uri 'http://localhost:5000/api/auth/register' -Body $body -ContentType 'application/json'
Write-Host "Status: $($result.success) Message: $($result.message)" -ForegroundColor Green