import { db, leadDuplicateReviews, enquiries, leads } from "@repo/db";
import { eq, sql } from "drizzle-orm";
import crypto from "crypto";
import { normalizePhone, normalizeEmail } from "@/utils/normalization";
import {
  findCandidateLeadsByContact,
  insertEnquiryWithCrmFields,
  insertDuplicateReview,
  findDuplicateReviews,
  findIdempotencyRecord,
  saveIdempotencyRecord,
} from "./crm.intake.repository";
import { insertLead, updateLead, recordAuditEvent } from "./crm.lead.repository";
import { autoAssignLeadService } from "./crm.assignment.service";

/**
 * Ingest enquiry from website or API with contact normalization & deduplication
 */
export async function ingestEnquiryService(enquiryData, options = {}) {
  const result = await db.transaction(async tx => {
    // Serialize only matching contacts and retries. Keep lock order stable.
    const keys = [normalizePhone(enquiryData.phone), normalizeEmail(enquiryData.email), options.idempotencyKey];
    for (const key of keys.filter(Boolean).sort()) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
    }
    return saveEnquiry(tx, enquiryData, options);
  });
  if (result.isNewLead && !result.replayed) {
    try {
      result.assignment = await autoAssignLeadService(result.leadId);
    } catch {
      console.warn("Enquiry saved. Check assignment queue.", result.leadId);
    }
  }
  return result;
}

async function saveEnquiry(tx, enquiryData, { idempotencyKey, channel = "website" }) {

  // 1. Check Idempotency Key if provided
  let requestHash = null;
  if (idempotencyKey) {
    requestHash = crypto
      .createHash("sha256")
      .update(
        JSON.stringify({
          firstName: enquiryData.firstName, lastName: enquiryData.lastName, channel,
          email: enquiryData.email,
          phone: enquiryData.phone,
          message: enquiryData.message,
        })
      )
      .digest("hex");

    const existingIdemp = await findIdempotencyRecord("intake", idempotencyKey, tx);
    if (existingIdemp) {
      if (existingIdemp.requestHash === requestHash) {
        return { ...existingIdemp.responseSnapshot, replayed: true };
      }
      throw new Error("Idempotency key reused with different request payload");
    }
  }

  // 2. Normalize Contact Information
  const normalizedPhone = normalizePhone(enquiryData.phone);
  const normalizedEmail = normalizeEmail(enquiryData.email);
  const fullName = `${enquiryData.firstName || ""} ${enquiryData.lastName || ""}`.trim() || "Web Prospect";

  // 3. Search for Candidate Active Leads
  const candidates = await findCandidateLeadsByContact({
    normalizedPhone,
    normalizedEmail,
  }, tx);

  const phoneMatches = normalizedPhone
    ? candidates.filter((c) => c.normalizedPhone === normalizedPhone)
    : [];
  const emailMatches = normalizedEmail
    ? candidates.filter((c) => c.normalizedEmail === normalizedEmail)
    : [];

  let result = null;

  // ── Scenario A: Exact match on BOTH phone and email (Strongest deterministic match)
  const exactMatch = candidates.find(
    (c) =>
      c.normalizedPhone &&
      c.normalizedEmail &&
      c.normalizedPhone === normalizedPhone &&
      c.normalizedEmail === normalizedEmail
  );

  if (exactMatch) {
    // Auto-associate to existing canonical lead
    const createdEnquiry = await insertEnquiryWithCrmFields({
      ...enquiryData,
      leadId: exactMatch.id,
      normalizedPhone,
      normalizedEmail,
      processingStatus: "associated",
      processedAt: new Date(),
    }, tx);

    // Touch lead updatedAt
    await updateLead(exactMatch.id, {}, tx);

    await recordAuditEvent({
      action: "ENQUIRY_AUTO_ASSOCIATED",
      entityType: "lead",
      entityId: exactMatch.id,
      reason: "Exact phone and email matched existing lead",
      afterSnapshot: {
        enquiryId: createdEnquiry.id,
        channel,
      },
    }, tx);

    result = {
      enquiry: createdEnquiry,
      leadId: exactMatch.id,
      isNewLead: false,
      duplicateStatus: "none",
    };
  } else if (phoneMatches.length === 0 && emailMatches.length === 0) {
    // ── Scenario B: No match on either phone or email (Create new canonical lead)
    const newLead = await insertLead({
      fullName,
      normalizedPhone,
      normalizedEmail,
      status: "new",
    }, tx);

    const createdEnquiry = await insertEnquiryWithCrmFields({
      ...enquiryData,
      leadId: newLead.id,
      normalizedPhone,
      normalizedEmail,
      processingStatus: "associated",
      processedAt: new Date(),
    }, tx);

    await recordAuditEvent({
      action: "LEAD_CREATED",
      entityType: "lead",
      entityId: newLead.id,
      reason: `Intake from ${channel} submission`,
      afterSnapshot: {
        lead: newLead,
        enquiryId: createdEnquiry.id,
      },
    }, tx);

    result = {
      enquiry: createdEnquiry,
      leadId: newLead.id,
      isNewLead: true,
      duplicateStatus: "none",
    };
  } else if (
    phoneMatches.length > 0 &&
    emailMatches.length > 0 &&
    phoneMatches[0].id !== emailMatches[0].id
  ) {
    // ── Scenario C: High-risk collision (Phone matches Lead A, Email matches Lead B)
    const createdEnquiry = await insertEnquiryWithCrmFields({
      ...enquiryData,
      leadId: null, // do not link to either without human review
      normalizedPhone,
      normalizedEmail,
      processingStatus: "needs_review",
      processedAt: new Date(),
    }, tx);

    const review = await insertDuplicateReview({
      enquiryId: createdEnquiry.id,
      candidateLeadId: phoneMatches[0].id,
      confidenceCategory: "high",
      matchingEvidence: {
        conflictType: "phone_email_split",
        phoneMatchLeadId: phoneMatches[0].id,
        phoneMatchLeadName: phoneMatches[0].fullName,
        emailMatchLeadId: emailMatches[0].id,
        emailMatchLeadName: emailMatches[0].fullName,
        submittedPhone: normalizedPhone,
        submittedEmail: normalizedEmail,
      },
      status: "pending",
    }, tx);

    await recordAuditEvent({
      action: "DUPLICATE_COLLISION_FLAGGED",
      entityType: "lead",
      entityId: phoneMatches[0].id,
      reason: "Submitted phone and email point to different leads",
      afterSnapshot: {
        reviewId: review.id,
        enquiryId: createdEnquiry.id,
      },
    }, tx);

    result = {
      enquiry: createdEnquiry,
      leadId: null,
      isNewLead: false,
      duplicateStatus: "collision_review_required",
      reviewId: review.id,
    };
  } else {
    // ── Scenario D: Single-field match (Phone matches OR Email matches, but other field is missing or differs)
    const candidate = phoneMatches[0] || emailMatches[0];

    const createdEnquiry = await insertEnquiryWithCrmFields({
      ...enquiryData,
      leadId: null,
      normalizedPhone,
      normalizedEmail,
      processingStatus: "needs_review",
      processedAt: new Date(),
    }, tx);

    const matchedField = phoneMatches.length > 0 ? "phone" : "email";

    const review = await insertDuplicateReview({
      enquiryId: createdEnquiry.id,
      candidateLeadId: candidate.id,
      confidenceCategory: "medium",
      matchingEvidence: {
        matchType: `${matchedField}_only`,
        matchedField,
        candidateName: candidate.fullName,
        submittedName: fullName,
        candidatePhone: candidate.normalizedPhone,
        candidateEmail: candidate.normalizedEmail,
        submittedPhone: normalizedPhone,
        submittedEmail: normalizedEmail,
      },
      status: "pending",
    }, tx);

    await recordAuditEvent({
      action: "DUPLICATE_CANDIDATE_FLAGGED",
      entityType: "lead",
      entityId: candidate.id,
      reason: `Single contact field (${matchedField}) matched existing lead`,
      afterSnapshot: {
        reviewId: review.id,
        enquiryId: createdEnquiry.id,
      },
    }, tx);

    result = {
      enquiry: createdEnquiry,
      leadId: null,
      isNewLead: false,
      duplicateStatus: "needs_review",
      reviewId: review.id,
    };
  }

  // 4. Save Idempotency Result if requested
  if (idempotencyKey && requestHash) {
    await saveIdempotencyRecord({
      scope: "intake",
      idempotencyKey,
      requestHash,
      resourceType: "enquiry",
      resourceId: result.enquiry?.id,
      responseStatus: 201,
      responseSnapshot: result,
    }, tx);
  }

  return result;
}

/**
 * Get duplicate reviews for manager queue
 */
export async function getDuplicateReviewsService({ status = "pending" } = {}) {
  return await findDuplicateReviews({ status });
}

/**
 * Resolve duplicate review case
 */
export async function resolveDuplicateReviewService(reviewId, resolution, actorUserId) {
  const { decision, reason = "Manual review decision" } = resolution;
  if (!["confirm_same", "confirm_separate"].includes(decision)) {
    throw new Error("Choose an existing lead or create a separate lead");
  }
  return db.transaction(async tx => {
    const [review] = await tx.select().from(leadDuplicateReviews)
      .where(eq(leadDuplicateReviews.id, reviewId)).for("update");
    if (!review || !["pending", "in_review"].includes(review.status)) {
      throw new Error("Review missing or already resolved");
    }
    const [submission] = await tx.select().from(enquiries)
      .where(eq(enquiries.id, review.enquiryId)).for("update");
    if (!submission || submission.processingStatus !== "needs_review") {
      throw new Error("Submission is no longer pending review");
    }

    const same = decision === "confirm_same";
    let leadId;
    if (same) {
      const evidence = review.matchingEvidence;
      if (evidence.conflictType === "phone_email_split" && !resolution.leadId) {
        throw new Error("Select the matching lead for this split contact");
      }
      leadId = resolution.leadId || review.candidateLeadId;
      if (![review.candidateLeadId, evidence.emailMatchLeadId].includes(leadId)) {
        throw new Error("Invalid lead selection");
      }
      const [candidate] = await tx.select().from(leads).where(eq(leads.id, leadId)).for("update");
      if (!candidate || candidate.mergedIntoLeadId ||
          !((submission.normalizedEmail && candidate.normalizedEmail === submission.normalizedEmail) ||
            (submission.normalizedPhone && candidate.normalizedPhone === submission.normalizedPhone))) {
        throw new Error("Lead no longer matches");
      }
    } else {
      const created = await insertLead({
        fullName: [submission.firstName, submission.lastName].filter(Boolean).join(" "),
        normalizedPhone: submission.normalizedPhone, normalizedEmail: submission.normalizedEmail,
      }, tx);
      leadId = created.id;
    }
    const status = same ? "resolved_existing_lead" : "resolved_new_lead";
    const now = new Date();
    await tx.update(enquiries).set({ leadId, processingStatus: "associated", processedAt: now })
      .where(eq(enquiries.id, submission.id));
    await tx.update(leadDuplicateReviews).set({
      status, resolvedByUserId: actorUserId, resolutionReason: reason,
      resolvedAt: now, updatedAt: now, version: review.version + 1,
    }).where(eq(leadDuplicateReviews.id, reviewId));
    await recordAuditEvent({
      actorUserId, action: same ? "DUPLICATE_CONFIRMED_SAME" : "DUPLICATE_CONFIRMED_SEPARATE",
      entityType: "lead", entityId: leadId, reason,
      afterSnapshot: { reviewId, enquiryId: submission.id, leadId },
    }, tx);
    return { success: true, status, leadId };
  });
}
