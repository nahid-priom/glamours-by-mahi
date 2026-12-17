import { handleHomeFeed } from '../_lib/home-feed.ts'

export const config = {
  runtime: 'edge',
}

export default function handler(request: Request): Promise<Response> {
  return handleHomeFeed(request, {
    supabaseUrl:
      process.env.VITE_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey:
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  })
}
