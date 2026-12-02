const READS = ['GET', 'HEAD', 'OPTIONS']
// An admin must sign in (and pass the TOTP) to turn maintenance off: these stay open to everyone
const SESSION_ROUTES = ['/api/auth/signin', '/api/auth/signout', '/api/auth/mfa/challenge']

/** Whether a request may be blocked by maintenance (US-56.3): an /api mutation outside the session routes. */
export const blockableInReadOnly = (method: string, path: string) => {
  const route = path.split('?')[0]!
  return route.startsWith('/api/') && !READS.includes(method) && !SESSION_ROUTES.includes(route)
}
