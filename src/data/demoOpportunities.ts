// Demonstration only. These are fictional and are never stored with real journey evidence.
import type { Opportunity } from '@/domain/types';
import type { OpportunitySource } from './repository';

const DEMO: Opportunity[] = [
  {
    id: 'demo-1',
    isDemo: true,
    summary: '12 clothing returns',
    products: 12,
    pickups: 1,
    handovers: 1,
    extraMiles: 2.4,
    extraMinutes: 11,
    paymentPence: 1850,
    weightKg: 9,
    handling: 'Reusable textile compartments, keep dry',
    collectBy: 'Today 16:00',
    handoverBy: 'Today 18:30',
  },
  {
    id: 'demo-2',
    isDemo: true,
    summary: '5 footwear returns',
    products: 5,
    pickups: 1,
    handovers: 1,
    extraMiles: 4.1,
    extraMinutes: 17,
    paymentPence: 1200,
    weightKg: 6,
    handling: 'Rigid protective cassette',
    collectBy: 'Tomorrow 12:00',
    handoverBy: 'Tomorrow 17:00',
  },
];

export const demoOpportunities: OpportunitySource = {
  isDemo: true,
  async list() {
    return DEMO;
  },
};
