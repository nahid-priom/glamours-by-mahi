import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { heroSideService } from '../services/hero-side.service'
import type { HeroSideSettingsInput } from '../types/hero-side.types'

export const heroSideQueryKeys = {
  admin: ['website-hero-side-settings'] as const,
  public: ['public-hero-side-settings'] as const,
}

export function useHeroSideSettings() {
  return useQuery({
    queryKey: heroSideQueryKeys.admin,
    queryFn: () => heroSideService.get(),
  })
}

export function usePublicHeroSideSettings() {
  return useQuery({
    queryKey: heroSideQueryKeys.public,
    queryFn: () => heroSideService.fetchPublic(),
    // Public side promos; admin save path invalidates this key.
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  })
}

export function useHeroSideSettingsMutations() {
  const qc = useQueryClient()

  const save = useMutation({
    mutationFn: (input: HeroSideSettingsInput) => heroSideService.save(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: heroSideQueryKeys.admin })
      void qc.invalidateQueries({ queryKey: heroSideQueryKeys.public })
      void qc.refetchQueries({ queryKey: heroSideQueryKeys.public })
    },
  })

  return { save }
}
