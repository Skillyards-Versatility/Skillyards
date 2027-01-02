import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getFieldLive } from "@/actions/fieldSales";
import { FieldSalesClient } from "@/components/fieldSales/FieldSalesClient";

export const dynamic = "force-dynamic";

export default async function FieldSalesAdminPage() {
  const session = await getSession();
  if (!session || !["ADMIN", "MANAGER"].includes(session.role)) {
    redirect("/dashboard");
  }

  // Only fetch live status on SSR; other tabs lazy-load on demand
  const live = await getFieldLive();

  return <FieldSalesClient initialLive={live} />;
}
