import { and, eq, isNull } from "drizzle-orm";
import { db, mobileRefreshTokens } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import {
  apiError,
  apiSuccess,
  hashRefreshToken,
  isAuthorizedMobileRole,
  mobileLogoutSchema,
} from "@/modules/mobileAuth/mobileAuth.service";

async function postHandler(req, { ctx }) {
  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON payload", "INVALID_JSON", 400);
  }

  const parsed = mobileLogoutSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid logout payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const tokenHash = hashRefreshToken(parsed.data.refreshToken);

  await db
    .update(mobileRefreshTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(mobileRefreshTokens.tokenHash, tokenHash),
        eq(mobileRefreshTokens.userId, ctx.session.userId),
        isNull(mobileRefreshTokens.revokedAt),
      ),
    );

  ctx.log("MOBILE_LOGOUT_SUCCESS", { userId: ctx.session.userId });
  return apiSuccess("Logged out successfully");
}

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: isAuthorizedMobileRole(session?.role),
    reason: "MOBILE_OUTSIDE_SALES_ONLY",
  }),
});
