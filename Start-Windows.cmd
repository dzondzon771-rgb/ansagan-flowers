@echo off
cd /d "%~dp0"
where dotnet >nul 2>&1
if errorlevel 1 (
 echo Install .NET 8 SDK from https://dotnet.microsoft.com/download/dotnet/8.0
 pause
 exit /b 1
)
dotnet build AnsaganFlowers.sln
if errorlevel 1 (
 pause
 exit /b 1
)
echo Open http://localhost:5180
start "" http://localhost:5180
dotnet run --no-build --project Shop
pause
