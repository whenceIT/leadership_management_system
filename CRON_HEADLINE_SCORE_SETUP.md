# Automated Headline Score Calculation — Cron Endpoint

## New Endpoint
**POST** `/api/cron/calculate-headline-score`

This endpoint:
1. **Authenticates** via `Authorization: Bearer CRON_SECRET` (server-to-server)
2. **Fetches all 19 raw KPI data sources** for the given `office_id`
3. **Runs the exact same aggregation logic** as `getInstitutionalSummaryData()` (6 headline categories)
4. **Calculates** `overallScore` and `institutionalAvg`
5. **Saves checkpoint** to `https://smartbackend.whencefinancesystem.com/overall-score-checkpoint`
6. **Returns** the computed scores

---

## Request
```bash
curl -X POST https://your-domain.com/api/cron/calculate-headline-score \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"office_id": 123, "user_level": "branch"}'
```

## Response
```json
{
  "success": true,
  "overallScore": 83.42,
  "institutionalAvg": 86.67,
  "headlineScores": {
    "Branch Structure & Staffing": 85.5,
    "Loan Consultant Performance": 78.2,
    "Loan Products & Interest Rates": 92.0,
    "Risk Management & Defaults": 75.3,
    "Revenue & Performance": 88.7,
    "Cash & Liquidity Management": 80.1
  },
  "checkpointSaved": true,
  "checkpointResponse": { "message": "Checkpoint saved successfully" },
  "message": "Calculated and saved overall score: 83.42% for office 123"
}
```

---

## Third-Party Scheduling Tools (pick one)

| Tool | Best For | Setup Effort |
|------|----------|--------------|
| **Vercel Cron Jobs** | Next.js on Vercel | Zero config — add `vercel.json` |
| **GitHub Actions** | Any repo, free tier | 5 min — workflow file |
| **AWS EventBridge + Lambda** | AWS infra | Medium — IaC |
| **Google Cloud Scheduler + Cloud Run** | GCP infra | Medium |
| **Cron-job.org** | Free external ping | 2 min — web UI |
| **UptimeRobot + Webhook** | Simple monitoring | 2 min |
| **Self-hosted cron** | VPS / Kubernetes | Standard `crontab` |

---

## Quick Setup Examples

### 1. Vercel Cron (recommended for Next.js)
**vercel.json**
```json
{
  "crons": [{
    "path": "/api/cron/calculate-headline-score",
    "schedule": "0 2 * * *"  // Daily 02:00 UTC
  }]
}
```
Set `CRON_SECRET` in Vercel Environment Variables.

### 2. GitHub Actions (free, runs in GitHub cloud)
**.github/workflows/calculate-headline-score.yml**
```yaml
name: Calculate Headline Scores
on:
  schedule:
    - cron: '0 2 * * *'  # Daily 02:00 UTC
  workflow_dispatch:  # Manual trigger

jobs:
  calculate:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger calculation for all offices
        run: |
          for office in 1 2 3 4 5; do
            curl -X POST "https://your-domain.com/api/cron/calculate-headline-score" \
              -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}" \
              -H "Content-Type: application/json" \
              -d "{\"office_id\": $office, \"user_level\": \"branch\"}" \
              -s -o /dev/null -w "Office $office: %{http_code}\n"
          done
```
Add `CRON_SECRET` to GitHub Repository Secrets.

### 3. cron-job.org (free external scheduler)
1. Create account at cron-job.org
2. New cronjob:
   - URL: `https://your-domain.com/api/cron/calculate-headline-score`
   - Method: POST
   - Headers: `Authorization: Bearer YOUR_CRON_SECRET`, `Content-Type: application/json`
   - Body: `{"office_id": 123, "user_level": "branch"}`
   - Schedule: Daily 02:00
3. Repeat for each office_id, or create a wrapper endpoint that loops all offices.

### 4. Self-hosted (Linux crontab)
```bash
# /etc/cron.d/headline-scores
CRON_SECRET="your-secret"
0 2 * * * root for office in 1 2 3 4 5; do curl -X POST "https://your-domain.com/api/cron/calculate-headline-score" -H "Authorization: Bearer $CRON_SECRET" -H "Content-Type: application/json" -d "{\"office_id\": $office, \"user_level\": \"branch\"}"; done
```

---

## Data Sources Called (19 endpoints)
The endpoint fetches all raw KPI data automatically:
- Staff Adequacy, Productivity Achievement, Vacancy Impact
- Loan Portfolio Load, Volume Achievement, Collection Efficiency
- Efficiency Ratio, Growth Trajectory, Long Term Delinquency
- Month 1 Default Rate, Month 3 Recovery, Portfolio Quality
- Product Diversification, Product Risk Score, Roll Rate Control
- Yield Achievements, Revenue Achievements, Profitability Contribution
- Cash Health (Branch)

---

## Environment Variables Required
```env
CRON_SECRET=your-strong-random-secret
NEXT_PUBLIC_API_BASE=https://smartbackend.whencefinancesystem.com/api
```

---

## Running for Multiple Offices
Create a wrapper endpoint that loops through all office IDs, or call the cron endpoint once per office from your scheduler.