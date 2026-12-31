import { eq } from "drizzle-orm";
import { db, users } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import {
  apiError,
  apiSuccess,
  isAuthorizedMobileRole,
  sanitizeUser,
} from "@/modules/mobileAuth/mobileAuth.service";

async function getHandler(req, { ctx }) {
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      team: users.team,
      phone: users.phone,
    })
    .from(users)
    .where(eq(users.id, ctx.session.userId))
    .limit(1);

  if (!user) {
    return apiError("User not found", "USER_NOT_FOUND", 404);
  }

  return apiSuccess("Authenticated employee fetched", {
    user: sanitizeUser(user),
  });
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: isAuthorizedMobileRole(session?.role),
    reason: "MOBILE_OUTSIDE_SALES_ONLY",
  }),
});
