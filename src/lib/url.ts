/** Monta um link preservando os filtros atuais e trocando apenas os informados. */
export function withParams(
  path: string,
  current: Record<string, string | undefined>,
  changes: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...current, ...changes })) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export const firstParam = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
