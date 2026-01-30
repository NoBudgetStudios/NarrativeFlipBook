@echo off
setlocal enabledelayedexpansion

REM Ask for commit message
set /p USERMSG=Enter commit message: 

REM Get date/time (YYYY-MM-DD HH:MM)
for /f "tokens=1-3 delims=/" %%a in ("%date%") do (
    set D=%%c-%%b-%%a
)
for /f "tokens=1-2 delims=:." %%a in ("%time%") do (
    set T=%%a-%%b
)

set DATETIME=%D%_%T%

REM Git workflow
git add .

git commit -m "%USERMSG% [%DATETIME%]"

git push origin main

pause
