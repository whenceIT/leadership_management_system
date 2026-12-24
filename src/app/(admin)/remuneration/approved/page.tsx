'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SectionCard,
  inputClass,
} from '@/components/remuneration/ui';
import { currentPeriod, formatMonth, formatZMW, periodList } from '@/lib/remuneration/format';
import type { ManagerProfile, RemunerationStatement } from '@/lib/remuneration/types';
import { fetchManagers, fetchStatementsFromBackend } from '@/services/RemunerationService';

export default function RemunerationApprovedPage() {
  const [statements, setStatements] = useState<RemunerationStatement[]>([]);
  const [managers, setManagers] = useState<ManagerProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState('');
  const [expandedPeriods, setExpandedPeriods] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [managersRes, statementsRes] = await Promise.all([
        fetchManagers(),
        fetchStatementsFromBackend(),
      ]);
      setManagers(managersRes.managers);
      setStatements(statementsRes.statements.filter((s) => s.status === 'approved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load approved statements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () => (period ? statements.filter((s) => s.period === period) : statements),
    [statements, period]
  );

  const byPeriod = useMemo(() => {
    const groups = new Map<string, RemunerationStatement[]>();
    filtered.forEach((s) => {
      if (!groups.has(s.period)) groups.set(s.period, []);
      groups.get(s.period)!.push(s);
    });
    return Array.from(groups.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filtered]);

  const managerById = useMemo(() => {
    const map = new Map<string, ManagerProfile>();
    managers.forEach((m) => map.set(m.id, m));
    return map;
  }, [managers]);

  const resolveRole = (s: RemunerationStatement) =>
    s.roleName || managerById.get(s.managerId)?.roleName || '—';
  const resolveScope = (s: RemunerationStatement) => {
    const mgr = managerById.get(s.managerId);
    const parts = [
      s.roleName || mgr?.roleName,
      s.scopeLabel || mgr?.scope?.officeName,
      mgr?.scope?.districtName,
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : '—';
  };

  const periods = useMemo(
    () => Array.from(new Set(statements.map((s) => s.period))).sort().reverse(),
    [statements]
  );

  const exportForPayroll = () => {
    if (filtered.length === 0) return;
    const headers = [
      'Manager Name',
      'Role',
      'Scope',
      'Period',
      'Tier',
      'Tier Label',
      'Net Cash Pay',
      'Gross Pay',
      'Total Company Cost',
      'Approved By',
      'Approved At',
    ];
    const csvRows = filtered.map((s) => [
      s.managerName,
      resolveRole(s),
      resolveScope(s),
      s.period,
      s.qualification?.tier ?? '',
      s.qualification?.label ?? '',
      s.netCashPay,
      s.grossPay,
      s.totalCompanyCost,
      s.approvedBy ?? '',
      s.approvedAt ?? '',
    ]);
    const csv = [headers, ...csvRows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `remuneration-approved-payroll-${period || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Managerial remuneration"
        title="Approved statements"
        description="All statements that have been approved, grouped by pay period."
        actions={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={exportForPayroll}
              disabled={filtered.length === 0}
              className="rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-medium text-gray-700 shadow-sm outline-none hover:bg-gray-50 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              Export for payroll
            </button>
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 whitespace-nowrap">
              Pay period
            </label>
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className={inputClass}
            >
              <option value="">All periods</option>
              {periods.map((p) => (
                <option key={p} value={p}>
                  {formatMonth(p)}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {loading ? (
        <LoadingState label="Loading approved statements…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No approved statements" description="Approved statements will appear here." />
      ) : (
        <div className="space-y-3">
          {byPeriod.map(([periodKey, rows]) => {
            const expanded = expandedPeriods.has(periodKey);
            return (
              <SectionCard
                key={periodKey}
                title={formatMonth(periodKey)}
                description={`${rows.length} approved statement${rows.length !== 1 ? 's' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpandedPeriods((prev) => {
                      const next = new Set(prev);
                      if (next.has(periodKey)) next.delete(periodKey);
                      else next.add(periodKey);
                      return next;
                    });
                  }}
                  className="mb-3 text-xs font-semibold text-brand-600 dark:text-brand-300"
                >
                  {expanded ? 'Collapse' : 'Expand'}
                </button>
                {expanded && (
                  <div className="overflow-auto">
                    <table className="w-full min-w-[1000px] text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500 dark:border-gray-600 dark:text-gray-400">
                          <th className="pb-3 pr-4 font-semibold">Manager</th>
                          <th className="pb-3 pr-4 font-semibold">Role</th>
                          <th className="pb-3 pr-4 font-semibold">Scope</th>
                          <th className="pb-3 pr-4 font-semibold">Tier</th>
                          <th className="pb-3 pr-4 font-semibold">Tier Label</th>
                          <th className="pb-3 pr-4 text-right font-semibold">Net Cash Pay</th>
                          <th className="pb-3 pr-4 text-right font-semibold">Gross Pay</th>
                          <th className="pb-3 pr-4 text-right font-semibold">Company Cost</th>
                          <th className="pb-3 pr-4 font-semibold">Status</th>
                          <th className="pb-3 font-semibold">Approved By</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                        {rows.map((s) => (
                          <tr key={s.id}>
                            <td className="py-3 pr-4 font-medium text-gray-900 dark:text-white">{s.managerName}</td>
                            <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">{resolveRole(s)}</td>
                            <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">{resolveScope(s)}</td>
                            <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">{s.qualification?.tier ?? '—'}</td>
                            <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">{s.qualification?.label ?? '—'}</td>
                            <td className="py-3 pr-4 text-right tabular-nums text-gray-900 dark:text-white">{formatZMW(s.netCashPay)}</td>
                            <td className="py-3 pr-4 text-right tabular-nums text-gray-600 dark:text-gray-300">{formatZMW(s.grossPay)}</td>
                            <td className="py-3 pr-4 text-right tabular-nums text-gray-600 dark:text-gray-300">{formatZMW(s.totalCompanyCost)}</td>
                            <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">{s.status}</td>
                            <td className="py-3 text-gray-600 dark:text-gray-300">{s.approvedBy ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
