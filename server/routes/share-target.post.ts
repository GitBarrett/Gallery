// Share target (US-66) when no service worker answers it: the upload form, without the image (03 § PWA)
export default defineEventHandler((event) => sendRedirect(event, '/upload', 303))
