#!/bin/bash

echo "🚀 Setting up OpenClaw OAuth 2.0 Device Flow Demo"

# Navigate to project root
cd "$(dirname "$0")"

# Install dependencies for all components
echo "📦 Installing demo server dependencies..."
cd demo-server && npm install
cd ..

echo "📦 Installing demo client dependencies..."
cd demo-client && npm install
cd ..

echo "📦 Installing OpenClaw plugin dependencies..."
cd plugin && npm install
cd ..

echo "✅ Setup complete!"
echo ""
echo "To run the demo:"
echo "1. Start the demo server: cd demo-server && npm start"
echo "2. In another terminal, start the demo client: cd demo-client && node client.js"
echo "3. Follow the instructions to scan the QR code and authorize"