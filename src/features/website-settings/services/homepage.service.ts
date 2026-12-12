import * as homepageRepo from '../repositories/homepage.repository'
import type { HomepageSettingsInput } from '../types/homepage.types'

export const homepageService = {
  get: () => homepageRepo.getHomepageSettings(),
  save: (input: HomepageSettingsInput) => homepageRepo.saveHomepageSettings(input),
  fetchPublic: () => homepageRepo.fetchPublicHomepageSettings(),
  uploadPromoBanner: (
    file: File,
    kind: 'desktop' | 'mobile' = 'desktop',
    bannerId?: string,
  ) => homepageRepo.uploadPromoBannerImage(file, kind, bannerId),
  removePromoBanner: (path: string) => homepageRepo.removePromoBannerImage(path),
  uploadShopByStyleImage: (file: File, styleId?: string) =>
    homepageRepo.uploadShopByStyleImage(file, styleId),
  removeShopByStyleImage: (path: string) => homepageRepo.removePromoBannerImage(path),
  uploadBeautyGuideImage: (file: File, guideId?: string) =>
    homepageRepo.uploadBeautyGuideImage(file, guideId),
  removeBeautyGuideImage: (path: string) => homepageRepo.removePromoBannerImage(path),
  mediaUrl: homepageRepo.resolveWebsiteMediaUrl,
}
