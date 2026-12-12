import { cookies } from 'next/headers';
import type { MeResponse } from '@abarhost/contracts';
import { ApiError, createApiClient } from '@abarhost/api-client';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

export async function serverApi() {
  const store = await cookies();
  const cookieHeader = store.toString();
  return createApiClient({
    baseUrl: `${API_URL}/api`,
    credentials: 'omit',
    defaultHeaders: cookieHeader ? { cookie: cookieHeader } : {},
    fetchImpl: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
  });
}

export async function getMe(): Promise<MeResponse | null> {
  try {
    const api = await serverApi();
    return await api.get<MeResponse>('/auth/me');
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}
