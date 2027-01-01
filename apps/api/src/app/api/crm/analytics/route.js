import { db } from "@repo/db";
import {
  leads,
  students,
  payments,
  users,
  counsellingSessions,
  followUps,
  batches,
} from "@repo/db/schema";
import { eq, and, gte, isNull, ilike, sql, inArray } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { canAccessCrm } from "@/modules/crm/crm.permissions";
import { success, error } from "@/utils/response";

const SOURCE_LABELS = {
  website_organic: "Organic Website / SEO",
  website_campaign: "Website Campaign / Ads",
  bulk_upload: "Bulk CSV Import",
  walk_in: "Direct Walk-in / Campus",
  manual: "Manual / Direct Entry",
  referral: "Student / Partner Referral",
  gsm_call_in: "Inbound Call",
};

const AVATAR_GRADIENTS = [
  "from-[#D97706] to-[#F59E0B]",
  "from-[#2E7559] to-[#489977]",
  "from-[#B07238] to-[#d68e4c]",
  "from-[#4A6D7C] to-[#62929E]",
  "from-[#57686A] to-[#7e939a]",
];

function getRangeStart(timeRange) {
  const now = new Date();
  switch (timeRange) {
    case "today": {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return start;
    }
    case "week":
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    case "month":
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    case "quarter":
      return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    case "ytd":
      return new Date(now.getFullYear(), 0, 1);
    case "all":
    default:
      return null;
  }
}

function formatINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(num));
}

function calcDrop(prevCount, currCount) {
  if (!prevCount || prevCount <= 0 || currCount > prevCount) return null;
  const pct = Math.round(((prevCount - currCount) / prevCount) * 1000) / 10;
  return `${pct}% drop`;
}

/**
 * GET /api/crm/analytics
 * Executive Sales Reports & Funnel Conversion MIS API backed by live SQL aggregations
 */
async function getAnalyticsHandler(req, { ctx }) {
  try {
    const { searchParams } = new URL(req.url);
    const timeRange = searchParams.get("timeRange") || "all";
    const rawCourse = searchParams.get("course")?.trim() || "";
    const courseFilter =
      rawCourse && rawCourse.toLowerCase() !== "all" && rawCourse.toLowerCase() !== "all courses"
        ? rawCourse
        : null;
    const coursePattern = courseFilter ? `%${courseFilter}%` : null;
    const rangeStart = getRangeStart(timeRange);

    const leadConds = [isNull(leads.mergedIntoLeadId)];
    if (rangeStart) leadConds.push(gte(leads.createdAt, rangeStart));
    if (coursePattern) {
      leadConds.push(
        sql`coalesce(
          to_jsonb(${leads})->>'enquiry_course',
          nullif(to_jsonb(${leads})->>'program_interest', 'not_specified'),
          ''
        ) ilike ${coursePattern}`
      );
    }

    const studentConds = [];
    if (rangeStart) studentConds.push(gte(students.createdAt, rangeStart));
    if (coursePattern) studentConds.push(ilike(students.courseName, coursePattern));

    const paymentConds = [];
    if (rangeStart) paymentConds.push(gte(payments.createdAt, rangeStart));
    if (coursePattern) paymentConds.push(ilike(students.courseName, coursePattern));

    const counsellingConds = [];
    if (rangeStart) counsellingConds.push(gte(counsellingSessions.createdAt, rangeStart));
    if (coursePattern) {
      counsellingConds.push(ilike(counsellingSessions.courseInterest, coursePattern));
    }

    const followUpConds = [];
    if (rangeStart) followUpConds.push(gte(followUps.contactedAt, rangeStart));

    const batchConds = [];
    if (coursePattern) batchConds.push(ilike(batches.courseName, coursePattern));

    const [
      [leadAgg],
      [counsellingAgg],
      [studentAgg],
      [paymentAgg],
      sourceRows,
      campaignRows,
      staffRows,
      enrollByStaffRows,
      payByStaffRows,
      counsellingByStaffRows,
      dialsByStaffRows,
      batchRows,
      studentBatchRows,
      distinctBatchCourses,
      distinctStudentCourses,
    ] = await Promise.all([
      db
        .select({
          totalLeads: sql`count(*)::int`,
          contactedLeads: sql`count(*) filter (where ${leads.status}::text in (
            'contacted', 'interested', 'follow_up', 'callback_scheduled', 'visit_scheduled',
            'visited', 'counselling_scheduled', 'counselled', 'qualified', 'negotiation',
            'documents_pending', 'enrolled', 'converted'
          ))::int`,
          qualifiedLeads: sql`count(*) filter (where ${leads.status}::text in (
            'interested', 'visit_scheduled', 'visited', 'counselling_scheduled',
            'counselled', 'qualified', 'negotiation', 'documents_pending', 'enrolled', 'converted'
          ))::int`,
          convertedLeads: sql`count(*) filter (where ${leads.convertedStudentId} is not null or ${leads.status}::text in ('enrolled', 'converted'))::int`,
          avgTurnaroundDays: sql`avg(extract(epoch from (${leads.convertedAt} - ${leads.createdAt})) / 86400.0) filter (where ${leads.convertedAt} is not null)`,
        })
        .from(leads)
        .where(and(...leadConds)),

      db
        .select({ totalSessions: sql`count(*)::int` })
        .from(counsellingSessions)
        .where(counsellingConds.length ? and(...counsellingConds) : undefined),

      db
        .select({
          enrolledStudents: sql`count(*)::int`,
          grossTuition: sql`coalesce(sum(${students.finalFee}), 0)::bigint`,
        })
        .from(students)
        .where(studentConds.length ? and(...studentConds) : undefined),

      db
        .select({
          collectedRevenue: sql`coalesce(sum(${payments.amount}), 0)::bigint`,
        })
        .from(payments)
        .innerJoin(students, eq(payments.studentId, students.id))
        .where(paymentConds.length ? and(...paymentConds) : undefined),

      db
        .select({
          source: sql`coalesce(nullif(to_jsonb(${leads})->>'source', ''), 'manual')`,
          leadCount: sql`count(*)::int`,
          admissions: sql`count(*) filter (where ${leads.convertedStudentId} is not null or ${leads.status}::text in ('enrolled', 'converted'))::int`,
        })
        .from(leads)
        .where(and(...leadConds))
        .groupBy(sql`coalesce(nullif(to_jsonb(${leads})->>'source', ''), 'manual')`)
        .orderBy(sql`count(*) desc`),

      db
        .execute(
          sql`select coalesce(sum(budget), 0)::bigint as "totalBudget" from campaigns`
        )
        .then((res) => res?.rows || [])
        .catch(() => []),

      db
        .select({
          id: users.id,
          name: users.name,
          role: users.role,
          team: users.team,
        })
        .from(users)
        .where(sql`${users.role} in ('ADMIN', 'MANAGER', 'SALES')`)
        .limit(25),

      db
        .select({
          userId: students.assignedTo,
          enrollments: sql`count(*)::int`,
        })
        .from(students)
        .where(
          studentConds.length
            ? and(sql`${students.assignedTo} is not null`, ...studentConds)
            : sql`${students.assignedTo} is not null`
        )
        .groupBy(students.assignedTo),

      db
        .select({
          userId: students.assignedTo,
          revenue: sql`coalesce(sum(${payments.amount}), 0)::bigint`,
        })
        .from(payments)
        .innerJoin(students, eq(payments.studentId, students.id))
        .where(
          paymentConds.length
            ? and(sql`${students.assignedTo} is not null`, ...paymentConds)
            : sql`${students.assignedTo} is not null`
        )
        .groupBy(students.assignedTo),

      db
        .select({
          userId: counsellingSessions.counselorId,
          sessions: sql`count(*)::int`,
        })
        .from(counsellingSessions)
        .where(counsellingConds.length ? and(...counsellingConds) : undefined)
        .groupBy(counsellingSessions.counselorId),

      db
        .select({
          userId: followUps.telecallerId,
          dials: sql`count(*)::int`,
        })
        .from(followUps)
        .where(followUpConds.length ? and(...followUpConds) : undefined)
        .groupBy(followUps.telecallerId),

      db
        .select({
          id: batches.id,
          name: batches.name,
          courseName: batches.courseName,
          status: batches.status,
          startDate: batches.startDate,
        })
        .from(batches)
        .where(batchConds.length ? and(...batchConds) : undefined),

      db
        .select({
          batchId: students.batchId,
          batchName: students.batchName,
          enrolled: sql`count(*)::int`,
          revenue: sql`coalesce(sum(${students.finalFee}), 0)::bigint`,
        })
        .from(students)
        .where(studentConds.length ? and(...studentConds) : undefined)
        .groupBy(students.batchId, students.batchName),

      db
        .selectDistinct({ courseName: batches.courseName })
        .from(batches)
        .where(sql`${batches.courseName} is not null and trim(${batches.courseName}) <> ''`),

      db
        .selectDistinct({ courseName: students.courseName })
        .from(students)
        .where(sql`${students.courseName} is not null and trim(${students.courseName}) <> ''`),
    ]);

    const totalLeads = Number(leadAgg?.totalLeads || 0);
    const contactedLeads = Number(leadAgg?.contactedLeads || 0);
    const qualifiedLeads = Number(leadAgg?.qualifiedLeads || 0);
    const counsellingConducted = Number(counsellingAgg?.totalSessions || 0);
    const enrolledStudents = Number(studentAgg?.enrolledStudents || 0);
    const grossTuition = Number(studentAgg?.grossTuition || 0);
    const collectedRevenue = Number(paymentAgg?.collectedRevenue || 0);
    const outstandingBalance = Math.max(0, grossTuition - collectedRevenue);

    const feeCollectedPct =
      grossTuition > 0
        ? Math.min(100, Math.round((collectedRevenue / grossTuition) * 1000) / 10)
        : 0;
    const balanceDuePct =
      grossTuition > 0
        ? Math.max(0, Math.round((100 - feeCollectedPct) * 10) / 10)
        : 0;

    const conversionRateNum =
      totalLeads > 0 ? Math.round((enrolledStudents / totalLeads) * 1000) / 10 : null;

    const totalBudget = Number(campaignRows?.[0]?.totalBudget || 0);
    const blendedCAC =
      totalBudget > 0 && enrolledStudents > 0
        ? formatINR(totalBudget / enrolledStudents)
        : "—";

    const rawTurnaround = leadAgg?.avgTurnaroundDays;
    const turnaroundDays =
      rawTurnaround !== null && rawTurnaround !== undefined && Number.isFinite(Number(rawTurnaround))
        ? Math.round(Number(rawTurnaround) * 10) / 10
        : null;

    const stagePct = (val) =>
      totalLeads > 0 ? Math.round((val / totalLeads) * 1000) / 10 : 0;

    const funnel = [
      {
        stage: "Total Leads Captured",
        count: totalLeads,
        pct: totalLeads > 0 ? 100 : 0,
        drop: null,
        description: "Non-merged leads registered in CRM pipeline",
      },
      {
        stage: "Tele-Contacted Prospects",
        count: contactedLeads,
        pct: stagePct(contactedLeads),
        drop: calcDrop(totalLeads, contactedLeads),
        description: "Leads progressed past initial contact stage",
      },
      {
        stage: "Qualified & Interested",
        count: qualifiedLeads,
        pct: stagePct(qualifiedLeads),
        drop: calcDrop(contactedLeads, qualifiedLeads),
        description: "Interested, scheduled, qualified, or further in pipeline",
      },
      {
        stage: "Counselling Sessions Logged",
        count: counsellingConducted,
        pct: stagePct(counsellingConducted),
        drop: calcDrop(qualifiedLeads, counsellingConducted),
        description: "Recorded counselling sessions across advisors",
      },
      {
        stage: "Confirmed Admissions",
        count: enrolledStudents,
        pct: stagePct(enrolledStudents),
        drop: calcDrop(counsellingConducted, enrolledStudents),
        description: "Students officially enrolled in tuition ledger",
      },
    ];

    const enrollMap = Object.fromEntries(
      enrollByStaffRows.map((r) => [r.userId, Number(r.enrollments || 0)])
    );
    const payMap = Object.fromEntries(
      payByStaffRows.map((r) => [r.userId, Number(r.revenue || 0)])
    );
    const sessionMap = Object.fromEntries(
      counsellingByStaffRows.map((r) => [r.userId, Number(r.sessions || 0)])
    );
    const dialsMap = Object.fromEntries(
      dialsByStaffRows.map((r) => [r.userId, Number(r.dials || 0)])
    );

    const leaderboard = staffRows
      .map((u, idx) => {
        const enrollments = enrollMap[u.id] || 0;
        const revenueNum = payMap[u.id] || 0;
        const counselling = sessionMap[u.id] || 0;
        const dials = dialsMap[u.id] || 0;
        return {
          id: u.id,
          name: u.name || "Team Member",
          role: u.team ? `${u.role} • ${u.team}` : u.role || "CRM Staff",
          enrollments,
          counselling,
          dials,
          revenueNum,
          revenueGenerated: formatINR(revenueNum),
          sharePct:
            enrolledStudents > 0
              ? Math.round((enrollments / enrolledStudents) * 100)
              : 0,
          badge:
            enrollments > 0
              ? "Active Closer"
              : counselling > 0
              ? "Counsellor"
              : dials > 0
              ? "Telecaller"
              : "Staff",
          avatar: (u.name || "U").charAt(0).toUpperCase(),
          avatarColor: AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length],
        };
      })
      .filter((r) => r.enrollments > 0 || r.counselling > 0 || r.dials > 0 || r.revenueNum > 0)
      .sort(
        (a, b) =>
          b.enrollments - a.enrollments ||
          b.revenueNum - a.revenueNum ||
          b.counselling - a.counselling ||
          b.dials - a.dials
      );

    const channels = sourceRows.map((row) => {
      const leadCount = Number(row.leadCount || 0);
      const admissions = Number(row.admissions || 0);
      const conv =
        leadCount > 0 ? `${((admissions / leadCount) * 100).toFixed(1)}%` : "0.0%";
      return {
        name: SOURCE_LABELS[row.source] || row.source,
        leads: leadCount,
        spend: "—",
        admissions,
        cpa: "—",
        conversionRate: conv,
        roas: "—",
      };
    });

    const statsByBatchId = {};
    const statsByBatchName = {};
    for (const row of studentBatchRows) {
      if (row.batchId) {
        if (!statsByBatchId[row.batchId]) {
          statsByBatchId[row.batchId] = { enrolled: 0, revenue: 0 };
        }
        statsByBatchId[row.batchId].enrolled += Number(row.enrolled || 0);
        statsByBatchId[row.batchId].revenue += Number(row.revenue || 0);
      }
      if (row.batchName) {
        const key = row.batchName.trim().toLowerCase();
        if (!statsByBatchName[key]) {
          statsByBatchName[key] = { enrolled: 0, revenue: 0 };
        }
        statsByBatchName[key].enrolled += Number(row.enrolled || 0);
        statsByBatchName[key].revenue += Number(row.revenue || 0);
      }
    }

    const cohorts = batchRows
      .map((b) => {
        const idStat = statsByBatchId[b.id];
        const nameStat = b.name ? statsByBatchName[b.name.trim().toLowerCase()] : null;
        const enrolled = idStat ? idStat.enrolled : nameStat?.enrolled || 0;
        const revenueNum = idStat ? idStat.revenue : nameStat?.revenue || 0;
        return {
          id: b.id,
          name: b.name,
          courseName: b.courseName,
          enrolled,
          revenue: formatINR(revenueNum),
          revenueNum,
          status: b.status || "active",
        };
      })
      .sort((a, b) => b.enrolled - a.enrolled || b.revenueNum - a.revenueNum);

    const availableCourses = Array.from(
      new Set([
        ...distinctBatchCourses.map((c) => c.courseName.trim()),
        ...distinctStudentCourses.map((c) => c.courseName.trim()),
      ])
    ).sort((a, b) => a.localeCompare(b));

    const totalDials = dialsByStaffRows.reduce((s, r) => s + Number(r.dials || 0), 0);
    const aiInsights = [];
    if (totalLeads > 0) {
      aiInsights.push(
        `${totalLeads} active leads captured with ${contactedLeads} progressed past initial contact (${stagePct(contactedLeads)}% contact coverage).`
      );
    } else {
      aiInsights.push("No leads recorded in the selected time range and course filter.");
    }
    if (sourceRows.length > 0) {
      const topSource = sourceRows[0];
      aiInsights.push(
        `Top acquisition source is ${SOURCE_LABELS[topSource.source] || topSource.source} contributing ${topSource.leadCount} leads.`
      );
    }
    if (grossTuition > 0) {
      aiInsights.push(
        `${formatINR(collectedRevenue)} collected out of ${formatINR(grossTuition)} gross tuition (${feeCollectedPct}% realization, ${formatINR(outstandingBalance)} pending).`
      );
    }
    if (leaderboard.length > 0) {
      const topRep = leaderboard[0];
      aiInsights.push(
        `${topRep.name} leads this period with ${topRep.enrollments} enrollments, ${topRep.counselling} counselling sessions, and ${topRep.dials} dials.`
      );
    }

    return Response.json(
      success(
        {
          timeRange,
          course: courseFilter || "all",
          availableCourses,
          summary: {
            grossTuition: formatINR(grossTuition),
            collectedRevenue: formatINR(collectedRevenue),
            outstandingBalance: formatINR(outstandingBalance),
            pctAchieved: feeCollectedPct,
            enrolledCount: enrolledStudents,
            totalLeadsCount: totalLeads,
            counsellingCount: counsellingConducted,
            totalDialsCount: totalDials,
            conversionRate: conversionRateNum !== null ? `${conversionRateNum}%` : "N/A",
            blendedCAC,
            turnaroundDays,
            feeCollectedPct,
            balanceDuePct,
          },
          funnel,
          leaderboard,
          channels,
          cohorts,
          aiInsights,
        },
        "Executive Analytics report compiled successfully"
      )
    );
  } catch (err) {
    ctx.error?.("CRM_ANALYTICS_FAILED", { error: err.message });
    return Response.json(error(err.message || "Failed to generate analytics"), {
      status: 500,
    });
  }
}

export const GET = createProtectedRoute(getAnalyticsHandler, {
  policy: canAccessCrm,
});
