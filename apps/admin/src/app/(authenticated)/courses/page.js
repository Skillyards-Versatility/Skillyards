import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getCourses } from "@/actions/course";
import { CoursesClient } from "@/components/courses/CoursesClient";

export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  const session = await getSession();
  if (!session || !["ADMIN", "MANAGER"].includes(session.role)) {
    redirect("/dashboard");
  }

  const courses = await getCourses(true);

  return <CoursesClient initialCourses={courses} canEdit={true} />;
}
