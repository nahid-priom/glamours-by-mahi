import * as footerRepo from '../repositories/footer.repository'
import type { FooterSettingsInput } from '../types/footer.types'

export const footerService = {
  get: () => footerRepo.getFooterSettings(),
  save: (input: FooterSettingsInput) => footerRepo.saveFooterSettings(input),
  fetchPublic: () => footerRepo.fetchPublicFooterSettings(),
}
