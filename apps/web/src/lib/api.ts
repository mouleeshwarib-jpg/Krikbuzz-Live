import { API_BASE_URL } from './config';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const TOKEN_STORAGE_KEY = 'krikbuzz_auth_token';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors (private mode)
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const authToken = token !== undefined ? token : getStoredToken();

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...headers,
    },
    cache: 'no-store',
  });

  const data = (await res.json().catch(() => null)) as
    | { error?: string; message?: string }
    | null;

  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error ?? 'REQUEST_FAILED',
      data?.message ?? `Request failed with status ${res.status}`
    );
  }

  return data as T;
}

export function formatBallChipLabel(ball: {
  runs: number;
  extras: number;
  extraType?: string;
  wicket: boolean;
  label?: string;
}): string {
  if (ball.label) return ball.label;
  if (ball.wicket) return 'W';
  const ext = String(ball.extraType ?? 'none').replace('-', '_');
  if (ext === 'wide') return ball.extras > 1 ? `${ball.extras}WD` : 'WD';
  if (ext === 'no_ball') return ball.runs > 0 ? `${ball.runs + ball.extras}NB` : 'NB';
  if (ext === 'bye') return `${ball.extras}B`;
  if (ext === 'leg_bye') return `${ball.extras}LB`;
  return String(ball.runs);
}
