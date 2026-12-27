export interface VolumeAchievementData {
  office_id?: string;
  province_id?: string;
  offices_count?: number;
  consultant_count?: number;
  total_disbursement?: string;
  branch_target?: string;
  normalized_score?: string;
  average_normalized_score?: string;
  weight: string;
  percentage_point: string;
}

export async function fetchVolumeAchievement(branchId: number): Promise<VolumeAchievementData> {
  const response = await fetch(`https://smartbackend.whencefinancesystem.com/volume-achievement/${branchId}`, {
    cache: "force-cache",
    next: { revalidate: 300 }
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch volume achievement: ${response.statusText}`);
  }
  
  const data = await response.json();
  return data;
}

export async function fetchVolumeAchievementForOffices(
  officeIds: Array<number | string>
): Promise<VolumeAchievementData> {
  const officeData = await Promise.all(officeIds.map(async officeId => {
    try {
      return await fetchVolumeAchievement(Number(officeId));
    } catch (error) {
      console.error(`Failed to fetch volume achievement for office ${officeId}:`, error);
      return null;
    }
  }));

  const validOffices = officeData.flatMap(data => {
    if (!data) return [];

    const target = Number.parseFloat(String(data.branch_target ?? '420000'));
    if (!Number.isFinite(target) || target <= 0) return [];

    const reportedDisbursement = data.total_disbursement == null
      ? NaN
      : Number.parseFloat(String(data.total_disbursement));
    const normalizedScore = data.normalized_score == null
      ? NaN
      : Number.parseFloat(String(data.normalized_score));
    const disbursement = Number.isFinite(reportedDisbursement)
      ? reportedDisbursement
      : Number.isFinite(normalizedScore)
        ? normalizedScore / 100 * target
        : NaN;

    return Number.isFinite(disbursement) && disbursement >= 0
      ? [{ data, target, disbursement }]
      : [];
  });

  const totalDisbursement = validOffices.reduce((total, office) => total + office.disbursement, 0);
  const totalTarget = validOffices.reduce((total, office) => total + office.target, 0);
  const score = totalTarget > 0 ? totalDisbursement / totalTarget * 100 : undefined;

  return {
    offices_count: officeIds.length,
    consultant_count: validOffices.reduce((total, office) => total + Number(office.data.consultant_count ?? 0), 0),
    total_disbursement: validOffices.length > 0 ? String(totalDisbursement) : undefined,
    branch_target: validOffices.length > 0 ? String(totalTarget) : undefined,
    normalized_score: score === undefined ? undefined : String(score),
    average_normalized_score: score === undefined ? undefined : String(score),
    weight: validOffices[0]?.data.weight ?? '',
    percentage_point: String(validOffices.reduce((total, office) => total + (Number(office.data.percentage_point) || 0), 0))
  };
}

export async function fetchProvincialVolumeAchievement(provinceId: number): Promise<VolumeAchievementData> {
  const response = await fetch(`https://smartbackend.whencefinancesystem.com/volume-achievement/province/${provinceId}`, {
    cache: "force-cache",
    next: { revalidate: 300 }
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch provincial volume achievement: ${response.statusText}`);
  }
  
  const data = await response.json();
  return data;
}
export async function fetchDistrictVolumeAchievement(districtId: number): Promise<VolumeAchievementData> {
  const response = await fetch(`https://smartbackend.whencefinancesystem.com/volume-achievement/district/${districtId}`, {
    cache: "force-cache",
    next: { revalidate: 300 }
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch district volume achievement: ${response.statusText}`);
  }
  
  const data = await response.json();
  return data;
}
