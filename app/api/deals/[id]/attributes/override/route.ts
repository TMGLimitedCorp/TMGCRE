import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { requireDealAccess } from "@/lib/dealAccess";
import { recordAuditLog } from "@/lib/auditLog";

// A human directly overriding a stated/derived/conflicting attribute value
// from the Overview tab -- distinct from the generic attributes PATCH on
// /api/deals/[id] (which sets locked=true too, but accepts no reason and
// logs only a blanket "deal.updated", not what changed). A reason is
// required here: it's what the attribute inspector's history and the IC
// memo footnotes actually show for why a number differs from what a
// document stated.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const access = await requireDealAccess(id);
  if (!access.ok) return access.response;
  const currentUser = access.user;

  const body = await req.json();
  const key = typeof body.key === "string" ? body.key.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!key || !("value" in body) || !reason) {
    return NextResponse.json({ error: "key, value, and a reason are all required" }, { status: 400 });
  }

  const [existing] = await query<{ value: unknown }>(`select value from deal_attributes where deal_id = $1 and key = $2`, [id, key]);

  await query(
    `insert into deal_attributes (deal_id, key, value, source, locked)
     values ($1, $2, $3, 'manual', true)
     on conflict (deal_id, key) do update set value = excluded.value, source = 'manual', locked = true, updated_at = now()`,
    [id, key, JSON.stringify(body.value)]
  );

  await recordAuditLog(currentUser, {
    dealId: id,
    action: "attribute.overridden",
    details: { key, oldValue: existing?.value ?? null, newValue: body.value, reason },
  });

  return NextResponse.json({ ok: true });
}
