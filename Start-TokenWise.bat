@echo off
cd /d "%~dp0"
echo Open http://127.0.0.1:8787/live.html once Java starts.
echo Keep this window open. To stop press Ctrl+C.
java TokenWise.java
pause
