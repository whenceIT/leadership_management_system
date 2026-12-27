'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { StatementPanel } from '@/components/remuneration/StatementPanel';
import {
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  SectionCard,
  StatusBadge,
  TierBadge,
  inputClass,
} from '@/components/remuneration/ui';
import { currentPeriod, formatMonth, formatZMW, initialsOf, periodList } from '@/lib/remuneration/format';
import type { AuditEntry, ManagerProfile, RemunerationStatement, StatementStatus } from '@/lib/remuneration/types';
import { getProvinceId, getUserData, getUserId } from '@/utils/userContext';
import {
  fetchManagers,
  fetchStatementDetailFromBackend,
  fetchStatementsByProvince,
  updateStatementStatus,
  type ServiceAssessment,
} from '@/services/RemunerationService';

const FILTERS: { key: StatementStatus | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending_approval', label: 'Pending approval' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'finalised', label: 'Finalised' },
  { key: 'draft', label: 'Drafts' },
];

function isQualified(statement: RemunerationStatement): boolean {
  return statement.qualification?.tier !== null && statement.qualification?.tier !== undefined;
}

function hasBlockingError(statement: RemunerationStatement): boolean {
  return statement.flags?.some((flag) => flag.severity === 'error') ?? false;
}

const headerOutlineButtonClass =
  'rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-medium text-gray-700 shadow-sm outline-none hover:bg-gray-50 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700';

export default function RemunerationApprovalsPage() {
  const [statements, setStatements] = useState<RemunerationStatement[]>([]);
  const [counts, setCounts] = useState({
    total: 0,
    pendingApproval: 0,
    approved: 0,
    rejected: 0,
    finalised: 0,
  });
  const [period, setPeriod] = useState(currentPeriod());
  const [filter, setFilter] = useState<StatementStatus | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<RemunerationStatement | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [assessments, setAssessments] = useState<ServiceAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [approvedHistory, setApprovedHistory] = useState<RemunerationStatement[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [expandedPeriods, setExpandedPeriods] = useState<Set<string>>(new Set());
  const [managers, setManagers] = useState<ManagerProfile[]>([]);
  const canFinalise = getUserId() === 2708;

  const userProvinceId = getProvinceId();

  const managerProvinceMap = useMemo(() => {
    const map = new Map<string, number | null>();
    managers.forEach((m) => map.set(m.id, m.scope.provinceId));
    return map;
  }, [managers]);

  const isInProvince = useCallback(
    (statement: RemunerationStatement) => {
      if (!userProvinceId) return true;
      const provinceId = managerProvinceMap.get(statement.managerId);
      return provinceId === userProvinceId;
    },
    [userProvinceId, managerProvinceMap]
  );

  const downloadStatementsCsv = (
    rows: RemunerationStatement[],
    kind: 'qualified' | 'not-qualified' | 'approved'
  ) => {
    if (rows.length === 0) return;
    const includeApproval = kind === 'approved';
    const headers = [
      'Manager Name',
      'Role',
      'Scope',
      'Period',
      'Tier',
      'Tier Label',
      'Status',
      'Net Cash Pay',
      'Gross Pay',
      'Total Company Cost',
      'Qualification Reason',
      ...(includeApproval ? ['Approved By', 'Approved At'] : []),
    ];
    const csvRows = rows.map((s) => [
      s.managerName,
      s.roleName,
      s.scopeLabel,
      s.period,
      s.qualification?.tier ?? '',
      s.qualification?.label ?? "",
      s.status,
      s.netCashPay,
      s.grossPay,
      s.totalCompanyCost,
      s.qualification?.reason ?? "",
      ...(includeApproval ? [s.approvedBy ?? '', s.approvedAt ?? ''] : []),
    ]);
    const csv = [headers, ...csvRows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `remuneration-${kind}-${period || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const load = useCallback(
    async () => {
      setLoading(true);
      setError(null);
      try {
        const provinceId = userProvinceId || 1;
        const [managersRes, statementsRes] = await Promise.all([
          fetchManagers(),
          fetchStatementsByProvince(provinceId),
        ]);
        setManagers(managersRes.managers);
        setStatements(statementsRes.statements);
        setCounts(statementsRes.counts);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load the approval queue.');
      } finally {
        setLoading(false);
      }
    },
    [userProvinceId]
  );

  useEffect(() => {
    load();
  }, [load]);

  /* The saved approval history is loaded independently of the queue's
   * status filter: approvals are persisted to the database by
   * PATCH /api/remuneration/statements/[id], so this section still lists
   * (and can export) every approved/finalised statement after a reload. */
  const loadApprovedHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const provinceId = userProvinceId || 1;
      const [managersRes, statementsRes] = await Promise.all([
        fetchManagers(),
        fetchStatementsByProvince(provinceId),
      ]);
      setManagers(managersRes.managers);
      const combined = [...statementsRes.statements]
        .filter((s) => s.status === 'approved' || s.status === 'finalised')
        .sort((a, b) => (b.approvedAt ?? b.updatedAt).localeCompare(a.approvedAt ?? a.updatedAt));
      setApprovedHistory(combined);
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : 'Unable to load the saved approval history.'
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [userProvinceId]);

  useEffect(() => {
    loadApprovedHistory();
  }, [loadApprovedHistory]);

  const selected = useMemo(
    () => statements.find((statement) => statement.id === selectedId) ?? null,
    [statements, selectedId]
  );
  const selectedForReview = selectedDetail?.id === selectedId ? selectedDetail : selected;

  /* The queue split by qualification, and the subset bulk approval may act
   * on: qualified, awaiting approval and carrying no blocking error. The
   * server re-checks the transition and the errors on every statement. */
  const qualifiedStatements = statements.filter(isQualified);
  const unqualifiedStatements = statements.filter((statement) => !isQualified(statement));
  const approvableStatements = statements.filter(
    (statement) =>
      statement.status === 'pending_approval' && isQualified(statement) && !hasBlockingError(statement)
  );
  const blockedQualifiedPendingCount = statements.filter(
    (statement) =>
      statement.status === 'pending_approval' && isQualified(statement) && hasBlockingError(statement)
  ).length;
  const notQualifiedPendingCount = statements.filter(
    (statement) => statement.status === 'pending_approval' && !isQualified(statement)
  ).length;

  const statementsByPeriod = useMemo(() => {
    const groups = new Map<string, RemunerationStatement[]>();
    statements.forEach((s) => {
      const key = s.period;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(s);
    });
    return Array.from(groups.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [statements]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedDetail(null);
      setAudit([]);
      setAssessments([]);
      setDetailError(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    setSelectedDetail(null);
    setDetailError(null);
    fetchStatementDetailFromBackend(selectedId)
      .then((response) => {
        if (active) {
          setSelectedDetail(response.statement);
          setAudit(response.audit);
          setAssessments(response.assessments ?? []);
        }
      })
      .catch((err) => {
        if (active) {
          setAudit([]);
          setAssessments([]);
          setDetailError(err instanceof Error ? err.message : 'Unable to load full statement details.');
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, statements]);

  const act = async (status: StatementStatus) => {
    if (!selectedId) return;
    setWorking(true);
    setError(null);
    try {
      await updateStatementStatus(selectedId, {
        status,
        reason: rejectReason || undefined,
        actor: 'Administrator',
      });
      setNotice(
        status === 'approved'
          ? 'Statement approved, saved to the database and listed in the saved approval history below.'
          : status === 'rejected'
          ? 'Statement rejected. The reason is recorded for audit.'
          : 'Statement finalised for payroll and saved to the database.'
      );
      setRejectReason('');
      await load();
      await loadApprovedHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update the statement.');
    } finally {
      setWorking(false);
    }
  };

  /* Approves every qualified statement awaiting approval in the current
   * queue, one at a time through the same status endpoint used for a single
   * approval (transition, blocking-error guard, audit trail and
   * remuneration-service sync included). Managers who did not qualify a
   * tier, and qualified managers still carrying a validation error, are
   * left untouched. */
  const approveAllQualified = async () => {
    if (bulkApproving || approvableStatements.length === 0) return;

    const confirmed = confirm(
      `Approve ${approvableStatements.length} qualified statement(s) awaiting approval` +
        `${period ? ` for ${formatMonth(period)}` : ''}?\n\n` +
        `Managers who did not qualify a tier (${notQualifiedPendingCount} awaiting approval) ` +
        `will not be approved.` +
        (blockedQualifiedPendingCount > 0
          ? `\n${blockedQualifiedPendingCount} qualified statement(s) with validation errors will also be skipped.`
          : '')
    );
    if (!confirmed) return;

    const eligible = approvableStatements;
    setBulkApproving(true);
    setBulkProgress({ done: 0, total: eligible.length });
    setError(null);
    setNotice(null);

    let approved = 0;
    const failures: { name: string; message: string }[] = [];

    for (const [index, statement] of eligible.entries()) {
      try {
        await updateStatementStatus(statement.id, {
          status: 'approved',
          actor: 'Administrator',
        });
        approved += 1;
      } catch (err) {
        failures.push({
          name: statement.managerName,
          message: err instanceof Error ? err.message : 'Unable to approve the statement.',
        });
      }
      setBulkProgress({ done: index + 1, total: eligible.length });
    }

    setBulkApproving(false);
    setBulkProgress(null);
    await load();
    await loadApprovedHistory();

    if (failures.length > 0) {
      setError(
        `Approved ${approved} of ${eligible.length} qualified statement(s). ${failures.length} ` +
          `could not be approved: ${failures.map((failure) => `${failure.name} (${failure.message})`).join('; ')}`
      );
    } else {
      setNotice(
        `Approved all ${approved} qualified statement(s) and saved them to the database — they are listed in the saved approval history below.` +
          (notQualifiedPendingCount > 0
            ? ` ${notQualifiedPendingCount} manager(s) who did not qualify a tier were not approved — export them separately for follow-up.`
            : '')
      );
    }
  };

  /* An unresolved error blocks the approval: the statement has to be
   * recalculated on a confirmed tier or a verified result first. */
  const blockingErrors = useMemo(
    () => (selected?.flags ?? []).filter((flag) => flag.severity === 'error'),
    [selected]
  );

  const selectFromHistory = (statement: RemunerationStatement) => {
    if (bulkApproving) return;
    setPeriod(statement.period);
    setFilter('all');
    setSelectedId(statement.id);
    setNotice(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Managerial remuneration"
        title="Provincial approval workflow"
        description="Verify and approve statements scoped to your province. Every action is written to the audit trail with the actor and the time."
        actions={
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between w-full sm:w-auto">
            <div className="flex items-center gap-3 w-full sm:w-auto flex-wrap">
              <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 whitespace-nowrap">
                Pay period
              </label>
              <select
                value={period}
                onChange={(event) => setPeriod(event.target.value)}
                disabled={bulkApproving}
                className="rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-medium text-gray-700 shadow-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
              >
                <option value="">All periods</option>
                {periodList(18).map((item) => (
                  <option key={item} value={item}>
                    {formatMonth(item)}
                  </option>
                ))}
              </select>
              <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 whitespace-nowrap">
                Status
              </label>
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value as StatementStatus | 'all')}
                disabled={bulkApproving}
                className="rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-medium text-gray-700 shadow-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
              >
                {FILTERS.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-end">
              <PrimaryButton
                onClick={approveAllQualified}
                disabled={bulkApproving || approvableStatements.length === 0}
              >
                {bulkApproving && bulkProgress
                  ? `Approving ${bulkProgress.done}/${bulkProgress.total}…`
                  : `Approve all qualified (${approvableStatements.length})`}
              </PrimaryButton>
              <button
                type="button"
                onClick={() => downloadStatementsCsv(qualifiedStatements, 'qualified')}
                disabled={qualifiedStatements.length === 0 || bulkApproving}
                title="Export managers who qualified in a tier"
                className={headerOutlineButtonClass}
              >
                Export qualified ({qualifiedStatements.length})
              </button>
              <button
                type="button"
                onClick={() => downloadStatementsCsv(unqualifiedStatements, 'not-qualified')}
                disabled={unqualifiedStatements.length === 0 || bulkApproving}
                title="Export managers who did not qualify a tier"
                className={headerOutlineButtonClass}
              >
                Export not qualified ({unqualifiedStatements.length})
              </button>
            </div>
          </div>
        }
      />

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          {notice}
        </div>
      ) : null}

      {error ? <ErrorState message={error} onRetry={() => load()} /> : null}

      <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        <aside>
          <SectionCard
            title="Queue"
            description={`${counts.pendingApproval} awaiting approval · ${counts.approved} approved · ${counts.finalised} finalised · ${qualifiedStatements.length} qualified · ${unqualifiedStatements.length} not qualified`}
          >
            {loading ? (
              <LoadingState label="Loading statements…" />
            ) : statements.length === 0 ? (
              <EmptyState
                title="Nothing to review"
                description="Statements submitted from the calculator appear here for approval."
              />
            ) : (
              <div className="max-h-[600px] space-y-2 overflow-y-auto pr-1">
                {statementsByPeriod.map(([periodKey, periodStatements]) => {
                  const expanded = expandedPeriods.has(periodKey);
                  return (
                    <div key={periodKey} className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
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
                        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left bg-gray-50 dark:bg-gray-700/40 hover:bg-gray-100 dark:hover:bg-gray-700/60 transition"
                      >
                        <span className="text-sm font-semibold text-gray-900 dark:text-white">
                          {formatMonth(periodKey)}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {periodStatements.length} statement{periodStatements.length !== 1 ? 's' : ''}
                        </span>
                      </button>
                      {expanded && (
                        <ul className="space-y-2 p-2">
                          {periodStatements.map((statement) => (
                            <li key={statement.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedId(statement.id);
                                  setNotice(null);
                                }}
                                className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition ${
                                  selectedId === statement.id
                                    ? 'border-brand-300 bg-brand-50/60 dark:border-brand-500/40 dark:bg-brand-500/10'
                                    : 'border-gray-200 hover:border-brand-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-700/40'
                                }`}
                              >
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-600 dark:bg-gray-700 dark:text-gray-200">
                                  {initialsOf(statement.managerName)}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center justify-between gap-2">
                                    <span className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                                      {statement.managerName}
                                    </span>
                                    <StatusBadge status={statement.status} />
                                  </span>
                                  <span className="mt-0.5 block truncate text-xs text-gray-500 dark:text-gray-400">
                                    {statement.roleName} · {statement.scopeLabel}
                                  </span>
                                  <span className="mt-1.5 flex items-center gap-2">
                                    <TierBadge
                                      tier={statement.qualification?.tier ?? null}
                                      label={statement.qualification?.label ?? ""}
                                      proposed={statement.qualification?.status === 'proposed'}
                                    />
                                    <span className="text-xs tabular-nums text-gray-500 dark:text-gray-400">
                                      Net {formatZMW(statement.netCashPay)}
                                    </span>
                                  </span>
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </aside>

        <div className="min-w-0 space-y-6">
          {selected ? (
            <>
              <SectionCard
                title={`${selected.managerName} — ${selected.roleName}`}
                description={`${selected.scopeLabel} · ${formatMonth(selected.period)} · prepared by ${selected.createdBy}`}
                actions={
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selected.status} />
                    <TierBadge
                      tier={selected.qualification?.tier ?? null}
                      label={selected.qualification?.label ?? ""}
                      proposed={selected.qualification?.status === 'proposed'}
                    />
                  </div>
                }
              >
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Qualification
                    </dt>
                    <dd className="mt-1 text-sm text-gray-800 dark:text-gray-100">
                      {selected.qualification?.reason ?? ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Net cash pay
                    </dt>
                    <dd className="mt-1 text-sm font-bold text-gray-900 dark:text-white">
                      {formatZMW(selected.netCashPay)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Company cost
                    </dt>
                    <dd className="mt-1 text-sm font-bold text-gray-900 dark:text-white">
                      {formatZMW(selected.totalCompanyCost)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Last updated
                    </dt>
                    <dd className="mt-1 text-sm text-gray-800 dark:text-gray-100">
                      {new Date(selected.updatedAt).toLocaleString('en-GB')}
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-wrap items-end gap-3 border-t border-gray-100 pt-5 dark:border-gray-700">
                  {blockingErrors.length > 0 ? (
                    <div className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                      <p className="font-semibold">
                        This statement cannot be approved or finalised while{' '}
                        {blockingErrors.length > 1
                          ? `${blockingErrors.length} validation errors stand`
                          : 'a validation error stands'}
                        .
                      </p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5">
                        {blockingErrors.map((flag) => (
                          <li key={flag.code}>{flag.message}</li>
                        ))}
                      </ul>
                      <p className="mt-1">
                        Correct the underlying result and recalculate the statement before it goes
                        to payroll.
                      </p>
                    </div>
                  ) : null}
                  {selected.status !== 'finalised' ? (
                    <div className="min-w-[260px] flex-1">
                      <Field
                        label="Rejection reason"
                        hint="Required when rejecting. Recorded against the statement."
                      >
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(event) => setRejectReason(event.target.value)}
                          placeholder="e.g. Performance result not verified by internal audit"
                          className={inputClass}
                        />
                      </Field>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-3">
                    {selected.status === 'pending_approval' ? (
                      <>
                        <SecondaryButton onClick={() => act('rejected')} disabled={working || bulkApproving}>
                          Reject
                        </SecondaryButton>
                        <PrimaryButton
                          onClick={() => act('approved')}
                          disabled={working || bulkApproving || blockingErrors.length > 0}
                        >
                          Approve
                        </PrimaryButton>
                      </>
                    ) : null}
                    {selected.status === 'approved' && canFinalise ? (
                      <PrimaryButton
                        onClick={() => act('finalised')}
                        disabled={working || bulkApproving || blockingErrors.length > 0}
                      >
                        Finalise for payroll
                      </PrimaryButton>
                    ) : null}
                    {selected.status === 'rejected' ? (
                      <PrimaryButton onClick={() => act('pending_approval')} disabled={working || bulkApproving}>
                        Return for review
                      </PrimaryButton>
                    ) : null}
                    {selected.status === 'draft' ? (
                      <PrimaryButton onClick={() => act('pending_approval')} disabled={working || bulkApproving}>
                        Submit for approval
                      </PrimaryButton>
                    ) : null}
                  </div>
                </div>
              </SectionCard>

              {detailError ? (
                <ErrorState message={`Could not load the full statement details: ${detailError}`} />
              ) : null}
              <StatementPanel computation={selectedForReview ?? selected} />

              <SectionCard
                title="Remuneration service assessment"
                description="The monthly assessment recorded in the remuneration service for this manager's assignment."
              >
                {detailLoading ? (
                  <LoadingState label="Loading the service assessment…" />
                ) : assessments.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    No assessment recorded in the remuneration service yet. Approving the
                    statement records the decision there.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {assessments.map((assessment) => (
                      <li
                        key={assessment.id}
                        className="rounded-xl border border-gray-200 px-4 py-3 dark:border-gray-700"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">
                            {assessment.assessment_period}
                          </p>
                          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-700 dark:bg-white/10 dark:text-gray-300">
                            {assessment.assessment_status}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                          {assessment.achievement_percentage !== null
                            ? `Achievement ${assessment.achievement_percentage}%`
                            : 'Achievement not recorded'}
                          {assessment.decision ? ` · Decision: ${assessment.decision}` : ''}
                        </p>
                        {assessment.decision_notes ? (
                          <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
                            {assessment.decision_notes}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              <SectionCard
                title="Audit trail"
                description="Who changed a rule, who verified the performance, who approved the calculation and when."
              >
                {detailLoading ? (
                  <LoadingState label="Loading the audit trail…" />
                ) : audit.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    No audit entries recorded for this statement yet.
                  </p>
                ) : (
                  <ol className="space-y-3">
                    {audit.map((entry) => (
                      <li key={entry.id} className="flex gap-3">
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-400" />
                        <div>
                          <p className="text-sm text-gray-800 dark:text-gray-100">{entry.detail}</p>
                          <p className="text-xs text-gray-400 dark:text-gray-500">
                            {entry.actor} · {entry.action} ·{' '}
                            {new Date(entry.at).toLocaleString('en-GB')}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </SectionCard>
            </>
          ) : (
            <SectionCard title="Statement" description="Select a statement from the queue to review it.">
              <EmptyState
                title="No statement selected"
                description="Choose a statement from the queue to review the calculation, approve the figures and finalise them for payroll."
              />
            </SectionCard>
          )}
        </div>
      </div>

      <SectionCard
        title="Approved statements — saved history"
        description={`${approvedHistory.length} approved/finalised statement(s) ${
          period ? `for ${formatMonth(period)}` : 'across all periods'
        } · saved to the database when approved and kept after reloads and recalculations. Select a row to reopen it.`}
        actions={
          <button
            type="button"
            onClick={() => downloadStatementsCsv(approvedHistory, 'approved')}
            disabled={approvedHistory.length === 0 || historyLoading || bulkApproving}
            className={headerOutlineButtonClass}
          >
            Export approved ({approvedHistory.length})
          </button>
        }
      >
        {historyLoading ? (
          <LoadingState label="Loading the saved approval history…" />
        ) : historyError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
            <p>{historyError}</p>
            <SecondaryButton onClick={() => loadApprovedHistory()} className="mt-3">
              Retry
            </SecondaryButton>
          </div>
        ) : approvedHistory.length === 0 ? (
          <EmptyState
            title="No approved statements saved yet"
            description="Approved and finalised statements are saved to the database and listed here, so they can be reopened and exported after this page is reloaded."
          />
        ) : (
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500 dark:border-gray-600 dark:text-gray-400">
                  <th className="pb-3 pr-4 font-semibold">Manager</th>
                  <th className="pb-3 pr-4 font-semibold">Role</th>
                  <th className="pb-3 pr-4 font-semibold">Tier</th>
                  <th className="pb-3 pr-4 font-semibold">Period</th>
                  <th className="pb-3 pr-4 font-semibold">Status</th>
                  <th className="pb-3 pr-4 text-right font-semibold">Net cash pay</th>
                  <th className="pb-3 pr-4 text-right font-semibold">Company cost</th>
                  <th className="pb-3 font-semibold">Approved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {approvedHistory.map((statement) => (
                  <tr
                    key={statement.id}
                    className={
                      selectedId === statement.id ? 'bg-brand-50/60 dark:bg-brand-500/10' : ''
                    }
                  >
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => selectFromHistory(statement)}
                        className="text-left font-medium text-gray-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-300"
                      >
                        {statement.managerName}
                      </button>
                      <p className="text-xs text-gray-400 dark:text-gray-500">
                        {statement.scopeLabel}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">
                      {statement.roleName}
                    </td>
                    <td className="py-3 pr-4">
                      <TierBadge
                        tier={statement.qualification?.tier ?? null}
                        label={statement.qualification?.label ?? ""}
                        proposed={statement.qualification?.status === 'proposed'}
                      />
                    </td>
                    <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">
                      {formatMonth(statement.period)}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={statement.status} />
                    </td>
                    <td className="py-3 pr-4 text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                      {formatZMW(statement.netCashPay)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-gray-600 dark:text-gray-300">
                      {formatZMW(statement.totalCompanyCost)}
                    </td>
                    <td className="py-3 text-gray-600 dark:text-gray-300">
                      {statement.approvedBy ?? '—'}
                      {statement.approvedAt ? (
                        <span className="block text-xs text-gray-400 dark:text-gray-500">
                          {new Date(statement.approvedAt).toLocaleString('en-GB')}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
