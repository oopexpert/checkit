export function safeReturnPath(value: unknown): string {
  if (
    typeof value !== 'string'
    || !value.startsWith('/')
    || value.startsWith('//')
    || value.includes('\\')
    || /[\u0000-\u001f\u007f-\u009f]/.test(value)
  ) {
    return '/';
  }

  const path = value.split(/[?#]/, 1)[0];
  if (path === '/login' || path === '/login/') return '/';

  return value;
}
