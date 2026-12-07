import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { requireBearerAuth } from "@/lib/auth";
import { scopeApps, applicationFilter } from "@/lib/access";
import { staleThresholdIso } from "@/lib/autogenClaim";

const MAX_CANDIDATES = 200;

/**
 * Tab 2 (Applications) candidate list for the AutoGen extension: applications that
 * still need a resume generated - `status IN ('pending','failed')`, plus any
 * abandoned `generating` claim (older than the stale threshold: the window that
 * claimed it stopped, crashed or was reloaded without releasing it) - newest
 * first, joined to their template's name so the panel can show it and flag rows
 * with no template assigned (those can't be generated and are disabled in the UI).
 * Abandoned claims are listed because claim-by-id already accepts them; leaving
 * them out made a stuck "generating" application impossible to re-run.
 *
 * `?bidderId=` hard-filters to applications created by that team_user, same
 * precedent as /api/applications' existing bidderId param; ignored for an
 * `assistant`-role caller, who's already always scoped to their own rows.
 */
export async function GET(request: NextRequest) {
  const session = await requireBearerAuth(request);
  if (!session) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const bidderId = request.nextUrl.searchParams.get("bidderId")?.trim() || "";

  let query = supabase
    .from("applications")
    .select(
      "id, seq, role, company_name, status, created_at, created_by, template_id, error_message, docx_templates(name), creator:team_users!created_by(name)"
    )
    .or(`status.in.(pending,failed),and(status.eq.generating,autogen_claimed_at.lt.${staleThresholdIso()})`)
    .order("created_at", { ascending: false })
    .limit(MAX_CANDIDATES);

  query = scopeApps(query, await applicationFilter(session));
  if (session.role !== "assistant" && bidderId) query = query.eq("created_by", bidderId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ message: error.message }, { status: 500 });

  const applications = (data ?? []).map(({ docx_templates, creator, ...rest }) => ({
    ...rest,
    template_name: (docx_templates as unknown as { name: string } | null)?.name ?? null,
    bidder_name: (creator as unknown as { name: string } | null)?.name ?? null,
  }));

  return NextResponse.json({ applications });
}
