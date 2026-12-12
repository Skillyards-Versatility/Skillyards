"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getServerApi, readApiJson } from "@/lib/server-api";
import { getAuthHeaders, getSession } from "@/lib/auth";
import { COURSES } from "@/lib/courses";

async function requireManagerOrAdmin() {
  const session = await getSession();
  if (!session || !["ADMIN", "MANAGER"].includes(session.role)) {
    throw new Error("Unauthorized: admin or manager access required");
  }
  return session;
}

export async function getCourses(includeAll = false) {
  try {
    const url = includeAll
      ? `${getServerApi()}/api/courses?all=true`
      : `${getServerApi()}/api/courses`;
    const res = await fetch(url, {
      headers: await getAuthHeaders(),
      next: {
        revalidate: 60,
        tags: ["courses"],
      },
    });

    if (!res.ok) {
      return COURSES.map((displayName) => ({
        id: displayName,
        displayName,
        name: displayName,
        category: displayName.startsWith("OJD") ? "OJD" : "OJT",
        isActive: true,
      }));
    }

    return await readApiJson(res);
  } catch (err) {
    console.error("[ADMIN][ERROR] getCourses:", err.message);
    return COURSES.map((displayName) => ({
      id: displayName,
      displayName,
      name: displayName,
      category: displayName.startsWith("OJD") ? "OJD" : "OJT",
      isActive: true,
    }));
  }
}

export async function createCourse(courseData) {
  await requireManagerOrAdmin();

  const res = await fetch(`${getServerApi()}/api/courses`, {
    method: "POST",
    headers: await getAuthHeaders(),
    body: JSON.stringify(courseData),
  });

  const data = await readApiJson(res);
  if (!res.ok) {
    throw new Error(
      data?.error?.fieldErrors
        ? Object.values(data.error.fieldErrors).flat().join(", ")
        : data?.error || "Failed to create course",
    );
  }

  revalidateTag("courses");
  revalidatePath("/courses");
  revalidatePath("/students");
  return data;
}

export async function updateCourse(courseId, courseData) {
  await requireManagerOrAdmin();

  const res = await fetch(`${getServerApi()}/api/courses/${courseId}`, {
    method: "PATCH",
    headers: await getAuthHeaders(),
    body: JSON.stringify(courseData),
  });

  const data = await readApiJson(res);
  if (!res.ok) {
    throw new Error(
      data?.error?.fieldErrors
        ? Object.values(data.error.fieldErrors).flat().join(", ")
        : data?.error || "Failed to update course",
    );
  }

  revalidateTag("courses");
  revalidatePath("/courses");
  revalidatePath("/students");
  return data;
}
