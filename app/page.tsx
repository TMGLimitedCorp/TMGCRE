import { filterDealsByQuery, filterDealsByFacets, paginate } from "@/lib/dealSearch";
import { ASSET_CLASSES, STAGES, DEAL_CATEGORIES, titleCase } from "@/lib/dealConstants";
import { getCurrentUser } from "@/lib/session";
import {
  getPortfolioDeals,
  computePortfolioStats,
  sortPortfolioDeals,
  SORT_KEYS,
  type SortKey,
  type SortDir,
} from "@/lib/portfolioMetrics";
import PortfolioTable from "./PortfolioTable";
import PortfolioStatsGrid from "./PortfolioStats";
import KeyDatesWidget from "./KeyDatesWidget";
import Link from "next/link";

export const dynamic = "force-dynamic";

interface PortfolioPageProps {
  searchParams?: Promise<{
    q?: string;
    asset_class?: string;
    stage?: string;
    deal_category?: string;
    page?: string;
    sort?: string;
    dir?: string;
  }>;
}

const PAGE_SIZE = 25;

/** Cycling filter chip: click advances to the next option, wrapping back to "all." */
function nextInCycle(current: string, options: readonly string[]): string {
  const cycle = ["", ...options];
  const idx = cycle.indexOf(current);
  return cycle[(idx + 1) % cycle.length];
}

function FilterChip({ label, href, active }: { label: string; href: string; active: boolean }) {
  return (
    <Link
      href={href}
      className="badge"
      style={{
        textDecoration: "none",
        cursor: "pointer",
        border: "1px solid",
        borderColor: active ? "rgba(95,220,164,.35)" : "var(--color-border-strong)",
        background: active ? "var(--color-accent-bg-2)" : "var(--color-surface)",
        color: active ? "var(--color-accent-bright)" : "var(--color-text-muted)",
      }}
    >
      {label}
    </Link>
  );
}

export default async function PortfolioPage({ searchParams }: PortfolioPageProps) {
  const params = await searchParams;
  const search = params?.q ?? "";
  const assetClassFilter = params?.asset_class ?? "";
  const stageFilter = params?.stage ?? "";
  const dealCategoryFilter = params?.deal_category ?? "";
  const sortKey = (SORT_KEYS as readonly string[]).includes(params?.sort ?? "") ? (params!.sort as SortKey) : null;
  const sortDir: SortDir = params?.dir === "desc" ? "desc" : "asc";

  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "admin";

  let allDeals: Awaited<ReturnType<typeof getPortfolioDeals>>["deals"] = [];
  let events: Awaited<ReturnType<typeof getPortfolioDeals>>["events"] = [];
  let loadError: string | null = null;
  try {
    if (!currentUser) throw new Error("not signed in");
    const data = await getPortfolioDeals(isAdmin ? null : currentUser.id);
    allDeals = data.deals;
    events = data.events;
  } catch {
    loadError =
      "Couldn't load the portfolio — the database is unreachable. This does not mean your deals are gone; check DATABASE_URL and try again.";
  }

  const stats = computePortfolioStats(allDeals, events);

  let filteredDeals = filterDealsByFacets(filterDealsByQuery(allDeals, search), {
    assetClass: assetClassFilter,
    stage: stageFilter,
    dealCategory: dealCategoryFilter,
  });
  if (sortKey) filteredDeals = sortPortfolioDeals(filteredDeals, sortKey, sortDir);

  const pageNum = Number(params?.page) || 1;
  const { items: pagedDeals, page: currentPage, totalPages } = paginate(filteredDeals, pageNum, PAGE_SIZE);

  const totalValueM = (filteredDeals.reduce((sum, d) => sum + (d.purchase_price ?? 0), 0) / 1_000_000).toFixed(1);

  const baseParams = { q: search, asset_class: assetClassFilter, stage: stageFilter, deal_category: dealCategoryFilter };
  function withParam(key: string, value: string): string {
    const p = new URLSearchParams({ ...baseParams, [key]: value });
    if (!value) p.delete(key);
    if (sortKey) {
      p.set("sort", sortKey);
      p.set("dir", sortDir);
    }
    return `/?${p.toString()}`;
  }

  const liveCount = allDeals.filter((d) => d.stage !== "closed" && d.stage !== "dead").length;
  const closedCount = allDeals.filter((d) => d.stage === "closed").length;
  const deadCount = allDeals.filter((d) => d.stage === "dead").length;

  return (
    <main className="page" style={{ maxWidth: 1120 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0 }}>Portfolio</h1>
          <p className="text-faint" style={{ margin: "2px 0 0" }}>
            {liveCount} live deal(s) · {closedCount} closed · {deadCount} dead
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a
            href={`/api/deals/export?q=${encodeURIComponent(search)}&asset_class=${encodeURIComponent(assetClassFilter)}&stage=${encodeURIComponent(stageFilter)}&deal_category=${encodeURIComponent(dealCategoryFilter)}`}
            className="btn btn-secondary btn-sm"
          >
            Export CSV
          </a>
          <a href="/board" className="btn btn-secondary btn-sm">
            Board view
          </a>
        </div>
      </div>

      {loadError ? (
        <p className="text-danger" style={{ marginBottom: 24 }}>
          {loadError}
        </p>
      ) : (
        <>
          <PortfolioStatsGrid stats={stats} currentStageFilter={stageFilter} />

          <KeyDatesWidget
            events={events}
            dealNames={new Map(allDeals.map((d) => [d.id, d.name]))}
          />

          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
            <form method="get" style={{ flex: "1 1 250px" }}>
              <input type="hidden" name="asset_class" value={assetClassFilter} />
              <input type="hidden" name="stage" value={stageFilter} />
              <input type="hidden" name="deal_category" value={dealCategoryFilter} />
              <input className="field" name="q" defaultValue={search} placeholder="Name, asset class, stage, market" />
            </form>

            <FilterChip
              label={assetClassFilter ? titleCase(assetClassFilter) : "Asset Class"}
              href={withParam("asset_class", nextInCycle(assetClassFilter, ASSET_CLASSES))}
              active={!!assetClassFilter}
            />
            <FilterChip
              label={stageFilter ? titleCase(stageFilter) : "Stage"}
              href={withParam("stage", nextInCycle(stageFilter, STAGES))}
              active={!!stageFilter}
            />
            <FilterChip
              label={dealCategoryFilter ? titleCase(dealCategoryFilter) : "Deal Type"}
              href={withParam("deal_category", nextInCycle(dealCategoryFilter, DEAL_CATEGORIES))}
              active={!!dealCategoryFilter}
            />

            <span className="tnum text-faint" style={{ marginLeft: "auto", fontSize: 11.5 }}>
              {filteredDeals.length} of {allDeals.length} deals · ${totalValueM}M
            </span>
          </div>

          {filteredDeals.length === 0 ? (
            <p className="text-muted">No deals match your search.</p>
          ) : (
            <>
              <PortfolioTable
                deals={pagedDeals}
                isAdmin={isAdmin}
                sortKey={sortKey ?? "name"}
                sortDir={sortDir}
                otherParams={{ q: search, asset_class: assetClassFilter, stage: stageFilter, deal_category: dealCategoryFilter }}
              />
              {totalPages > 1 && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
                  <span className="text-muted" style={{ fontSize: 13 }}>
                    Page {currentPage} of {totalPages} ({filteredDeals.length} deals)
                  </span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <a
                      href={`/?q=${encodeURIComponent(search)}&asset_class=${encodeURIComponent(assetClassFilter)}&stage=${encodeURIComponent(stageFilter)}&deal_category=${encodeURIComponent(dealCategoryFilter)}&page=${currentPage - 1}`}
                      className="btn btn-secondary btn-sm"
                      aria-disabled={currentPage <= 1}
                      style={currentPage <= 1 ? { pointerEvents: "none", opacity: 0.5 } : undefined}
                    >
                      Previous
                    </a>
                    <a
                      href={`/?q=${encodeURIComponent(search)}&asset_class=${encodeURIComponent(assetClassFilter)}&stage=${encodeURIComponent(stageFilter)}&deal_category=${encodeURIComponent(dealCategoryFilter)}&page=${currentPage + 1}`}
                      className="btn btn-secondary btn-sm"
                      aria-disabled={currentPage >= totalPages}
                      style={currentPage >= totalPages ? { pointerEvents: "none", opacity: 0.5 } : undefined}
                    >
                      Next
                    </a>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
