import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { parseNumber } from '@/domain/calc';
import type { Powertrain, Vehicle, VehicleClass } from '@/domain/types';
import { founderVehicle, repo } from '@/data/store';
import { Body, Button, Choice, Field, Screen } from '@/ui/components';

const CLASSES: { value: VehicleClass; label: string }[] = [
  { value: 'car', label: 'Car' },
  { value: 'small_van', label: 'Small van' },
  { value: 'swb_van', label: 'SWB van' },
  { value: 'lwb_van', label: 'LWB van' },
  { value: 'luton', label: 'Luton' },
  { value: 'larger_commercial', label: 'Larger commercial' },
];
const POWER: { value: Powertrain; label: string }[] = [
  { value: 'electric', label: 'Electric' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'combustion', label: 'Petrol or diesel' },
];
const str = (n: number | null) => (n === null ? '' : String(n));

export default function VehicleScreen() {
  const router = useRouter();
  const [v, setV] = useState<Vehicle | null>(null);
  const [f, setF] = useState({ make: '', model: '', year: '', battery: '', payload: '', cargo: '', price: '' });

  useEffect(() => {
    (async () => {
      const [vs, id] = await Promise.all([repo.listVehicles(), repo.activeVehicleId()]);
      const cur = vs.find(x => x.id === id) ?? vs[0] ?? founderVehicle();
      setV(cur);
      setF({
        make: cur.make, model: cur.model, year: str(cur.year), battery: str(cur.batteryKwh), payload: str(cur.payloadKg), cargo: str(cur.cargoM3),
        price: cur.energyPricePence === null ? '' : String(cur.energyPricePence),
      });
    })().catch(() => undefined);
  }, []);

  if (!v) return <Screen><Body>Loading…</Body></Screen>;

  async function save() {
    if (!v) return;
    const next: Vehicle = {
      ...v,
      make: f.make.trim(),
      model: f.model.trim(),
      name: `${f.make.trim()} ${f.model.trim()}`.trim(),
      year: parseNumber(f.year),
      batteryKwh: v.powertrain === 'electric' ? parseNumber(f.battery) : null,
      payloadKg: parseNumber(f.payload),
      cargoM3: parseNumber(f.cargo),
      energyPricePence: parseNumber(f.price),
    };
    await repo.saveVehicle(next);
    await repo.setActiveVehicle(next.id);
    router.back();
  }

  const electric = v.powertrain === 'electric';
  return (
    <Screen>
      <Field label="Make" value={f.make} onChangeText={x => setF({ ...f, make: x })} />
      <Field label="Model" value={f.model} onChangeText={x => setF({ ...f, model: x })} />
      <Field label="Year" value={f.year} onChangeText={x => setF({ ...f, year: x })} keyboardType="number-pad" />
      <Choice label="Vehicle type" options={CLASSES} value={v.vehicleClass} onChange={x => setV({ ...v, vehicleClass: x })} />
      <Choice label="Power" options={POWER} value={v.powertrain} onChange={x => setV({ ...v, powertrain: x })} />
      {electric && <Field label="Usable battery (kWh)" value={f.battery} onChangeText={x => setF({ ...f, battery: x })} keyboardType="decimal-pad" />}
      <Field label="Payload (kg, if known)" value={f.payload} onChangeText={x => setF({ ...f, payload: x })} keyboardType="number-pad" />
      <Field label="Cargo space (m³, if known)" value={f.cargo} onChangeText={x => setF({ ...f, cargo: x })} keyboardType="decimal-pad" />
      <Field
        label={electric ? 'What you pay per kWh (pence)' : 'What you pay per litre (pence)'}
        value={f.price}
        onChangeText={x => setF({ ...f, price: x })}
        keyboardType="decimal-pad"
        hint="Used only to estimate costs when you don't enter the real cost."
      />
      <Button label="Save vehicle" onPress={() => void save()} />
    </Screen>
  );
}
