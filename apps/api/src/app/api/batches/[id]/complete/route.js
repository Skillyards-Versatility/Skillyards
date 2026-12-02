import { db, batches, students, payments } from "@repo/db";
import { eq, and, sql } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { canAccessStudent } from "@/lib/permissions";

/**
 * Mark a batch as completed and graduate all active students in it.
 * Checks for pending fees unless `force: true` is passed.
 */
async function postHandler(req, { context, ctx }) {
  if (!["ADMIN", "MANAGER"].includes(ctx.session.role)) {
    return Response.json(
      { error: "Admin or Manager access required" },
      { status: 403 },
    );
  }

  const { id: batchId } = await context.params;
  const body = await req.json().catch(() => ({}));
  const force = Boolean(body?.force);

  const [batch] = await db
    .select()
    .from(batches)
    .where(eq(batches.id, batchId))
    .limit(1);

  if (!batch) {
    return Response.json({ error: "Batch not found" }, { status: 404 });
  }

  const activeStudents = await db
    .select({
      id: students.id,
      name: students.name,
      finalFee: students.finalFee,
      totalPaid: sql`COALESCE(SUM(${payments.amount}), 0)`,
    })
    .from(students)
    .leftJoin(payments, sql`${payments.studentId} = ${students.id}`)
    .where(and(eq(students.batchId, batchId), eq(students.status, "active")))
    .groupBy(students.id);

  const unpaidStudents = activeStudents
    .map((s) => ({
      id: s.id,
      name: s.name,
      balance: Number(s.finalFee) - Number(s.totalPaid),
    }))
    .filter((s) => s.balance > 0);

  if (unpaidStudents.length > 0 && !force) {
    return Response.json(
      {
        requiresConfirmation: true,
        unpaidStudents,
        message: `${unpaidStudents.length} active student(s) still have pending fees.`,
      },
      { status: 409 },
    );
  }

  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(batches)
      .set({ status: "completed", updatedAt: now })
      .where(eq(batches.id, batchId));

    await tx
      .update(students)
      .set({ status: "completed", completedAt: now, updatedAt: now })
      .where(and(eq(students.batchId, batchId), eq(students.status, "active")));
  });

  ctx.log("BATCH_COMPLETED", {
    batchId,
    completedCount: activeStudents.length,
  });

  return Response.json({
    success: true,
    completedCount: activeStudents.length,
  });
}

export const POST = createProtectedRoute(postHandler, {
  policy: canAccessStudent,
});
