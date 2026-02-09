# OpenClaw OAuth 2.0 Device Flow Plugin

This project implements an OpenClaw plugin for OAuth 2.0 Device Flow authorization with the following features:

- Generates QR codes for mobile device scanning
- Implements client-side polling for authorization confirmation  
- Uses DPoP (Demonstrating Proof-of-Possession) with cryptographic signatures
- Manages access tokens and refresh tokens
- Includes a demonstration OAuth 2.0 authorization server

## Components

1. **OpenClaw Plugin** - Client-side implementation
2. **Demo Authorization Server** - Simple OAuth 2.0 server for testing