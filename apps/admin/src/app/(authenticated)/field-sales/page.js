import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import {
  getFieldInstitutions,
  getFieldLive,
  getFieldReports,
  getFieldSessions,
  getFieldVisits,
} from "@/actions/fieldSales";
import { FieldSalesClient } from "@/components/fieldSales/FieldSalesClient";

export const dynamic = "force-dynamic";

export default async function FieldSalesAdminPage() {
  const session = await getSession();
  if (!session || !["ADMIN", "MANAGER"].includes(session.role)) {
    redirect("/dashboard");
  }

  const [live, sessions, visits, institutions, reports] = await Promise.all([
    getFieldLive(),
    getFieldSessions(),
    getFieldVisits(),
    getFieldInstitutions(),
    getFieldReports(),
  ]);

  return (
    <FieldSalesClient
      initialLive={live}
      initialSessions={sessions}
      initialVisits={visits}
      initialInstitutions={institutions}
      initialReports={reports}
    />
  );
}
