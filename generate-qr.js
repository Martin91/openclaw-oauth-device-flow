#!/usr/bin/env node

const qrcode = require('qrcode-terminal');

// Example device code for testing
const deviceCode = 'ABC123XYZ';
const verificationUri = 'http://localhost:3000/device';
const fullUri = `${verificationUri}?user_code=${deviceCode}`;

console.log('🔐 OAuth 2.0 Device Flow - QR Code Generator');
console.log('=============================================');
console.log(`Device Code: ${deviceCode}`);
console.log(`Verification URI: ${verificationUri}`);
console.log('');
console.log('Scan this QR code with your mobile device:');
console.log('');

qrcode.generate(fullUri, { small: true }, function (qrcode) {
  console.log(qrcode);
});

console.log('');
console console.log(`Or visit manually: ${fullUri}`);