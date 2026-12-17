export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''

export function apiBaseUrl(): string {
  return API_BASE
}
