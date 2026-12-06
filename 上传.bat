@echo off
chcp 65001 >nul
cd /d "d:\TraeCN\Garth"
node "d:\TraeCN\Garth\upload-to-github.js" lifegame
echo.
pause
