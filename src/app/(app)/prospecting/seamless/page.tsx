import { requireUser, canWrite } from "@/server/auth/require-user";
import { isSeamlessConfigured } from "@/server/integrations/seamless";
import { PageHeader } from "@/components/crm/page-header";
import { SeamlessContactSearch } from "@/components/crm/seamless-contact-search";
import { Card, CardContent } from "@/components/ui/card";

export default async function SeamlessProspectingPage() {
  const user = await requireUser();
  const writable = canWrite(user.role);
  const configured = isSeamlessConfigured();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Seamless Contacts"
        description="Find B2B contacts in Seamless.AI and add selected prospects to Leads."
      />

      {!configured ? (
        <Card>
          <CardContent className="py-6">
            <p className="font-medium">Seamless is not connected yet.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Add a Public API key as SEAMLESS_API_KEY, then redeploy the application.
            </p>
          </CardContent>
        </Card>
      ) : !writable ? (
        <Card>
          <CardContent className="py-6 text-sm text-muted-foreground">
            Your role is read-only. Ask an administrator for write access to use prospecting.
          </CardContent>
        </Card>
      ) : (
        <SeamlessContactSearch />
      )}
    </div>
  );
}
