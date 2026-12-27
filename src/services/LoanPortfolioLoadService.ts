export interface LoanPortfolioLoadData {
  office_id?: string;
  province_id?: string;
  offices_count?: number;
  total_outstanding?: string;
  total_lcs?: number;
  portfolio_per_lc?: string;
  score?: string;
  average_score?: string;
  weight: string;
  percentage_point: number;
  target: number; // Target is 100% for normalized score
}

export async function fetchLoanPortfolioLoad(branchId: number): Promise<LoanPortfolioLoadData> {
  const response = await fetch(`https://smartbackend.whencefinancesystem.com/portfolio-load-balance/${branchId}`, {
    cache: "force-cache",
    next: { revalidate: 300 }
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch loan portfolio load: ${response.statusText}`);
  }
  
  const data = await response.json();
  
  return {
    ...data,
    target: 100 // Target is 100% for normalized score
  };
}

export async function fetchLoanPortfolioLoadForOffices(
  officeIds: Array<number | string>
): Promise<LoanPortfolioLoadData> {
  const officeData = await Promise.all(
    officeIds.map(officeId => fetchLoanPortfolioLoad(Number(officeId)))
  );
  const scores = officeData
    .map(data => data.score ?? data.average_score)
    .map(value => value == null ? NaN : Number.parseFloat(String(value)))
    .filter(Number.isFinite);

  return {
    offices_count: officeData.length,
    total_lcs: officeData.reduce((total, data) => {
      const count = Number(data.total_lcs ?? 0);
      return total + (Number.isFinite(count) ? count : 0);
    }, 0),
    average_score: scores.length > 0
      ? (scores.reduce((total, score) => total + score, 0) / scores.length).toString()
      : undefined,
    weight: officeData[0]?.weight ?? '',
    percentage_point: officeData.reduce((total, data) => total + (Number(data.percentage_point) || 0), 0),
    target: 100
  };
}

export async function fetchProvincialLoanPortfolioLoad(provinceId: number): Promise<LoanPortfolioLoadData> {
  const response = await fetch(`https://smartbackend.whencefinancesystem.com/portfolio-load-balance/province/${provinceId}`, {
    cache: "force-cache",
    next: { revalidate: 300 }
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch provincial loan portfolio load: ${response.statusText}`);
  }
  
  const data = await response.json();
  
  return {
    ...data,
    target: 100 // Target is 100% for normalized score
  };
}
export async function fetchDistrictLoanPortfolioLoad(districtId: number): Promise<LoanPortfolioLoadData> {
  const response = await fetch(`https://smartbackend.whencefinancesystem.com/portfolio-load-balance/district/${districtId}`, {
    cache: "force-cache",
    next: { revalidate: 300 }
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch district loan portfolio load: ${response.statusText}`);
  }
  
  const data = await response.json();
  
  return {
    ...data,
    target: 100 // Target is 100% for normalized score
  };
}
