// src/api/token.ts
const TOKEN_KEY = "pharmasafe_token";

/** Fired by the API client when the server says the token is invalid or expired. */
export const UNAUTHORIZED_EVENT = "pharmasafe:unauthorized";

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // storage unavailable: the user will simply have to log in again
  }
}