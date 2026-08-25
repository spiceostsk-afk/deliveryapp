import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Service-role client for the OTP routes. Never import this into a client
 * component — it bypasses RLS.
 */
export const getSupabaseAdmin = (): SupabaseClient =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

/** Reasons an OTP request can be refused before a single SMS is sent. */
export const ACCOUNT_NOT_FOUND = 'ACCOUNT_NOT_FOUND'
export const ACCOUNT_EXISTS = 'ACCOUNT_EXISTS'

/**
 * The profile registered to this phone number, or null.
 *
 * profiles is the source of truth here: every phone signup upserts a row keyed
 * on the auth user's id with the bare 10-digit number, so a missing row means
 * there is no usable account even if a stray auth user exists.
 */
export async function findAccountByPhone(admin: SupabaseClient, cleanPhone: string) {
  const { data } = await admin
    .from('profiles')
    .select('id, full_name, first_name, last_name')
    .eq('phone', cleanPhone)
    .maybeSingle()

  return data ?? null
}

/**
 * Gate an OTP request on which page it came from. Login must not quietly create
 * an account for an unknown number (that is how nameless 'Foodie' profiles were
 * being made), and signup must not hand a second account to someone who
 * already has one.
 *
 * Returns an error payload to send back, or null when the request may proceed.
 */
export async function checkPhoneForMode(
  admin: SupabaseClient,
  cleanPhone: string,
  mode: 'login' | 'signup' | undefined
): Promise<{ code: string; error: string } | null> {
  if (mode !== 'login' && mode !== 'signup') return null

  const account = await findAccountByPhone(admin, cleanPhone)

  if (mode === 'login' && !account) {
    return {
      code: ACCOUNT_NOT_FOUND,
      error: 'No account found for this number. Please create an account first.',
    }
  }

  if (mode === 'signup' && account) {
    return {
      code: ACCOUNT_EXISTS,
      error: 'An account already exists for this number. Please log in instead.',
    }
  }

  return null
}
