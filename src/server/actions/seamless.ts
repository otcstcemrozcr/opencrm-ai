"use server";

import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser, canWrite } from "@/server/auth/require-user";
import {
  searchSeamlessContacts,
  type SeamlessContact,
} from "@/server/integrations/seamless";
import { db } from "@/server/db/client";
import { leads } from "@/server/db/schema";
import { createLead } from "@/server/services/leads";
import { recomputeLeadScore } from "@/server/services/lead-score";
import { writeAudit } from "@/server/services/audit";

const optionalText = z.string().trim().max(200).optional();
const searchSchema = z
  .object({
    companyName: optionalText,
    companyDomain: optionalText,
    jobTitle: optionalText,
    country: optionalText,
    seniority: optionalText,
  })
  .refine(
    (value) =>
      Boolean(
        value.companyName ||
          value.companyDomain ||
          value.jobTitle ||
          value.country ||
          value.seniority
      ),
    "Add at least one search filter."
  );

export type SeamlessSearchState = {
  contacts?: SeamlessContact[];
  total?: number;
  creditsRemaining?: number | null;
  error?: string;
};

export async function searchSeamlessAction(
  _previous: SeamlessSearchState,
  formData: FormData
): Promise<SeamlessSearchState> {
  const user = await requireUser();
  if (!canWrite(user.role)) return { error: "You do not have permission to search." };

  const parsed = searchSchema.safeParse({
    companyName: formData.get("companyName") || undefined,
    companyDomain: formData.get("companyDomain") || undefined,
    jobTitle: formData.get("jobTitle") || undefined,
    country: formData.get("country") || undefined,
    seniority: formData.get("seniority") || undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid search." };
  }

  const result = await searchSeamlessContacts({ ...parsed.data, limit: 10 });
  if (!result.configured) {
    return { error: "Seamless isn't configured. Add SEAMLESS_API_KEY." };
  }
  if (!result.ok) return { error: result.error };

  return {
    contacts: result.contacts,
    total: result.total,
    creditsRemaining: result.creditsRemaining,
  };
}

const importSchema = z.object({
  searchResultId: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  company: z.string().trim().min(1).max(200),
  title: z.string().trim().max(200).optional(),
  linkedin: z.string().url().max(500).optional().or(z.literal("")),
  industry: z.string().trim().max(200).optional(),
});

export type SeamlessImportState = {
  importedId?: string;
  error?: string;
};

export async function importSeamlessLeadAction(
  _previous: SeamlessImportState,
  formData: FormData
): Promise<SeamlessImportState> {
  const user = await requireUser();
  if (!canWrite(user.role)) return { error: "You do not have permission to import leads." };

  const parsed = importSchema.safeParse({
    searchResultId: formData.get("searchResultId"),
    name: formData.get("name"),
    company: formData.get("company"),
    title: formData.get("title") || undefined,
    linkedin: formData.get("linkedin") || "",
    industry: formData.get("industry") || undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid contact." };
  }

  const duplicateConditions = [
    and(
      eq(leads.orgId, user.orgId),
      eq(leads.company, parsed.data.company),
      eq(leads.contactName, parsed.data.name)
    ),
  ];
  if (parsed.data.linkedin) {
    duplicateConditions.push(
      and(eq(leads.orgId, user.orgId), eq(leads.linkedin, parsed.data.linkedin))
    );
  }
  const [existing] = await db
    .select({ id: leads.id })
    .from(leads)
    .where(or(...duplicateConditions))
    .limit(1);
  if (existing) {
    return { error: "This Seamless contact already exists in Leads." };
  }

  const lead = await createLead(user.orgId, {
    company: parsed.data.company,
    contactName: parsed.data.name,
    linkedin: parsed.data.linkedin || null,
    industry: parsed.data.industry || null,
    source: "Seamless.AI",
    status: "new",
    ownerId: user.id,
  });
  await recomputeLeadScore(user.orgId, lead.id);
  await writeAudit({
    orgId: user.orgId,
    actorId: user.id,
    action: "create",
    entityType: "lead",
    entityId: lead.id,
    detail: {
      source: "Seamless.AI",
      seamlessSearchResultId: parsed.data.searchResultId,
      title: parsed.data.title || null,
    },
  });
  revalidatePath("/leads");
  return { importedId: lead.id };
}
