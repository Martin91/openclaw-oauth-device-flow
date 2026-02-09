# OpenClaw OAuth 2.0 Device Flow Plugin - Setup Guide

## Project Structure

```
openclaw-oauth-device-flow/
├── plugin/                 # OpenClaw plugin implementation
├── demo-server/           # Demo OAuth 2.0 authorization server
├── demo-client/           # Demo client application
├── README.md             # Main documentation
└── SETUP.md              # This setup guide
```

## Installation

### 1. Install Dependencies

```bash
# Install plugin dependencies
cd openclaw-oauth-device-flow/plugin
npm install

# Install demo server dependencies
cd ../demo-server
npm install

# Install demo client dependencies
cd ../demo-client
npm install
```

### 2. Environment Setup

Create a `.env` file in the `demo-server` directory:

```env
PORT=3000
JWT_SECRET=your-super-secret-jwt-key-here
DEVICE_CODE_EXPIRY=600000    # 10 minutes in milliseconds
ACCESS_TOKEN_EXPIRY=3600     # 1 hour in seconds
REFRESH_TOKEN_EXPIRY=604800  # 7 days in seconds
```

### 3. Generate Keys (Optional but Recommended)

For production use, generate proper RSA keys:

```bash
# Generate private key
openssl genrsa -out demo-server/private.key 2048

# Generate public key
openssl rsa -in demo-server/private.key -pubout -out demo-server/public.key
```

## Running the Demo

### Start the Demo Server

```bash
cd openclaw-oauth-device-flow/demo-server
node server.js
```

The server will start on `http://localhost:3000`

### Start the Demo Client

In a separate terminal:

```bash
cd openclaw-oauth-device-flow/demo-client
node client.js
```

## Testing the Flow

1. **Client initiates device flow**: The demo client will request device authorization from the server
2. **User verification**: Visit `http://localhost:3000/device` and enter the user code displayed by the client
3. **Authorization**: Scan the QR code or manually enter the code to authorize
4. **Token exchange**: Client polls for token and receives access/refresh tokens upon successful authorization
5. **API usage**: Client uses the access token to make authenticated API calls

## OpenClaw Plugin Integration

To integrate the plugin into your OpenClaw application:

1. Copy the `plugin/` directory to your OpenClaw plugins folder
2. Configure the plugin with your OAuth server endpoints:

```javascript
const oauthPlugin = require('./oauth-device-flow-plugin');

// Initialize plugin
const authManager = oauthPlugin({
  clientId: 'your-client-id',
  deviceAuthUrl: 'https://your-oauth-server.com/oauth/device',
  tokenUrl: 'https://your-oauth-server.com/oauth/token',
  userInfoUrl: 'https://your-oauth-server.com/userinfo',
  dpopKey: 'your-dpop-private-key' // Optional for DPoP
});
```

3. Use the plugin methods:

```javascript
// Initiate device flow
const deviceFlow = await authManager.initiateDeviceFlow();

// Poll for token
const tokens = await authManager.pollForToken(deviceFlow);

// Make authenticated requests
const response = await authManager.makeAuthenticatedRequest('/api/protected', {
  method: 'GET'
});

// Refresh token when needed
const newTokens = await authManager.refreshAccessToken();
```

## Security Considerations

- **DPoP (Demonstrating Proof of Possession)**: The plugin supports DPoP to prevent token replay attacks
- **Token Storage**: Access and refresh tokens should be stored securely (encrypted at rest)
- **HTTPS**: Always use HTTPS in production environments
- **Rate Limiting**: Implement rate limiting on device code requests to prevent abuse
- **Code Expiry**: Device codes expire quickly (default 10 minutes) for security

## Customization

### Plugin Configuration Options

```javascript
{
  clientId: string,           // Required: OAuth client ID
  deviceAuthUrl: string,      // Required: Device authorization endpoint
  tokenUrl: string,           // Required: Token endpoint
  userInfoUrl: string,        // Optional: User info endpoint
  scopes: string[],           // Optional: Requested scopes
  dpopKey: string,            // Optional: Private key for DPoP signatures
  pollInterval: number,       // Optional: Polling interval in ms (default: 5000)
  maxPollAttempts: number     // Optional: Maximum poll attempts (default: 60)
}
```

### Server Configuration

The demo server can be customized via environment variables:

- `PORT`: Server port (default: 3000)
- `JWT_SECRET`: Secret for signing JWT tokens
- `DEVICE_CODE_EXPIRY`: Device code expiration time in ms
- `ACCESS_TOKEN_EXPIRY`: Access token expiration time in seconds
- `REFRESH_TOKEN_EXPIRY`: Refresh token expiration time in seconds

## Troubleshooting

### Common Issues

1. **"Invalid client" error**: Ensure the `clientId` matches what's configured on the server
2. **Token polling timeout**: Check if the user completed authorization within the device code expiry time
3. **DPoP signature errors**: Verify that the same key pair is used consistently
4. **CORS issues**: The demo server includes CORS headers, but you may need to adjust for your domain

### Debugging

Enable debug logging by setting environment variable:

```bash
DEBUG=oauth-device-flow node client.js
```

This will show detailed logs of the OAuth flow steps.

## Production Deployment

For production use:

1. **Use proper certificates**: Replace self-signed certificates with valid SSL certificates
2. **Database integration**: Store device codes, tokens, and user sessions in a proper database
3. **Load balancing**: Ensure session affinity or shared session storage across multiple server instances
4. **Monitoring**: Add logging and monitoring for authorization attempts and failures
5. **Compliance**: Ensure compliance with relevant security standards (OAuth 2.0 Security Best Current Practice, etc.)

## API Reference

### Plugin Methods

- `initiateDeviceFlow(scopes?)`: Initiates device authorization flow
- `pollForToken(deviceFlow)`: Polls for access token until authorized or timeout
- `makeAuthenticatedRequest(url, options)`: Makes authenticated requests with DPoP
- `refreshAccessToken()`: Refreshes access token using refresh token
- `revokeToken(token, tokenType)`: Revokes access or refresh token
- `getUserInfo()`: Fetches user information using access token

### Server Endpoints

- `POST /oauth/device`: Device authorization endpoint
- `POST /oauth/token`: Token endpoint (device code grant and refresh token grant)
- `GET /device`: User interface for device authorization
- `POST /device/verify`: Verify user code and complete authorization
- `GET /userinfo`: User information endpoint
- `POST /oauth/revoke`: Token revocation endpoint

## License

This project is provided as a demonstration and can be adapted for your specific needs. See the main README for license information.