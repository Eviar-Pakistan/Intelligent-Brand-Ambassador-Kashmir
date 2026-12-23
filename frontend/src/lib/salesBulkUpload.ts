/**
 * Kashmir targets bulk upload: download template → fill → upload.
 * Columns: BA Code, Month, Category, SKU, Target
 * BA Code is required; ambassador name is taken from Ambassadors in the database.
 *
 * Categories (LMT):
 *   Kashmir Cooking Oil (KCO / KPGO) · Kashmir Banaspati (KBP) · Waadi Banaspati (WBP) · Kashmir Canola · Sunflower
 * One row = one BA + month + category + SKU + target.
 * Same BA can appear on many rows (e.g. all three categories, one or more SKUs each).
 */

import {
  baPerformanceCategories,
  getSkusForCategory,
  type ProductCategory,
} from '../data/baPerformance'

const SHEET = 'Targets'

const COLUMNS = [
  { key: 'store', header: 'Store', width: 36 },
  { key: 'code', header: 'BA Code', width: 12 },
  { key: 'month', header: 'Month', width: 14 },
  { key: 'category', header: 'Category', width: 24 },
  { key: 'sku', header: 'SKU', width: 72 },
  { key: 'target', header: 'Target', width: 12 },
] as const

/** Month prefilled on the downloaded targets template. */
export const TARGETS_TEMPLATE_MONTH = '2026-12'

export type SalesBulkRow = {
  code: string
  /** Optional — name is filled from Ambassadors via BA Code on import. */
  baName: string
  month: string
  category: ProductCategory
  sku: string
  /** Pack labels assigned under this category/SKU target row. */
  assignedSkus: string[]
  target: number
  /** Always null from the current template (sales not collected here). */
  sales: number | null
}

export type ParsedSalesRow = { row: number; input: SalesBulkRow }
export type SalesParseResult = { rows: ParsedSalesRow[]; errors: string[] }

const headerKey = (h: unknown) =>
  String(h ?? '')
    .replace(/\*/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')

function normalizeLabel(raw: string) {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Accept full names or short codes from the LMT sheet. */
export function resolveProductCategory(raw: string): ProductCategory | null {
  const t = normalizeLabel(raw)
  if (!t) return null
  if (
    t === 'kashmir cooking oil' ||
    t === 'kco' ||
    t === 'kpgo' ||
    t === 'cooking oil' ||
    t === 'kashmir oil'
  ) {
    return 'Kashmir Cooking Oil'
  }
  if (
    t === 'kashmir banaspati' ||
    t === 'kashmir banaspati oil' ||
    t === 'kbp' ||
    t === 'banaspati' ||
    t === 'kashmir ghee'
  ) {
    return 'Kashmir Banaspati'
  }
  if (
    t === 'waadi banaspati' ||
    t === 'waadi banaspati oil' ||
    t === 'wbp' ||
    t === 'waadi' ||
    t === 'waadi ghee'
  ) {
    return 'Waadi Banaspati'
  }
  if (t === 'kashmir canola' || t === 'canola' || t === 'kcanola') {
    return 'Kashmir Canola'
  }
  if (t === 'sunflower' || t === 'kashmir sunflower' || t === 'sunflower oil') {
    return 'Sunflower'
  }
  const exact = baPerformanceCategories.find((c) => normalizeLabel(c) === t)
  return exact ?? null
}

/** Split a cell that lists several SKUs (comma / semicolon / newline). */
export function splitSkuCell(raw: string): string[] {
  return String(raw ?? '')
    .split(/[,;\n|]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function resolveSkuInCategory(skuRaw: string, category: ProductCategory): string | null {
  const want = normalizeLabel(skuRaw)
  if (!want) return null
  const wantKey = want.replace(/[^a-z0-9]+/g, '')
  const pool = getSkusForCategory(category)
  const exact = pool.find((s) => normalizeLabel(s) === want)
  if (exact) return exact
  const byKey = pool.find((s) => normalizeLabel(s).replace(/[^a-z0-9]+/g, '') === wantKey)
  if (byKey) return byKey
  // Prefix / contains for slightly truncated Excel cells
  const prefix = pool.filter((s) => normalizeLabel(s).startsWith(want) || want.startsWith(normalizeLabel(s)))
  if (prefix.length === 1) return prefix[0]
  const contains = pool.filter((s) => normalizeLabel(s).includes(want) || want.includes(normalizeLabel(s)))
  if (contains.length === 1) return contains[0]
  const keyContains = pool.filter((s) => {
    const k = normalizeLabel(s).replace(/[^a-z0-9]+/g, '')
    return k.includes(wantKey) || wantKey.includes(k)
  })
  if (keyContains.length === 1) return keyContains[0]
  return null
}

function parseNumber(value: unknown, label: string, row: number, errors: string[]) {
  if (value === '' || value == null) {
    errors.push(`Row ${row}: ${label} is required.`)
    return null
  }
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim())
  if (!Number.isFinite(n) || n < 0) {
    errors.push(`Row ${row}: ${label} must be a non-negative number.`)
    return null
  }
  return Math.round(n * 10) / 10
}

/** Downloads a prefilled .xlsx template + category/SKU reference sheets. */
export async function downloadSalesBulkTemplate(opts?: {
  bas?: { code: string; storeName: string }[]
}) {
  const XLSX = await import('xlsx')

  const bas = [...(opts?.bas ?? [])]
    .filter((b) => b.code.trim() && b.storeName.trim())
    .sort((a, b) => {
      const as = a.storeName.trim()
      const bs = b.storeName.trim()
      if (!as && bs) return 1
      if (as && !bs) return -1
      const byStore = as.localeCompare(bs, undefined, { sensitivity: 'base' })
      if (byStore) return byStore
      return a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' })
    })

  const targetRows: (string | number)[][] = [COLUMNS.map((c) => c.header)]
  for (const ba of bas) {
    for (const category of baPerformanceCategories) {
      targetRows.push([
        ba.storeName.trim(),
        ba.code.trim(),
        TARGETS_TEMPLATE_MONTH,
        category,
        getSkusForCategory(category).join(', '),
        '',
      ])
    }
  }

  const sheet = XLSX.utils.aoa_to_sheet(targetRows)
  sheet['!cols'] = COLUMNS.map((c) => ({ wch: c.width }))

  const help = XLSX.utils.aoa_to_sheet([
    ['How to fill the Kashmir targets upload template'],
    [],
    [`1. The "${SHEET}" sheet lists every BA who has a store, grouped by store.`],
    ['2. Store is for reference only. Upload reads BA Code, Month, Category, SKU, and Target.'],
    [
      '3. BA Code — required. Must match Ambassadors exactly (e.g. BA-016). Name is filled from the database.',
    ],
    [`4. Month is prefilled as ${TARGETS_TEMPLATE_MONTH}. You can change it to another YYYY-MM.`],
    [
      '5. Category and SKU are prefilled. Each row is one category, and SKU lists every pack in that category.',
    ],
    ['6. Target — type the category target in kg. Leave a row blank only if that BA should not get that category. Do not use 0.'],
    ['7. Save the file, then upload it via Upload targets on Ambassadors.'],
  ])
  help['!cols'] = [{ wch: 110 }]

  const catRows: (string | number)[][] = [
    ['Category', 'Code', 'SKU'],
    ...baPerformanceCategories.flatMap((cat) => {
      const code =
        cat === 'Kashmir Cooking Oil'
          ? 'KCO'
          : cat === 'Kashmir Banaspati'
            ? 'KBP'
            : cat === 'Waadi Banaspati'
              ? 'WBP'
              : cat === 'Kashmir Canola'
                ? 'CANOLA'
                : 'SUNFLOWER'
      const skus = getSkusForCategory(cat)
      if (skus.length === 0) {
        return [[cat, code, '(no pack SKUs yet — use category name or blank SKU for targets)']]
      }
      return skus.map((sku, i) => [i === 0 ? cat : '', i === 0 ? code : '', sku])
    }),
  ]
  const catSheet = XLSX.utils.aoa_to_sheet(catRows)
  catSheet['!cols'] = [{ wch: 24 }, { wch: 8 }, { wch: 48 }]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheet, SHEET)
  XLSX.utils.book_append_sheet(wb, help, 'Instructions')
  XLSX.utils.book_append_sheet(wb, catSheet, 'Categories & SKUs')
  XLSX.writeFile(wb, 'Kashmir_Targets_Bulk_Upload_Template.xlsx')
}

/** Reads a filled targets template. Valid rows are returned even when others have problems. */
export async function parseSalesBulkFile(file: File): Promise<SalesParseResult> {
  const XLSX = await import('xlsx')

  let table: unknown[][]
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
    const name = wb.SheetNames.includes(SHEET)
      ? SHEET
      : wb.SheetNames.includes('Sales')
        ? 'Sales'
        : wb.SheetNames[0]
    table = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], {
      header: 1,
      defval: '',
      raw: true,
    })
  } catch {
    return {
      rows: [],
      errors: ['This file could not be read. Please upload the downloaded .xlsx template.'],
    }
  }

  if (!table.length) {
    return { rows: [], errors: ['The sheet is empty.'] }
  }

  const headers = (table[0] ?? []).map(headerKey)
  const idx = {
    code: headers.findIndex(
      (h) => h === 'ba code' || h === 'code' || h === 'ba' || h === 'ambassador code',
    ),
    baName: headers.findIndex(
      (h) => h === 'ba name' || h === 'name' || h === 'ambassador name' || h === 'ambassador',
    ),
    month: headers.findIndex((h) => h === 'month'),
    category: headers.findIndex(
      (h) => h === 'category' || h === 'product category' || h === 'brand category',
    ),
    sku: headers.findIndex((h) => h === 'sku'),
    target: headers.findIndex((h) => h === 'target'),
  }

  if (idx.code < 0) {
    return {
      rows: [],
      errors: [
        'This is not the targets template (need "BA Code"). Download the latest template and fill BA Code for each row.',
      ],
    }
  }

  const rows: ParsedSalesRow[] = []
  const errors: string[] = []
  const defaultMonth = new Date().toLocaleString('en-PK', { month: 'long' })

  for (let r = 1; r < table.length; r += 1) {
    const line = table[r] ?? []
    const isBlank = line.every((c) => String(c ?? '').trim() === '')
    if (isBlank) continue

    const rowNum = r + 1
    const code = String(line[idx.code] ?? '').trim()
    const baName = idx.baName >= 0 ? String(line[idx.baName] ?? '').trim() : ''
    const monthRaw = idx.month >= 0 ? String(line[idx.month] ?? '').trim() : ''
    const month = monthRaw || defaultMonth
    const categoryRaw = idx.category >= 0 ? String(line[idx.category] ?? '').trim() : ''
    const skuRaw = idx.sku >= 0 ? String(line[idx.sku] ?? '').trim() : ''
    const rowErrors: string[] = []

    if (!code) {
      rowErrors.push(`Row ${rowNum}: BA Code is required (e.g. BA-016).`)
    }

    const category = resolveProductCategory(categoryRaw)
    if (!categoryRaw) {
      rowErrors.push(
        `Row ${rowNum}: Category is required (Kashmir Cooking Oil / Kashmir Banaspati / Waadi Banaspati / Kashmir Canola / Sunflower).`,
      )
    } else if (!category) {
      rowErrors.push(
        `Row ${rowNum}: unknown Category "${categoryRaw}" — use Kashmir Cooking Oil (KCO), Kashmir Banaspati (KBP), Waadi Banaspati (WBP), Kashmir Canola, or Sunflower.`,
      )
    }

    const categoryHasNoSkus = category != null && getSkusForCategory(category).length === 0
    if (!skuRaw && !categoryHasNoSkus) {
      rowErrors.push(`Row ${rowNum}: SKU is required.`)
    }

    let sku = skuRaw
    let assignedSkus: string[] = []
    if (category && categoryHasNoSkus) {
      // Categories with no pack catalog yet — store target against the category name.
      sku = category
      assignedSkus = []
    } else if (category && skuRaw) {
      const parts = splitSkuCell(skuRaw)
      if (parts.length > 1) {
        // Category-level target: many SKUs in one cell, one Target for the category.
        const matched: string[] = []
        const bad: string[] = []
        for (const part of parts) {
          const hit = resolveSkuInCategory(part, category)
          if (!hit) bad.push(part)
          else matched.push(hit)
        }
        if (bad.length) {
          rowErrors.push(
            `Row ${rowNum}: SKU(s) not valid for ${category}: ${bad.slice(0, 3).join('; ')}${bad.length > 3 ? '…' : ''}`,
          )
        } else {
          // Store against the category name so monthly totals stay correct (one target, not × SKUs).
          sku = category
          assignedSkus = matched
        }
      } else {
        const matched = resolveSkuInCategory(skuRaw, category)
        if (!matched) {
          rowErrors.push(
            `Row ${rowNum}: SKU "${skuRaw}" is not valid for ${category}. See template sheet "Categories & SKUs".`,
          )
        } else {
          sku = matched
          assignedSkus = [matched]
        }
      }
    }

    const targetRaw = idx.target >= 0 ? line[idx.target] : ''
    // Prefilled rows with no Target yet are skipped so a partly filled template can upload.
    if (targetRaw === '' || targetRaw == null) continue

    const target = parseNumber(targetRaw, 'Target', rowNum, rowErrors)

    if (rowErrors.length || !category) {
      errors.push(...rowErrors)
      continue
    }

    rows.push({
      row: rowNum,
      input: {
        code,
        baName,
        month,
        category,
        sku,
        assignedSkus,
        target: target as number,
        sales: null,
      },
    })
  }

  if (rows.length === 0 && errors.length === 0) {
    errors.push('No data rows found. Add at least one row under the header.')
  }

  return { rows, errors }
}
