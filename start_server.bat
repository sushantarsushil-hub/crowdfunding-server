@echo off
cd C:\Users\88018\Desktop\Project\assignment-11\crowdfunding-server
node src/server.js > server.log 2>&1
echo Server started on port 5000
timeout /t 1 >nul