const axios = require('axios');
const qrcodeTerminal = require('qrcode-terminal');

// Configuration
const SERVER_URL = 'http://localhost:3000';
const CLIENT_ID = 'openclaw_demo_client';

async function main() {
    console.log('🔐 OpenClaw OAuth 2.0 Device Flow - Proper Test');
    console.log('=================================================');
    
    try {
        // Step 1: Request device authorization
        console.log('\n1. Requesting device authorization...');
        const authResponse = await axios.post(`${SERVER_URL}/device/auth`, {
            client_id: CLIENT_ID,
            scope: 'read write'
        });
        
        const { device_code, user_code, verification_uri_complete, qr_code } = authResponse.data;
        console.log(`✅ Device authorization successful!`);
        console.log(`   Device Code: ${device_code}`);
        console.log(`   User Code: ${user_code}`);
        console.log(`   Verification URI: ${verification_uri_complete}`);
        
        // Display QR code
        console.log('\n📱 QR Code for mobile scanning:');
        qrcodeTerminal.generate(verification_uri_complete, { small: true });
        
        // Step 2: Actually activate the device (simulate user clicking "Authorize")
        console.log('\n2. Simulating user authorization (calling activation endpoint)...');
        const activateResponse = await axios.post(`${SERVER_URL}/device/activate`, 
            `user_code=${user_code}`, 
            { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
        );
        console.log('✅ User authorization completed!');
        
        // Step 3: Poll for token
        console.log('\n3. Polling for token...');
        let tokenData = null;
        let attempts = 0;
        const maxAttempts = 10;
        
        while (attempts < maxAttempts && !tokenData) {
            attempts++;
            console.log(`   Attempt ${attempts}/${maxAttempts}...`);
            
            try {
                const tokenResponse = await axios.post(`${SERVER_URL}/token`, {
                    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
                    device_code: device_code,
                    client_id: CLIENT_ID
                });
                
                tokenData = tokenResponse.data;
                console.log('✅ Token received successfully!');
                break;
            } catch (error) {
                if (error.response?.data?.error === 'authorization_pending') {
                    // Wait before next attempt
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    continue;
                } else {
                    throw error;
                }
            }
        }
        
        if (!tokenData) {
            throw new Error('Failed to get token after maximum attempts');
        }
        
        console.log('\n🔑 Token Details:');
        console.log(`   Access Token: ${tokenData.access_token.substring(0, 20)}...`);
        console.log(`   Refresh Token: ${tokenData.refresh_token.substring(0, 20)}...`);
        console.log(`   Expires In: ${tokenData.expires_in} seconds`);
        console.log(`   Scope: ${tokenData.scope}`);
        
        // Step 4: Test accessing protected resource
        console.log('\n4. Testing protected resource access...');
        const apiResponse = await axios.get(`${SERVER_URL}/api/user`, {
            headers: {
                'Authorization': `Bearer ${tokenData.access_token}`
            }
        });
        
        console.log('✅ Protected resource accessed successfully!');
        console.log('   User Data:', apiResponse.data);
        
        // Step 5: Test refresh token
        console.log('\n5. Testing refresh token...');
        const refreshResponse = await axios.post(`${SERVER_URL}/token/refresh`, {
            grant_type: 'refresh_token',
            refresh_token: tokenData.refresh_token,
            client_id: CLIENT_ID
        });
        
        console.log('✅ Refresh token worked!');
        console.log(`   New Access Token: ${refreshResponse.data.access_token.substring(0, 20)}...`);
        
        console.log('\n🎉 All tests completed successfully!');
        console.log('The OpenClaw OAuth 2.0 Device Flow implementation is working correctly!');
        
    } catch (error) {
        console.error('\n❌ Error during demo:', error.response?.data || error.message);
        process.exit(1);
    }
}

// Run the test
main().catch(console.error);