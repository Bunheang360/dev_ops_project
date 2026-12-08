import { describe, expect, it } from 'vitest';
import {
  PLANS,
  PLAN_IDS,
  canCreate,
  formatStorage,
  getLimit,
  hasFeature,
  isUnlimited,
  suggestPlanForFeature,
  suggestPlanForLimit,
} from './plans';

describe('plan definitions', () => {
  it('every plan defines every limit and feature key', () => {
    const limitKeys = Object.keys(PLANS.FREE.limits).sort();
    const featureKeys = Object.keys(PLANS.FREE.features).sort();
    for (const id of PLAN_IDS) {
      expect(Object.keys(PLANS[id].limits).sort()).toEqual(limitKeys);
      expect(Object.keys(PLANS[id].features).sort()).toEqual(featureKeys);
    }
  });

  it('limits never shrink as the plan gets more expensive', () => {
    for (const key of Object.keys(PLANS.FREE.limits) as (keyof typeof PLANS.FREE.limits)[]) {
      for (let i = 1; i < PLAN_IDS.length; i++) {
        const lower = getLimit(PLAN_IDS[i - 1]!, key);
        const higher = getLimit(PLAN_IDS[i]!, key);
        if (isUnlimited(higher)) continue;
        expect(isUnlimited(lower)).toBe(false);
        expect(higher).toBeGreaterThanOrEqual(lower as number);
      }
    }
  });

  it('yearly per-seat price is cheaper than monthly for paid plans', () => {
    expect(PLANS.PRO.priceYearlyCents).toBeLessThan(PLANS.PRO.priceMonthlyCents);
    expect(PLANS.BUSINESS.priceYearlyCents).toBeLessThan(PLANS.BUSINESS.priceMonthlyCents);
  });
});

describe('entitlement checks', () => {
  it('blocks the 4th project on Free and allows it on Pro', () => {
    expect(canCreate('FREE', 'projects', 2)).toBe(true);
    expect(canCreate('FREE', 'projects', 3)).toBe(false);
    expect(canCreate('PRO', 'projects', 3000)).toBe(true);
  });

  it('gates docs behind Pro', () => {
    expect(hasFeature('FREE', 'docs')).toBe(false);
    expect(hasFeature('PRO', 'docs')).toBe(true);
    expect(suggestPlanForFeature('docs')).toBe('PRO');
  });

  it('gates SSO behind Business', () => {
    expect(suggestPlanForFeature('sso')).toBe('BUSINESS');
  });

  it('suggests the cheapest plan that lifts a limit', () => {
    expect(suggestPlanForLimit('FREE', 'projects')).toBe('PRO');
    expect(suggestPlanForLimit('PRO', 'members')).toBe('BUSINESS');
    expect(suggestPlanForLimit('BUSINESS', 'projects')).toBeNull();
  });
});

describe('formatting', () => {
  it('renders storage in the largest sensible unit', () => {
    expect(formatStorage(PLANS.FREE.limits.storageBytes)).toBe('100 MB');
    expect(formatStorage(PLANS.PRO.limits.storageBytes)).toBe('10 GB');
    expect(formatStorage(null)).toBe('Unlimited');
  });
});
