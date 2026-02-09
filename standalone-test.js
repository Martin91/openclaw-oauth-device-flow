#!/usr/bin/env node

const axios = require('axios');
const QRCode = require('qrcode');
const readline = require('readline');

// Configuration
const CLIENT_ID = 'test-client';
const AUTH_SERVER_URL = 'http://localhost:3000';

async function initiateDeviceFlow() {
    try {
        console.log('🚀 Initiating OAuth 2.0 Device Flow...');
        
        // Step 1: Request device authorization
        const deviceAuthResponse = await axios.post(`${AUTH_SERVER_URL}/device/auth`, {
            client_id: CLIENT_ID,
            scope: 'read write'
        });
        
        const { device_code, user_code, verification_uri, verification_uri_complete, expires_in, interval } = deviceAuthResponse.data;
        
        console.log('\n📋 Device Authorization Response:');
        console.log(`   Device Code: ${device_code}`);
        console.log(`   User Code: ${user_code}`);
        console.log(`   Verification URI: ${verification_uri}`);
        console.log(`   Complete URI: ${verification_uri_complete}`);
        console.log(`   Expires in: ${expires_in} seconds`);
        console.log(`   Poll interval: ${interval} seconds`);
        
        // Generate QR code for the complete URI
        console.log('\n📱 Scan this QR code with your phone:');
        const qrData = verification_uri_complete || `${verification_uri}?user_code=${user_code}`;
        const qrCode = await QRCode.toString(qrData, { type: 'terminal' });
        console.log(qrCode);
        
        console.log(`\n🌐 Or visit: ${verification_uri}`);
        console.log(`🔢 And enter code: ${user_code}`);
        
        // Step 2: Poll for token
        console.log('\n🔄 Polling for authorization...');
        const startTime = Date.now();
        const timeout = expires_in * 1000;
        
        while (Date.now() - startTime < timeout) {
            try {
                const tokenResponse = await axios.post(`${AUTH_SERVER_URL}/token`, {
                    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
                    device_code: device_code,
                    client_id: CLIENT_ID
                }, {
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded'
                    }
                });
                
                const { access_token, refresh_token, token_type, expires_in: token_expires_in } = tokenResponse.data;
                
                console.log('\n✅ Authorization successful!');
                console.log('🔑 Access Token:', access_token);
                console.log('🔄 Refresh Token:', refresh_token);
                console.log('📊 Token Type:', token_type);
                console.log('⏰ Token Expires In:', token_expires_in, 'seconds');
                
                // Test the protected resource
                console.log('\n🧪 Testing protected resource access...');
                const protectedResponse = await axios.get(`${AUTH_SERVER_URL}/api/user`, {
                    headers: {
                        'Authorization': `Bearer ${access_token}`
                    }
                });
                
                console.log('👤 User Profile:', protectedResponse.data);
                return { access_token, refresh_token };
                
            } catch (error) {
                if (error.response?.data?.error === 'authorization_pending') {
                    // Still waiting for user authorization
                    console.log('⏳ Still waiting for user authorization...');
                } else if (error.response?.data?.error === 'slow_down') {
                    console.log('🐢 Slowing down polling...');
                    await new Promise(resolve => setTimeout(resolve, interval * 2000));
                } else if (error.response?.data?.error === 'expired_token') {
                    console.log('❌ Device code expired');
                    break;
                } else {
                    console.log('❌ Error:', error.response?.data || error.message);
                    break;
                }
            }
            
            // Wait before next poll
            await new Promise(resolve => setTimeout(resolve, interval * 1000));
        }
        
        console.log('⏰ Device flow timed out');
        return null;
        
    } catch (error) {
        console.error('❌ Failed to initiate device flow:', error.response?.data || error.message);
        return null;
    }
}

// Main execution
(async () => {
    console.log('🔐 OpenClaw OAuth 2.0 Device Flow Demo');
    console.log('=========================================');
    
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    
    rl.question('Press Enter to start the demo (make sure server is running on port 3000)...', async () => {
        rl.close();
        await initiateDeviceFlow();
        console.log('\n👋 Demo completed!');
    });
})();