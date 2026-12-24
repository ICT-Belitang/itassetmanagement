import { getToken } from '@clerk/react';
import { QueryClient, useMutation, useQuery } from '@tanstack/react-query';

export class ApiError extends Error {
  readonly status: number;
  readonly fields: string[];
  constructor(status: number, message: string, fields: string[] = []) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = await getToken();
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(token && { authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'Server tidak terjangkau. Periksa jaringan, lalu coba lagi.');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok)
    throw new ApiError(res.status, json?.error ?? 'Server sedang bermasalah.', json?.fields);
  return json as T;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // Penolakan (4xx) tidak akan berubah bila diulang.
      retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
    },
  },
});

/** Kunci query = path, jadi satu data hanya punya satu salinan di cache. */
export const useGet = <T>(path: string, enabled = true) =>
  useQuery({ queryKey: [path], queryFn: () => api<T>(path), enabled });

/** Setelah menyimpan, semua data dimuat ulang: satu tindakan sering mengubah beberapa halaman. */
export function useSend<T = { id: string }>(onDone?: (result: T) => void) {
  return useMutation({
    mutationFn: ({
      path,
      method = 'POST',
      body,
    }: {
      path: string;
      method?: string;
      body?: unknown;
    }) => api<T>(path, method, body),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries();
      onDone?.(result);
    },
  });
}
