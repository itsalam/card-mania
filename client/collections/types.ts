import { ItemKinds, TCollection } from '@/constants/types'
import { DefaultPageTypes } from '@/features/collection/provider'
import { CollectionItemRow, CollectionRow } from '@/lib/store/functions/types'
import { Database } from '@/lib/store/supabase'
import { useInfiniteQuery } from '@tanstack/react-query'

export type UpdateCollection = Database['public']['Tables']['collections']['Update']
export type InsertCollection = Database['public']['Tables']['collections']['Insert']
export type UpdateCollectionTag = Database['public']['Tables']['collection_tags']['Update']
export type InsertCollectionTag = Database['public']['Tables']['collection_tags']['Insert']

export type EditCollectionArgs = {
  // if present we update; if absent we create
  id?: string
  name: string
  description?: string | null
  visibility: TCollection['visibility']
  cover_image_url?: string | null
  icon_key?: string | null
  accent_color?: string | null
  background_image_id?: string | null
  tags?: string[] // desired tag ids
  hide_sold_items?: boolean
  is_storefront?: boolean
}

export type EditCollectionResult = {
  collection: CollectionRow
  addedTagIds: string[]
  deletedTagIds: string[]
}

export type CollectionView = {
  included: CollectionLike[]
  excluded: CollectionLike[]
}

export type Nullable<T> = {
  [P in keyof T]?: T[P] extends object ? Nullable<T[P]> | null : T[P] | null
}

export type CollectionLike = Nullable<
  Database['public']['Functions']['collections_with_membership']['Returns'][number]
> &
  Nullable<CollectionRow>

export type CollectionItem = Database['public']['Tables']['collection_items']['Row'] & {
  grade_condition?: {
    company_id?: string
    grade_value?: number
    label?: string
    id?: string
  }
  /**
   * The item's primary user-uploaded photo, embedded inline by
   * `viewSingleCollectionItem` — lets callers holding a `CollectionItem` read
   * the preferred image_cache_id directly instead of a separate
   * `usePrimaryPhoto(collectionItem.id)` round trip.
   */
  primary_image_cache_id?: string | null
  primary_image_storage_path?: string | null
  primary_image_width?: number | null
  primary_image_height?: number | null
}

export type EditCollectionArgsItem = Partial<
  Database['public']['Tables']['collection_items']['Insert']
> & {
  id?: string
  user_id?: string
  grade_condition?: {
    company_id?: string
    grade_value?: number
    label?: string
    id?: string
  }
}

export type InifiniteQueryParams<T = CollectionItemRow> = Parameters<
  typeof useInfiniteQuery<T[]>
>[0]

export type CollectionItemQueryRow =
  Database['public']['Functions']['collection_item_query']['Returns'][number]

export type CollectionIdArgs = Nullable<{
  collectionId: string
  collectionType: DefaultPageTypes
}>

export type CollectionReturn = CollectionItemQueryRow

export type InfQueryOptions<T extends CollectionItemRow> = {
  pageSize?: number
  /** ITS-200: sort to use; omitted, the server uses the collection's own item_sort. */
  sort?: import('./order').CollectionItemSort
  /** Card name / set search (trigram match, server side). */
  search?: string
  /** ITS-138: filters, applied server side (client/collections/filters.ts). */
  filters?: import('./filters').CollectionFilters | null
  kind?: ItemKinds
} & Partial<InifiniteQueryParams<T>>
