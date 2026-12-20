#!/bin/bash
export PATH="/opt/homebrew/Cellar/node@24/24.24.0/bin:$PATH"
cd "$(dirname "$0")"

echo "Starting Vite dev server..."
(cd src && npx vite --port 5183) &
VITE_PID=$!

sleep 2
echo "Starting Electron..."
NODE_ENV=development npx electron . &
ELECTRON_PID=$!

echo ""
echo "  Vite:     http://127.0.0.1:5183/ (PID $VITE_PID)"
echo "  Electron: PID $ELECTRON_PID"
echo ""
echo "Press Ctrl+C to stop both."

trap "kill $VITE_PID $ELECTRON_PID 2>/dev/null; exit" INT TERM
wait
