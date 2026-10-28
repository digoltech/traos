// Keep session validation and server-rendered data on the same API service.
export function getApiOrigin() {
  return (
    process.env.API_SERVICE_URL ??
    process.env.API_INTERNAL_URL ??
    "http://127.0.0.1:4000"
  );
}
