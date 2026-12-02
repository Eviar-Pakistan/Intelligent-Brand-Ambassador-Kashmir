/**
 * Head Office Dashboard — live BA performance aggregates.
 */

import { apiRequest, isApiAuthenticated } from './api'

export type BaPerformanceFiltersPayload = {
  towns: string[]
  storesByTown: Record<string, string[]>
  months: string[]
  monthLabels: Record<string, string>
  categories: string[]
  brands: string[]
  skus: string[]
}

export type BaPerformanceKpis = {
  customersIntercepted: number
  productiveCalls: number
  productivePct: number
  targetLtrKg: number
  salesLtrKg: number
  achievementPct: number
}

export type BaStatusCity = {
  city: string
  stores: number
  active: number
  break: number
  offline: number
  total: number
}

export type ActiveBaRow = {
  id: number
  name: string
  store: string
  city: string
  target?: number | null
  achievement?: number | null
  /** Present for inactive/Disabled BAs. */
  reason?: string | null
}

export type BaStatusPayload = {
  days: number
  total: number
  active: number
  break: number
  offline: number
  /** Disabled BAs (paused with a reason) — not the same as live offline. */
  inactive?: number
  cities: BaStatusCity[]
  /** Live checked-in BA's (same set as `active` count). */
  activeBas?: ActiveBaRow[]
  /** Deployed BA's not currently checked in (same set as `offline` count). */
  offlineBas?: ActiveBaRow[]
  /** BA's currently on break (same set as `break` count). */
  breakBas?: ActiveBaRow[]
  /** Disabled BAs with inactivity reason. */
  inactiveBas?: ActiveBaRow[]
}

export type AttendanceRowLive = {
  ba: string
  store: string
  city: string
  days: number
  checkIn: string
  checkOut: string
  hours: number
  status: 'Active' | 'Checked Out' | null
}

/** Supervisor store visits on the HO/MIS dashboard — one row per visit (never averages). */
export type SupervisorAttendanceRowLive = {
  id?: number
  date: string
  day?: string
  supervisor: string
  store: string
  city: string
  checkIn: string
  checkOut: string
  /** Elapsed visit time e.g. "0h 12m"; "—" when still open. */
  duration?: string
  status: 'Open' | 'Completed' | 'MIS' | null
  source?: string
  checkInLat?: number | null
  checkInLng?: number | null
  checkOutLat?: number | null
  checkOutLng?: number | null
  checkInPhotoUrl?: string | null
}

export type WorkingHoursLive = {
  avgHours: number | null
  points: { label: string; hours: number; count: number }[]
}

export type TargetVsAchievementRow = {
  ambassadorId: string
  ambassador: string
  store: string
  city: string
  target: number
  sales: number
  achievement: number | null
}

export type TargetVsAchievementPayload = {
  month: string
  monthLabel: string
  rows: TargetVsAchievementRow[]
}

export type WeeklyOffRow = {
  ambassadorId: number
  code: string
  name: string
  store: string
  city: string
  offDay: string | null
  offDate: string | null
  status: string
}

export type WeeklyOffPayload = {
  weekStart: string
  weekEnd: string
  weekLabel: string
  rows: WeeklyOffRow[]
  setCount: number
  notSetCount: number
}

export type BrandTargetVsSalesRow = {
  name: string
  target: number
  sales: number
  achievement: number
}

export type BaPerformanceDashboard = {
  filters: BaPerformanceFiltersPayload
  range: { from: string; to: string; days: number }
  kpis: BaPerformanceKpis
  categorySales: { name: string; value: number }[]
  /** Side-by-side target vs sales for each brand (KCO / KBP / WBP). */
  brandTargetVsSales?: BrandTargetVsSalesRow[]
  townTargetVsSales: { town: string; target: number; sales: number }
  topStores: {
    store: string
    sales: number
    target?: number
    achievement?: number | null
  }[]
  topSkus: { sku: string; sales: number }[]
  periodSales: { label: string; sales: number; target: number }[]
  baStatus: BaStatusPayload
  attendance: AttendanceRowLive[]
  supervisorAttendance?: SupervisorAttendanceRowLive[]
  workingHours: WorkingHoursLive
  targetVsAchievement?: TargetVsAchievementPayload
  weeklyOff?: WeeklyOffPayload
}

export type FetchBaPerformanceParams = {
  town?: string | null
  store?: string | null
  month?: string | null
  from?: string | null
  to?: string | null
  category?: string | null
  sku?: string | null
  salesPeriod?: 'wow' | 'mom' | 'ytd'
  targetMonth?: string | null
}

export async function fetchBaPerformanceDashboard(
  params: FetchBaPerformanceParams = {},
): Promise<BaPerformanceDashboard | null> {
  if (!isApiAuthenticated()) return null
  const qs = new URLSearchParams()
  if (params.town) qs.set('town', params.town)
  if (params.store) qs.set('store', params.store)
  if (params.month) qs.set('month', params.month)
  if (params.from) qs.set('from', params.from)
  if (params.to) qs.set('to', params.to)
  if (params.category) qs.set('category', params.category)
  if (params.sku) qs.set('sku', params.sku)
  if (params.salesPeriod) qs.set('sales_period', params.salesPeriod)
  if (params.targetMonth) qs.set('target_month', params.targetMonth)
  const q = qs.toString()
  const path = q
    ? `/api/intelligence/ba-performance/?${q}`
    : '/api/intelligence/ba-performance/'
  return apiRequest<BaPerformanceDashboard>(path)
}

export type BaPerformanceDownloadMeta = {
  dateLabel: string
  town?: string | null
  store?: string | null
  category?: string | null
  sku?: string | null
  targetMonth?: string | null
}

/** Excel export of the currently filtered dashboard payload (kg sales). */
export async function downloadBaPerformanceExcel(
  dash: BaPerformanceDashboard,
  meta: BaPerformanceDownloadMeta,
) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const from = dash.range?.from || 'start'
  const to = dash.range?.to || 'end'

  const summary = [
    { Field: 'Date range', Value: meta.dateLabel || `${from} → ${to}` },
    { Field: 'From', Value: from },
    { Field: 'To', Value: to },
    { Field: 'Town', Value: meta.town || 'All' },
    { Field: 'Store', Value: meta.store || 'All' },
    { Field: 'Category', Value: meta.category || 'All' },
    { Field: 'SKU', Value: meta.sku || 'All' },
    { Field: 'Target month', Value: meta.targetMonth || dash.targetVsAchievement?.month || '—' },
    { Field: "Total Deployed BA's", Value: dash.baStatus?.total ?? 0 },
    { Field: "Active BA's", Value: dash.baStatus?.active ?? 0 },
    { Field: "Offline BA's", Value: dash.baStatus?.offline ?? 0 },
    { Field: "On Break BA's", Value: dash.baStatus?.break ?? 0 },
    { Field: "Inactive BA's", Value: dash.baStatus?.inactive ?? 0 },
    { Field: 'Customers Intercepted', Value: dash.kpis.customersIntercepted },
    { Field: 'Productive Calls', Value: dash.kpis.productiveCalls },
    { Field: 'Productive %', Value: dash.kpis.productivePct },
    { Field: 'Target (Ltr/Kg)', Value: dash.kpis.targetLtrKg },
    { Field: 'Sales (Ltr/Kg)', Value: dash.kpis.salesLtrKg },
    { Field: 'Achievement %', Value: dash.kpis.achievementPct },
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), 'Summary')

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (dash.baStatus?.cities ?? []).map((c) => ({
        City: c.city,
        Stores: c.stores,
        Active: c.active,
        'On Break': c.break,
        Offline: c.offline,
        Total: c.total,
      })),
    ),
    'BA Status by City',
  )

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (dash.attendance ?? []).map((r) => ({
        BA: r.ba,
        Store: r.store,
        City: r.city,
        Days: r.days,
        'Check In': r.checkIn,
        'Check Out': r.checkOut,
        Hours: r.hours,
        Status: r.status ?? '',
      })),
    ),
    'Attendance',
  )

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (dash.supervisorAttendance ?? []).map((r) => ({
        Date: r.date,
        Day: r.day ?? '',
        Supervisor: r.supervisor,
        Store: r.store,
        City: r.city,
        'Check In': r.checkIn,
        'Check Out': r.checkOut,
        Duration: r.duration ?? '',
        Status: r.status ?? '',
      })),
    ),
    'Supervisor Visits',
  )

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (dash.categorySales ?? []).map((c) => ({
        Category: c.name,
        'Sales (Kg)': c.value,
      })),
    ),
    'Category Sales',
  )

  if (dash.brandTargetVsSales?.length) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        dash.brandTargetVsSales.map((b) => ({
          Brand: b.name,
          'Target (Kg)': b.target,
          'Sales (Kg)': b.sales,
          'Achievement %': b.achievement,
        })),
      ),
      'Brand Target vs Sales',
    )
  }

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (dash.topStores ?? []).map((s) => ({
        Store: s.store,
        'Target (Kg)': s.target ?? '',
        'Sales (Kg)': s.sales,
        'Achievement %': s.achievement ?? '',
      })),
    ),
    'Top Stores',
  )

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (dash.topSkus ?? []).map((s) => ({
        SKU: s.sku,
        'Sales (Kg)': s.sales,
      })),
    ),
    'Top SKUs',
  )

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (dash.periodSales ?? []).map((p) => ({
        Period: p.label,
        'Sales (Kg)': p.sales,
        'Target (Kg)': p.target,
      })),
    ),
    'Period Sales',
  )

  if (dash.targetVsAchievement?.rows?.length) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        dash.targetVsAchievement.rows.map((r) => ({
          Month: dash.targetVsAchievement?.monthLabel || dash.targetVsAchievement?.month || '',
          BA: r.ambassador,
          Store: r.store,
          City: r.city,
          'Target (Kg)': r.target,
          'Sales (Kg)': r.sales,
          'Achievement %': r.achievement ?? '',
        })),
      ),
      'Target vs Achievement',
    )
  }

  if (dash.workingHours?.points?.length) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        dash.workingHours.points.map((p) => ({
          Label: p.label,
          'Avg Hours': p.hours,
          Visits: p.count,
        })),
      ),
      'Working Hours',
    )
  }

  const name =
    from === to
      ? `ba_performance_${from}.xlsx`
      : `ba_performance_${from}_to_${to}.xlsx`
  XLSX.writeFile(wb, name)
}

export type PerformanceExportParams = {
  from?: string | null
  to?: string | null
  town?: string | null
  store?: string | null
}

function exportQuery(params: PerformanceExportParams) {
  const qs = new URLSearchParams()
  if (params.from) qs.set('from', params.from)
  if (params.to) qs.set('to', params.to)
  if (params.town) qs.set('town', params.town)
  if (params.store) qs.set('store', params.store)
  const q = qs.toString()
  return q ? `?${q}` : ''
}

type RegionWiseExportPayload = {
  range: { from: string; to: string }
  summary: Record<string, unknown>[]
  targetVsAchievement: Record<string, unknown>[]
  interceptionAndSales: Record<string, unknown>[]
}

type StorePerformanceExportPayload = {
  range: { from: string; to: string }
  periodLabel: string
  storePerformance: Record<string, unknown>[]
  skuWise: Record<string, unknown>[]
}

const INTERCEPTION_SALES_HEADERS = [
  'Supervisor ID',
  'BA',
  'Customer',
  'Contact',
  'City',
  'Region',
  'Store',
  'Date',
  'Interception',
  'Conversion',
  'CompanyName',
  'Brand',
  'SKU',
  'SKU Count',
  'Store 2',
  'Week',
  'Month',
] as const

const SUMMARY_HEADERS = [
  'Month',
  'Target',
  'Achievement',
  'Tar vs Ach',
  'Total Interception',
  'Retained',
  'Conversion',
  'Non-Productive',
  'Total Sale',
] as const

const TVA_HEADERS = [
  'CITY',
  'STORE',
  'MONTH',
  'YEAR',
  'BRAND',
  'SKU',
  'Weeks',
  'Weekly Target',
] as const

function sheetFromRows(
  XLSX: typeof import('xlsx'),
  headers: readonly string[],
  rows: Record<string, unknown>[] | undefined,
) {
  const aoa: unknown[][] = [headers.slice()]
  for (const row of rows ?? []) {
    aoa.push(headers.map((h) => row[h] ?? ''))
  }
  return XLSX.utils.aoa_to_sheet(aoa)
}

/** Tapal-style Region wise workbook (3 sheets). */
export async function downloadRegionWiseExcel(params: PerformanceExportParams) {
  if (!isApiAuthenticated()) throw new Error('Sign in required')
  const data = await apiRequest<RegionWiseExportPayload>(
    `/api/intelligence/ba-performance/region-wise-export/${exportQuery(params)}`,
  )
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    wb,
    sheetFromRows(XLSX, SUMMARY_HEADERS, data.summary),
    'Summary',
  )
  XLSX.utils.book_append_sheet(
    wb,
    sheetFromRows(XLSX, TVA_HEADERS, data.targetVsAchievement),
    'Target vs Achievement Data',
  )
  // Always keep Tapal column headers even when there are no User Interception rows.
  XLSX.utils.book_append_sheet(
    wb,
    sheetFromRows(XLSX, INTERCEPTION_SALES_HEADERS, data.interceptionAndSales),
    'Interception and Sales Data',
  )
  const from = data.range?.from || params.from || 'start'
  const to = data.range?.to || params.to || 'end'
  XLSX.writeFile(
    wb,
    from === to ? `Region_wise_${from}.xlsx` : `Region_wise_${from}_to_${to}.xlsx`,
  )
}

/** Tapal-style Store Performance workbook (Store Performance + SKU Wise). */
export async function downloadStorePerformanceExcel(params: PerformanceExportParams) {
  if (!isApiAuthenticated()) throw new Error('Sign in required')
  const data = await apiRequest<StorePerformanceExportPayload>(
    `/api/intelligence/ba-performance/store-performance-export/${exportQuery(params)}`,
  )
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const period = data.periodLabel || ''

  const storeAoA: (string | number | null | undefined)[][] = [
    ['City', 'Town', 'Store', 'Supervisor', period, '', '', '', '', ''],
    [
      '',
      '',
      '',
      '',
      'Unit Target Assigned',
      'Unit Target Achieved',
      '% Achievement in Units',
      'KG Targets Assigned',
      'KG Target Achieved',
      '% Achievement in KG',
    ],
    ...(data.storePerformance ?? []).map((r) => [
      String(r.City ?? ''),
      String(r.Town ?? ''),
      String(r.Store ?? ''),
      String(r.Supervisor ?? ''),
      r['Unit Target Assigned'] as number | null,
      r['Unit Target Achieved'] as number | null,
      r['% Achievement in Units'] as number | null,
      r['KG Targets Assigned'] as number | null,
      r['KG Target Achieved'] as number | null,
      r['% Achievement in KG'] as number | null,
    ]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(storeAoA), 'Store Performance')

  const skuAoA: (string | number | null | undefined)[][] = [
    ['City', 'Town', 'Store', 'SKU Name', period, '', '', '', '', ''],
    [
      '',
      '',
      '',
      '',
      'Unit Target Assigned',
      'Unit Target Achieved',
      '% Achievement in Units',
      'KG Targets Assigned',
      'KG Target Achieved',
      '% Achievement in KG',
    ],
    ...(data.skuWise ?? []).map((r) => [
      String(r.City ?? ''),
      String(r.Town ?? ''),
      String(r.Store ?? ''),
      String(r['SKU Name'] ?? ''),
      r['Unit Target Assigned'] as number | null,
      r['Unit Target Achieved'] as number | null,
      r['% Achievement in Units'] as number | null,
      r['KG Targets Assigned'] as number | null,
      r['KG Target Achieved'] as number | null,
      r['% Achievement in KG'] as number | null,
    ]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(skuAoA), 'SKU Wise')

  const from = data.range?.from || params.from || 'start'
  const to = data.range?.to || params.to || 'end'
  XLSX.writeFile(
    wb,
    from === to
      ? `Store_Performance_${from}.xlsx`
      : `Store_Performance_${from}_to_${to}.xlsx`,
  )
}
