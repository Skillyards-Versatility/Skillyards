import { cache } from "react";
import { sanityClient } from "@/lib/sanity/client";
import {
  PROGRAM_INFOS_QUERY,
  PLACEMENT_OUTCOMES_QUERY,
  STUDENT_TESTIMONIALS_QUERY,
} from "@/lib/sanity/queries";

export const getProgramInfoMap = cache(async () => {
  try {
    const docs = await sanityClient.fetch(
      PROGRAM_INFOS_QUERY,
      {},
      { next: { revalidate: 3600 } },
    );
    const map = {};
    for (const doc of docs || []) {
      if (doc?.programKey) {
        map[doc.programKey] = doc;
      }
    }
    return map;
  } catch (err) {
    console.error("Failed to fetch programInfo from Sanity:", err);
    return {};
  }
});

export const getPlacementOutcome = cache(async (key = "default") => {
  try {
    const docs = await sanityClient.fetch(
      PLACEMENT_OUTCOMES_QUERY,
      {},
      { next: { revalidate: 3600 } },
    );
    if (!Array.isArray(docs) || docs.length === 0) return null;
    return (
      docs.find((d) => d.key === key) ||
      docs.find((d) => d.key === "default") ||
      null
    );
  } catch (err) {
    console.error("Failed to fetch placementOutcome from Sanity:", err);
    return null;
  }
});

export const getStudentTestimonials = cache(async () => {
  try {
    const docs = await sanityClient.fetch(
      STUDENT_TESTIMONIALS_QUERY,
      {},
      { next: { revalidate: 3600 } },
    );
    return Array.isArray(docs) ? docs : [];
  } catch (err) {
    console.error("Failed to fetch studentTestimonial from Sanity:", err);
    return [];
  }
});
