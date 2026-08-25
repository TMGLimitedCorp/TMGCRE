"use client";

import { useMemo, useState, type CSSProperties } from "react";
import {
  DEFAULT_UNDERWRITING_INPUTS,
  buildSensitivityGrid,
  deriveInputsFromAttributes,
  runUnderwritingModel,
  type UnderwritingInputs,
} from "@/lib/underwritingModel";
import { computeCompsSummary } from "@/lib/compsStats";

interface FieldSpec {
  key: keyof UnderwritingInputs;
  label: string;
  suffix?: string;
  step?: number;
}

// The remaining four assumptions (purchase price, closing/selling costs,
// amortization) stay plain number fields — they're deal facts or fixed loan
// terms, not the kind of thing you'd drag a slider to explore.
const INPUT_FIELDS: FieldSpec[] = [
  { key: "purchasePrice", label: "Purchase Price", suffix: "$" },
  { key: "closingCostsPct", label: "Closing Costs", suffix: "%", step: 0.5 },
  { key: "sellingCostsPct", label: "Selling Costs", suffix: "%", step: 0.5 },
  { key: "amortizationYears", label: "Amortization, 0=IO", suffix: "years" },
];

interface SliderSpec {
  key: keyof UnderwritingInputs;
  label: string;
  suffix: string;
  min: number;
  max: number;
  step: number;
  decimals: number;
}

// The six assumptions worth exploring live — the ones an analyst actually
// drags around to pressure-test a deal. Range/step per the design spec.
const SLIDER_FIELDS: SliderSpec[] = [
  { key: "exitCapRate", label: "Exit Cap Rate", suffix: "%", min: 4, max: 9, step: 0.05, decimals: 2 },
  { key: "noiGrowthPct", label: "Annual NOI Growth", suffix: "%", min: 0, max: 7, step: 0.1, decimals: 1 },
  { key: "holdPeriodYears", label: "Hold Period", suffix: "yrs", min: 3, max: 10, step: 1, decimals: 0 },
  { key: "loanToValuePct", label: "Loan-to-Value", suffix: "%", min: 0, max: 80, step: 1, decimals: 0 },
  { key: "interestRatePct", label: "Interest Rate", suffix: "%", min: 4, max: 9, step: 0.05, decimals: 2 },
];

function money(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

function pct(n: number | null): string {
  return n === null ? "—" : `${n.toFixed(1)}%`;
}

export default function UnderwritingTool({
  attributes,
  comps = [],
}: {
  attributes: { key: string; value: unknown }[];
  comps?: { cap_rate: string | null }[];
}) {
  const compsAvgCapRate = useMemo(
    () => computeCompsSummary(comps.map((c) => ({ cap_rate: c.cap_rate ? Number(c.cap_rate) : null }))).avgCapRate,
    [comps]
  );

  function computeInitialInputs(): UnderwritingInputs {
    const derived = deriveInputsFromAttributes(attributes);
    return {
      ...DEFAULT_UNDERWRITING_INPUTS,
      // A comps-derived exit cap rate is a better default than the flat
      // 7% fallback, but an explicit exit_cap_rate attribute (someone
      // typed it, or it was extracted from a document) still wins.
      ...(compsAvgCapRate !== null ? { exitCapRate: compsAvgCapRate } : {}),
      ...derived,
    };
  }

  // Captured once, independent of live edits — this deal's actual NOI is
  // what "75–132% of the deal's own NOI" is measured against, not whatever
  // the slider currently reads.
  const [baselineInputs] = useState<UnderwritingInputs>(computeInitialInputs);
  const [inputs, setInputs] = useState<UnderwritingInputs>(baselineInputs);

  const results = useMemo(() => runUnderwritingModel(inputs), [inputs]);
  const sensitivity = useMemo(() => buildSensitivityGrid(inputs), [inputs]);

  function setField(key: keyof UnderwritingInputs, raw: string) {
    const value = raw === "" ? 0 : Number(raw);
    if (Number.isNaN(value)) return;
    setInputs((prev) => ({ ...prev, [key]: value }));
  }

  function resetToStoredAssumptions() {
    setInputs(baselineInputs);
  }

  const goingInNoiBase = baselineInputs.goingInNoi;
  const goingInNoiSlider = {
    min: Math.round(goingInNoiBase * 0.75),
    max: Math.round(goingInNoiBase * 1.32),
    step: Math.max(1, Math.round(goingInNoiBase * 0.02)),
  };

  return (
    <div>
      <p className="text-muted" style={{ fontSize: 13, marginTop: 0 }}>
        A quick single-scenario pro forma — constant NOI growth, one loan, a cap-rate exit. Not a substitute for a
        full model, but enough to sanity-check whether a deal is worth taking further. Fields are pre-filled from
        this deal&rsquo;s extracted attributes where available; edit anything to test a different scenario.
      </p>

      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <h3 style={{ margin: 0 }}>Live Assumptions</h3>
          <button
            type="button"
            onClick={resetToStoredAssumptions}
            className="text-faint"
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", padding: 0 }}
          >
            Reset
          </button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 18, marginTop: 12 }}>
          {SLIDER_FIELDS.map((field) => (
            <label key={field.key} style={{ display: "block" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{field.label}</span>
                <span className="tnum" style={{ fontWeight: 600, fontSize: 12.5 }}>
                  {inputs[field.key].toFixed(field.decimals)}
                  {field.suffix}
                </span>
              </div>
              <input
                type="range"
                min={field.min}
                max={field.max}
                step={field.step}
                value={inputs[field.key]}
                onChange={(e) => setField(field.key, e.target.value)}
                style={{ marginTop: 6 }}
              />
              {field.key === "exitCapRate" && compsAvgCapRate !== null && (
                <span className="text-faint" style={{ display: "block", fontSize: 11, marginTop: 2 }}>
                  Suggested from {comps.length} comp(s): {compsAvgCapRate.toFixed(2)}%
                </span>
              )}
            </label>
          ))}

          <label style={{ display: "block" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Going-In NOI (Year 1)</span>
              <span className="tnum" style={{ fontWeight: 600, fontSize: 12.5 }}>
                {money(inputs.goingInNoi)}
              </span>
            </div>
            <input
              type="range"
              min={goingInNoiSlider.min}
              max={goingInNoiSlider.max}
              step={goingInNoiSlider.step}
              value={inputs.goingInNoi}
              onChange={(e) => setField("goingInNoi", e.target.value)}
              style={{ marginTop: 6 }}
            />
            <span className="text-faint" style={{ fontSize: 11 }}>
              75–132% of this deal&rsquo;s own NOI ({money(goingInNoiBase)})
            </span>
          </label>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <h3>Other Assumptions</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}>
          {INPUT_FIELDS.map((field) => (
            <label key={field.key}>
              {field.label} {field.suffix && <span className="text-faint">({field.suffix})</span>}
              <input
                className="field"
                type="number"
                step={field.step ?? "any"}
                value={inputs[field.key]}
                onChange={(e) => setField(field.key, e.target.value)}
                style={{ marginTop: 4 }}
              />
            </label>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 12, marginBottom: 24 }}>
        <ResultTile label="Going-In Cap Rate" value={pct(results.goingInCapRate)} />
        <ResultTile label="Total Equity Required" value={money(results.equityRequired)} />
        <ResultTile label="Loan Amount" value={money(results.loanAmount)} />
        <ResultTile label="Annual Debt Service" value={money(results.annualDebtService)} />
        <ResultTile
          label="Year 1 DSCR"
          value={results.dscr === null ? "—" : `${results.dscr.toFixed(2)}x`}
          flag={results.dscr !== null && results.dscr < 1.2}
        />
        <ResultTile label="Avg. Cash-on-Cash" value={pct(results.averageCashOnCashPct)} />
        <ResultTile label="Unlevered IRR" value={pct(results.unleveredIrrPct)} />
        <ResultTile label="Levered IRR" value={pct(results.leveredIrrPct)} highlight />
        <ResultTile label="Equity Multiple" value={`${results.equityMultiple.toFixed(2)}x`} highlight />
        <ResultTile label="Projected Exit Sale Price" value={money(results.exitSalePrice)} />
        <ResultTile label="Net Sale Proceeds" value={money(results.netSaleProceeds)} />
      </div>

      <div className="card" style={{ overflowX: "auto" }}>
        <h3>Year-by-Year Projection</h3>
        <table className="table">
          <thead>
            <tr>
              <th>Year</th>
              <th style={{ textAlign: "right" }}>NOI</th>
              <th style={{ textAlign: "right" }}>Debt Service</th>
              <th style={{ textAlign: "right" }}>Cash Flow</th>
              <th style={{ textAlign: "right" }}>Cash-on-Cash</th>
            </tr>
          </thead>
          <tbody>
            {results.yearlyProjections.map((y) => (
              <tr key={y.year}>
                <td>{y.year}</td>
                <td style={{ textAlign: "right" }}>{money(y.noi)}</td>
                <td style={{ textAlign: "right" }}>{money(y.debtService)}</td>
                <td style={{ textAlign: "right" }}>{money(y.cashFlowBeforeTax)}</td>
                <td style={{ textAlign: "right" }}>{pct(y.cashOnCashPct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ overflowX: "auto", marginTop: 20 }}>
        <h3>Levered IRR Sensitivity</h3>
        <p className="text-faint" style={{ marginTop: -4, marginBottom: 12 }}>
          Exit cap rate (columns) x hold period (rows), holding every other assumption fixed.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Hold Period</th>
              {sensitivity.exitCapRates.map((rate) => (
                <th key={rate} style={{ textAlign: "right" }}>
                  {rate.toFixed(2)}%
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sensitivity.holdPeriods.map((years, rowIndex) => (
              <tr key={years}>
                <td>{years} yrs</td>
                {sensitivity.leveredIrrGrid[rowIndex].map((irr, colIndex) => (
                  <td key={colIndex} style={{ textAlign: "right", ...sensitivityCellStyle(irr) }}>
                    {pct(irr)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function sensitivityCellStyle(irr: number | null): CSSProperties {
  if (irr === null) return {};
  if (irr < 8) return { color: "var(--color-danger)" };
  if (irr >= 15) return { color: "var(--color-success)", fontWeight: 600 };
  return {};
}

function ResultTile({
  label,
  value,
  flag,
  highlight,
}: {
  label: string;
  value: string;
  flag?: boolean;
  highlight?: boolean;
}) {
  const className = flag ? "stat-tile stat-tile-flag" : highlight ? "stat-tile stat-tile-highlight" : "stat-tile";
  return (
    <div className={className}>
      <div className="stat-label">{label}</div>
      <div className={flag ? "stat-value stat-value-flag" : "stat-value"}>{value}</div>
    </div>
  );
}
