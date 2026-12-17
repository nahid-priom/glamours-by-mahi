import { storefrontSupabase as supabase } from '@/lib/supabase/client'
import { createInflightRegistry } from '@/lib/async/share-inflight'
import {
  STOREFRONT_ORG_EMBED,
  filterByStorefrontOrg,
  resolveStorefrontImageUrl,
  resolveStorefrontOrgId,
} from './storefront-catalog.repository'
import { CATEGORY_SELECT } from '../../../../shared/storefront-feed'
import { readFeedShell } from '../lib/home-feed'

async function resolveCategoryImageUrl(path: string | null | undefined): Promise<string | null> {
  if (!path?.trim()) return null
  // Category circles are ~88–104px; thumb transform keeps legacy JPEG/PNG small.
  // Prebuilt AVIF paths skip transforms. Shared signer: batched, cached across refreshes.
  return resolveStorefrontImageUrl(path.trim(), 'thumb')
}

export type MenuSubcategory = {
  id: string
  name: string
  slug: string
}

export type MenuCategory = {
  id: string
  name: string
  slug: string
  imageUrl: string | null
  icon: string | null
  description: string | null
  children: MenuSubcategory[]
  /**
   * Set while the category image is still being signed (imageUrl is null meanwhile).
   * The storefront pending-image hydrator fills imageUrl in and removes this field.
   */
  pendingCategoryImagePath?: string
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

type RawCategoryRow = {
  id: string
  name: string
  slug?: string | null
  image_url?: string | null
  icon?: string | null
  description?: string | null
  code?: string | null
  sort_order: number
  is_active: boolean
  show_in_menu?: boolean | null
  deleted_at?: string | null
  subcategories?: RawSubcategoryRow[] | null
}

type RawSubcategoryRow = {
  id: string
  name: string
  slug?: string | null
  code?: string | null
  sort_order: number
  is_active: boolean
  show_in_menu?: boolean | null
  deleted_at?: string | null
}

// Base schema only — used before the menu-hierarchy migration is applied so the
// header still renders the existing categories instead of showing nothing.
const BASE_SELECT = `
  id, name, code, description, sort_order, is_active, deleted_at,
  subcategories (
    id, name, code, sort_order, is_active, deleted_at
  )
`

type CategoryImages = Map<string, string | null>

/**
 * Sign category images without ever waiting on the network: only already-cached URLs are
 * in the returned map. Paths missing from it are still signing — those categories render with their
 * placeholder and get the image filled in afterwards. A failed image resolves to null
 * (placeholder) instead of failing the whole category list.
 */
async function resolveCategoryImagesWithinBudget(rows: RawCategoryRow[]): Promise<CategoryImages> {
  const images: CategoryImages = new Map()
  const paths = [
    ...new Set(rows.map((row) => row.image_url?.trim()).filter((p): p is string => Boolean(p))),
  ]
  if (paths.length === 0) return images
  const signing = Promise.all(
    paths.map((path) =>
      resolveCategoryImageUrl(path)
        .then((url) => void images.set(path, url))
        .catch(() => void images.set(path, null)),
    ),
  )
  let budget: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    signing,
    new Promise<void>((resolve) => {
      // Zero: cached URLs settle in microtasks, anything needing the network does not.
    budget = setTimeout(resolve, 0)
    }),
  ])
  clearTimeout(budget)
  return new Map(images)
}

function categoryImageFields(
  row: RawCategoryRow,
  images: CategoryImages,
): Pick<MenuCategory, 'imageUrl' | 'pendingCategoryImagePath'> {
  const path = row.image_url?.trim()
  if (!path) return { imageUrl: null }
  if (images.has(path)) return { imageUrl: images.get(path) ?? null }
  return { imageUrl: null, pendingCategoryImagePath: path }
}

/** Sign (or reuse) the image of a category returned with pendingCategoryImagePath. */
export async function resolvePendingCategoryImage<T extends MenuCategory>(category: T): Promise<T> {
  const path = category.pendingCategoryImagePath
  if (!path) return category
  let imageUrl: string | null = null
  try {
    imageUrl = await resolveCategoryImageUrl(path)
  } catch {
    /* keep placeholder */
  }
  const { pendingCategoryImagePath: _done, ...rest } = category
  return { ...rest, imageUrl } as T
}

async function mapRows(rows: RawCategoryRow[]): Promise<MenuCategory[]> {
  const images = await resolveCategoryImagesWithinBudget(rows)
  return Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug || toSlug(row.code || row.name),
      ...categoryImageFields(row, images),
      icon: row.icon ?? null,
      description: row.description ?? null,
      children: (row.subcategories ?? [])
        .filter(
          (child) =>
            child.is_active &&
            child.show_in_menu !== false &&
            !child.deleted_at,
        )
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        .map((child) => ({
          id: child.id,
          name: child.name,
          slug: child.slug || toSlug(child.code || child.name),
        })),
    })),
  )
}

export type ResolvedCategory = {
  id: string
  name: string
  slug: string
  kind: 'category' | 'subcategory'
  parentName: string | null
  /** Parent category UUID when kind is subcategory — narrows catalog RPC. */
  parentCategoryId: string | null
  description: string | null
  imageUrl: string | null
  /** Slugs to match against product tags (self + active descendants). */
  filterSlugs: string[]
  /** Set while the image is still being signed; filled in by the pending-image hydrator. */
  pendingCategoryImagePath?: string
}

function uniqueSlugs(values: Array<string | null | undefined>): string[] {
  const set = new Set<string>()
  for (const value of values) {
    if (!value) continue
    const slug = toSlug(value)
    if (slug) set.add(slug)
  }
  return [...set]
}

const RESOLVE_CATEGORY_SELECT = `
  id, name, slug, code, description, image_url, is_active, deleted_at,
  subcategories ( id, name, slug, code, is_active, deleted_at )
`

type ResolveParentRow = RawCategoryRow & {
  code?: string | null
  description?: string | null
  image_url?: string | null
}

type ResolveSubRow = {
  id: string
  name: string
  slug?: string | null
  code?: string | null
  is_active?: boolean
  deleted_at?: string | null
  category: { id: string; name: string } | { id: string; name: string }[] | null
}

/** Same slug the menu/links emit: DB slug, else derived from code/name. */
function displaySlug(row: { slug?: string | null; code?: string | null; name: string }): string {
  return (row.slug || toSlug(row.code || row.name)).toLowerCase()
}

async function mapResolvedParent(row: ResolveParentRow): Promise<ResolvedCategory> {
  const children = (row.subcategories ?? []).filter(
    (child) => child.is_active && !child.deleted_at,
  )
  const images = await resolveCategoryImagesWithinBudget([row])
  return {
    id: row.id,
    name: row.name,
    slug: displaySlug(row),
    kind: 'category',
    parentName: null,
    parentCategoryId: null,
    description: row.description ?? null,
    ...categoryImageFields(row, images),
    filterSlugs: uniqueSlugs([
      row.slug,
      row.code,
      row.name,
      ...children.flatMap((child) => [child.slug, child.code, child.name]),
    ]),
  }
}

function mapResolvedSubcategory(row: ResolveSubRow): ResolvedCategory {
  const parentCategory = Array.isArray(row.category) ? row.category[0] : row.category
  return {
    id: row.id,
    name: row.name,
    slug: displaySlug(row),
    kind: 'subcategory',
    parentName: parentCategory?.name ?? null,
    parentCategoryId: parentCategory?.id ?? null,
    description: null,
    imageUrl: null,
    filterSlugs: uniqueSlugs([row.slug, row.code, row.name]),
  }
}

/**
 * Resolves a storefront category route slug against the database.
 *
 * Matches a parent category first (returning its slug plus every active
 * descendant subcategory slug), then falls back to a leaf subcategory. Returns
 * `null` for unknown/inactive/soft-deleted slugs so the route can render a
 * proper not-found state. Anon read is covered by the storefront RLS policies.
 *
 * Menu links use `slug || toSlug(code||name)`. When the DB `slug` column is
 * null/empty (common before backfill), exact `.eq('slug')` misses — so we also
 * match the same derived display slug the menu emits.
 */
export async function resolveCategoryBySlug(slug: string): Promise<ResolvedCategory | null> {
  const clean = slug?.trim().toLowerCase()
  if (!clean) return null
  const orgId = await resolveStorefrontOrgId()

  const parentBySlug = await supabase
    .from('categories')
    .select(RESOLVE_CATEGORY_SELECT)
    .eq('organization_id', orgId)
    .eq('slug', clean)
    .eq('is_active', true)
    .is('deleted_at', null)
    .maybeSingle()

  if (!parentBySlug.error && parentBySlug.data) {
    return mapResolvedParent(parentBySlug.data as unknown as ResolveParentRow)
  }

  // Derived-slug fallback when categories.slug is null/empty but menu links still work.
  const parents = await supabase
    .from('categories')
    .select(RESOLVE_CATEGORY_SELECT)
    .eq('organization_id', orgId)
    .eq('is_active', true)
    .is('deleted_at', null)

  if (!parents.error && parents.data) {
    const match = (parents.data as unknown as ResolveParentRow[]).find(
      (row) => displaySlug(row) === clean,
    )
    if (match) return mapResolvedParent(match)
  }

  const childBySlug = await supabase
    .from('subcategories')
    .select('id, name, slug, code, is_active, deleted_at, category:categories(id, name)')
    .eq('organization_id', orgId)
    .eq('slug', clean)
    .eq('is_active', true)
    .is('deleted_at', null)
    .maybeSingle()

  if (!childBySlug.error && childBySlug.data) {
    return mapResolvedSubcategory(childBySlug.data as unknown as ResolveSubRow)
  }

  const children = await supabase
    .from('subcategories')
    .select('id, name, slug, code, is_active, deleted_at, category:categories(id, name)')
    .eq('organization_id', orgId)
    .eq('is_active', true)
    .is('deleted_at', null)

  if (!children.error && children.data) {
    const match = (children.data as unknown as ResolveSubRow[]).find(
      (row) => displaySlug(row) === clean,
    )
    if (match) return mapResolvedSubcategory(match)
  }

  return null
}

type ActiveCategoryRows = {
  rows: RawCategoryRow[]
  /** false when the menu-hierarchy columns are missing (base-schema fallback). */
  enriched: boolean
}

const shareCategoryRows = createInflightRegistry<ActiveCategoryRows>()

/**
 * All active categories (+ subcategories) in one query. The Navbar menu and the
 * Homepage/Shop category list both read this, so a cold visit sends one categories
 * request instead of two. Anon read is covered by the storefront RLS policies.
 *
 * Falls back to a base-schema query when the menu-hierarchy migration hasn't
 * been applied yet, so the Categories menu never silently disappears.
 */
function fetchActiveCategoryRows(): Promise<ActiveCategoryRows> {
  return shareCategoryRows('active', async () => {
    const primed = (await readFeedShell())?.data.categories
    if (primed) return { rows: primed as unknown as RawCategoryRow[], enriched: true }

    // Org scoped by slug in the same request (no organizations round trip first).
    const enriched = await filterByStorefrontOrg(
      supabase
        .from('categories')
        .select(`${CATEGORY_SELECT}, ${STOREFRONT_ORG_EMBED}`)
        .eq('is_active', true)
        .is('deleted_at', null),
    ).order('sort_order', { ascending: true })

    if (!enriched.error) {
      return { rows: (enriched.data ?? []) as unknown as RawCategoryRow[], enriched: true }
    }

    // Missing columns (migration not applied) → retry against the base schema.
    const orgId = await resolveStorefrontOrgId()
    const base = await supabase
      .from('categories')
      .select(BASE_SELECT)
      .eq('organization_id', orgId)
      .eq('is_active', true)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })

    if (base.error) throw base.error
    return { rows: (base.data ?? []) as unknown as RawCategoryRow[], enriched: false }
  })
}

/**
 * Navbar menu hierarchy: categories marked `show_in_menu` (same rule the former
 * `.eq('show_in_menu', true)` query applied). Base schema has no such column, so every
 * active category shows — unchanged fallback behaviour.
 */
export async function fetchMenuCategories(): Promise<MenuCategory[]> {
  const { rows, enriched } = await fetchActiveCategoryRows()
  return mapRows(enriched ? rows.filter((row) => row.show_in_menu === true) : rows)
}

/**
 * All active categories (+ active subcategories) for the Shop filter.
 * Unlike the navbar menu, this ignores `show_in_menu` so every sellable
 * category appears in the Category selector.
 */
export async function fetchShopFilterCategories(): Promise<MenuCategory[]> {
  const { rows } = await fetchActiveCategoryRows()
  return mapShopFilterRows(rows)
}

async function mapShopFilterRows(rows: RawCategoryRow[]): Promise<MenuCategory[]> {
  const images = await resolveCategoryImagesWithinBudget(rows)
  return Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug || toSlug(row.code || row.name),
      ...categoryImageFields(row, images),
      icon: row.icon ?? null,
      description: row.description ?? null,
      children: (row.subcategories ?? [])
        .filter((child) => child.is_active && !child.deleted_at)
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        .map((child) => ({
          id: child.id,
          name: child.name,
          slug: child.slug || toSlug(child.code || child.name),
        })),
    })),
  )
}

/**
 * @deprecated V7 — homepage uses fetchShopFilterCategories / usePublicStorefrontCategories.
 * Kept as a no-op alias so old imports do not break; never reintroduce products(count).
 */
export async function fetchHomeCategoryCircles() {
  return fetchShopFilterCategories()
}
