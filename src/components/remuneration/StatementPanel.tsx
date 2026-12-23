'use client';

import React from 'react';

import { formatZMW, formatPercent } from '@/lib/remuneration/format';
import type { RemunerationComputation } from '@/lib/remuneration/types';
import { FlagList, MoneyRow, SectionCard, TierBadge } from './ui';

function AllowanceMemo({ computation }: { computation: RemunerationComputation }) {
  const { travel = 0, fuel = 0, includedInGross = 0 } = computation.benefits ?? {};
  if (!includedInGross) return null;
  return (
    <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
      Travel {formatZMW(travel)}
      {fuel ? ` and fuel ${formatZMW(fuel)}` : ''} are already inside gross pay and are
      not added again.
    </p>
  );
}

function ServicePayroll({ computation }: { computation: RemunerationComputation }) {
  const payroll = computation.payroll;
  const variance = computation.payrollVariance;
  if (!payroll) return null;

  return (
    <SectionCard
      title="Remuneration service payroll figure"
      description={`The figure the remuneration service calculates for this manager's assignment${
        payroll.assignmentId ? ` (assignment ${payroll.assignmentId})` : ''
      }.`}
      actions={
        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
          {payroll.packageLabel ?? 'Assigned package'}
          {payroll.packageTier ? ` · Tier ${payroll.packageTier}` : ''}
        </span>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <MoneyRow label="Gross pay" amount={formatZMW(payroll.grossPay)} />
          <MoneyRow
            label="Employee deductions"
            amount={`− ${formatZMW(payroll.employeeDeductions)}`}
            tone="deduction"
          />
          <MoneyRow
            label="Net cash pay"
            amount={formatZMW(payroll.netCashPay)}
            tone="positive"
            strong
          />
          <MoneyRow
            label="Housing paid to landlord"
            amount={formatZMW(payroll.housing)}
          />
          <MoneyRow
            label="Total direct value"
            amount={formatZMW(payroll.totalDirectValue)}
          />
          <MoneyRow
            label="Employer contributions"
            amount={formatZMW(payroll.employerContributions)}
          />
          <MoneyRow
            label="Total monthly cost to company"
            amount={formatZMW(payroll.totalCompanyCost)}
            strong
          />
        </div>

        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500">
            Configured components
          </p>
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {payroll.components.map((component) => (
              <li
                key={`${component.code}-${component.name}`}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-gray-800 dark:text-gray-100">
                    {component.name}
                  </span>
                  <span className="text-xs text-gray-400 dark:text-gray-500">
                    {component.componentType} · {component.paidBy}
                    {component.includedInGross ? ' · inside gross' : ''}
                    {component.includedInCompanyCost ? ' · in company cost' : ''}
                  </span>
                </span>
                <span className="tabular-nums font-semibold text-gray-900 dark:text-white">
                  {formatZMW(component.amount)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {variance ? (
        <div
          className={`mt-5 rounded-xl border px-4 py-3 text-sm ${
            variance.packageMatchesTier &&
            (variance.netCashPayPct === null || Math.abs(variance.netCashPayPct) <= 5)
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
          }`}
        >
          <p className="font-semibold">Reconciliation with the engine figure</p>
          <p className="mt-1">
            Net cash pay differs by {formatZMW(variance.netCashPay)}
            {variance.netCashPayPct !== null
              ? ` (${variance.netCashPayPct > 0 ? '+' : ''}${formatPercent(variance.netCashPayPct)})`
              : ''}{' '}
            and the total company cost by {formatZMW(variance.totalCompanyCost)}.
          </p>
          {variance.note ? <p className="mt-1">{variance.note}</p> : null}
        </div>
      ) : null}
    </SectionCard>
  );
}

export function StatementPanel({
  computation,
  showReference = true,
}: {
  computation: RemunerationComputation;
  showReference?: boolean;
}) {
  const { deductions, benefits, employerCosts, housing, bonus, qualification, reference } =
    computation;
  const safeHousing = housing ?? { continuityApplied: false, continuityAdjustment: 0, note: '', band: '', bandLabel: '', tierHousing: 0, paidHousing: 0 };
  const safeDeductions = deductions ?? { napsa: 0, nhima: 0, paye: 0, pension: 0, total: 0 };
  const safeBenefits = benefits ?? { housing: 0, travel: 0, fuel: 0, lifeInsurance: 0, medical: 0, total: 0, includedInGross: 0 };
  const safeEmployerCosts = employerCosts ?? { napsa: 0, nhima: 0, paye: 0, pension: 0, total: 0 };
  const safeBonus = bonus ?? { ruleCode: null, label: null, amount: 0, eligible: false, reason: '', conditions: [], payableOn: null };
  const safeQualification = qualification ?? { tier: null, label: '', seniority: '', criterion: '', basis: 'unqualified', reason: '', achievementPct: null, status: 'approved', nextTier: null, evaluatedTiers: [] };
  const safeReference = reference ?? { netPay: null, totalCompanyCost: null, netVariance: null, netVariancePct: null, costVariance: null, costVariancePct: null };

  const errors = (computation.flags ?? []).filter((flag) => flag.severity === 'error').length;

  return (
    <div className="space-y-6">
      <SectionCard
        title="Monthly remuneration statement"
        description={`${computation.roleName} · ${computation.period}`}
        actions={
          <div className="flex items-center gap-2">
            <TierBadge
              tier={safeQualification.tier}
              label={safeQualification.label}
              proposed={safeQualification.status === 'proposed'}
            />
          </div>
        }
      >
        <div className="grid gap-8 lg:grid-cols-2">
          {/* ------------------------- Employee view ------------------------- */}
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500">
              What the manager receives
            </h3>
            <MoneyRow
              label="Approved tier gross"
              amount={formatZMW(computation.approvedGrossPay ?? computation.grossPay)}
              hint="The gross pay attached to the qualifying tier in the approved structure."
            />
            {safeHousing.continuityApplied ? (
              <MoneyRow
                label="Less housing continuity"
                amount={`− ${formatZMW(safeHousing.continuityAdjustment)}`}
                tone="deduction"
                hint={safeHousing.note}
              />
            ) : null}
            <MoneyRow label="Gross pay" amount={formatZMW(computation.grossPay)} strong />
            <AllowanceMemo computation={computation} />
            <div className="mt-2 rounded-xl bg-gray-50 px-4 py-3 dark:bg-gray-900/60">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Less employee deductions
              </p>
              <MoneyRow label="PAYE" amount={`− ${formatZMW(safeDeductions.paye)}`} tone="deduction" />
              <MoneyRow label="NAPSA" amount={`− ${formatZMW(safeDeductions.napsa)}`} tone="deduction" />
              <MoneyRow label="NHIMA" amount={`− ${formatZMW(safeDeductions.nhima)}`} tone="deduction" />
              <MoneyRow label="Pension contribution" amount={`− ${formatZMW(safeDeductions.pension)}`} tone="deduction" />
              <MoneyRow
                label="Total employee deductions"
                amount={`− ${formatZMW(safeDeductions.total)}`}
                tone="deduction"
                strong
              />
            </div>
            <MoneyRow
              label="Net cash pay"
              amount={formatZMW(computation.netCashPay)}
              tone="positive"
              strong
              hint="Deposited to the manager's bank account."
            />
            <MoneyRow
              label="Housing paid to landlord"
              amount={formatZMW(safeBenefits.housing)}
              hint={safeHousing.note}
            />
            <MoneyRow
              label="Total direct value"
              amount={formatZMW(computation.totalDirectValue)}
              strong
              hint="Cash received plus the housing the company pays on the manager's behalf."
            />
          </div>

          {/* -------------------------- Company view ------------------------- */}
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500">
              What it costs the company
            </h3>
            <MoneyRow label="Gross pay" amount={formatZMW(computation.grossPay)} />
            <div className="mt-2 rounded-xl bg-gray-50 px-4 py-3 dark:bg-gray-900/60">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Employer contributions
              </p>              <MoneyRow label="NAPSA (employer)" amount={formatZMW(safeEmployerCosts.napsa)} />
              <MoneyRow label="NHIMA (employer)" amount={formatZMW(safeEmployerCosts.nhima)} />
              <MoneyRow label="Pension (employer)" amount={formatZMW(safeEmployerCosts.pension)} />
              <MoneyRow
                label="Total employer contributions"
                amount={formatZMW(safeEmployerCosts.total)}
                strong
              />
            </div>
            <MoneyRow
              label="Housing paid to landlord"
              amount={formatZMW(safeBenefits.housing)}
              hint="Non-taxable benefit in kind, paid directly to the landlord."
            />
            {safeBenefits.lifeInsurance ? (
              <MoneyRow
                label="Life insurance"
                amount={formatZMW(safeBenefits.lifeInsurance)}
                hint="Employer paid benefit, outside gross pay."
              />
            ) : null}
            {safeBenefits.medical ? (
              <MoneyRow
                label="Medical scheme"
                amount={formatZMW(safeBenefits.medical)}
                hint="Employer paid benefit, outside gross pay."
              />
            ) : null}
            <MoneyRow
              label="Total monthly cost to company"
              amount={formatZMW(computation.totalCompanyCost)}
              strong
            />

            {safeBonus.ruleCode ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                  {safeBonus.label}
                </p>
                <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">{safeBonus.reason}</p>
                <ul className="mt-3 space-y-1">
                  {(safeBonus.conditions ?? []).map((condition) => (
                    <li
                      key={condition.code}
                      className="flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-100"
                    >
                      <span>{condition.label}</span>
                      <span className="font-semibold tabular-nums">
                        {condition.value === null ? 'Not provided' : formatPercent(condition.value)}
                        {' · '}
                        {condition.met ? 'Met' : 'Outstanding'}
                      </span>
                    </li>
                  ))}
                </ul>
                {safeBonus.eligible ? (
                  <p className="mt-3 text-sm font-bold text-amber-900 dark:text-amber-100">
                    Accrued bonus {formatZMW(safeBonus.amount)}
                    {safeBonus.payableOn ? ` · ${safeBonus.payableOn}` : ''}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </SectionCard>

      <ServicePayroll computation={computation} />

      <SectionCard
        title="Validation"
        description={
          errors
            ? `${errors} item${errors > 1 ? 's' : ''} must be resolved before payroll.`
            : 'Clearance status for this statement.'
        }
      >
        <FlagList flags={computation.flags ?? []} />
      </SectionCard>

      {showReference ? (
        <SectionCard
          title="Reconciliation against the remuneration guide"
          description="The guide prints illustrative amounts. The engine applies the approved rules instead, so a variance is expected and is shown here."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Net cash pay
              </p>
              <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">
                {formatZMW(computation.netCashPay)}
              </p>
              {safeReference.netPay !== null ? (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Guide reference {formatZMW(safeReference.netPay)} · variance{' '}
                  {safeReference.netVariance !== null ? formatZMW(safeReference.netVariance) : '—'}
                  {safeReference.netVariancePct !== null
                    ? ` (${safeReference.netVariancePct > 0 ? '+' : ''}${formatPercent(safeReference.netVariancePct)})`
                    : ''}
                </p>
              ) : null}
            </div>
            <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Total company cost
              </p>
              <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">
                {formatZMW(computation.totalCompanyCost)}
              </p>
              {safeReference.totalCompanyCost !== null ? (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Guide reference {formatZMW(safeReference.totalCompanyCost)} · variance{' '}
                  {safeReference.costVariance !== null ? formatZMW(safeReference.costVariance) : '—'}
                  {safeReference.costVariancePct !== null
                    ? ` (${safeReference.costVariancePct > 0 ? '+' : ''}${formatPercent(safeReference.costVariancePct)})`
                    : ''}
                </p>
              ) : null}
            </div>
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}
