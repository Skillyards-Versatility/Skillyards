import { NextResponse } from "next/server";

const ENQUIRY_API_URL =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:3000";

export async function POST(request) {
  let payload;

  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  let enquiryData;
  try {
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    const forwardedFor = request.headers.get("x-forwarded-for");
    const clientIp = (
      forwardedFor?.split(",").pop() ||
      request.headers.get("x-real-ip") ||
      ""
    ).trim();
    if (clientIp) headers["x-forwarded-for"] = clientIp;

    const enquiryResponse = await fetch(
      `${ENQUIRY_API_URL.replace(/\/$/, "")}/api/enquiries`,
      {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );

    if (!enquiryResponse.ok) {
      const { status } = enquiryResponse;
      if (status >= 400 && status < 500) {
        const retryAfter = enquiryResponse.headers.get("retry-after");
        const error = await enquiryResponse.json().catch(() => null);
        return NextResponse.json(
          { message: error?.message || "Unable to submit your enquiry." },
          {
            status,
            headers: retryAfter ? { "Retry-After": retryAfter } : undefined,
          },
        );
      }
      throw new Error(`Enquiries API returned HTTP ${status}`);
    }

    enquiryData = await enquiryResponse.json();
    if (enquiryData?.success !== true) {
      throw new Error("Enquiries API returned an invalid success response");
    }
  } catch (error) {
    console.error("[CONTACT_SUBMIT] Enquiries API failed:", error.message);
    return NextResponse.json(
      { message: "Unable to confirm your enquiry right now." },
      { status: error.name === "TimeoutError" ? 504 : 502 },
    );
  }

  try {
    const token = crypto.randomUUID();
    const response = NextResponse.json({
      message: enquiryData?.message || "Enquiry submitted successfully.",
      redirectUrl: `/thank-you-contact?token=${token}`,
      enquirySubmitted: true,
      thankYouAccessGranted: true,
    });

    response.cookies.set("contact_thank_you_token", token, {
      httpOnly: true,
      maxAge: 120,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });

    return response;
  } catch {
    return NextResponse.json(
      {
        message:
          enquiryData?.message ||
          "Enquiry submitted successfully. We could not open confirmation page, but your message was received.",
        redirectUrl: null,
        enquirySubmitted: true,
        thankYouAccessGranted: false,
      },
      { status: 201 },
    );
  }
}
