// Shared entry (payment) mutation logic — given a way to read the current
// expenses array and apply a new one, returns a `mutateEntries(expenseIndex,
// updater)` helper that swaps out just one expense's `entries` array.
//
// Persistence itself is left to the caller's `applyExpenses` function — every
// page now goes through the same useAutosave hook, so this just handles the
// array-splicing logic common to all of them.
export function useEntryMutations(getExpenses, applyExpenses) {
  const mutateEntries = (expenseIndex, updater) => {
    const expenses = getExpenses();
    if (!expenses || expenseIndex < 0) return;
    const target = expenses[expenseIndex];
    if (!target) return;
    const nextEntries = updater(Array.isArray(target.entries) ? target.entries : []);
    const nextExpenses = expenses.map((e, i) => (i === expenseIndex ? { ...e, entries: nextEntries } : e));
    applyExpenses(nextExpenses);
  };

  return { mutateEntries };
}
