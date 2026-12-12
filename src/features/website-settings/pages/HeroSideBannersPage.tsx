import { Navigate } from 'react-router-dom'

/** Side banners live under Hero section → Side Banners tab. */
export function HeroSideBannersPage() {
  return <Navigate to="/settings/website?section=side" replace />
}
