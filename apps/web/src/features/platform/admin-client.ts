export class AdminRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function adminRequest<T = Record<string, never>>(
  path: string,
  body?: unknown,
  method?: string,
): Promise<T> {
  const response = await fetch(
    (process.env.NEXT_PUBLIC_API_URL ?? "") + "/api/super-admin/auth" + path,
    {
      method: method ?? (body === undefined ? "GET" : "POST"),
      credentials: "include",
      cache: "no-store",
      headers: {
        "X-Auth-Realm": "ADMIN",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
  const payload = await response.json();
  if (!response.ok || !payload.success)
    throw new AdminRequestError(
      payload.error?.message ?? "Unable to complete this request",
      response.status,
    );
  return payload.data as T;
}
export function safeAdminReturn(value: string | null) {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    [...value].some(
      (character) => character.charCodeAt(0) <= 32 || character === "\\",
    )
  )
    return "/super-admin/dashboard";
  try {
    const parsed = new URL(value, "https://admin.invalid");
    return parsed.origin === "https://admin.invalid" &&
      (parsed.pathname === "/super-admin/dashboard" ||
        parsed.pathname.startsWith("/super-admin/dashboard/"))
      ? parsed.pathname + parsed.search
      : "/super-admin/dashboard";
  } catch {
    return "/super-admin/dashboard";
  }
}
export type Enrollment = { enrollment: boolean; secret?: string; qr?: string };
