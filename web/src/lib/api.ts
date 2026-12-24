import type { ApiResult } from "./types";

const DEFAULT_TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function cookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const found = document.cookie.split("; ").find((item) => item.startsWith(prefix));
  return found ? decodeURIComponent(found.slice(prefix.length)) : null;
}

export async function method<T>(
  path: string,
  args: Record<string, unknown> = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  const response = await fetch(`/api/method/${path}`, {
    method: "POST",
    credentials: "same-origin",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": cookie("X-CSRFToken") ?? "",
    },
    body: JSON.stringify(args),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    message?: ApiResult<T> | T;
    exception?: string;
    _server_messages?: string;
  };

  if (!response.ok || payload.exception) {
    let detail = payload.exception ?? `Request failed (${response.status})`;
    try {
      const messages = JSON.parse(payload._server_messages ?? "[]") as string[];
      const text = messages.map((item) => (JSON.parse(item) as { message?: string }).message).filter(Boolean);
      if (text.length) detail = text.join(" ");
    } catch {
      // keep the original error message
    }
    throw new ApiError(detail, response.status);
  }

  const message = payload.message;
  if (message && typeof message === "object" && "ok" in message) {
    return (message as ApiResult<T>).data;
  }
  return message as T;
}

export async function login(username: string, password: string): Promise<void> {
  const csrf = cookie("X-CSRFToken");
  const response = await fetch("/api/method/login", {
    method: "POST",
    credentials: "same-origin",
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      ...(csrf ? { "X-CSRFToken": csrf } : {}),
    },
    body: new URLSearchParams({ usr: username, pwd: password }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    throw new ApiError(body.message ?? "Login failed", response.status);
  }
}

export async function logout(): Promise<void> {
  await fetch("/api/method/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: { "X-CSRFToken": cookie("X-CSRFToken") ?? "" },
  });
}

export const newIdempotencyKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
