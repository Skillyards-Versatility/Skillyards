import { NextResponse } from "next/server";

const API_URL =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:3000";

export async function POST(request) {
  try {
    const formData = await request.formData();

    const headers = {};
    const forwardedFor = request.headers.get("x-forwarded-for");
    const clientIp = (
      forwardedFor?.split(",").pop() ||
      request.headers.get("x-real-ip") ||
      ""
    ).trim();
    if (clientIp) headers["x-forwarded-for"] = clientIp;

    const upstream = await fetch(
      `${API_URL.replace(/\/$/, "")}/api/careers/apply`,
      {
        method: "POST",
        headers,
        body: formData,
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );

    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    console.error("[CAREERS_APPLY_PROXY]", err);
    return NextResponse.json(
      { message: "Unable to submit application right now. Please try again." },
      { status: 500 },
    );
  }
}
