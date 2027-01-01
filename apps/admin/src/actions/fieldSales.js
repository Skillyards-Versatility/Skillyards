"use server";

import { revalidatePath } from "next/cache";
import { getServerApi, readApiJson } from "@/lib/server-api";
import { getAuthHeaders, getSession } from "@/lib/auth";

async function requireManagerOrAdmin() {
  const session = await getSession();
  if (!session || !["ADMIN", "MANAGER"].includes(session.role)) {
    throw new Error("Unauthorized: Admin or Manager access required");
  }
  return session;
}

export async function getFieldLive() {
  await requireManagerOrAdmin();
  const res = await fetch(`${getServerApi()}/api/v1/tracking/admin/live`, {
    headers: await getAuthHeaders(),
    cache: "no-store",
  });
  const json = await readApiJson(res);
  return json?.data || { liveLocations: [], activeSessions: [], employees: [] };
}

export async function getFieldSessions({ employeeId = "", date = "" } = {}) {
  await requireManagerOrAdmin();
  const params = new URLSearchParams();
  if (employeeId) params.set("employeeId", employeeId);
  if (date) params.set("date", date);
  const res = await fetch(
    `${getServerApi()}/api/v1/tracking/admin/sessions?${params.toString()}`,
    { headers: await getAuthHeaders(), cache: "no-store" },
  );
  const json = await readApiJson(res);
  return json?.data?.sessions || [];
}

export async function getFieldHistory({ sessionId = "", employeeId = "", date = "" } = {}) {
  await requireManagerOrAdmin();
  const params = new URLSearchParams();
  if (sessionId) params.set("sessionId", sessionId);
  if (employeeId) params.set("employeeId", employeeId);
  if (date) params.set("date", date);
  const res = await fetch(
    `${getServerApi()}/api/v1/tracking/admin/history?${params.toString()}`,
    { headers: await getAuthHeaders(), cache: "no-store" },
  );
  const json = await readApiJson(res);
  return json?.data || { points: [], pointCount: 0, distanceKm: 0 };
}

export async function getFieldVisits({ employeeId = "", date = "" } = {}) {
  await requireManagerOrAdmin();
  const params = new URLSearchParams();
  if (employeeId) params.set("employeeId", employeeId);
  if (date) params.set("date", date);
  const res = await fetch(
    `${getServerApi()}/api/v1/tracking/admin/visits?${params.toString()}`,
    { headers: await getAuthHeaders(), cache: "no-store" },
  );
  const json = await readApiJson(res);
  return json?.data?.visits || [];
}

export async function getFieldInstitutions() {
  await requireManagerOrAdmin();
  const res = await fetch(
    `${getServerApi()}/api/v1/tracking/admin/institutions`,
    { headers: await getAuthHeaders(), cache: "no-store" },
  );
  const json = await readApiJson(res);
  return json?.data?.institutions || [];
}

export async function createFieldInstitution(payload) {
  await requireManagerOrAdmin();
  const res = await fetch(
    `${getServerApi()}/api/v1/tracking/admin/institutions`,
    {
      method: "POST",
      headers: await getAuthHeaders(),
      body: JSON.stringify(payload),
    },
  );
  const json = await readApiJson(res);
  if (!res.ok) throw new Error(json?.message || "Failed to create institution");
  revalidatePath("/field-sales");
  return json?.data?.institution;
}

export async function toggleFieldInstitution(id, isActive) {
  await requireManagerOrAdmin();
  const res = await fetch(
    `${getServerApi()}/api/v1/tracking/admin/institutions/${id}`,
    {
      method: "PATCH",
      headers: await getAuthHeaders(),
      body: JSON.stringify({ isActive }),
    },
  );
  const json = await readApiJson(res);
  if (!res.ok) throw new Error(json?.message || "Failed to update institution");
  revalidatePath("/field-sales");
  return json?.data?.institution;
}

export async function getFieldReports({ from = "", to = "" } = {}) {
  await requireManagerOrAdmin();
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const res = await fetch(
    `${getServerApi()}/api/v1/tracking/admin/reports?${params.toString()}`,
    { headers: await getAuthHeaders(), cache: "no-store" },
  );
  const json = await readApiJson(res);
  return json?.data?.report || [];
}
