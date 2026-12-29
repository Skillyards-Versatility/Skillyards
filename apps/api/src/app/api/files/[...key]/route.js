import { createProtectedRoute } from "@/lib/middleware";
import { FILE_READ_RATE_LIMIT } from "@/lib/rateLimiter";
import { getObjectFromR2 } from "@/integrations/r2/r2.client";
import { conversationParticipants, db, students } from "@repo/db";
import { and, eq } from "drizzle-orm";
import { canAccessStudent, ROLES } from "@/lib/permissions";

const MIME_MAP = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  mp3: "audio/mpeg",
  wav: "audio/wav",
};

async function canReadFile(key, session, req) {
  const [category, ownerOrConversation] = key.split("/");
  if (category === "receipts") return false;

  if (category === "resumes") {
    return [ROLES.ADMIN, ROLES.MANAGER, ROLES.HR].includes(session.role);
  }

  if (category === "eod-screenshots") {
    return ownerOrConversation === session.userId ||
      [ROLES.ADMIN, ROLES.MANAGER].includes(session.role);
  }

  if (category === "student-photos") {
    if (session.role !== ROLES.STUDENT) {
      return canAccessStudent(session, {}, req).authorized;
    }

    const [student] = await db
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.id, session.userId), eq(students.photoKey, key)))
      .limit(1);
    return !!student;
  }

  if (category === "chat-uploads") {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(ownerOrConversation || "")) {
      return false;
    }
    const [membership] = await db
      .select({ id: conversationParticipants.id })
      .from(conversationParticipants)
      .where(and(
        eq(conversationParticipants.conversationId, ownerOrConversation),
        eq(conversationParticipants.userId, session.userId),
      ))
      .limit(1);
    return !!membership;
  }

  return true;
}

async function getHandler(req, { ctx }) {
  try {
    const key = decodeURIComponent(new URL(req.url).pathname.replace(/^\/api\/files\//, ""));

    if (!key) {
      return new Response("Missing file key", { status: 400 });
    }

    if (!(await canReadFile(key, ctx.session, req))) {
      return Response.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const { body, contentType, contentLength } = await getObjectFromR2({ key });

    const ext = key.split(".").pop().toLowerCase();
    const mime = MIME_MAP[ext] || contentType || "application/octet-stream";

    // AWS SDK v3 returns a Node.js stream. Next.js Response requires a Web stream or Buffer.
    const webStream = body.transformToWebStream();

    const headers = {
      "Content-Type": mime,
      "Cache-Control": key.startsWith("profile-photos/")
        ? "private, max-age=86400"
        : "private, no-cache",
    };
    if (contentLength) {
      headers["Content-Length"] = contentLength.toString();
    }

    return new Response(webStream, { headers });
  } catch (error) {
    if (error.name === "NoSuchKey") {
      return new Response("Not found", { status: 404 });
    }
    ctx.error("FILE_PROXY_FAILED", { error: error.message });
    return new Response("Internal server error", { status: 500 });
  }
}

export const GET = createProtectedRoute(getHandler, {
  isPublic: false,
  rateLimit: FILE_READ_RATE_LIMIT,
  policy: (session) => ({
    authorized: !!session?.userId,
    reason: session?.userId ? "Authenticated" : "Login required",
  }),
});
