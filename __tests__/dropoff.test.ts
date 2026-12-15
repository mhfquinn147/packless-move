import { planDropOffRun } from '../src/domain/dropoff';
import type { DropOff } from '../src/lib/recycling';

const place = (id: string, lat: number, takes: DropOff['takes']): DropOff => ({ id, name: id, lat, lon: -2.73, takes, miles: 0 });

describe('planDropOffRun', () => {
  const here = { lat: 53.30, lon: -2.73 };

  it('uses one place when it takes everything', () => {
    const run = planDropOffRun([place('bank', 53.305, ['glass']), place('tip', 53.32, ['glass', 'garden', 'batteries'])], ['glass', 'garden', 'batteries'], here.lat, here.lon);
    expect(run.legs.map(l => l.place.id)).toEqual(['tip']);
    expect(run.notFound).toEqual([]);
  });

  it('goes nearest first and says what it could not find', () => {
    const run = planDropOffRun([place('far', 53.34, ['bags']), place('near', 53.302, ['glass'])], ['glass', 'bags', 'clothes'], here.lat, here.lon);
    expect(run.legs.map(l => l.place.id)).toEqual(['near', 'far']);
    expect(run.notFound).toEqual(['clothes']);
  });

  it('ignores places too far away', () => {
    expect(planDropOffRun([place('miles away', 54.5, ['glass'])], ['glass'], here.lat, here.lon).notFound).toEqual(['glass']);
  });
});
