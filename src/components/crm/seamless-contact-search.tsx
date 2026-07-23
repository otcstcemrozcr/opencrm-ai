"use client";

import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";
import { Loader2, Search, UserPlus } from "lucide-react";
import {
  importSeamlessLeadAction,
  searchSeamlessAction,
  type SeamlessImportState,
  type SeamlessSearchState,
} from "@/server/actions/seamless";
import type { SeamlessContact } from "@/server/integrations/seamless";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const initialSearchState: SeamlessSearchState = {};

function ImportSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" disabled={pending}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
      Add lead
    </Button>
  );
}

function SearchSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
      {pending ? "Searching…" : "Search Seamless"}
    </Button>
  );
}

function ImportLeadButton({ contact }: { contact: SeamlessContact }) {
  const [state, action] = useFormState<SeamlessImportState, FormData>(
    importSeamlessLeadAction,
    {}
  );

  if (state.importedId) {
    return (
      <Link
        href={`/leads/${state.importedId}`}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        View lead
      </Link>
    );
  }

  return (
    <form action={action} className="space-y-1 text-right">
      <input type="hidden" name="searchResultId" value={contact.searchResultId} />
      <input type="hidden" name="name" value={contact.name} />
      <input type="hidden" name="company" value={contact.company} />
      <input type="hidden" name="title" value={contact.title ?? ""} />
      <input type="hidden" name="linkedin" value={contact.linkedin ?? ""} />
      <input type="hidden" name="industry" value={contact.industries[0] ?? ""} />
      <ImportSubmitButton />
      {state.error && <p className="max-w-52 text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

export function SeamlessContactSearch() {
  const [state, action] = useFormState(
    searchSeamlessAction,
    initialSearchState
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Search filters</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={action} className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <div className="space-y-2">
              <Label htmlFor="companyName">Company</Label>
              <Input id="companyName" name="companyName" placeholder="Acme" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="companyDomain">Domain</Label>
              <Input id="companyDomain" name="companyDomain" placeholder="acme.com" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="jobTitle">Job title</Label>
              <Input id="jobTitle" name="jobTitle" placeholder="Sales Director" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="country">Country</Label>
              <Input id="country" name="country" placeholder="Turkey" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="seniority">Seniority</Label>
              <Select id="seniority" name="seniority" defaultValue="">
                <option value="">Any</option>
                <option value="C-Level">C-Level</option>
                <option value="VP">VP</option>
                <option value="Director">Director</option>
                <option value="Manager">Manager</option>
              </Select>
            </div>
            <div className="md:col-span-2 xl:col-span-5 flex items-center gap-3">
              <SearchSubmitButton />
              <span className="text-xs text-muted-foreground">
                Returns up to 10 results. Search uses Seamless Universal Credits.
              </span>
            </div>
          </form>
          {state.error && <p className="mt-4 text-sm text-destructive">{state.error}</p>}
        </CardContent>
      </Card>

      {state.contacts && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Contacts</CardTitle>
              <p className="text-xs text-muted-foreground">
                {state.total ?? state.contacts.length} matches
                {state.creditsRemaining !== null && state.creditsRemaining !== undefined
                  ? ` · ${state.creditsRemaining} credits remaining`
                  : ""}
              </p>
            </div>
          </CardHeader>
          <CardContent>
            {state.contacts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No matching contacts found.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Contact</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Company profile</TableHead>
                    <TableHead className="text-right">CRM</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.contacts.map((contact) => (
                    <TableRow key={contact.searchResultId}>
                      <TableCell>
                        <div className="font-medium">{contact.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {[contact.title, contact.seniority].filter(Boolean).join(" · ") || "—"}
                        </div>
                        {contact.linkedin && (
                          <a
                            href={contact.linkedin}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-accent hover:underline"
                          >
                            LinkedIn
                          </a>
                        )}
                      </TableCell>
                      <TableCell>
                        <div>{contact.company}</div>
                        <div className="text-xs text-muted-foreground">{contact.domain ?? "—"}</div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {[contact.city, contact.state, contact.country].filter(Boolean).join(", ") || "—"}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{contact.industries[0] ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">
                          {[contact.employeeSizeRange, contact.companyRevenue]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <ImportLeadButton contact={contact} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
