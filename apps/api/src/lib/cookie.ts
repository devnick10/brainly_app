export function refreshCookieOptions(nodeEnv: string) {
  const isProduction = nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? ('None' as const) : ('Lax' as const),
    path: '/api/v1/user',
  };
}
