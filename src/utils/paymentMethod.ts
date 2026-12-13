import type { PaymentMethod } from '@/types/domain'

export interface PaymentMethodOption {
  value: PaymentMethod
  label: string
}

export const PAYMENT_METHOD_OPTIONS: PaymentMethodOption[] = [
  { value: 'Fleet Card', label: 'Fleet card' },
  { value: 'Account', label: 'Account' },
  { value: 'Bank Card', label: 'Credit/Debit card' },
  { value: 'EFT', label: 'EFT' },
  { value: 'Cash', label: 'Cash' },
]

export function toPaymentMethod(labelOrValue: string): PaymentMethod {
  const normalized = labelOrValue.trim().toLowerCase()
  if (normalized === 'fleet card' || normalized === 'fleet') return 'Fleet Card'
  if (normalized === 'account') return 'Account'
  if (
    normalized === 'bank card' ||
    normalized === 'credit/debit card' ||
    normalized === 'card' ||
    normalized === 'debit' ||
    normalized === 'credit'
  ) {
    return 'Bank Card'
  }
  if (normalized === 'eft') return 'EFT'
  if (normalized === 'cash') return 'Cash'
  return 'Account'
}

export function toPaymentMethodLabel(method: PaymentMethod): string {
  const match = PAYMENT_METHOD_OPTIONS.find((opt) => opt.value === method)
  return match ? match.label : method
}
