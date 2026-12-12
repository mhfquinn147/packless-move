import {
  actualMiles, additionalMiles, costPerMilePence, efficiency, energyCostPence, energyUsed, money, netEarningsPence, parseNumber, spokenSummary,
} from '../src/domain/calc';
import type { JourneyEvidence, Vehicle } from '../src/domain/types';

const van: Vehicle = {
  id: 'v', name: 'Van', make: 'Vauxhall', model: 'e-Vivaro L2', year: 2022, vehicleClass: 'swb_van', powertrain: 'electric',
  batteryKwh: 75, payloadKg: null, cargoM3: null, energyPricePence: 30,
};

function evidence(over: Partial<JourneyEvidence> = {}): JourneyEvidence {
  const r = (value: number | null, measured = true) => ({ value, measured });
  return {
    journeyId: 'j', startOdometer: r(1000), endOdometer: r(1042), startEnergyPct: r(90), endEnergyPct: r(70),
    energyUsed: r(null), energyCostPence: r(null), collectionStops: 1, productsCollected: 12, productsDelivered: 12, loadingMinutes: 5, notes: '',
    ...over,
  };
}

describe('miles', () => {
  it('works out miles driven from the odometer, measured when both readings are', () => {
    expect(actualMiles(evidence())).toEqual({ value: 42, measured: true });
  });
  it('gives nothing for a missing or backwards reading', () => {
    expect(actualMiles(evidence({ endOdometer: { value: null, measured: true } })).value).toBeNull();
    expect(actualMiles(evidence({ endOdometer: { value: 900, measured: true } })).value).toBeNull();
  });
  it('extra miles are never negative and always marked as estimated', () => {
    expect(additionalMiles(evidence(), 39.6)).toEqual({ value: 2.4, measured: false });
    expect(additionalMiles(evidence(), 50).value).toBe(0);
    expect(additionalMiles(evidence(), null).value).toBeNull();
  });
});

describe('energy and cost', () => {
  it('estimates kWh from the battery drop when nothing was read off the van', () => {
    expect(energyUsed(evidence(), van)).toEqual({ value: 15, measured: false });
  });
  it('prefers a reading off the vehicle or charger', () => {
    expect(energyUsed(evidence({ energyUsed: { value: 13.2, measured: true } }), van)).toEqual({ value: 13.2, measured: true });
  });
  it('estimates cost from energy used and price, unless the real cost is entered', () => {
    expect(energyCostPence(evidence(), van)).toEqual({ value: 450, measured: false });
    expect(energyCostPence(evidence({ energyCostPence: { value: 512, measured: true } }), van)).toEqual({ value: 512, measured: true });
  });
  it('works out efficiency and cost per mile', () => {
    expect(efficiency(evidence(), van)).toEqual({ value: 2.8, measured: false });
    expect(costPerMilePence(evidence(), van)).toEqual({ value: 10.7, measured: false });
  });
  it('does not estimate battery use for a combustion vehicle', () => {
    expect(energyUsed(evidence(), { ...van, powertrain: 'combustion' }).value).toBeNull();
  });
});

describe('money and speech', () => {
  it('formats pounds', () => {
    expect(money(1850)).toBe('£18.50');
    expect(money(-25)).toBe('-£0.25');
    expect(money(null)).toBe('–');
  });
  it('works out earnings after the cost of extra miles', () => {
    expect(netEarningsPence(1850, 2.4, 10.7)).toBe(1824);
    expect(netEarningsPence(1850, 2.4, null)).toBeNull();
  });
  it('builds the spoken alert', () => {
    expect(spokenSummary(12, 'clothing returns', 2, 1850)).toBe('Compatible collection available. 12 clothing returns. 2 additional miles. 18 pounds 50.');
  });
  it('reads typed numbers', () => {
    expect(parseNumber(' 1,042.5 ')).toBe(1042.5);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
  });
});
