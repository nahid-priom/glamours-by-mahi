import * as heroSideRepo from '../repositories/hero-side.repository'
import type { HeroSideSettingsInput } from '../types/hero-side.types'

export const heroSideService = {
  get: () => heroSideRepo.getHeroSideSettings(),
  save: (input: HeroSideSettingsInput) => heroSideRepo.saveHeroSideSettings(input),
  fetchPublic: () => heroSideRepo.fetchPublicHeroSideSettings(),
  uploadImage: (
    promoId: string,
    file: File,
    kind: 'desktop' | 'mobile' = 'desktop',
  ) => heroSideRepo.uploadHeroSideImage(promoId, file, kind),
}
