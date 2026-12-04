/** Browser-side client for the Wasl AI API (same origin, proxied to FastAPI). */

export type ApiErrorDetail = { loc: (string | number)[]; msg: string; type: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: ApiErrorDetail[] = [],
  ) {
    super(message);
  }

  /** Field names that failed validation, e.g. ["email", "password"]. */
  get fields(): string[] {
    return this.details.map((d) => String(d.loc[d.loc.length - 1]));
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      credentials: "same-origin",
      cache: "no-store",
      ...rest,
      headers: { ...(json !== undefined && { "Content-Type": "application/json" }), ...headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, "network", "Network error");
  }

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; details?: ApiErrorDetail[] } } | null)
      ?.error;
    throw new ApiError(res.status, err?.code ?? "unknown", err?.message ?? res.statusText, err?.details);
  }
  return data as T;
}

export type User = {
  id: string;
  email: string;
  full_name: string;
  locale: "ar" | "en";
  theme: "light" | "dark" | "system";
  email_verified: boolean;
};

export type WorkspaceSummary = { id: string; name: string; slug: string; plan_id: string; role: string };

export type Me = { user: User; workspaces: WorkspaceSummary[] };
