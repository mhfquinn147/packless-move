import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Vehicle } from '@/domain/types';
import { ensureStarterVehicle, repo } from '@/data/store';
import { signOut } from '@/lib/session';
import { Body, Button, Heading, Panel, Screen, Title } from '@/ui/components';

export default function Profile() {
  const router = useRouter();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);

  useFocusEffect(useCallback(() => {
    (async () => {
      const [vs, id] = await Promise.all([repo.listVehicles(), repo.activeVehicleId()]);
      setVehicle(vs.find(v => v.id === id) ?? vs[0] ?? null);
    })().catch(() => undefined);
  }, []));

  function wipe() {
    Alert.alert('Delete everything on this phone?', 'All journeys, evidence, routes and vehicle details are deleted. This cannot be undone.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete all',
        style: 'destructive',
        onPress: async () => {
          await repo.wipe();
          await ensureStarterVehicle();
          setVehicle((await repo.listVehicles())[0] ?? null);
        },
      },
    ]);
  }

  return (
    <Screen>
      <Title>Profile</Title>
      <Body quiet>Founder testing mode · everything stays on this phone</Body>

      <Panel>
        <Heading>Vehicle</Heading>
        {vehicle ? (
          <>
            <Body>{vehicle.make} {vehicle.model}{vehicle.year ? ` (${vehicle.year})` : ''}</Body>
            <Body quiet>
              {vehicle.powertrain === 'electric' ? `Electric · ${vehicle.batteryKwh ?? '?'} kWh battery` : 'Combustion'}
              {vehicle.payloadKg ? ` · ${vehicle.payloadKg} kg payload` : ''}
            </Body>
          </>
        ) : <Body>No vehicle yet.</Body>}
        <Button label="Edit vehicle" kind="secondary" onPress={() => router.push('/vehicle')} />
      </Panel>

      <Panel>
        <Heading>Environmental evidence</Heading>
        <Body quiet>Packaging avoided and journeys saved will only be shown once real PACKLESS collections give enough evidence. Nothing is estimated from marketing assumptions.</Body>
      </Panel>

      <Heading>Your data</Heading>
      <Button label="Delete everything on this phone" kind="danger" onPress={wipe} />
      <Button label="Leave founder testing mode" kind="secondary" onPress={async () => { await signOut(); router.replace('/sign-in'); }} />
    </Screen>
  );
}
