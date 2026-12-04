import { useMemo } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  ChevronRight,
  Wallet,
  Baby,
  Receipt,
  HandCoins,
  CheckCircle2,
  Clock,
  Percent,
} from "lucide-react";
import {
  getFamilyData,
  getCategoryData,
  getExpenseData,
  getActiveExpensesPayload,
  getAllPaymentEntries,
  GetPayeeTotalsWithNames,
  GetChildTotalsWithNames,
} from "../api/expensesApi";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { formatCurrency } from "../utils/format";
import StatTile from "../components/StatTile";
import DonutChart from "../components/DonutChart";
import { BadgeList } from "../components/BadgeList";

export default function Dashboard() {
  useDocumentTitle("Dashboard");
  const { payload } = useOutletContext();

  // Expired expenses (past their expected end date) are excluded from the
  // whole dashboard — totals, breakdowns, recent payments — so the numbers on
  // screen always match what's actually listed. They remain fully
  // visible/editable in the Expenses editor.
  const activePayload = useMemo(() => getActiveExpensesPayload(payload || {}), [payload]);
  const { children } = useMemo(() => getFamilyData(payload || {}), [payload]);
  const childMap = useMemo(() => new Map(children.map((c) => [c.id, c])), [children]);
  const categories = useMemo(() => getCategoryData(payload || {}), [payload]);
  const expenses = useMemo(() => getExpenseData(activePayload), [activePayload]);

  const payeeTotals = useMemo(
    () => (payload ? GetPayeeTotalsWithNames(activePayload) : []),
    [payload, activePayload]
  );
  const childTotals = useMemo(
    () => (payload ? GetChildTotalsWithNames(activePayload) : []),
    [payload, activePayload]
  );
  const recentPayments = useMemo(
    () =>
      getAllPaymentEntries(activePayload)
        .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
        .slice(0, 5),
    [activePayload]
  );

  const totalMonthlyCost = useMemo(
    () => expenses.reduce((sum, expense) => sum + Number(expense.monthlyCost || 0), 0),
    [expenses]
  );
  const totalYearlyCost = totalMonthlyCost * 12;
  const totalContributions = useMemo(
    () => payeeTotals.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0),
    [payeeTotals]
  );

  const categoryMap = useMemo(() => {
    const map = {};
    categories.forEach((cat) => {
      map[cat.name] = { color: cat.color || "#4f46e5", emoji: cat.emoji || "📌" };
    });
    return map;
  }, [categories]);

  // "Where it goes" — one row per category with cost > 0, sorted highest
  // first, bar width relative to the largest category (same visual language
  // as Payments' "Payments by Category" list, not a Chart.js bar chart).
  const categoryBreakdown = useMemo(() => {
    const totals = {};
    expenses.forEach((expense) => {
      const name = expense.category || "Uncategorised";
      totals[name] = (totals[name] || 0) + Number(expense.monthlyCost || 0);
    });
    return Object.entries(totals)
      .map(([name, value]) => ({
        name,
        value,
        color: categoryMap[name]?.color || "#4f46e5",
        emoji: categoryMap[name]?.emoji || "📌",
      }))
      .filter((c) => c.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [expenses, categoryMap]);
  const maxCategoryValue = Math.max(...categoryBreakdown.map((c) => c.value), 1);

  const donutData = payeeTotals.map((p) => ({
    label: p.name,
    value: p.totalAmount,
    color: p.payerColor || "#0d6efd",
  }));

  // Key Insights — simple rule-based copy, no ML/heuristics needed.
  const thisMonth = new Date().toISOString().slice(0, 7);
  const paidThisMonth = useMemo(
    () =>
      getAllPaymentEntries(activePayload)
        .filter((p) => String(p.date || "").startsWith(thisMonth))
        .reduce((sum, p) => sum + Number(p.amount || 0), 0),
    [activePayload, thisMonth]
  );
  // Not a due-date/billing tracker — the app has no concept of when a
  // payment is due, only logged entries. This just compares what's been
  // logged this month against the recurring monthly cost.
  const notYetLoggedThisMonth = Math.max(totalMonthlyCost - paidThisMonth, 0);
  const fullyLogged = notYetLoggedThisMonth <= 0.01;
  const topContributor = payeeTotals.reduce(
    (top, p) => (p.totalAmount > (top?.totalAmount || 0) ? p : top),
    null
  );
  // Share of total CONTRIBUTIONS, not total cost — same basis Contributors
  // uses, so the same contributor's percentage matches on both pages.
  const topContributorShare =
    topContributor && totalContributions > 0
      ? Math.round((topContributor.totalAmount / totalContributions) * 100)
      : 0;

  return (
    <>
      {/* 4-STAT SUMMARY ROW */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-3">
          <StatTile
            icon={<Wallet size={20} />}
            label="Total Monthly Cost"
            value={formatCurrency(totalMonthlyCost)}
            subLabel={`${formatCurrency(totalYearlyCost)} per year`}
            color="primary"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatTile
            icon={<Baby size={20} />}
            label="Children"
            value={childTotals.length}
            subLabel={`${formatCurrency(childTotals.length ? totalMonthlyCost / childTotals.length : 0)} average per child`}
            color="info"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatTile
            icon={<Receipt size={20} />}
            label="Expenses"
            value={expenses.length}
            subLabel={`${formatCurrency(expenses.length ? totalMonthlyCost / expenses.length : 0)} average per expense`}
            color="warning"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatTile
            icon={<HandCoins size={20} />}
            label="Contributors"
            value={payeeTotals.length}
            subLabel={`${formatCurrency(totalContributions)} total contributions`}
            color="success"
          />
        </div>
      </div>

      {/* PER-CHILD QUICK CARDS — link into Children with that child preselected */}
      <div className="mb-4">
        <h6 className="text-uppercase fw-bold text-muted mb-2" style={{ fontSize: "0.75rem" }}>
          Children Breakdown
        </h6>
        <div className="row g-2">
          {childTotals.map((child) => (
            <div key={child.childId} className="col-6 col-md-4 col-lg-3">
              <Link
                to={`/children?child=${encodeURIComponent(child.childId)}`}
                state={{ payload }}
                className="card border-0 shadow-sm h-100 p-2 text-decoration-none press"
              >
                <div className="d-flex align-items-center gap-2">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold flex-shrink-0"
                    style={{ width: "34px", height: "34px", backgroundColor: child.childColor || "#2563eb", fontSize: "0.85rem" }}
                  >
                    {child.childInitial || child.name.charAt(0)}
                  </div>
                  <div className="overflow-hidden flex-grow-1">
                    <small className="text-uppercase text-muted fw-bold d-block text-truncate" style={{ fontSize: "0.75rem" }}>
                      {child.name}
                    </small>
                    <span className="fw-bold fs-6 text-dark">{formatCurrency(child.totalAmount)}</span>
                  </div>
                  <ChevronRight size={16} className="text-muted flex-shrink-0" />
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>

      {/* TOP SECTION: WHERE IT GOES + MONTHLY SPLIT */}
      <div className="row g-4 mb-4 align-items-stretch">
        <div className="col-12 col-lg-6 d-flex">
          <div className="card w-100 border-0 shadow-sm">
            <div className="card-body d-flex flex-column">
              <h5 className="card-subtitle mb-2 text-body-secondary">Categories</h5>
              <h2 className="mb-3">Where it goes</h2>
              {categoryBreakdown.length > 0 ? (
                <div className="d-flex flex-column gap-3">
                  {categoryBreakdown.map((c) => (
                    <div key={c.name}>
                      <div className="d-flex justify-content-between small mb-1">
                        <span>{c.emoji} {c.name}</span>
                        <span className="fw-semibold">{formatCurrency(c.value)}</span>
                      </div>
                      <div className="progress" style={{ height: "8px" }}>
                        <div
                          className="progress-bar"
                          role="progressbar"
                          style={{ width: `${(c.value / maxCategoryValue) * 100}%`, backgroundColor: c.color }}
                          aria-valuenow={Math.round((c.value / maxCategoryValue) * 100)}
                          aria-valuemin="0"
                          aria-valuemax="100"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-muted small">No categorised expenses yet.</div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-6 d-flex">
          <div className="card w-100 border-0 shadow-sm">
            <div className="card-body d-flex flex-column">
              <h5 className="card-subtitle mb-2 text-body-secondary">Contributors</h5>
              <h2 className="mb-3">Monthly Split</h2>
              {donutData.length > 0 ? (
                <div className="d-flex flex-column flex-sm-row align-items-center gap-3">
                  <DonutChart data={donutData} centerLabel="per month" />
                  <div className="d-flex flex-column gap-2 flex-grow-1 w-100">
                    {payeeTotals.map((p) => {
                      const percentage =
                        totalMonthlyCost > 0 ? Math.round((p.totalAmount / totalMonthlyCost) * 100) : 0;
                      return (
                        <div key={p.payerId} className="d-flex align-items-center justify-content-between small">
                          <span className="d-flex align-items-center gap-2 text-truncate">
                            <span className="rounded-circle flex-shrink-0" style={{ width: 10, height: 10, backgroundColor: p.payerColor }} />
                            {p.name}
                          </span>
                          <span className="d-flex align-items-center gap-2 flex-shrink-0">
                            <span className="text-muted">{percentage}%</span>
                            <span className="fw-semibold">{formatCurrency(p.totalAmount)}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="text-muted small">No contributions recorded yet.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* RECENT PAYMENTS + KEY INSIGHTS — side by side, each half the row on
          large screens, so neither forces a long independent scroll. */}
      <div className="row g-4 align-items-stretch">
        {/* RECENT PAYMENTS — condensed; full history/editing lives on /payments */}
        <div className="col-12 col-lg-6 d-flex">
          <div className="card w-100 border-0 shadow-sm">
            <div className="card-body p-3 p-lg-4 d-flex flex-column">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div>
                  <small className="text-uppercase fw-bold text-muted" style={{ fontSize: "0.75rem" }}>
                    ACTIVITY
                  </small>
                  <h3 className="fw-bold mb-0">Recent payments</h3>
                </div>
                <Link to="/payments" state={{ payload }} className="fw-semibold text-decoration-none flex-shrink-0">
                  View all →
                </Link>
              </div>

              {recentPayments.length > 0 ? (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr className="text-uppercase text-muted" style={{ fontSize: "0.7rem" }}>
                        <th>Date</th>
                        <th>Description</th>
                        <th>For</th>
                        <th>Paid by</th>
                        <th className="text-end">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="text-nowrap">{p.date}</td>
                          <td>{p.description || "—"}</td>
                          <td>
                            <BadgeList
                              items={p.childIds.map((id) => ({
                                key: id,
                                label: childMap.get(id)?.name || id,
                                color: childMap.get(id)?.color,
                              }))}
                            />
                          </td>
                          <td>
                            {p.payerId ? (
                              <BadgeList items={[{ key: p.payerId, label: p.payerName, color: p.payerColor }]} />
                            ) : (
                              <span className="text-muted fst-italic small">{p.payerName}</span>
                            )}
                          </td>
                          <td className="text-end fw-semibold">{formatCurrency(p.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-muted small py-2">No payments recorded yet.</div>
              )}
            </div>
          </div>
        </div>

        {/* KEY INSIGHTS */}
        <div className="col-12 col-lg-6 d-flex">
          <div className="card w-100 border-0 shadow-sm">
            <div className="card-body p-3 p-lg-4">
              <h3 className="fw-bold mb-3">Key Insights</h3>
              <div className="d-flex flex-column gap-3">
                <div className="d-flex align-items-start gap-3">
                  <span
                    className={`d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0 ${
                      fullyLogged ? "bg-success bg-opacity-10 text-success-emphasis" : "bg-info bg-opacity-10 text-info-emphasis"
                    }`}
                    style={{ width: "38px", height: "38px" }}
                  >
                    {fullyLogged ? <CheckCircle2 size={20} /> : <Clock size={20} />}
                  </span>
                  <div>
                    <div className="fw-semibold">{fullyLogged ? "Fully logged" : "Partially logged"}</div>
                    <div className="text-muted small">
                      {fullyLogged
                        ? "This month's payments are fully logged."
                        : `${formatCurrency(notYetLoggedThisMonth)} of this month's recurring cost not yet logged.`}
                    </div>
                  </div>
                </div>

                {topContributor && (
                  <div className="d-flex align-items-start gap-3">
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-3 bg-primary bg-opacity-10 text-primary-emphasis flex-shrink-0"
                      style={{ width: "38px", height: "38px" }}
                    >
                      <Percent size={20} />
                    </span>
                    <div>
                      <div className="fw-semibold">Top contributor</div>
                      <div className="text-muted small">
                        {topContributor.name} covers {topContributorShare}% of total contributions.
                      </div>
                    </div>
                  </div>
                )}

                <div className="d-flex align-items-start gap-3">
                  <span
                    className="d-inline-flex align-items-center justify-content-center rounded-3 bg-info bg-opacity-10 text-info-emphasis flex-shrink-0"
                    style={{ width: "38px", height: "38px" }}
                  >
                    <Receipt size={20} />
                  </span>
                  <div>
                    <div className="fw-semibold">Active expenses</div>
                    <div className="text-muted small">
                      {expenses.length} active {expenses.length === 1 ? "expense" : "expenses"} — total monthly cost of{" "}
                      {formatCurrency(totalMonthlyCost)} across {childTotals.length} {childTotals.length === 1 ? "child" : "children"}.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
