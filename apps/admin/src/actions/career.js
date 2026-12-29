"use server";

import { revalidatePath } from "next/cache";
import { getServerApi, readApiJson } from "@/lib/server-api";
import { getAuthHeaders, getSession } from "@/lib/auth";

const ALLOWED_ROLES = ["ADMIN", "MANAGER", "HR"];

async function requireCareersRole() {
  const session = await getSession();
  if (!session || !ALLOWED_ROLES.includes(session.role)) {
    throw new Error("Unauthorized: Admin, Manager, or HR access required");
  }
  return session;
}

export async function getAdminJobs() {
  await requireCareersRole();
  const res = await fetch(`${getServerApi()}/api/admin/careers`, {
    headers: await getAuthHeaders(),
    cache: "no-store",
  });
  if (!res.ok) return [];
  return await readApiJson(res);
}

export async function getAdminApplications(jobId = "") {
  await requireCareersRole();
  const url = jobId
    ? `${getServerApi()}/api/admin/careers/applications?jobId=${encodeURIComponent(jobId)}`
    : `${getServerApi()}/api/admin/careers/applications`;
  const res = await fetch(url, {
    headers: await getAuthHeaders(),
    cache: "no-store",
  });
  if (!res.ok) return [];
  return await readApiJson(res);
}

export async function createJobPosting(data) {
  await requireCareersRole();
  const res = await fetch(`${getServerApi()}/api/admin/careers`, {
    method: "POST",
    headers: await getAuthHeaders(),
    body: JSON.stringify(data),
  });
  const json = await readApiJson(res);
  if (!res.ok) {
    throw new Error(json?.error?.formErrors?.[0] || json?.error || "Failed to create job");
  }
  revalidatePath("/careers");
  return json;
}

export async function updateJobPosting(id, data) {
  await requireCareersRole();
  const res = await fetch(`${getServerApi()}/api/admin/careers/${id}`, {
    method: "PATCH",
    headers: await getAuthHeaders(),
    body: JSON.stringify(data),
  });
  const json = await readApiJson(res);
  if (!res.ok) {
    throw new Error(json?.error || "Failed to update job");
  }
  revalidatePath("/careers");
  return json;
}

export async function deleteJobPosting(id) {
  await requireCareersRole();
  const res = await fetch(`${getServerApi()}/api/admin/careers/${id}`, {
    method: "DELETE",
    headers: await getAuthHeaders(),
  });
  const json = await readApiJson(res);
  if (!res.ok) {
    throw new Error(json?.error || "Failed to delete job");
  }
  revalidatePath("/careers");
  return json;
}

export async function updateJobApplication(appId, data) {
  await requireCareersRole();
  const res = await fetch(
    `${getServerApi()}/api/admin/careers/applications/${appId}`,
    {
      method: "PATCH",
      headers: await getAuthHeaders(),
      body: JSON.stringify(data),
    },
  );
  const json = await readApiJson(res);
  if (!res.ok) {
    throw new Error(json?.error || "Failed to update application");
  }
  revalidatePath("/careers");
  return json;
}
