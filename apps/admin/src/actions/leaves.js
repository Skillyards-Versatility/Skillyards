"use server";

import { getServerApi, readApiJson } from "@/lib/server-api";
import { getRawToken } from "@/lib/auth";

async function authHeaders() {
  const token = await getRawToken();
  return token ? { Cookie: `session=${token}` } : {};
}

export async function applyLeave({
  startDate,
  endDate,
  type,
  reason,
  isHalfDay,
  halfDayPeriod,
}) {
  try {
    const res = await fetch(`${getServerApi()}/api/leaves`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({
        startDate,
        endDate,
        type,
        reason,
        isHalfDay,
        halfDayPeriod,
      }),
    });
    return readApiJson(res);
  } catch (err) {
    console.error("[ADMIN][ERROR] applyLeave:", err.message);
    return { success: false, message: err.message };
  }
}

export async function getLeaves() {
  try {
    const res = await fetch(`${getServerApi()}/api/leaves`, {
      headers: await authHeaders(),
      cache: "no-store",
    });
    return readApiJson(res);
  } catch (err) {
    console.error("[ADMIN][ERROR] getLeaves:", err.message);
    return { success: false, message: err.message };
  }
}

export async function updateLeaveStatus(id, status, rejectionReason) {
  try {
    const res = await fetch(`${getServerApi()}/api/leaves/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ status, rejectionReason }),
    });
    return readApiJson(res);
  } catch (err) {
    console.error("[ADMIN][ERROR] updateLeaveStatus:", err.message);
    return { success: false, message: err.message };
  }
}
