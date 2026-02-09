const express = require('express');
const crypto = require('crypto');
const qrcode = require('qrcode');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// In-memory storage for demo purposes
const deviceCodes = new Map();
const userCodes = new Map();
const accessTokens = new Map();
const refreshTokens = new Map();

// OAuth 2.0 Device Authorization Endpoint
app.post('/device/auth', async (req, res) => {
  const { client_id, scope } = req.body;
  
  if (!client_id) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'client_id is required' });
  }

  // Generate device code and user code
  const deviceCode = crypto.randomBytes(32).toString('hex');
  const userCode = Math.random().toString(36).substring(2, 8).toUpperCase();
  const verificationUri = `${req.protocol}://${req.get('host')}/activate`;
  const verificationUriComplete = `${verificationUri}?user_code=${userCode}`;

  // Store device code with metadata
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
  deviceCodes.set(deviceCode, {
    client_id,
    scope: scope || 'read',
    expiresAt,
    userCode,
    authorized: false
  });

  // Store user code mapping
  userCodes.set(userCode, deviceCode);

  // Generate QR code for the complete URI
  const qrDataUrl = await qrcode.toDataURL(verificationUriComplete);

  res.json({
    device_code: deviceCode,
    user_code: userCode,
    verification_uri: verificationUri,
    verification_uri_complete: verificationUriComplete,
    qr_code: qrDataUrl,
    expires_in: 600,
    interval: 5
  });
});

// Activation page endpoint (for QR code scanning)
app.get('/activate', (req, res) => {
  const { user_code } = req.query;
  
  if (!user_code) {
    return res.status(400).send('User code required');
  }

  const deviceCode = userCodes.get(user_code);
  if (!deviceCode) {
    return res.status(404).send('Invalid user code');
  }

  const deviceInfo = deviceCodes.get(deviceCode);
  if (!deviceInfo || deviceInfo.expiresAt < Date.now()) {
    return res.status(404).send('Device code expired or not found');
  }

  // Simple HTML page for user to confirm authorization
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
        <title>Authorize Device</title>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
            body { font-family: Arial, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px; }
            .container { text-align: center; }
            .code { font-size: 24px; font-weight: bold; margin: 20px 0; }
            .btn { background: #007bff; color: white; padding: 10px 20px; border: none; border-radius: 5px; cursor: pointer; font-size: 16px; }
            .btn:hover { background: #0056b3; }
        </style>
    </head>
    <body>
        <div class="container">
            <h1>Authorize Device</h1>
            <p>Do you want to authorize this device?</p>
            <div class="code">${user_code}</div>
            <form method="POST" action="/device/activate">
                <input type="hidden" name="user_code" value="${user_code}">
                <button type="submit" class="btn">Authorize</button>
            </form>
        </div>
    </body>
    </html>
  `);
});

// Device activation endpoint (user confirms authorization)
app.post('/device/activate', (req, res) => {
  const { user_code } = req.body;
  
  if (!user_code) {
    return res.status(400).send('User code required');
  }

  const deviceCode = userCodes.get(user_code);
  if (!deviceCode) {
    return res.status(404).send('Invalid user code');
  }

  const deviceInfo = deviceCodes.get(deviceCode);
  if (!deviceInfo || deviceInfo.expiresAt < Date.now()) {
    return res.status(404).send('Device code expired or not found');
  }

  // Mark as authorized
  deviceInfo.authorized = true;
  deviceCodes.set(deviceCode, deviceInfo);

  res.send(`
    <html>
    <body>
        <h1>Authorization Successful!</h1>
        <p>You can close this window now.</p>
    </body>
    </html>
  `);
});

// Token endpoint (for device polling)
app.post('/token', (req, res) => {
  const { grant_type, device_code, client_id } = req.body;

  if (grant_type !== 'urn:ietf:params:oauth:grant-type:device_code') {
    return res.status(400).json({ error: 'unsupported_grant_type' });
  }

  if (!device_code) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'device_code is required' });
  }

  const deviceInfo = deviceCodes.get(device_code);
  if (!deviceInfo) {
    return res.status(400).json({ error: 'invalid_grant', error_description: 'Invalid device code' });
  }

  if (deviceInfo.expiresAt < Date.now()) {
    deviceCodes.delete(device_code);
    userCodes.delete(deviceInfo.userCode);
    return res.status(400).json({ error: 'invalid_grant', error_description: 'Device code expired' });
  }

  if (!deviceInfo.authorized) {
    return res.status(400).json({ error: 'authorization_pending' });
  }

  // Generate access token and refresh token
  const accessToken = crypto.randomBytes(32).toString('hex');
  const refreshToken = crypto.randomBytes(32).toString('hex');
  const tokenExpiresAt = Date.now() + 3600 * 1000; // 1 hour

  accessTokens.set(accessToken, {
    client_id: deviceInfo.client_id,
    scope: deviceInfo.scope,
    expiresAt: tokenExpiresAt
  });

  refreshTokens.set(refreshToken, {
    client_id: deviceInfo.client_id,
    scope: deviceInfo.scope
  });

  // Clean up device code after successful authorization
  deviceCodes.delete(device_code);
  userCodes.delete(deviceInfo.userCode);

  res.json({
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: 3600,
    scope: deviceInfo.scope
  });
});

// Protected resource endpoint (for testing)
app.get('/api/user', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const token = authHeader.substring(7);
  const tokenInfo = accessTokens.get(token);
  
  if (!tokenInfo || tokenInfo.expiresAt < Date.now()) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  res.json({
    user_id: 'demo_user_123',
    client_id: tokenInfo.client_id,
    scope: tokenInfo.scope,
    message: 'Successfully accessed protected resource!'
  });
});

// Refresh token endpoint
app.post('/token/refresh', (req, res) => {
  const { grant_type, refresh_token, client_id } = req.body;

  if (grant_type !== 'refresh_token') {
    return res.status(400).json({ error: 'unsupported_grant_type' });
  }

  if (!refresh_token) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'refresh_token is required' });
  }

  const refreshTokenInfo = refreshTokens.get(refresh_token);
  if (!refreshTokenInfo) {
    return res.status(400).json({ error: 'invalid_grant', error_description: 'Invalid refresh token' });
  }

  // Generate new access token
  const newAccessToken = crypto.randomBytes(32).toString('hex');
  const tokenExpiresAt = Date.now() + 3600 * 1000; // 1 hour

  accessTokens.set(newAccessToken, {
    client_id: refreshTokenInfo.client_id,
    scope: refreshTokenInfo.scope,
    expiresAt: tokenExpiresAt
  });

  res.json({
    access_token: newAccessToken,
    token_type: 'Bearer',
    expires_in: 3600,
    scope: refreshTokenInfo.scope
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Demo OAuth Server running on port ${PORT}`);
  console.log(`Device Authorization Endpoint: http://localhost:${PORT}/device/auth`);
  console.log(`Token Endpoint: http://localhost:${PORT}/token`);
  console.log(`Protected Resource: http://localhost:${PORT}/api/user`);
});