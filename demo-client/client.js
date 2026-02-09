#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const OpenClawOAuth = require('../plugin');

// Load configuration
const configPath = path.join(__dirname, 'config.json');
let config;
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
} catch (error) {
  console.error('Error loading config.json:', error.message);
  process.exit(1);
}

async function main() {
  console.log('🚀 Starting OpenClaw OAuth 2.0 Device Flow Demo Client');
  console.log('=====================================================');

  // Initialize the OpenClaw OAuth plugin
  const oauthClient = new OpenClawOAuth({
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    authorizationServer: config.authorizationServer,
    tokenEndpoint: `${config.authorizationServer}/token`,
    deviceAuthorizationEndpoint: `${config.authorizationServer}/device_authorization`,
    scopes: config.scopes || ['read', 'write'],
    dpopKey: config.dpopKey // Optional DPoP key for demonstration
  });

  try {
    // Step 1: Initiate device authorization flow
    console.log('\n📱 Step 1: Initiating device authorization flow...');
    const deviceAuth = await oauthClient.initiateDeviceFlow();
    
    console.log('✅ Device authorization initiated successfully!');
    console.log(`   Device Code: ${deviceAuth.device_code}`);
    console.log(`   User Code: ${deviceAuth.user_code}`);
    console.log(`   Verification URI: ${deviceAuth.verification_uri}`);
    console.log(`   Verification URI (Complete): ${deviceAuth.verification_uri_complete}`);
    console.log(`   Expires in: ${deviceAuth.expires_in} seconds`);
    console.log(`   Interval: ${deviceAuth.interval} seconds`);

    // Step 2: Display QR code for mobile scanning
    console.log('\n📱 Step 2: Generating QR code for mobile scanning...');
    const qrCodeData = oauthClient.generateQRCode(deviceAuth.verification_uri_complete);
    console.log('✅ QR Code generated! Scan this with your mobile device:');
    console.log(qrCodeData); // In a real implementation, this would display an actual QR code

    // Step 3: Poll for token
    console.log('\n🔄 Step 3: Polling for authorization completion...');
    const tokens = await oauthClient.pollForToken(deviceAuth);
    
    if (tokens) {
      console.log('\n✅ Authorization completed successfully!');
      console.log('🔐 Access Token:', tokens.access_token.substring(0, 20) + '...');
      console.log('🔄 Refresh Token:', tokens.refresh_token ? tokens.refresh_token.substring(0, 20) + '...' : 'Not provided');
      console.log('⏰ Token expires in:', tokens.expires_in, 'seconds');
      console.log('📋 Token scope:', tokens.scope);
      
      // Step 4: Demonstrate token usage with DPoP
      console.log('\n🛡️ Step 4: Demonstrating DPoP-protected API call...');
      try {
        const protectedData = await oauthClient.callProtectedApi('/api/protected-data');
        console.log('✅ Protected API call successful!');
        console.log('📊 Response:', JSON.stringify(protectedData, null, 2));
      } catch (apiError) {
        console.error('❌ Protected API call failed:', apiError.message);
      }
      
      // Step 5: Demonstrate token refresh
      console.log('\n🔄 Step 5: Demonstrating token refresh...');
      try {
        const refreshedTokens = await oauthClient.refreshAccessToken();
        if (refreshedTokens) {
          console.log('✅ Token refresh successful!');
          console.log('🔐 New Access Token:', refreshedTokens.access_token.substring(0, 20) + '...');
        } else {
          console.log('ℹ️  No refresh token available or refresh not needed yet.');
        }
      } catch (refreshError) {
        console.error('❌ Token refresh failed:', refreshError.message);
      }
    } else {
      console.log('\n❌ Authorization failed or was not completed in time.');
    }
  } catch (error) {
    console.error('\n💥 Error during OAuth flow:', error.message);
    if (error.response) {
      console.error('Response:', error.response);
    }
  }
}

// Create sample config if it doesn't exist
if (!fs.existsSync(path.join(__dirname, 'config.json'))) {
  const sampleConfig = {
    "clientId": "openclaw-demo-client",
    "clientSecret": "demo-secret-12345",
    "authorizationServer": "http://localhost:3000",
    "scopes": ["read", "write", "profile"],
    "dpopKey": "sample-dpop-key-for-demo"
  };
  fs.writeFileSync(path.join(__dirname, 'config.json'), JSON.stringify(sampleConfig, null, 2));
  console.log('📝 Created sample config.json - please update with your actual values');
}

main().catch(console.error);