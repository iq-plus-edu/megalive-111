/** Nút giữ chỗ trên trình duyệt, dùng chung cho mọi đợt: gắn `data-claim` vào link giữ chỗ. */

// Trong webview, app tự lo đăng nhập khi thấy log "signin" (giống useSignInModal của
// iq-plus-nuxt). App ghi cookie sau khi đăng nhập nên đọc lại cookie ở mỗi lần bấm.
const inApp = new URLSearchParams(location.search).get('mobile') === 'true';
const signedIn = () => /(?:^|;\s*)iq_access_token=(?!undefined)[^;]/.test(document.cookie);

document.addEventListener('click', (event) => {
	if (!(event.target as Element).closest('[data-claim]') || !inApp || signedIn()) return;
	event.preventDefault();
	console.log('signin');
});

// Quay lại từ checkout: trình duyệt có thể khôi phục trang cũ, với số suất và nút cũ.
window.addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
