/* Local development falls back to ws://localhost:3001. */
window.FRI_VIND_REALTIME_URL = window.FRI_VIND_REALTIME_URL || '';
/* The development server has a meeting place of its own. A page that names a live service uses that. */
window.TACK_MEET_URL ??= window.FRI_VIND_REALTIME_URL || !location.protocol.startsWith('http') ? '' : '/api/meet';
