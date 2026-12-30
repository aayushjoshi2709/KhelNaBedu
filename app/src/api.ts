import { API_URL } from './config';

// The words /api/me answers with when the login's account is not there any
// more (accountIsGone in app.go).
export const GONE = 'This account has been deleted';

// status is what the server answered, so that a caller can tell a login that
// is over (401) from a request that merely failed.
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T>(path: string, body?: unknown, token?: string | null): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not connect. Check your internet.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Try again.', res.status);
  return data as T;
}

// Some phones never give up on a request by themselves. A caller that must not
// wait for ever gives it this long; the request itself is left to run.
export function within<T>(request: Promise<T>, ms = 10000): Promise<T> {
  return new Promise((ok, no) => {
    const late = setTimeout(() => no(new Error('Could not connect. Check your internet.')), ms);
    request.then(ok, no).finally(() => clearTimeout(late));
  });
}
