import { supabase } from '../lib/supabase'

export type AuthDeliveryChannel = 'email' | 'whatsapp'

export interface AuthDeliveryResult {
  channel: AuthDeliveryChannel
  destinationHint: string
}

export interface AuthDeliveryProvider {
  readonly channel: AuthDeliveryChannel
  sendLoginLink(identifier: string, redirectTo: string): Promise<AuthDeliveryResult>
}

/**
 * Day-1 implementation aligned with trucking-hero-cntrl/src/stores/auth.ts.
 * Invokes the existing Supabase Edge Function 'check-and-send-magic-link'.
 * A future WhatsAppMagicLinkProvider can implement AuthDeliveryProvider
 * without altering session storage, router guards, or VerifyAuthView.vue.
 */
export class EmailOtpAuthProvider implements AuthDeliveryProvider {
  readonly channel = 'email' as const

  async sendLoginLink(email: string, redirectTo: string): Promise<AuthDeliveryResult> {
    const normalizedEmail = email.trim().toLowerCase()
    const { data, error } = await supabase.functions.invoke('check-and-send-magic-link', {
      body: { email: normalizedEmail, redirectTo },
    })

    if (error || data?.error) {
      throw new Error(data?.error || error?.message || 'Unable to send login link.')
    }

    return { channel: 'email', destinationHint: normalizedEmail }
  }
}

export const defaultAuthDeliveryProvider: AuthDeliveryProvider = new EmailOtpAuthProvider()
