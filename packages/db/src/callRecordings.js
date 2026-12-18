import { db } from "./client.js";
import { followUps, users } from "./schema/index.js";
import { eq } from "drizzle-orm";

export async function canManageCalls(session, adminOnly = false) {
  if (!session?.userId) return false;
  const [user] = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, session.userId));
  return user?.role === "ADMIN" || (!adminOnly && user?.role === "MANAGER");
}

export function isRecordingKey(key, ownerId) {
  if (typeof key !== "string" || !ownerId) return false;
  const [folder, owner, file, ...rest] = key.split("/");
  return (
    !rest.length &&
    ["recordings", "trainings"].includes(folder) &&
    owner === ownerId &&
    /^[a-z0-9_-]+\.(mp3|wav|m4a|ogg|aac|amr|webm|3gp)$/i.test(file)
  );
}

export async function recordingForCall(id) {
  if (
    typeof id !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
  )
    return null;
  const [call] = await db
    .select({ key: followUps.recordingUrl, owner: followUps.telecallerId })
    .from(followUps)
    .where(eq(followUps.id, id));
  return isRecordingKey(call?.key, call?.owner) ? call.key : null;
}

export async function requestCallAudit(followUpId) {
  const token = process.env.AI_SERVICE_API_KEY;
  if (!token) return false;
  try {
    const url = process.env.AI_SERVICE_URL || "http://localhost:3005";
    const response = await fetch(`${url}/api/audit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": token },
      body: JSON.stringify({ followUpId }),
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    return response.status === 202;
  } catch {
    return false;
  }
}
