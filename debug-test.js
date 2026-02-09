const axios = require('axios');
const qrcodeTerminal = require('qrcode-terminal');

async function runTest() {
  try {
    console.log('🔐 OpenClaw OAuth 2.0 Device Flow - Debug Test');
    console.log('===============================================');
    
    // Step 1: Request device authorization
    console.log('\n1. Requesting device authorization...');
    const authResponse = await axios.post('http://localhost:3000/device/auth', {
      client_id: 'openclaw_demo_client',
      scope: 'read write'
    });
    
    console.log('✅ Device authorization response received');
    console.log('Full response:', JSON.stringify(authResponse.data, null, 2));
    
    const { device_code, user_code, verification_uri_complete } = authResponse.data;
    
    // Display QR code
    console.log('\n📱 QR Code for mobile scanning:');
    qrcodeTerminal.generate(verification_uri_complete, { small: true });
    
    // Step 2: Simulate user authorization by calling the activation endpoint
    console.log('\n2. Simulating user authorization...');
    try {
      const activateResponse = await axios.post('http://localhost:3000/device/activate', 
        `user_code=${user_code}`,
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      );
      console.log('✅ User authorization successful');
    } catch (activateError) {
      console.log('❌ User authorization failed:', activateError.message);
      if (activateError.response) {
        console.log('Response status:', activateError.response.status);
        console.log('Response data:', activateError.response.data);
      }
      return;
    }
    
    // Step 3: Poll for token
    console.log('\n3. Polling for token...');
    let tokenData = null;
    for (let i = 1; i <= 10; i++) {
      console.log(`   Attempt ${i}/10...`);
      try {
        const tokenResponse = await axios.post('http://localhost:3000/token', {
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          device_code: device_code,
          client_id: 'openclaw_demo_client'
        });
        
        tokenData = tokenResponse.data;
        console.log('✅ Token obtained successfully!');
        break;
      } catch (tokenError) {
        if (tokenError.response && tokenError.response.data.error === 'authorization_pending') {
          console.log('   Still pending...');
          await new Promise(resolve => setTimeout(resolve, 2000));
        } else {
          console.log('❌ Token error:', tokenError.message);
          if (tokenError.response) {
            console.log('Response status:', tokenError.response.status);
            console.log('Response data:', tokenError.response.data);
          }
          break;
        }
      }
    }
    
    if (tokenData) {
      console.log('\n🎉 Complete token data:');
      console.log(JSON.stringify(tokenData, null, 2));
      
      // Step 4: Test accessing protected resource
      console.log('\n4. Testing protected resource access...');
      try {
        const resourceResponse = await axios.get('http://localhost:3000/api/user', {
          headers: {
            'Authorization': `Bearer ${tokenData.access_token}`
          }
        });
        console.log('✅ Protected resource accessed successfully!');
        console.log('Resource data:', JSON.stringify(resourceResponse.data, null, 2));
      } catch (resourceError) {
        console.log('❌ Protected resource access failed:', resourceError.message);
      }
    } else {
      console.log('\n❌ Failed to get token after maximum attempts');
    }
    
  } catch (error) {
    console.log('\n❌ Error during demo:');
    console.log('Error message:', error.message);
    if (error.response) {
      console.log('Response status:', error.response.status);
      console.log('Response data:', error.response.data);
    }
    if (error.request) {
      console.log('No response received - check if server is running');
    }
  }
}

// Run the test
runTest().catch(console.error);