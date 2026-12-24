import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

const BASE =
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
  process.env.EXPO_PUBLIC_API_URL ??
  "http://10.0.2.2:8000";

const SID_KEY = "xiii.sid";
const CSRF_KEY = "xiii.csrf";

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function session() {
  const [sid, csrf] = await Promise.all([
    SecureStore.getItemAsync(SID_KEY),
    SecureStore.getItemAsync(CSRF_KEY),
  ]);
  return { sid, csrf };
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  const match = header.match(new RegExp(`(?:^|[,\\s])${name}=([^;,\\s]+)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function errorMessage(payload: Record<string, unknown>, status: number): string {
  if (typeof payload.exception === "string") return payload.exception;
  if (typeof payload._server_messages === "string") {
    try {
      const messages = JSON.parse(payload._server_messages) as string[];
      const text = messages
        .map((item) => (JSON.parse(item) as { message?: string }).message)
        .filter(Boolean);
      if (text.length) return text.join(" ");
    } catch {
      // fall through
    }
  }
  return typeof payload.message === "string" ? payload.message : `Request failed (${status})`;
}

export async function login(username: string, password: string): Promise<void> {
  const response = await fetch(`${BASE}/api/method/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ usr: username, pwd: password }).toString(),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || payload.exception) {
    throw new ApiError(errorMessage(payload, response.status), response.status);
  }
  const cookies = response.headers.get("set-cookie");
  const sid = readCookie(cookies, "sid");
  const csrf = readCookie(cookies, "X-CSRFToken");
  if (!sid) throw new ApiError("Session cookie missing from login response", response.status);
  await SecureStore.setItemAsync(SID_KEY, sid);
  if (csrf) await SecureStore.setItemAsync(CSRF_KEY, csrf);
}

export async function logout(): Promise<void> {
  const { sid, csrf } = await session();
  if (sid) {
    await fetch(`${BASE}/api/method/logout`, {
      method: "POST",
      headers: {
        Cookie: `sid=${sid}${csrf ? `; X-CSRFToken=${csrf}` : ""}`,
        "X-CSRFToken": csrf ?? "",
        Accept: "application/json",
      },
    }).catch(() => undefined);
  }
  await Promise.all([SecureStore.deleteItemAsync(SID_KEY), SecureStore.deleteItemAsync(CSRF_KEY)]);
}

export async function hasSession(): Promise<boolean> {
  return Boolean((await session()).sid);
}

export async function method<T>(
  path: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { sid, csrf } = await session();
  if (!sid) throw new ApiError("Not signed in", 401);
  const response = await fetch(`${BASE}/api/method/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Cookie: `sid=${sid}${csrf ? `; X-CSRFToken=${csrf}` : ""}`,
      "X-CSRFToken": csrf ?? "",
    },
    body: JSON.stringify(args),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || payload.exception) {
    throw new ApiError(errorMessage(payload, response.status), response.status);
  }
  const message = payload.message as { ok?: boolean; data?: T } | T;
  if (message && typeof message === "object" && "ok" in message && message.ok) {
    return message.data as T;
  }
  return message as T;
}

export const newIdempotencyKey = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
