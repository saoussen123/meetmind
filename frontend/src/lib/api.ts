export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
    constructor(
        message: string,
        public readonly status: number,
    ) {
        super(message);
    }
}

// NestJS errors look like { message: string | string[], statusCode }
function errorMessage(data: unknown): string {
    const message = (data as { message?: unknown } | null)?.message;
    if (Array.isArray(message) && typeof message[0] === "string") return message[0];
    if (typeof message === "string") return message;
    return "Something went wrong. Please try again.";
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
    let response: Response;
    try {
        response = await fetch(API_URL + path, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
    } catch {
        throw new ApiError("Unable to reach the server.", 0);
    }

    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
        throw new ApiError(errorMessage(data), response.status);
    }
    return data as T;
}
