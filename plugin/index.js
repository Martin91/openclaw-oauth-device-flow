const { Plugin } = require('@openclaw/core');
const crypto = require('crypto');
const QRCode = require('qrcode');
const axios = require('axios');

class OAuthDeviceFlowPlugin extends Plugin {
  constructor() {
    super();
    this.name = 'oauth-device-flow';
    this.description = 'OAuth 2.0 Device Flow authorization plugin';
    
    // Configuration will be set via plugin config
    this.config = {
      clientId: '',
      deviceAuthUrl: '',
      tokenUrl: '',
      verificationUri: '',
      pollInterval: 5000, // 5 seconds
      dpopKey: null
    };
    
    // Store active authorization sessions
    this.activeSessions = new Map();
  }

  async initialize(config) {
    this.config = { ...this.config, ...config };
    
    // Generate DPoP key if not provided
    if (!this.config.dpopKey) {
      this.config.dpopKey = await this.generateDPoPKey();
    }
    
    // Register plugin commands
    this.registerCommand('authorize', this.handleAuthorize.bind(this));
    this.registerCommand('get-token', this.handleGetToken.bind(this));
    this.registerCommand('refresh-token', this.handleRefreshToken.bind(this));
  }

  async generateDPoPKey() {
    return crypto.randomBytes(32).toString('hex');
  }

  async createDPoPSignature(method, url, accessToken = null) {
    const now = Math.floor(Date.now() / 1000);
    const jwtHeader = {
      alg: 'HS256',
      typ: 'dpop+jwt'
    };
    
    const jwtPayload = {
      htm: method,
      htu: url,
      iat: now,
      jti: crypto.randomBytes(16).toString('hex')
    };
    
    if (accessToken) {
      jwtPayload.ath = crypto.createHash('sha256')
        .update(accessToken)
        .digest('base64url');
    }
    
    const headerStr = Buffer.from(JSON.stringify(jwtHeader)).toString('base64url');
    const payloadStr = Buffer.from(JSON.stringify(jwtPayload)).toString('base64url');
    const signature = crypto.createHmac('sha256', this.config.dpopKey)
      .update(`${headerStr}.${payloadStr}`)
      .digest('base64url');
    
    return `${headerStr}.${payloadStr}.${signature}`;
  }

  async handleAuthorize(args) {
    try {
      // Step 1: Request device authorization
      const deviceAuthResponse = await axios.post(this.config.deviceAuthUrl, 
        new URLSearchParams({
          client_id: this.config.clientId,
          scope: args.scope || 'openid profile email'
        }),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      );

      const { device_code, user_code, verification_uri, verification_uri_complete, expires_in } = deviceAuthResponse.data;
      
      // Generate QR code for verification_uri_complete if available, otherwise use verification_uri + user_code
      const qrData = verification_uri_complete || `${verification_uri}?user_code=${user_code}`;
      const qrCode = await QRCode.toDataURL(qrData);
      
      // Store session info
      const sessionId = crypto.randomUUID();
      this.activeSessions.set(sessionId, {
        device_code,
        user_code,
        expires_at: Date.now() + (expires_in * 1000),
        status: 'pending'
      });

      return {
        success: true,
        sessionId,
        userCode: user_code,
        verificationUri: verification_uri,
        verificationUriComplete: verification_uri_complete,
        qrCode: qrCode,
        expiresIn: expires_in
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  async pollForToken(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      throw new Error('Invalid session ID');
    }

    if (Date.now() > session.expires_at) {
      this.activeSessions.delete(sessionId);
      throw new Error('Authorization expired');
    }

    try {
      const tokenResponse = await axios.post(this.config.tokenUrl,
        new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          device_code: session.device_code,
          client_id: this.config.clientId
        }),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      );

      const { access_token, refresh_token, token_type, expires_in } = tokenResponse.data;
      
      // Store tokens in session
      session.status = 'authorized';
      session.accessToken = access_token;
      session.refreshToken = refresh_token;
      session.tokenType = token_type;
      session.tokenExpiresAt = Date.now() + (expires_in * 1000);
      
      return {
        success: true,
        accessToken: access_token,
        refreshToken: refresh_token,
        tokenType: token_type,
        expiresIn: expires_in
      };
    } catch (error) {
      // Handle authorization_pending and authorization_declined
      if (error.response?.data?.error === 'authorization_pending') {
        return { success: false, pending: true };
      } else if (error.response?.data?.error === 'authorization_declined') {
        this.activeSessions.delete(sessionId);
        return { success: false, declined: true };
      } else {
        throw error;
      }
    }
  }

  async handleGetToken(args) {
    const { sessionId, waitForAuthorization = true } = args;
    
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      return { success: false, error: 'Invalid session ID' };
    }

    if (session.status === 'authorized') {
      return {
        success: true,
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        tokenType: session.tokenType
      };
    }

    if (!waitForAuthorization) {
      return { success: false, pending: true };
    }

    // Poll until authorized or expired
    const startTime = Date.now();
    const maxWaitTime = session.expires_at - startTime;
    
    while (Date.now() - startTime < maxWaitTime) {
      const result = await this.pollForToken(sessionId);
      if (result.success) {
        return result;
      }
      if (result.declined) {
        return { success: false, error: 'Authorization declined' };
      }
      // Wait before next poll
      await new Promise(resolve => setTimeout(resolve, this.config.pollInterval));
    }

    this.activeSessions.delete(sessionId);
    return { success: false, error: 'Authorization timeout' };
  }

  async handleRefreshToken(args) {
    const { refreshToken } = args;
    
    try {
      const tokenResponse = await axios.post(this.config.tokenUrl,
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: this.config.clientId
        }),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      );

      const { access_token, refresh_token: new_refresh_token, token_type, expires_in } = tokenResponse.data;
      
      return {
        success: true,
        accessToken: access_token,
        refreshToken: new_refresh_token,
        tokenType: token_type,
        expiresIn: expires_in
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  async makeAuthorizedRequest(method, url, data = null, accessToken = null) {
    const dpop = await this.createDPoPSignature(method, url, accessToken);
    
    const headers = {
      'DPoP': dpop
    };
    
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }
    
    const config = { headers };
    
    try {
      let response;
      switch (method.toUpperCase()) {
        case 'GET':
          response = await axios.get(url, config);
          break;
        case 'POST':
          response = await axios.post(url, data, config);
          break;
        case 'PUT':
          response = await axios.put(url, data, config);
          break;
        case 'DELETE':
          response = await axios.delete(url, config);
          break;
        default:
          throw new Error(`Unsupported HTTP method: ${method}`);
      }
      
      return {
        success: true,
        data: response.data,
        status: response.status
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        status: error.response?.status
      };
    }
  }
}

module.exports = OAuthDeviceFlowPlugin;