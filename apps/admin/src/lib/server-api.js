import "server-only";
import { API } from "./api";

export function getServerApi() {
  return (process.env.INTERNAL_API_URL || API).replace(/\/$/, "");
}

export async function readApiJson(response) {
  const type = response.headers.get("content-type")?.split(";")[0].trim();
  if (type === "application/json" || type?.endsWith("+json")) {
    try {
      return await response.json();
    } catch (error) {
      if (error.name !== "SyntaxError") throw error;
    }
  }

  const requestId = response.headers.get("x-request-id");
  const message = `Invalid API response (HTTP ${response.status})${requestId ? ` [${requestId}]` : ""}`;
  if (response.ok) throw new Error(message);
  return { success: false, error: message, message };
}
