export function calculateStaffAdequacyScore(
  actualLCs: number,
  branchCapacity: number | string | null | undefined
): number | null {
  if (branchCapacity === null || branchCapacity === undefined || branchCapacity === '') return null;

  const capacity = Number(branchCapacity);
  if (!Number.isFinite(actualLCs) || actualLCs < 0 || !Number.isFinite(capacity) || capacity <= 0) return null;

  return Math.min(Math.round((actualLCs / capacity) * 100), 100);
}

// Count actual Loan Consultants (filled positions), preferring explicit API totals.
export function getActualLCs(data: any): number {
  if (!data) return 0;

  const direct = data.actual_lcs ?? data.consultant_count ?? data.total_lcs ?? data.total_actual_lcs ?? data.total_staff;
  if (direct !== null && direct !== undefined && direct !== '') {
    const count = Number(direct);
    if (Number.isFinite(count) && count >= 0) return count;
  }

  const branchArray: any[] = Array.isArray(data) ? data : (data.branches ?? []);
  if (branchArray.length > 0) {
    return branchArray.reduce(
      (sum: number, b: any) => sum + Number(b.actual_lcs ?? b.consultant_count ?? b.total_lcs ?? b.total_staff ?? 0),
      0
    );
  }

  return 0;
}
