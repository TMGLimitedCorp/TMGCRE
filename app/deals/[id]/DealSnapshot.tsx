import Badge from "@/app/Badge";
import {
  STAGES,
  DEVELOPMENT_STAGES,
  DEVELOPMENT_STAGE_LABELS,
  titleCase,
  type Stage,
  type DevelopmentStage,
} from "@/lib/dealConstants";
import { selectKeyFacts, keyFactCoverage } from "@/lib/keyFacts";

/* ------------------------------------------------------------------ *
 * Deal snapshot — what this deal is, and where it has got to.
 *
 * Sits above the tabs because it answers the two questions you have
 * before you know which tab you want. Everything it renders is already
 * loaded by the page, so it adds no query.
 *
 * The two halves are different in kind on purpose. Key facts are the
 * numbers you would say out loud. The rail is *position*, not progress —
 * it shows where the deal sits and deliberately computes no percentage,
 * because "40% through diligence" is a number nobody can defend.
 * ------------------------------------------------------------------ */

type AttributeRow = { key: string; value: unknown; source?: string | null; locked?: boolean };
type ChecklistItem = { id: string; label: string; done: boolean };
type Milestone = {
  id: string;
  label: string;
  status: string;
  milestone_date?: string | null;
  target_date?: string | null;
};

/** "dead" is an outcome, not a step — it never appears as a rail position. */
const PIPELINE = STAGES.filter((s) => s !== "dead") as Stage[];

const MILESTONE_TONE: Record<string, "neutral" | "info" | "warning" | "success" | "danger"> = {
  complete: "success",
  pending: "neutral",
  delayed: "danger",
  at_risk: "warning",
};

function Rail({
  steps,
  currentIndex,
  derailed,
}: {
  steps: { key: string; label: string }[];
  currentIndex: number;
  /** A dead deal stopped where it stopped — later steps are not "upcoming". */
  derailed?: boolean;
}) {
  return (
    <ol
      style={{ display: "flex", listStyle: "none", margin: 0, padding: 0, gap: 4, flexWrap: "wrap" }}
    >
      {steps.map((s, i) => {
        const done = !derailed && i < currentIndex;
        const current = i === currentIndex;
        return (
          <li
            key={s.key}
            aria-current={current ? "step" : undefined}
            style={{
              flex: "1 1 96px",
              minWidth: 96,
              paddingTop: 6,
              fontSize: 12,
              fontWeight: current ? 600 : 400,
              borderTop: "3px solid",
              borderTopColor: current
                ? "var(--color-accent)"
                : done
                  ? "var(--color-border-strong)"
                  : "var(--color-border)",
              color: current
                ? "var(--color-text)"
                : done
                  ? "var(--color-text-muted)"
                  : "var(--color-text-faint)",
            }}
          >
            {s.label}
          </li>
        );
      })}
    </ol>
  );
}

export default function DealSnapshot({
  assetClass,
  stage,
  isDevelopment,
  developmentStage,
  attributes,
  checklistItems,
  milestones,
  updatedAt,
}: {
  assetClass: string;
  stage: string;
  isDevelopment: boolean;
  developmentStage: string | null;
  attributes: AttributeRow[];
  checklistItems: ChecklistItem[];
  milestones: Milestone[];
  updatedAt?: string | null;
}) {
  const facts = selectKeyFacts(assetClass, attributes);
  const coverage = keyFactCoverage(assetClass, attributes);

  const isDead = stage === "dead";
  const stageIndex = PIPELINE.indexOf(stage as Stage);
  const devIndex = developmentStage
    ? DEVELOPMENT_STAGES.indexOf(developmentStage as DevelopmentStage)
    : -1;

  const doneItems = checklistItems.filter((c) => c.done).length;
  const openMilestones = milestones.filter((m) => m.status !== "complete");
  // Worst first: something late or at risk is the thing to look at.
  const attention = openMilestones
    .filter((m) => m.status === "delayed" || m.status === "at_risk")
    .slice(0, 2);
  const nextUp = openMilestones.find((m) => m.status === "pending");

  return (
    <section className="card" style={{ marginBottom: 24 }}>
      {/* ---------------- Where it is in the process ---------------- */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 15 }}>Where it stands</h2>
        <span className="text-muted" style={{ fontSize: 12 }}>
          {isDead ? "no further stages apply" : `stage ${Math.max(1, stageIndex + 1)} of ${PIPELINE.length}`}
          {updatedAt ? ` · updated ${new Date(updatedAt).toLocaleDateString()}` : ""}
        </span>
      </div>

      <div style={{ marginTop: 10 }}>
        <Rail
          steps={PIPELINE.map((s) => ({ key: s, label: titleCase(s) }))}
          currentIndex={stageIndex}
          derailed={isDead}
        />
        {isDead && (
          <p style={{ margin: "8px 0 0", fontSize: 12.5 }}>
            <Badge variant="danger">Dead</Badge>{" "}
            <span className="text-muted">This deal is closed out — the rail shows how far it got.</span>
          </p>
        )}
      </div>

      {isDevelopment && devIndex >= 0 && (
        <div style={{ marginTop: 16 }}>
          <div className="text-muted" style={{ fontSize: 12, marginBottom: 6 }}>
            Development phase — runs alongside the stage above, not instead of it
          </div>
          <Rail
            steps={DEVELOPMENT_STAGES.map((s) => ({ key: s, label: DEVELOPMENT_STAGE_LABELS[s] }))}
            currentIndex={devIndex}
          />
        </div>
      )}

      {/* Progress signals: the current stage's checklist, and dev milestones. */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 14, fontSize: 12.5 }}>
        {checklistItems.length > 0 && (
          <span>
            <strong>
              {doneItems} of {checklistItems.length}
            </strong>{" "}
            <span className="text-muted">{titleCase(stage)} checklist done</span>
          </span>
        )}

        {isDevelopment && milestones.length > 0 && (
          <span>
            <strong>
              {milestones.length - openMilestones.length} of {milestones.length}
            </strong>{" "}
            <span className="text-muted">milestones complete</span>
          </span>
        )}

        {attention.map((m) => (
          <span key={m.id}>
            <Badge variant={MILESTONE_TONE[m.status] ?? "neutral"}>
              {titleCase(m.status.replace(/_/g, " "))}
            </Badge>{" "}
            {m.label}
            {m.target_date && (
              <span className="text-muted"> · due {new Date(m.target_date).toLocaleDateString()}</span>
            )}
          </span>
        ))}

        {attention.length === 0 && nextUp && (
          <span>
            <span className="text-muted">Next up:</span> {nextUp.label}
            {nextUp.target_date && (
              <span className="text-muted"> · {new Date(nextUp.target_date).toLocaleDateString()}</span>
            )}
          </span>
        )}
      </div>

      {/* ------------------------- Key facts ------------------------- */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 12,
          marginTop: 22,
          paddingTop: 16,
          borderTop: "1px solid var(--color-border)",
        }}
      >
        <h2 style={{ margin: 0, fontSize: 15 }}>Key facts</h2>
        <span className="text-muted" style={{ fontSize: 12 }}>
          {coverage.known} of {coverage.expected} known
        </span>
      </div>

      {facts.length === 0 ? (
        <p className="text-muted" style={{ marginTop: 12, fontSize: 13 }}>
          Nothing extracted yet. Upload an OM or rent roll, or enter figures on the Edit screen —
          they appear here as soon as they exist.
        </p>
      ) : (
        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: 12,
            margin: "12px 0 0",
          }}
        >
          {facts.map((f) => (
            <div key={f.key} className="stat-tile">
              <dt className="stat-label">{f.label}</dt>
              <dd className="stat-value" style={{ margin: 0 }}>
                {f.value}
              </dd>
              {/* Provenance stays attached to the number: a figure lifted from
                  an OM and one a human confirmed are not the same claim. */}
              {f.source && (
                <div className="text-faint" style={{ fontSize: 10.5, marginTop: 4 }}>
                  {f.locked ? "✓ " : ""}
                  {f.source}
                </div>
              )}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
