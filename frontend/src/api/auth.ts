const API_BASE = '/api';

export interface SubscriptionInfo {
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
}

export interface UserInfo {
  id: number;
  email: string;
  subscription: SubscriptionInfo;
}

export interface AuthResponse {
  token: string;
  user: UserInfo;
}

export class NoAccountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NoAccountError';
  }
}

export async function requestMagicLink(email: string): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/auth/magic-link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ detail: 'Request failed' }));
    if (res.status === 404) {
      throw new NoAccountError(data.detail || 'No account found for that email.');
    }
    throw new Error(data.detail || 'Request failed');
  }
  return res.json();
}

export async function verifyMagicLink(token: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ detail: 'Verification failed' }));
    throw new Error(data.detail || 'Verification failed');
  }
  return res.json();
}

export async function getMe(token: string): Promise<UserInfo> {
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Not authenticated');
  return res.json();
}

import { aiEntry } from '../utils/aiReferral';
import { getAffiliateRef } from '../utils/affiliate';

export type ProPlan = 'monthly' | 'annual';

/** Whether the yearly plan is switched on. False on any failure, so the
 *  page falls back to monthly only. */
export async function getAnnualPlanAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/stripe/plans`);
    if (!res.ok) return false;
    return (await res.json()).annual === true;
  } catch {
    return false;
  }
}

export async function createPublicCheckoutSession(email: string, plan: ProPlan = 'monthly'): Promise<{ checkout_url: string }> {
  const res = await fetch(`${API_BASE}/stripe/create-public-checkout-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, plan, ref: getAffiliateRef(), ai: aiEntry() }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ detail: 'Failed to start checkout' }));
    throw new Error(data.detail || 'Failed to start checkout');
  }
  return res.json();
}

export async function createCheckoutSession(token: string, plan: ProPlan = 'monthly'): Promise<{ checkout_url: string }> {
  const res = await fetch(`${API_BASE}/stripe/create-checkout-session`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan, ref: getAffiliateRef(), ai: aiEntry() }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ detail: 'Failed to create checkout' }));
    throw new Error(data.detail || 'Failed to create checkout');
  }
  return res.json();
}

export async function createPortalSession(token: string): Promise<{ portal_url: string }> {
  const res = await fetch(`${API_BASE}/stripe/create-portal-session`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ detail: 'Failed to create portal session' }));
    throw new Error(data.detail || 'Failed to create portal session');
  }
  return res.json();
}

export async function createTelegramInvite(token: string): Promise<{ invite_link: string }> {
  const res = await fetch(`${API_BASE}/pro/telegram-invite`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ detail: 'Could not create an invite link' }));
    throw new Error(data.detail || 'Could not create an invite link');
  }
  return res.json();
}
