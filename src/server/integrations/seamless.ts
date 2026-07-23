import "server-only";

const SEAMLESS_CONTACT_SEARCH_URL =
  "https://api.seamless.ai/api/client/v1/search/contacts";

export type SeamlessContactSearchInput = {
  companyName?: string;
  companyDomain?: string;
  jobTitle?: string;
  country?: string;
  seniority?: string;
  limit?: number;
};

export type SeamlessContact = {
  searchResultId: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  company: string;
  title: string | null;
  department: string | null;
  seniority: string | null;
  domain: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  linkedin: string | null;
  industries: string[];
  employeeSizeRange: string | null;
  companyRevenue: string | null;
};

export type SeamlessSearchResult =
  | { configured: false }
  | { configured: true; ok: false; error: string }
  | {
      configured: true;
      ok: true;
      contacts: SeamlessContact[];
      total: number;
      hasMore: boolean;
      nextToken: string | null;
      creditsRemaining: number | null;
    };

type ApiContact = Record<string, unknown>;

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function parseContact(value: ApiContact): SeamlessContact | null {
  const searchResultId = stringValue(value.searchResultId);
  const name = stringValue(value.name);
  const company = stringValue(value.company);
  if (!searchResultId || !name || !company) return null;

  return {
    searchResultId,
    name,
    firstName: stringValue(value.firstName),
    lastName: stringValue(value.lastName),
    company,
    title: stringValue(value.title),
    department: stringValue(value.department),
    seniority: stringValue(value.seniority),
    domain: stringValue(value.domain),
    city: stringValue(value.city),
    state: stringValue(value.state),
    country: stringValue(value.country),
    linkedin: stringValue(value.liUrl),
    industries: Array.isArray(value.industries)
      ? value.industries.filter((item): item is string => typeof item === "string")
      : [],
    employeeSizeRange: stringValue(value.employeeSizeRange),
    companyRevenue: stringValue(value.companyRevenue),
  };
}

function values(value?: string): string[] | undefined {
  const normalized = value?.trim();
  return normalized ? [normalized] : undefined;
}

export function isSeamlessConfigured(): boolean {
  return Boolean(process.env.SEAMLESS_API_KEY);
}

export async function searchSeamlessContacts(
  input: SeamlessContactSearchInput
): Promise<SeamlessSearchResult> {
  const key = process.env.SEAMLESS_API_KEY;
  if (!key) return { configured: false };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    const response = await fetch(SEAMLESS_CONTACT_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Token: key,
      },
      body: JSON.stringify({
        nextToken: null,
        limit: Math.min(Math.max(input.limit ?? 10, 1), 10),
        companyName: values(input.companyName),
        companyDomain: values(input.companyDomain),
        jobTitle: values(input.jobTitle),
        contactCountry: values(input.country),
        seniority: values(input.seniority),
        locationType: "bothOR",
      }),
      cache: "no-store",
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => null)) as
      | {
          data?: ApiContact[];
          supplementalData?: {
            total?: number;
            isMore?: boolean;
            nextToken?: string | null;
          };
          message?: string;
          msg?: string;
        }
      | null;

    if (!response.ok) {
      const fallback =
        response.status === 401
          ? "Seamless API key is invalid or inactive."
          : response.status === 422
            ? "Seamless credits are insufficient or Public API access is unavailable."
            : response.status === 429
              ? "Seamless rate limit was reached. Try again shortly."
              : `Seamless request failed (${response.status}).`;
      return {
        configured: true,
        ok: false,
        error: body?.message || body?.msg || fallback,
      };
    }

    const contacts = (body?.data ?? [])
      .map(parseContact)
      .filter((contact): contact is SeamlessContact => Boolean(contact));
    const creditsHeader = response.headers.get("x-publicapi-credits");
    const creditsRemaining =
      creditsHeader !== null && Number.isFinite(Number(creditsHeader))
        ? Number(creditsHeader)
        : null;

    return {
      configured: true,
      ok: true,
      contacts,
      total: body?.supplementalData?.total ?? contacts.length,
      hasMore: body?.supplementalData?.isMore ?? false,
      nextToken: body?.supplementalData?.nextToken ?? null,
      creditsRemaining,
    };
  } catch (error) {
    return {
      configured: true,
      ok: false,
      error:
        error instanceof Error && error.name === "AbortError"
          ? "Seamless request timed out."
          : "Seamless could not be reached.",
    };
  } finally {
    clearTimeout(timeout);
  }
}
