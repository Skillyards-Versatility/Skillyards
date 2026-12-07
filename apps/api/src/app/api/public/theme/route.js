import { db, settings } from "@repo/db";
import { eq } from "drizzle-orm";
import { corsHeaders } from "@/utils/cors";

export async function OPTIONS(request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(request) {
  try {
    const [row] = await db
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, "winter_theme"))
      .limit(1);

    return Response.json(
      { winterTheme: row?.value === true },
      {
        headers: {
          ...corsHeaders(request),
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (err) {
    console.error("[API][ERROR] public/theme:", err.message);
    return Response.json(
      { winterTheme: false },
      { headers: corsHeaders(request) },
    );
  }
}
