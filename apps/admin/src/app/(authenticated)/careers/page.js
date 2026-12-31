import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getAdminJobs, getAdminApplications } from "@/actions/career";
import { CareersClient } from "@/components/careers/CareersClient";

export const dynamic = "force-dynamic";

export default async function CareersAdminPage() {
  const session = await getSession();
  if (!session || !["ADMIN", "MANAGER", "HR"].includes(session.role)) {
    redirect("/dashboard");
  }

  const [jobs, applications] = await Promise.all([
    getAdminJobs(),
    getAdminApplications(),
  ]);

  return <CareersClient initialJobs={jobs} initialApplications={applications} />;
}
