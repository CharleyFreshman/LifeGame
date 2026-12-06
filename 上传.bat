@echo off
chcp 65001 >nul
echo ===== 一键上传 GitHub =====
echo 只上传 lifegame（其它项目用 %* 指定，例: 上传.bat mbti expedition）
cd /d "d:\TraeCN\Garth"
node "d:\TraeCN\Garth\upload-to-github.js" lifegame
echo.
pause
