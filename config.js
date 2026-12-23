// ↓↓ Your Cloudflare Worker URL (no slash at the end).
window.REEL_API_URL = 'https://reel-api.thinkthroughtechnology.workers.dev';

// ↓↓ Your Google Pay details. Clients pay straight to this UPI ID (no payment gateway).
//    Find it in Google Pay → your photo → UPI ID. Example: 'name@okaxis'
window.REEL_UPI = {
  id: '',
  name: 'Mahesh Kumar Selvam',
  whatsapp: '918015304105'          // payment proof comes to this WhatsApp number
};

// ↓↓ Plans shown to new clients on the login page (₹ for 30 days).
window.REEL_PLANS = [
  { name: 'Basic', amount: 600, note: '10 reels · your own voice recording' },
  { name: 'Standard', amount: 1200, note: '15 reels · AI voice cloned from yours' },
  { name: 'Premium', amount: 3000, note: '20 reels · AI voice · 1 shoot visit + posting' }
];
