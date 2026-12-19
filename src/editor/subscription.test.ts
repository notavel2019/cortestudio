import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENCY_URL,
  evaluateTrialStatus,
  getPlanPriceBrl,
  MS_PER_DAY,
  MS_PER_HOUR,
  PRIMARY_DOMAIN,
  sanitizeDisplayName,
  SUBSCRIPTION_PLANS,
  TRIAL_DURATION_DAYS,
  WHATSAPP_URL,
} from './subscription';

test('7-day trial is active on day 0 and reports 7 days remaining', () => {
  const start = 1_750_000_000_000;
  const result = evaluateTrialStatus(
    { plan: 'trial', trialDays: 7, createdAtMs: start },
    start + 1000,
  );
  assert.equal(result.hasAccess, true);
  assert.equal(result.status, 'trial_active');
  assert.equal(result.daysRemaining, 7);
});

test('7-day trial reports 1 day remaining with 6 hours left', () => {
  const start = 1_750_000_000_000;
  const now = start + 7 * MS_PER_DAY - 6 * MS_PER_HOUR;
  const result = evaluateTrialStatus(
    { plan: 'trial', trialDays: 7, createdAtMs: start },
    now,
  );
  assert.equal(result.hasAccess, true);
  assert.equal(result.status, 'trial_active');
  assert.equal(result.daysRemaining, 1);
  assert.equal(result.hoursRemaining, 6);
});

test('7-day trial expires cleanly after 7 full days', () => {
  const start = 1_750_000_000_000;
  const now = start + TRIAL_DURATION_DAYS * MS_PER_DAY + 1;
  const result = evaluateTrialStatus(
    { plan: 'trial', trialDays: 7, createdAtMs: start },
    now,
  );
  assert.equal(result.hasAccess, false);
  assert.equal(result.status, 'trial_expired');
  assert.equal(result.daysRemaining, 0);
});

test('monthly (R$10) and annual (R$60) plans stay active even after 7 days', () => {
  const start = 1_750_000_000_000;
  const thirtyDaysLater = start + 30 * MS_PER_DAY;

  const monthly = evaluateTrialStatus(
    { plan: 'monthly', trialDays: 7, createdAtMs: start },
    thirtyDaysLater,
  );
  assert.equal(monthly.hasAccess, true);
  assert.equal(monthly.status, 'paid_active');
  assert.equal(getPlanPriceBrl('monthly'), 10);

  const annual = evaluateTrialStatus(
    { plan: 'annual', trialDays: 7, createdAtMs: start },
    thirtyDaysLater,
  );
  assert.equal(annual.hasAccess, true);
  assert.equal(annual.status, 'paid_active');
  assert.equal(getPlanPriceBrl('annual'), 60);
});

test('pricing plans, domain, agency, and WhatsApp links match exact user brief', () => {
  const monthly = SUBSCRIPTION_PLANS.find((p) => p.id === 'monthly');
  const annual = SUBSCRIPTION_PLANS.find((p) => p.id === 'annual');
  assert.equal(monthly?.priceBrl, 10);
  assert.equal(annual?.priceBrl, 60);
  assert.equal(PRIMARY_DOMAIN, 'cortestudio.notavel.com.br');
  assert.equal(AGENCY_URL, 'https://www.agencianotavel.com.br');
  assert.equal(
    WHATSAPP_URL,
    'https://wa.me/5511988950327?text=Quero%20um%20app%20exclusivo',
  );
  assert.equal(sanitizeDisplayName('', 'ana@gmail.com'), 'ana');
});
