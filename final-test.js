const axios = require('axios');
const QRCode = require('qrcode-terminal');

// Configuration
const SERVER_URL = 'http://localhost:3000';
const CLIENT_ID = 'openclaw_demo_client';

async function main() {
    console.log('🔐 OpenClaw OAuth 2.0 Device Flow - Final Test');
    console.log('===============================================');
    
    try {
        // Step 1: Request device authorization
        console.log('\n1. Requesting device authorization...\n');
        
        const deviceAuthResponse = await axios.post(`${SERVER_URL}/device/auth`, {
            client_id: CLIENT_ID,
            scope: 'read write'
        }, {
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        const { device_code, user_code, verification_uri_complete, qr_code } = deviceAuthResponse.data;
        console.log('✅ Device authorization successful!');
        console.log(`   Device Code: ${device_code}`);
        console.log(`   User Code: ${user_code}`);
        console.log(`   Verification URI: ${verification_uri_complete}\n`);
        
        // Display QR code
        console.log('📱 QR Code for mobile scanning:');
        QRCode.generate(verification_uri_complete, { small: true });
        
        // Step 2: Simulate user authorization by calling the activation endpoint
        console.log('\n2. Simulating user authorization...\n');
        
        // The server expects a POST to /device/activate with JSON containing user_code
        const activateResponse = await axios.post(`${SERVER_URL}/device/activate`, {
            user_code: user_code
        }, {
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        console.log('✅ User authorization successful!');
        console.log('Response:', activateResponse.data);
        
        // Step 3: Poll for token
        console.log('\n3. Polling for token...\n');
        let tokenResponse;
        let attempts = 0;
        const maxAttempts = 10;
        
        while (attempts < maxAttempts) {
            attempts++;
            try {
                tokenResponse = await axios.post(`${SERVER_URL}/token`, {
                    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
                    device_code: device_code,
                    client_id: CLIENT_ID
                }, {
                    headers: {
                        'Content-Type': 'application/json'
                    }
                });
                
                if (tokenResponse.data.access_token) {
                    break;
                }
            } catch (error) {
                if (error.response && error.response.data.error === 'authorization_pending') {
                    console.log(`   Attempt ${attempts}/${maxAttempts}: Still pending...`);
                    await new Promise(resolve => setTimeout(resolve, 2000));
                    continue;
                } else {
                    throw error;
                }
            }
        }
        
        if (tokenResponse && tokenResponse.data.access_token) {
            console.log('✅ Token obtained successfully!');
            console.log('Access Token:', tokenResponse.data.access_token);
            console.log('Refresh Token:', tokenResponse.data.refresh_token);
            
            // Step 4: Test protected resource access
            console.log('\n4. Testing protected resource access...\n');
            const protectedResponse = await axios.get(`${SERVER_URL}/api/user`, {
                headers: {
                    'Authorization': `Bearer ${tokenResponse.data.access_token}`
                }
            });
            
            console.log('✅ Protected resource access successful!');
            console.log('User Data:', protectedResponse.data);
            
            console.log('\n🎉 All tests completed successfully!');
        } else {
            console.log('❌ Failed to get token after maximum attempts');
        }
        
    } catch (error) {
        console.log('\n❌ Error during demo:');
        if (error.response) {
            console.log('Response status:', error.response.status);
            console.log('Response data:', error.response.data);
        } else {
            console.log('Error message:', error.message);
        }
        process.exit(1);
    }
}

// Run the test
main().catch(console.error);