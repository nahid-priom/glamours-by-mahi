import { useMutation, useQueryClient } from '@tanstack/react-query'
import { aiService } from '../services/ai.service'
import type { GenerateProductImageInput } from '../types'

export function useAIGeneration(orgId?: string | null) {
  const qc = useQueryClient()

  const generate = useMutation({
    mutationFn: (input: GenerateProductImageInput) => aiService.generateProductImage(input),
    onSuccess: () => {
      if (orgId) {
        void qc.invalidateQueries({ queryKey: ['ai', 'jobs', orgId] })
      }
    },
  })

  return { generate }
}