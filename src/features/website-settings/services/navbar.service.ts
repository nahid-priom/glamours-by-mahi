import * as navbarRepo from '../repositories/navbar.repository'
import type { NavbarSettingsInput } from '../types/navbar.types'

export const navbarService = {
  get: () => navbarRepo.getNavbarSettings(),
  save: (input: NavbarSettingsInput) => navbarRepo.saveNavbarSettings(input),
  fetchPublic: () => navbarRepo.fetchPublicNavbarSettings(),
  uploadLinkIcon: (linkId: string, file: File) => navbarRepo.uploadNavbarLinkIcon(linkId, file),
}
