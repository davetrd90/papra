import type { FetchOptions } from 'ofetch';
import { FetchError, ofetch, ResponseType } from 'ofetch';
import { normalizeServerBaseUrl } from '../config/config.models';

export { ResponseType };
export type HttpClientOptions<R extends ResponseType = 'json'> = Omit<
  FetchOptions<R>,
  'baseURL'
> & { url: string; baseUrl?: string };

export async function httpClient<A, R extends ResponseType = 'json'>({
  url,
  baseUrl,
  ...rest
}: HttpClientOptions<R>) {
  return ofetch<A, R>(url, {
    baseURL: baseUrl == null ? baseUrl : normalizeServerBaseUrl(baseUrl),
    ...rest,
  });
}

export function isHttpClientError(error: unknown): error is FetchError {
  return error instanceof FetchError;
}
