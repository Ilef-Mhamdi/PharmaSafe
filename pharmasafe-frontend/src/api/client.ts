// src/api/client.ts
import axios from "axios";
import { getToken, setToken, UNAUTHORIZED_EVENT } from "./token";

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000",
  headers: { "Content-Type": "application/json" },
});

// Send the login token with every request.
apiClient.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// If the server rejects the token (expired / invalid), log the user out.
// A wrong password on the login/register forms also returns an error, so skip those.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const url = error.config?.url ?? "";
      const isAuthForm = url.includes("/auth/login") || url.includes("/auth/register");
      if (!isAuthForm) {
        setToken(null);
        window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
      }
    }
    return Promise.reject(error);
  },
);