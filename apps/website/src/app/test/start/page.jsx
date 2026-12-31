import { redirect } from "next/navigation";
import TopicSelector from "@/components/testpage/TopicSelector";
import { Award, Shield } from "lucide-react";

export default async function TestStartPage({ searchParams }) {
  const params = await searchParams;
  const leadId = params?.leadId;

  if (typeof leadId !== "string" || !leadId) {
    redirect("/10-minutes-test");
  }

  const apiBase =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3000";
  const validationUrl = new URL("/api/test/validate", apiBase);
  validationUrl.searchParams.set("leadId", leadId);

  const res = await fetch(validationUrl, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

  if (res.status === 400 || res.status === 404) {
    redirect("/10-minutes-test");
  }

  if (!res.ok) {
    throw new Error(`Test validation failed with HTTP ${res.status}`);
  }

  const { lead } = await res.json();
  if (!lead?.id) {
    throw new Error("Test validation returned an invalid response");
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center py-12 px-4 relative overflow-hidden">
      {/* Background decorative blobs */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-secondary/8 rounded-full blur-[100px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-lg">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-bold tracking-wider uppercase mb-4">
            <Award size={14} />
            <span>Choose Your Challenge</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground mb-2">
            Select Topics
          </h1>
          <p className="text-muted-foreground text-sm">
            Welcome back,{" "}
            <span className="font-semibold text-foreground">{lead.name}</span>!
            Pick the skills you want to test.
          </p>
        </div>

        <TopicSelector leadId={lead.id} />

        {/* Trust badge & consent */}
        <div className="flex flex-col items-center justify-center gap-1.5 mt-6 text-center text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Shield size={14} />
            <span>Your data is secure and encrypted</span>
          </div>
          <p className="text-[11px] text-muted-foreground/80 max-w-sm">
            By continuing, you consent to receive your score and certificate via
            email in accordance with our{" "}
            <a href="/legal/privacy-policy" className="underline text-primary">
              Privacy Policy
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
