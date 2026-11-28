import AddManualCard from '@/features/collection/pages/add-manual-card'
import { useLocalSearchParams } from 'expo-router'
import React from 'react'

type Params = {
  /** Create: the collection to add the card to. */
  collectionId?: string
  /** Create: prefill the title (e.g. what was typed in search). */
  name?: string
  /** Edit: the manual card, and the grade of the row it was opened from. */
  cardId?: string
  gradeConditionId?: string
}

// ITS-136: manual entry for cards that aren't in the catalog.
export default function AddManualCardScreen() {
  const { collectionId, name, cardId, gradeConditionId } = useLocalSearchParams<Params>()
  return (
    <AddManualCard
      collectionId={collectionId}
      cardId={cardId}
      gradeConditionId={gradeConditionId || null}
      initialName={name}
    />
  )
}
