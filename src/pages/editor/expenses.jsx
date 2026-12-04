import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useToast } from "../../context/toast";
import { Plus, Trash2, Search, ChevronRight, ChevronDown, ArrowLeft, Calculator, Copy } from "lucide-react";
import { getCategoryData, getFamilyData, isExpenseActive } from "../../api/expensesApi";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatCurrency } from "../../utils/format";
import EmojiField from "../../components/EmojiField";
import { readableTextColor } from "../../components/BadgeList";

// Given a "YYYY-MM-DD" start date and a number of months, returns the last
// day the spread payment covers (months later, minus a day) as "YYYY-MM-DD".
function addMonthsToEndDate(dateStr, months) {
  const [y, m, d] = String(dateStr || "").split("-").map(Number);
  if (!y || !m || !d) return "";
  const end = new Date(y, m - 1 + months, d);
  end.setDate(end.getDate() - 1);
  const pad = (n) => String(n).padStart(2, "0");
  return `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;
}

// Parses "YYYY-MM-DD" locally (avoids the UTC off-by-one from new Date(str)).
function formatDisplayDate(value) {
  if (!value) return "";
  const [y, m, d] = String(value).split("-").map(Number);
  if (!y || !m || !d) return value;
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const SWIPE_REVEAL_WIDTH = 84;

// Swipe-to-reveal delete for mobile list rows: the row tracks the finger 1:1
// (no canned animation) and only springs to fully open/closed once released,
// past a hidden-by-feel threshold. A tap on the open row closes it again
// instead of acting on it, matching the native-app convention this mirrors.
function SwipeToDeleteRow({ onDelete, disabled, children }) {
  const rowRef = useRef(null);
  const drag = useRef(null);
  const [revealed, setRevealed] = useState(false);
  const [dragVisible, setDragVisible] = useState(false);
  const [prevDisabled, setPrevDisabled] = useState(disabled);

  const setTranslate = (x, animate) => {
    const el = rowRef.current;
    if (!el) return;
    el.style.transition = animate && !prefersReducedMotion() ? "transform 200ms ease" : "none";
    el.style.transform = `translateX(${x}px)`;
  };

  // Render-time state sync ("previous render" pattern, not an effect):
  // entering bulk-select mode should snap any open row shut immediately.
  if (disabled !== prevDisabled) {
    setPrevDisabled(disabled);
    if (disabled) setRevealed(false);
  }

  useEffect(() => {
    if (disabled) setTranslate(0, false);
  }, [disabled]);

  const onPointerDown = (e) => {
    // Touch-only: a mouse click (especially via trackpad, which often drifts
    // several pixels during the physical press) easily crosses the drag
    // threshold below and would otherwise get misread as a swipe. This is a
    // mobile affordance — desktop clicks should only ever select the row.
    if (disabled || e.pointerType !== "touch") return;
    drag.current = { startX: e.clientX, dragging: false, base: revealed ? -SWIPE_REVEAL_WIDTH : 0, offset: 0 };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 6 && !d.dragging) {
      d.dragging = true;
      setDragVisible(true);
    }
    if (!d.dragging) return;
    d.offset = Math.min(0, Math.max(-SWIPE_REVEAL_WIDTH, d.base + dx));
    setTranslate(d.offset, false);
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    setDragVisible(false);
    if (!d || !d.dragging) return;
    const shouldReveal = d.offset < -SWIPE_REVEAL_WIDTH / 2;
    setRevealed(shouldReveal);
    setTranslate(shouldReveal ? -SWIPE_REVEAL_WIDTH : 0, true);
  };
  const onClickCapture = (e) => {
    if (drag.current?.dragging) {
      e.stopPropagation();
      e.preventDefault();
      return;
    }
    if (revealed) {
      e.stopPropagation();
      e.preventDefault();
      setRevealed(false);
      setTranslate(0, true);
    }
  };

  return (
    <div className="position-relative overflow-hidden rounded-3">
      {!disabled && (
        <div
          className="position-absolute top-0 end-0 bottom-0 d-flex"
          style={{ visibility: revealed || dragVisible ? "visible" : "hidden" }}
        >
          <button
            type="button"
            className="btn btn-danger rounded-0 px-3 h-100 d-flex align-items-center justify-content-center"
            style={{ width: `${SWIPE_REVEAL_WIDTH}px` }}
            aria-label="Delete expense"
            onClick={(e) => {
              e.stopPropagation();
              setRevealed(false);
              setTranslate(0, true);
              onDelete();
            }}
          >
            <Trash2 size={18} />
          </button>
        </div>
      )}
      <div
        ref={rowRef}
        className="bg-body rounded-3"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={onClickCapture}
        style={{ touchAction: "pan-y" }}
      >
        {children}
      </div>
    </div>
  );
}

export default function Expenses() {
  useDocumentTitle("Expenses");
  // Shared state lives in AppShell, which autosaves the edits made here.
  const { payload: rawData, setPayload: setRawData } = useOutletContext();
  const { showToast } = useToast();
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeView, setActiveView] = useState("list");

  // Calculator state for Advanced single payment spreading over X months
  const [showCalculator, setShowCalculator] = useState(false);
  const [calcAmount, setCalcAmount] = useState("");
  const [calcMonths, setCalcMonths] = useState(1);
  const [calcDate, setCalcDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [calcPayerId, setCalcPayerId] = useState("");

  // Inline two-step delete for the whole expense, matching the dashboard's
  // payment-entry pattern: first click arms ("Confirm?"), second removes.
  // Auto-disarms after a few seconds so it never gets stuck.
  const [pendingDeleteExpense, setPendingDeleteExpense] = useState(false);
  const deleteExpenseTimer = useRef(null);
  useEffect(() => () => clearTimeout(deleteExpenseTimer.current), []);

  // Bulk select: power-user shortcut for acting on several expenses at once
  // (delete, or reassign category) instead of opening each one individually.
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkSelected, setBulkSelected] = useState(new Set());
  const [pendingBulkDelete, setPendingBulkDelete] = useState(false);
  const bulkDeleteTimer = useRef(null);
  useEffect(() => () => clearTimeout(bulkDeleteTimer.current), []);

  const toggleBulkMode = () => {
    setBulkMode((prev) => !prev);
    setBulkSelected(new Set());
    setPendingBulkDelete(false);
  };
  const toggleBulkSelected = (exp) => {
    setBulkSelected((prev) => {
      const next = new Set(prev);
      if (next.has(exp)) next.delete(exp);
      else next.add(exp);
      return next;
    });
  };
  const handleBulkDeleteClick = () => {
    if (bulkDeleteTimer.current) clearTimeout(bulkDeleteTimer.current);
    if (pendingBulkDelete) {
      const updated = expenses.filter((e) => !bulkSelected.has(e));
      setRawData({ ...rawData, expenses: updated });
      setBulkSelected(new Set());
      setPendingBulkDelete(false);
    } else {
      setPendingBulkDelete(true);
      bulkDeleteTimer.current = setTimeout(() => setPendingBulkDelete(false), 3500);
    }
  };
  const handleBulkReassignCategory = (categoryName) => {
    const updated = expenses.map((e) => (bulkSelected.has(e) ? { ...e, category: categoryName } : e));
    setRawData({ ...rawData, expenses: updated });
    setBulkSelected(new Set());
  };

  const categories = useMemo(() => getCategoryData(rawData || {}), [rawData]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.name, c])), [categories]);
  const family = useMemo(() => getFamilyData(rawData || {}), [rawData]);
  const expenses = rawData?.expenses || [];

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => e.name?.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [expenses, searchTerm]);

  // Active expenses are shown first; expired ones (past their expected end
  // date) are grouped below and shaded, but stay editable/deletable here —
  // only the dashboard hides them entirely.
  const activeFilteredExpenses = useMemo(
    () => filteredExpenses.filter((e) => isExpenseActive(e)),
    [filteredExpenses]
  );
  const expiredFilteredExpenses = useMemo(
    () => filteredExpenses.filter((e) => !isExpenseActive(e)),
    [filteredExpenses]
  );

  useEffect(() => {
    if (expenses.length > 0 && selectedIndex === null) {
      setSelectedIndex(0);
    }
  }, [expenses, selectedIndex]);

  const activeExpense = selectedIndex !== null && expenses[selectedIndex] ? expenses[selectedIndex] : expenses[0];

  // How much of the monthly cost is still unassigned across contributors —
  // surfaced next to the total so it's obvious the split doesn't add up yet.
  const totalPaid = Object.values(activeExpense?.paidBy || {}).reduce(
    (sum, amount) => sum + Number(amount || 0),
    0
  );
  const remainingToSplit = Number(activeExpense?.monthlyCost || 0) - totalPaid;

  const handleSelectExpense = (index) => {
    setSelectedIndex(index);
    setActiveView("edit");
    setShowCalculator(false);
    setPendingDeleteExpense(false);
  };

  const handleBackToList = () => {
    setActiveView("list");
    setPendingDeleteExpense(false);
  };

  const updateActiveExpense = (field, value) => {
    if (selectedIndex === null || !activeExpense) return;
    const updatedExpenses = [...expenses];
    updatedExpenses[selectedIndex] = {
      ...updatedExpenses[selectedIndex],
      [field]: value,
    };
    setRawData({ ...rawData, expenses: updatedExpenses });
  };

  const updatePayerAmount = (payerId, amount) => {
    if (selectedIndex === null || !activeExpense) return;
    const currentPaidBy = { ...(activeExpense.paidBy || {}) };
    currentPaidBy[payerId] = parseFloat(amount) || 0;
    updateActiveExpense("paidBy", currentPaidBy);
  };

  const toggleChild = (childId) => {
    if (selectedIndex === null || !activeExpense) return;
    const currentChildren = activeExpense.children || [];
    const exists = currentChildren.includes(childId);
    const updated = exists
      ? currentChildren.filter((id) => id !== childId)
      : [...currentChildren, childId];
    updateActiveExpense("children", updated);
  };

  const handleSplitEvenly = () => {
    if (selectedIndex === null || !activeExpense || !family.payers.length) return;
    const total = parseFloat(activeExpense.monthlyCost) || 0;
    const perPerson = Number((total / family.payers.length).toFixed(2));
    const newPaidBy = {};
    family.payers.forEach((p) => {
      newPaidBy[p.id] = perPerson;
    });
    updateActiveExpense("paidBy", newPaidBy);
  };

  const handlePayerPaysAll = (payerId) => {
    if (selectedIndex === null || !activeExpense) return;
    const total = parseFloat(activeExpense.monthlyCost) || 0;
    const newPaidBy = {};
    family.payers.forEach((p) => {
      newPaidBy[p.id] = p.id === payerId ? total : 0;
    });
    updateActiveExpense("paidBy", newPaidBy);
  };

  const handleAddExpense = () => {
    const newExpense = {
      name: "New Expense",
      emoji: "💳",
      children: [],
      category: categories[0]?.name || "Other",
      monthlyCost: 0,
      paidBy: {},
      entries: [],
    };
    const updated = [...expenses, newExpense];
    setRawData({ ...rawData, expenses: updated });
    setSelectedIndex(updated.length - 1);
    setActiveView("edit");
    setShowCalculator(false);
  };

  const handleDeleteExpense = () => {
    if (selectedIndex === null || !activeExpense) return;
    const removed = activeExpense;
    const removedIndex = selectedIndex;
    const updated = expenses.filter((_, idx) => idx !== selectedIndex);
    setRawData({ ...rawData, expenses: updated });
    showToast({
      message: `Deleted ${removed?.name || "expense"}`,
      actionLabel: "Undo",
      onAction: () =>
        setRawData((prev) => {
          const list = [...(prev?.expenses || [])];
          list.splice(Math.min(removedIndex, list.length), 0, removed);
          return { ...prev, expenses: list };
        }),
    });

    if (updated.length > 0) {
      setSelectedIndex(Math.max(0, selectedIndex - 1));
    } else {
      setSelectedIndex(null);
    }
    setActiveView("list");
  };

  // Swipe-to-delete acts on a specific list row directly, regardless of
  // which expense (if any) is currently open in the edit pane.
  const handleDeleteExpenseByRef = (exp) => {
    const updated = expenses.filter((e) => e !== exp);
    setRawData({ ...rawData, expenses: updated });
    if (activeExpense === exp) {
      setSelectedIndex(updated.length > 0 ? 0 : null);
      setActiveView("list");
    }
  };

  const handleDuplicateExpense = () => {
    if (selectedIndex === null || !activeExpense) return;
    const copy = {
      ...activeExpense,
      name: `${activeExpense.name} (copy)`,
      entries: [],
    };
    const updated = [...expenses];
    updated.splice(selectedIndex + 1, 0, copy);
    setRawData({ ...rawData, expenses: updated });
    setSelectedIndex(selectedIndex + 1);
    setPendingDeleteExpense(false);
  };

  const handleDeleteExpenseClick = () => {
    if (deleteExpenseTimer.current) clearTimeout(deleteExpenseTimer.current);
    if (pendingDeleteExpense) {
      setPendingDeleteExpense(false);
      handleDeleteExpense();
    } else {
      setPendingDeleteExpense(true);
      deleteExpenseTimer.current = setTimeout(() => setPendingDeleteExpense(false), 3500);
    }
  };

  // Calculator logic for spreading one-off costs
  const calculatedMonthlySplit = useMemo(() => {
    const amt = parseFloat(calcAmount) || 0;
    const m = parseInt(calcMonths, 10) || 1;
    if (m <= 0) return 0;
    return Number((amt / m).toFixed(2));
  }, [calcAmount, calcMonths]);

  // The last day the spread payment covers, starting from the payment date —
  // used to auto-fill the expense's expected end date when applied.
  const calculatedEndDate = useMemo(
    () => addMonthsToEndDate(calcDate, parseInt(calcMonths, 10) || 1),
    [calcDate, calcMonths]
  );

  // Applies the calculated split as the ongoing monthly cost, sets the
  // expected end date to when that split has fully covered the payment, and
  // logs the actual lump sum paid as a payment entry so there's a record of it.
  const handleApplyCalculatedCost = () => {
    if (selectedIndex === null || !activeExpense) return;
    const oneOffAmount = parseFloat(calcAmount) || 0;
    const months = parseInt(calcMonths, 10) || 1;
    const currentEntries = Array.isArray(activeExpense.entries) ? activeExpense.entries : [];
    const updatedExpenses = [...expenses];
    updatedExpenses[selectedIndex] = {
      ...updatedExpenses[selectedIndex],
      monthlyCost: calculatedMonthlySplit,
      endDate: calculatedEndDate || updatedExpenses[selectedIndex].endDate,
      entries: [
        ...currentEntries,
        {
          date: calcDate,
          description: `One-off payment (spread over ${months} month${months === 1 ? "" : "s"})`,
          amount: oneOffAmount,
          payerId: calcPayerId || null,
        },
      ],
    };
    setRawData({ ...rawData, expenses: updatedExpenses });
    setCalcAmount("");
    setCalcMonths(1);
    setCalcDate(new Date().toISOString().slice(0, 10));
    setCalcPayerId("");
    setShowCalculator(false);
  };

  const renderExpenseCard = (exp, { expired = false } = {}) => {
    const originalIndex = expenses.indexOf(exp);
    // Only show as "selected" once actually open in the edit pane — on mobile
    // the list is its own full-screen view, and highlighting index 0 there
    // by default made it look picked before the user had tapped anything.
    const isSelected = activeView === "edit" && originalIndex === selectedIndex;

    const assignedChildren = (exp.children || [])
      .map((childId) => family.children.find((c) => c.id === childId))
      .filter(Boolean);
    const categoryColor = categoryMap.get(exp.category)?.color;
    const isBulkChecked = bulkSelected.has(exp);

    return (
      <SwipeToDeleteRow
        key={`${exp.name}-${originalIndex}`}
        disabled={bulkMode}
        onDelete={() => handleDeleteExpenseByRef(exp)}
      >
      <div
        onClick={() => (bulkMode ? toggleBulkSelected(exp) : handleSelectExpense(originalIndex))}
        className={`card p-3 border rounded-3 transition-all ${
          isBulkChecked
            ? "border-primary bg-primary bg-opacity-10 shadow-sm"
            : isSelected
            ? "border-primary bg-primary bg-opacity-10 shadow-sm"
            : "border-light bg-light"
        }`}
        style={{ cursor: "pointer", opacity: expired && !isSelected && !isBulkChecked ? 0.6 : 1 }}
      >
        <div className="d-flex align-items-center justify-content-between">
          <div className="d-flex align-items-center gap-3">
            {bulkMode && (
              <input
                type="checkbox"
                className="form-check-input flex-shrink-0"
                checked={isBulkChecked}
                onChange={() => toggleBulkSelected(exp)}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Select ${exp.name}`}
              />
            )}
            <span className="fs-3 bg-white p-2 rounded-3 border shadow-sm">{exp.emoji || "📦"}</span>
            <div>
              <strong className="d-block text-dark small fw-bold">{exp.name}</strong>
              <div className="d-flex flex-wrap gap-1 mt-1">
                {assignedChildren.map((child) => (
                  <span
                    key={child.id}
                    className="badge fw-normal"
                    style={{ fontSize: "0.65rem", backgroundColor: child.color, color: readableTextColor(child.color) }}
                  >
                    {child.name}
                  </span>
                ))}
                <span
                  className="badge fw-normal"
                  style={{ fontSize: "0.65rem", backgroundColor: categoryColor, color: readableTextColor(categoryColor) }}
                >
                  {exp.category}
                </span>
                {expired && (
                  <span className="badge bg-white text-muted border fw-normal" style={{ fontSize: "0.65rem" }}>
                    Ended {exp.endDate}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="d-flex align-items-center gap-2">
            <div className="text-end">
              <strong className="d-block text-dark small">{formatCurrency(exp.monthlyCost)}</strong>
              <small className="text-muted" style={{ fontSize: "0.65rem" }}>/month</small>
            </div>
            <ChevronRight size={16} className="text-muted" />
          </div>
        </div>
      </div>
      </SwipeToDeleteRow>
    );
  };

  return (
    <div className="container-fluid p-0">
      {/* Top Header Row — stacks below the title on narrow screens instead of
          squeezing beside it: at 375px two buttons sharing a row with the
          title had no room left and "Add expense" wrapped its own label onto
          a second line, so it stood taller than "Select" right next to it.
          Hidden on mobile while an expense is open: "Select"/"Add expense"
          act on the list underneath, which is itself hidden there, and
          showing them above "Back to Expenses" just stacked three header
          rows before the content. Desktop keeps it, since both columns
          are visible side by side. */}
      <div
        className={`d-flex flex-column flex-sm-row align-items-sm-center justify-content-sm-between gap-2 mb-3 mb-md-4 ${
          activeView === "edit" ? "d-none d-lg-flex" : ""
        }`}
      >
        <div>
          <h1 className="h3 fw-bold mb-1 text-dark">Expenses</h1>
          <p className="text-muted small mb-0">Add, edit and manage your monthly costs.</p>
        </div>
        <div className="d-flex align-items-center gap-2 justify-content-end">
          <button
            type="button"
            className={`btn btn-sm d-flex align-items-center gap-1 px-3 py-2 fw-semibold rounded-3 text-nowrap flex-shrink-0 ${
              bulkMode ? "btn-secondary" : "btn-outline-secondary"
            }`}
            onClick={toggleBulkMode}
          >
            <span>{bulkMode ? "Done" : "Select"}</span>
          </button>
          <button
            type="button"
            className="btn btn-dark btn-sm d-flex align-items-center gap-1 px-3 py-2 fw-semibold rounded-3 shadow-sm text-nowrap flex-shrink-0"
            onClick={handleAddExpense}
          >
            <Plus size={16} />
            <span>Add expense</span>
          </button>
        </div>
      </div>

      {bulkMode && bulkSelected.size > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-2 bg-light border rounded-3 p-2 mb-3">
          <span className="small fw-semibold text-muted px-1">{bulkSelected.size} selected</span>
          <div className="dropdown">
            <button
              type="button"
              className="btn btn-sm btn-outline-dark dropdown-toggle"
              data-bs-toggle="dropdown"
              aria-expanded="false"
            >
              Move to category…
            </button>
            <ul className="dropdown-menu">
              {categories.map((cat) => (
                <li key={cat.name}>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => handleBulkReassignCategory(cat.name)}
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            className={`btn btn-sm d-flex align-items-center gap-1 ${pendingBulkDelete ? "btn-danger" : "btn-outline-danger"}`}
            onClick={handleBulkDeleteClick}
          >
            <Trash2 size={14} />
            <span>{pendingBulkDelete ? "Confirm?" : `Delete ${bulkSelected.size}`}</span>
          </button>
        </div>
      )}

      <div className="row g-4">
        {/* Left Column: Expenses List View */}
        <div
          className={`col-12 col-lg-5 ${
            activeView === "edit" ? "d-none d-lg-block" : "d-block"
          }`}
        >
          <div className="card border-0 shadow-sm p-3 rounded-4 bg-white">
            <div className="d-flex align-items-center gap-2 mb-3">
              <div className="input-group input-group-sm bg-light rounded-3 border px-2 py-1 align-items-center">
                <Search size={14} className="text-muted me-2" />
                <input
                  type="text"
                  className="form-control form-control-sm border-0 bg-transparent shadow-none p-0"
                  placeholder="Search expenses..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            <div className="d-flex flex-column gap-2 pe-1">
              {activeFilteredExpenses.map((exp) => renderExpenseCard(exp))}

              {expiredFilteredExpenses.length > 0 && (
                <>
                  <div className="d-flex align-items-center gap-2 mt-2 mb-1 px-1">
                    <span
                      className="text-uppercase text-muted fw-bold"
                      style={{ fontSize: "0.65rem", letterSpacing: "0.05em" }}
                    >
                      Ended
                    </span>
                    <div className="flex-grow-1 border-top" />
                  </div>
                  {expiredFilteredExpenses.map((exp) => renderExpenseCard(exp, { expired: true }))}
                </>
              )}
            </div>
            <div className="small text-muted pt-3 px-1">{expenses.length} expenses</div>
          </div>
        </div>

        {/* Right Column: Edit Expense Details View */}
        <div
          className={`col-12 col-lg-7 ${
            activeView === "list" ? "d-none d-lg-block" : "d-block"
          }`}
        >
          <div className="d-lg-none mb-3">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-2 fw-semibold px-3 py-2 rounded-3"
              onClick={handleBackToList}
            >
              <ArrowLeft size={16} />
              <span>Back to Expenses</span>
            </button>
          </div>

          {activeExpense ? (
            <div className="card border-0 shadow-sm p-4 rounded-4 bg-white">
              <div className="d-flex flex-column flex-sm-row align-items-start align-items-sm-center justify-content-between pb-3 border-bottom mb-4 gap-3">
                <div className="d-flex align-items-center gap-3">
                  <EmojiField
                    value={activeExpense.emoji || "📦"}
                    onSelect={(emoji) => updateActiveExpense("emoji", emoji)}
                    size={64}
                    ariaLabel="Choose expense icon"
                  />
                  <div>
                    <h4 className="fw-bold mb-1 text-dark">{activeExpense.name}</h4>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <span className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 fw-semibold px-2 py-1">
                        {formatCurrency(activeExpense.monthlyCost)}/month
                      </span>
                      <span
                        className="badge fw-semibold px-2 py-1"
                        style={{
                          backgroundColor: categoryMap.get(activeExpense.category)?.color,
                          color: readableTextColor(categoryMap.get(activeExpense.category)?.color),
                        }}
                      >
                        {activeExpense.category}
                      </span>
                      {(activeExpense.children || []).map((childId) => {
                        const childObj = family.children.find(c => c.id === childId);
                        return childObj ? (
                          <span
                            key={childId}
                            className="badge fw-semibold px-2 py-1"
                            style={{ backgroundColor: childObj.color, color: readableTextColor(childObj.color) }}
                          >
                            {childObj.name}
                          </span>
                        ) : null;
                      })}
                    </div>
                  </div>
                </div>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary d-flex align-items-center justify-content-center gap-1 px-3 py-2 fw-semibold rounded-3 w-auto"
                    aria-label="Duplicate expense"
                    onClick={handleDuplicateExpense}
                  >
                    <Copy size={14} />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm d-flex align-items-center justify-content-center gap-1 px-3 py-2 fw-semibold rounded-3 w-auto ${
                      pendingDeleteExpense ? "btn-danger" : "btn-outline-danger"
                    }`}
                    aria-label={pendingDeleteExpense ? "Confirm delete expense" : "Delete expense"}
                    onClick={handleDeleteExpenseClick}
                  >
                    <Trash2 size={14} />
                    <span>{pendingDeleteExpense ? "Confirm?" : "Delete expense"}</span>
                  </button>
                </div>
              </div>

              <form className="d-flex flex-column gap-4" onSubmit={(e) => e.preventDefault()}>
                {/* General Info Section */}
                <div className="bg-light p-3 rounded-4 border">
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <span className="text-secondary">📋</span>
                    <h6 className="fw-bold small text-dark mb-0">General</h6>
                  </div>
                  <p className="text-muted small mb-3" style={{ fontSize: "0.75rem" }}>Basic information about this expense.</p>
                  
                  <div className="row g-3">
                    <div className="col-12 col-md-7">
                      <label className="form-label small fw-semibold text-muted">Expense name</label>
                      <input
                        type="text"
                        className="form-control form-control-sm bg-white"
                        value={activeExpense.name || ""}
                        onChange={(e) => updateActiveExpense("name", e.target.value)}
                      />
                    </div>
                    <div className="col-12 col-md-5">
                      <label className="form-label small fw-semibold text-muted">Category</label>
                      <select
                        className="form-select form-select-sm bg-white"
                        value={activeExpense.category || ""}
                        onChange={(e) => updateActiveExpense("category", e.target.value)}
                      >
                        {categories.map((c) => (
                          <option key={c.name} value={c.name}>{c.emoji || "📌"} {c.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Who is this for? */}
                <div className="bg-light p-3 rounded-4 border">
                  <div className="d-flex align-items-center gap-2 mb-1">
                    <span className="text-secondary">👤</span>
                    <h6 className="fw-bold small text-dark mb-0">Who is this for?</h6>
                  </div>
                  <p className="text-muted small mb-3" style={{ fontSize: "0.75rem" }}>Select the children this expense is for.</p>

                  <div className="d-flex flex-wrap gap-2">
                    {family.children.map((child) => {
                      const isChecked = activeExpense.children?.includes(child.id);
                      const cColor = child.color || "#2563eb";
                      return (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => toggleChild(child.id)}
                          aria-pressed={!!isChecked}
                          className="btn fw-semibold px-3 py-2"
                          style={{
                            backgroundColor: isChecked ? cColor : "transparent",
                            borderColor: cColor,
                            borderWidth: "2px",
                            color: isChecked ? "#fff" : cColor,
                          }}
                        >
                          {child.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Monthly Cost */}
                <div className="bg-light p-3 rounded-4 border">
                  <div className="d-flex align-items-center gap-2 mb-1">
                    <span className="text-secondary">💷</span>
                    <h6 className="fw-bold small text-dark mb-0">Monthly cost</h6>
                  </div>
                  <p className="text-muted small mb-2" style={{ fontSize: "0.75rem" }}>How much does this cost each month?</p>
                  
                  <div className="input-group input-group-sm">
                    <span className="input-group-text bg-white">£</span>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control bg-white"
                      value={activeExpense.monthlyCost || 0}
                      onChange={(e) => updateActiveExpense("monthlyCost", parseFloat(e.target.value) || 0)}
                    />
                  </div>
                </div>

                {/* Expected End Date */}
                <div className="bg-light p-3 rounded-4 border">
                  <div className="d-flex align-items-center gap-2 mb-1">
                    <span className="text-secondary">🗓️</span>
                    <h6 className="fw-bold small text-dark mb-0">Expected end date</h6>
                  </div>
                  <p className="text-muted small mb-2" style={{ fontSize: "0.75rem" }}>
                    Optional. Once this date passes, the expense is hidden from the dashboard automatically.
                  </p>
                  <div className="d-flex align-items-center gap-2">
                    <input
                      type="date"
                      className="form-control form-control-sm bg-white"
                      style={{ maxWidth: "220px" }}
                      value={activeExpense.endDate || ""}
                      onChange={(e) => updateActiveExpense("endDate", e.target.value || undefined)}
                    />
                    {activeExpense.endDate && (
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() => updateActiveExpense("endDate", undefined)}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Contributors Breakdown */}
                <div className="bg-light p-3 rounded-4 border">
                  <div className="d-flex flex-wrap justify-content-between align-items-start gap-1 mb-1">
                    <div className="d-flex align-items-center gap-2">
                      <span className="text-secondary">👥</span>
                      <h6 className="fw-bold small text-dark mb-0">Contributors</h6>
                    </div>
                    <small className="fw-bold text-muted text-end" style={{ fontSize: "0.75rem" }}>
                      <span className="d-block">
                        Total: {formatCurrency(activeExpense.monthlyCost)}/month
                      </span>
                      {Math.abs(remainingToSplit) > 0.004 && (
                        <span
                          className={`d-block ${remainingToSplit > 0 ? "text-warning" : "text-danger"}`}
                        >
                          ({remainingToSplit > 0
                            ? `${formatCurrency(remainingToSplit)} remaining`
                            : `${formatCurrency(Math.abs(remainingToSplit))} over`})
                        </span>
                      )}
                    </small>
                  </div>
                  <p className="text-muted small mb-3" style={{ fontSize: "0.75rem" }}>How is this paid between you?</p>

                  <div className="row g-2 mb-3">
                    {family.payers.map((payer) => {
                      const amountPaid = activeExpense.paidBy?.[payer.id] || 0;
                      const percentage = activeExpense.monthlyCost > 0 
                        ? Math.round((amountPaid / activeExpense.monthlyCost) * 100) 
                        : 0;

                      return (
                        <div key={payer.id} className="col-12 col-sm-6 col-md-3">
                          <div className="p-2 border rounded-3 bg-white shadow-sm">
                            <div className="d-flex align-items-center gap-2 mb-2">
                              <span
                                className="badge rounded-circle text-white d-flex align-items-center justify-content-center fw-bold"
                                style={{ width: "22px", height: "22px", backgroundColor: payer.color || "#2563eb", fontSize: "0.7rem" }}
                              >
                                {payer.initial || payer.name?.[0]}
                              </span>
                              <span className="small fw-bold text-dark">{payer.name}</span>
                            </div>
                            <div className="input-group input-group-sm mb-2">
                              <span className="input-group-text bg-light px-2">£</span>
                              <input
                                type="number"
                                step="0.01"
                                className="form-control px-2"
                                value={amountPaid}
                                onChange={(e) => updatePayerAmount(payer.id, e.target.value)}
                              />
                            </div>
                            <input
                              type="range"
                              className="form-range"
                              style={{ accentColor: payer.color || "#2563eb" }}
                              min="0"
                              max={Math.max(Number(activeExpense.monthlyCost) || 0, amountPaid)}
                              step="0.01"
                              value={amountPaid}
                              onChange={(e) => updatePayerAmount(payer.id, e.target.value)}
                              aria-label={`${payer.name}'s share`}
                            />
                            <div className="d-flex align-items-center justify-content-between">
                              <div className="progress flex-grow-1 me-2 bg-light" style={{ height: "4px" }}>
                                <div
                                  className="progress-bar rounded"
                                  style={{ width: `${percentage}%`, backgroundColor: payer.color || "#2563eb" }}
                                />
                              </div>
                              <small className="text-muted fw-semibold" style={{ fontSize: "0.65rem" }}>{percentage}%</small>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Payer action buttons: a consistent-size button group. Every
                      button is forced to a single line (with ellipsis as a
                      fallback for long names) so they're always the same
                      height, whichever row they wrap to on mobile. Past ~3
                      payers, individual "X pays all" shortcuts move into a
                      single dropdown so the row stays scannable regardless of
                      family size. */}
                  <div className="row g-2">
                    <div className="col-6 col-lg">
                      <button
                        type="button"
                        className="btn btn-outline-secondary bg-white fw-semibold w-100 py-2 text-truncate"
                        onClick={handleSplitEvenly}
                      >
                        Split evenly
                      </button>
                    </div>
                    {family.payers.length > 3 ? (
                      <div className="col-6 col-lg dropdown">
                        <button
                          type="button"
                          className="btn btn-dark fw-semibold w-100 py-2 text-truncate dropdown-toggle"
                          data-bs-toggle="dropdown"
                          aria-expanded="false"
                        >
                          Assign all to…
                        </button>
                        <ul className="dropdown-menu">
                          {family.payers.map((p) => (
                            <li key={p.id}>
                              <button
                                type="button"
                                className="dropdown-item d-flex align-items-center gap-2"
                                onClick={() => handlePayerPaysAll(p.id)}
                              >
                                <span
                                  className="rounded-circle flex-shrink-0"
                                  style={{ width: 10, height: 10, backgroundColor: p.color || "#2563eb" }}
                                />
                                {p.name} pays all
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      family.payers.map((p) => {
                        const pColor = p.color || "#2563eb";
                        return (
                          <div key={p.id} className="col-6 col-lg">
                            <button
                              type="button"
                              className="btn text-white fw-semibold w-100 py-2 text-truncate"
                              style={{ backgroundColor: pColor, borderColor: pColor }}
                              onClick={() => handlePayerPaysAll(p.id)}
                            >
                              {p.name} pays all
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Single Payment Calculator Section */}
                <div className="bg-light p-3 rounded-4 border">
                  <button
                    type="button"
                    className="btn d-flex align-items-center justify-content-between w-100 p-0 text-start"
                    onClick={() => setShowCalculator((prev) => !prev)}
                    aria-expanded={showCalculator}
                  >
                    <div className="d-flex align-items-center gap-2">
                      <Calculator size={16} className="text-secondary" />
                      <div>
                        <h6 className="fw-bold small text-dark mb-0">One-off payment</h6>
                        <p className="text-muted mb-0" style={{ fontSize: "0.75rem" }}>
                          Spread a single payment across months, and log it as paid.
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      size={16}
                      className="text-muted flex-shrink-0"
                      style={{
                        transition: "transform .15s",
                        transform: showCalculator ? "rotate(180deg)" : "none",
                      }}
                    />
                  </button>

                  {showCalculator && (
                    <div className="card bg-white border p-3 mt-3 rounded-3 shadow-sm">
                      <div className="row g-2 align-items-end">
                        <div className="col-12 col-sm-4">
                          <label className="form-label small text-muted mb-1">Total Single Payment Amount</label>
                          <div className="input-group input-group-sm">
                            <span className="input-group-text">£</span>
                            <input
                              type="number"
                              step="0.01"
                              className="form-control"
                              placeholder="e.g. 1200"
                              value={calcAmount}
                              onChange={(e) => setCalcAmount(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="col-12 col-sm-4">
                          <label className="form-label small text-muted mb-1">Date Paid</label>
                          <input
                            type="date"
                            className="form-control form-control-sm"
                            value={calcDate}
                            onChange={(e) => setCalcDate(e.target.value)}
                          />
                        </div>
                        <div className="col-12 col-sm-4">
                          <label className="form-label small text-muted mb-1">Number of Months</label>
                          <input
                            type="number"
                            min="1"
                            className="form-control form-control-sm"
                            value={calcMonths}
                            onChange={(e) => setCalcMonths(e.target.value)}
                          />
                        </div>
                        <div className="col-12 col-sm-4">
                          <label className="form-label small text-muted mb-1">Paid By</label>
                          <select
                            className="form-select form-select-sm"
                            value={calcPayerId}
                            onChange={(e) => setCalcPayerId(e.target.value)}
                          >
                            <option value="">Unattributed</option>
                            {family.payers.map((payer) => (
                              <option key={payer.id} value={payer.id}>
                                {payer.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="d-flex align-items-center justify-content-between mt-3 pt-2 border-top flex-wrap gap-2">
                        <div className="small text-muted">
                          <div>
                            Resulting Monthly Cost: <strong className="text-primary">{formatCurrency(calculatedMonthlySplit)}</strong>/month
                          </div>
                          {calculatedEndDate && (
                            <div>
                              Covers costs through{" "}
                              <strong className="text-dark">{formatDisplayDate(calculatedEndDate)}</strong> — sets
                              the expected end date
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm px-3 fw-semibold"
                          disabled={!(parseFloat(calcAmount) > 0)}
                          onClick={handleApplyCalculatedCost}
                        >
                          Apply &amp; log payment
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </form>
            </div>
          ) : (
            <div className="card border-0 shadow-sm p-4 text-center text-muted rounded-4 bg-white">
              Select an expense from the list to view or edit details.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}