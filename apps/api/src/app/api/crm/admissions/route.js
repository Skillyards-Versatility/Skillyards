import { randomInt } from "node:crypto";
import { db } from "@repo/db";
import { students, payments, leads, crmAuditEvents, users } from "@repo/db/schema";
import { eq, desc, inArray } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { canAccessCrm } from "@/modules/crm/crm.permissions";
import { normalizePhone, normalizeEmail } from "@/utils/normalization";
import { success, error } from "@/utils/response";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_PAYMENT_MODES = new Set([
  "upi",
  "net_banking",
  "card",
  "cash",
  "bank_transfer",
  "cheque",
]);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function toValidUuid(id) {
  return typeof id === "string" && UUID_REGEX.test(id.trim()) ? id.trim() : null;
}

function validateAdmissionPayload(body) {
  if (!body || typeof body !== "object") {
    return { error: "Invalid request payload", status: 400 };
  }

  const studentName = String(body.studentName || "").trim();
  if (studentName.length < 2) {
    return { error: "Student name is required (min 2 characters)", status: 400 };
  }

  const rawPhone = String(body.studentPhone || "").trim();
  const phoneDigits = rawPhone.replace(/\D/g, "");
  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    return { error: "Valid student phone number is required", status: 400 };
  }
  const normalizedPhone = normalizePhone(rawPhone);
  if (!normalizedPhone) {
    return { error: "Valid student phone number is required", status: 400 };
  }

  let normalizedEmail = null;
  const rawEmail = body.studentEmail ? String(body.studentEmail).trim() : "";
  if (rawEmail) {
    if (!EMAIL_REGEX.test(rawEmail)) {
      return { error: "Invalid student email address", status: 400 };
    }
    normalizedEmail = normalizeEmail(rawEmail);
  }

  if (body.leadId !== undefined && body.leadId !== null && body.leadId !== "") {
    if (!toValidUuid(body.leadId)) {
      return { error: "Invalid leadId format", status: 400 };
    }
  }

  const parsedTotal = Number(body.totalAmount ?? body.baseFee);
  if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
    return { error: "Total fee must be greater than 0", status: 400 };
  }
  const totalAmount = Math.round(parsedTotal);

  const parsedBase = Number(body.baseFee ?? totalAmount);
  if (!Number.isFinite(parsedBase) || parsedBase < 0) {
    return { error: "Base fee must be a valid non-negative amount", status: 400 };
  }
  const baseFee = Math.round(parsedBase);

  const parsedPaid = Number(body.amountPaid ?? 0);
  if (!Number.isFinite(parsedPaid) || parsedPaid < 0) {
    return { error: "Amount paid cannot be negative", status: 400 };
  }
  const amountPaid = Math.round(parsedPaid);

  if (amountPaid > totalAmount) {
    return { error: "Amount paid cannot exceed total fee", status: 400 };
  }

  const paymentMode = String(body.paymentMode || "upi").trim().toLowerCase();
  if (!ALLOWED_PAYMENT_MODES.has(paymentMode)) {
    return {
      error: `Invalid payment mode. Allowed modes: ${Array.from(ALLOWED_PAYMENT_MODES).join(", ")}`,
      status: 400,
    };
  }

  const courseName =
    String(body.courseName || "").trim() || "Full Stack Web Development (MERN)";
  const cohortName =
    String(body.cohortName || "").trim() || "Weekend Live Cohort";
  const transactionRef = String(body.transactionRef || "").trim();
  const scholarshipCode = String(body.scholarshipCode || "NONE").trim() || "NONE";

  return {
    data: {
      leadId: toValidUuid(body.leadId),
      studentName,
      studentPhone: normalizedPhone,
      studentEmail: normalizedEmail,
      courseName,
      cohortName,
      baseFee,
      totalAmount,
      amountPaid,
      paymentMode,
      transactionRef,
      scholarshipCode,
    },
  };
}

/**
 * GET /api/crm/admissions
 * Fetches enrolled students with their payment ledger and financial totals
 */
async function getAdmissionsHandler(req, { ctx }) {
  try {
    const url = new URL(req.url);
    const statusFilter = url.searchParams.get("status")?.trim() || "";
    const search = url.searchParams.get("search")?.trim().toLowerCase() || "";

    const studentList = await db
      .select({
        id: students.id,
        studentName: students.name,
        studentPhone: students.phone,
        studentEmail: students.email,
        courseName: students.courseName,
        batchName: students.batchName,
        totalFee: students.totalFee,
        finalFee: students.finalFee,
        assignedToUserId: students.assignedTo,
        counselorName: users.name,
        createdAt: students.createdAt,
      })
      .from(students)
      .leftJoin(users, eq(students.assignedTo, users.id))
      .orderBy(desc(students.createdAt))
      .limit(200);

    const studentIds = studentList.map((s) => s.id);
    const paymentList = studentIds.length
      ? await db
          .select({
            id: payments.id,
            studentId: payments.studentId,
            amount: payments.amount,
            method: payments.method,
            note: payments.note,
            receiptNumber: payments.receiptNumber,
            createdAt: payments.createdAt,
          })
          .from(payments)
          .where(inArray(payments.studentId, studentIds))
          .orderBy(desc(payments.createdAt))
      : [];

    const paymentsByStudent = {};
    for (const p of paymentList) {
      if (!paymentsByStudent[p.studentId]) {
        paymentsByStudent[p.studentId] = [];
      }
      paymentsByStudent[p.studentId].push(p);
    }

    let enriched = studentList.map((st) => {
      const studentPayments = paymentsByStudent[st.id] || [];
      const totalPaid = studentPayments.reduce(
        (sum, p) => sum + (Number(p.amount) || 0),
        0
      );
      const grossAmount = Math.max(0, Number(st.finalFee ?? st.totalFee ?? 0) || 0);
      const baseFee = Math.max(0, Number(st.totalFee ?? grossAmount) || 0);
      const balanceDue = Math.max(0, grossAmount - totalPaid);
      const latestPayment = studentPayments[0];

      return {
        id: st.id,
        studentId: `SKY-2026-${st.id.slice(0, 4).toUpperCase()}`,
        receiptNo:
          latestPayment?.receiptNumber ||
          `REC-2026-${st.id.slice(0, 5).toUpperCase()}`,
        studentName: st.studentName,
        studentPhone: st.studentPhone,
        studentEmail: st.studentEmail,
        courseName: st.courseName || "Full Stack Web Development",
        cohortName: st.batchName || "Weekend Live Cohort",
        counselorName: st.counselorName || "Admissions Team",
        baseFee,
        gstAmount: 0,
        scholarshipAmount: 0,
        totalAmount: grossAmount,
        amountPaid: totalPaid,
        balanceDue,
        paymentMode: latestPayment?.method || (totalPaid === 0 ? "pending" : "upi"),
        paymentStatus: balanceDue === 0 ? "fully_paid" : "partial_paid",
        transactionRef: latestPayment?.note || "Direct Admissions Clearance",
        enrolledAt: st.createdAt,
      };
    });

    if (statusFilter === "fully_paid" || statusFilter === "partial_paid") {
      enriched = enriched.filter((item) => item.paymentStatus === statusFilter);
    }

    if (search) {
      enriched = enriched.filter(
        (item) =>
          item.studentName?.toLowerCase().includes(search) ||
          item.studentId?.toLowerCase().includes(search) ||
          item.receiptNo?.toLowerCase().includes(search) ||
          item.studentPhone?.toLowerCase().includes(search) ||
          item.studentEmail?.toLowerCase().includes(search) ||
          item.courseName?.toLowerCase().includes(search)
      );
    }

    return Response.json(success(enriched, "Admissions fetched successfully"));
  } catch (err) {
    ctx.error?.("CRM_GET_ADMISSIONS_FAILED", { error: err.message });
    return Response.json(error(err.message || "Failed to load admissions"), {
      status: 500,
    });
  }
}

/**
 * POST /api/crm/admissions
 * Atomically creates a student enrollment, records initial payment ledger row,
 * converts linked lead (if any), and writes an audit event.
 */
async function postAdmissionHandler(req, { ctx }) {
  try {
    const body = await req.json().catch(() => null);
    const validated = validateAdmissionPayload(body);
    if (validated.error) {
      return Response.json(error(validated.error), { status: validated.status });
    }

    const input = validated.data;
    const currentUserId = toValidUuid(ctx.session?.userId);
    const receiptNumber =
      input.amountPaid > 0
        ? `SY-2026-${randomInt(10000, 99999)}`
        : null;

    const { newStudent, paymentRecord } = await db.transaction(async (tx) => {
      if (input.studentEmail) {
        const [existingStudent] = await tx
          .select({ id: students.id })
          .from(students)
          .where(eq(students.email, input.studentEmail))
          .limit(1);
        if (existingStudent) {
          throw new HttpError(
            409,
            "A student with this email address is already enrolled"
          );
        }
      }

      if (input.leadId) {
        const [leadRow] = await tx
          .select({
            id: leads.id,
            status: leads.status,
            convertedStudentId: leads.convertedStudentId,
          })
          .from(leads)
          .where(eq(leads.id, input.leadId))
          .for("update");

        if (!leadRow) {
          throw new HttpError(404, "Linked lead not found");
        }
        if (leadRow.status === "converted" || leadRow.convertedStudentId) {
          throw new HttpError(409, "Lead is already enrolled as a student");
        }
      }

      const [insertedStudent] = await tx
        .insert(students)
        .values({
          name: input.studentName,
          phone: input.studentPhone,
          email: input.studentEmail,
          totalFee: input.baseFee,
          finalFee: input.totalAmount,
          courseName: input.courseName,
          batchName: input.cohortName,
          assignedTo: currentUserId,
        })
        .returning();

      let insertedPayment = null;
      if (input.amountPaid > 0) {
        const [p] = await tx
          .insert(payments)
          .values({
            studentId: insertedStudent.id,
            amount: input.amountPaid,
            method: input.paymentMode,
            note:
              input.transactionRef ||
              `Enrollment Payment (${input.scholarshipCode})`,
            receiptNumber,
            receiptStatus: "ready",
          })
          .returning();
        insertedPayment = p;
      }

      if (input.leadId) {
        await tx
          .update(leads)
          .set({
            status: "converted",
            convertedStudentId: insertedStudent.id,
            convertedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(leads.id, input.leadId));
      }

      await tx.insert(crmAuditEvents).values({
        actorUserId: currentUserId,
        action: "STUDENT_ENROLLED",
        entityType: input.leadId ? "lead" : "student",
        entityId: input.leadId || insertedStudent.id,
        reason: `Enrolled in ${input.courseName}. Fee: ₹${input.totalAmount}, Paid: ₹${input.amountPaid} via ${input.paymentMode.toUpperCase()}${receiptNumber ? `. Receipt #${receiptNumber}` : ""}`,
        afterSnapshot: {
          studentId: insertedStudent.id,
          receiptNumber,
          courseName: input.courseName,
          baseFee: input.baseFee,
          totalAmount: input.totalAmount,
          amountPaid: input.amountPaid,
          paymentMode: input.paymentMode,
        },
        requestId: ctx.requestId || null,
      });

      return { newStudent: insertedStudent, paymentRecord: insertedPayment };
    });

    const balanceDue = Math.max(0, newStudent.finalFee - input.amountPaid);

    const responseData = {
      id: newStudent.id,
      studentId: `SKY-2026-${newStudent.id.slice(0, 4).toUpperCase()}`,
      receiptNo:
        paymentRecord?.receiptNumber ||
        `REC-2026-${newStudent.id.slice(0, 5).toUpperCase()}`,
      studentName: newStudent.name,
      studentPhone: newStudent.phone,
      studentEmail: newStudent.email,
      courseName: newStudent.courseName,
      cohortName: newStudent.batchName,
      baseFee: newStudent.totalFee,
      totalAmount: newStudent.finalFee,
      amountPaid: input.amountPaid,
      balanceDue,
      paymentMode: input.amountPaid > 0 ? input.paymentMode : "pending",
      paymentStatus: balanceDue === 0 ? "fully_paid" : "partial_paid",
      transactionRef: paymentRecord?.note || input.transactionRef || "Pending Payment",
      enrolledAt: newStudent.createdAt,
    };

    return Response.json(success(responseData, "Student enrolled successfully"), {
      status: 201,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return Response.json(error(err.message), { status: err.status });
    }
    const pgCode = err?.cause?.code || err?.code;
    if (pgCode === "23505") {
      return Response.json(
        error("A student with this email address is already enrolled"),
        { status: 409 }
      );
    }
    ctx.error?.("CRM_ENROLL_STUDENT_FAILED", { error: err.message });
    return Response.json(error(err.message || "Failed to enroll student"), {
      status: 500,
    });
  }
}

export const GET = createProtectedRoute(getAdmissionsHandler, { policy: canAccessCrm });
export const POST = createProtectedRoute(postAdmissionHandler, { policy: canAccessCrm });
