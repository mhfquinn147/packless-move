import { useCallback, useState } from 'react';
import { Alert, Text } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Vehicle } from '@/domain/types';
import { ensureStarterVehicle, repo, STARTER_VEHICLE_NAME } from '@/data/store';
import { getMapMode, MAP_MODE_LABEL, setMapMode } from '@/lib/satnav';
import { setDriverMode, useDriverMode } from '@/lib/session';
import { CONTACT_EMAIL, LEARN_URL, openCourses, sendFeedback } from '@/lib/contact';
import { getMusicAutoPause, setMusicAutoPause, takeCarCrash, type MapMode } from '../../modules/packless-nav';
import { Body, Button, Choice, Heading, Panel, Screen, Title } from '@/ui/components';

export default function Profile() {
  const [musicPause, setMusicPause] = useState(() => getMusicAutoPause());
  const router = useRouter();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [mapMode, setMode] = useState<MapMode>('auto');
  const driver = useDriverMode() === true;
  const [carCrash] = useState<string | null>(() => takeCarCrash());

  useFocusEffect(useCallback(() => {
    (async () => {
      const [vs, id] = await Promise.all([repo.listVehicles(), repo.activeVehicleId()]);
      setVehicle(vs.find(v => v.id === id) ?? vs[0] ?? null);
      setMode(await getMapMode());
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
      <Body quiet>Everything stays on this phone</Body>

      {carCrash && (
        <Panel>
          <Heading>Car screen problem</Heading>
          <Body quiet>The car screen hit an error. Screenshot this and send it to Claude, then it can be fixed.</Body>
          <Text selectable style={{ fontFamily: 'monospace', fontSize: 11, color: '#9A3412' }}>{carCrash.slice(0, 1500)}</Text>
        </Panel>
      )}

      <Panel>
        <Heading>Driver mode</Heading>
        <Body quiet>{driver
          ? 'On. You see stops, shifts, journeys and earnings, and the car screen opens on your run.'
          : "For Reuse Crew drivers. Adds stops, shifts, journeys and earnings, and the car screen opens on your run. Turning it off later doesn't delete anything."}</Body>
        <Button
          label={driver ? 'Turn off driver mode' : "I'm a Reuse Crew driver"}
          kind={driver ? 'secondary' : 'primary'}
          onPress={async () => { await setDriverMode(!driver); if (!driver) router.push(vehicle?.name === STARTER_VEHICLE_NAME ? '/vehicle' : '/today'); }}
        />
      </Panel>

      {driver && (
        <>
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
        <Heading>Sat nav map</Heading>
        <Choice
          label="3D buildings"
          options={(['auto', 'flat', '3d'] as const).map(m => ({ value: m, label: MAP_MODE_LABEL[m] }))}
          value={mapMode}
          onChange={m => { setMode(m); void setMapMode(m); }}
        />
        <Body quiet>3D near the stop keeps the map flat and clear while you drive, then shows the buildings in the last 200 m to help you pick out the door. Used on the phone and in the car.</Body>
      </Panel>
      <Panel>
        <Heading>Music while driving</Heading>
        <Body>The sat nav has big play, next and "say what to play" buttons. Say things like "play something upbeat", "play Oasis", "next" or "pause". Add the name of your music app to use a particular one.</Body>
        <Body quiet>{musicPause ? 'On: music and podcasts pause as each stop comes up, and carry on when you drive to the next one.' : 'Off: music keeps playing at each stop.'}</Body>
        <Button
          label={musicPause ? 'Keep playing at stops' : 'Pause at each stop'}
          kind="secondary"
          onPress={() => { const on = !musicPause; setMusicAutoPause(on); setMusicPause(on); }}
        />
      </Panel>
        </>
      )}

      <Panel>
        <Heading>Environmental evidence</Heading>
        <Body quiet>Packaging avoided and journeys saved will only be shown once real Reuse Crew collections give enough evidence. Nothing is estimated from marketing assumptions.</Body>
      </Panel>

      <Panel>
        <Heading>Help us make it better</Heading>
        <Body quiet>Tell us what went wrong or what you'd change. It opens an email with the app version filled in.</Body>
        <Button label="Free courses" kind="secondary" onPress={async () => { if (!(await openCourses())) Alert.alert('Courses', LEARN_URL); }} />
        <Button label="Send feedback" kind="secondary" onPress={async () => { if (!(await sendFeedback())) Alert.alert('Email us', CONTACT_EMAIL); }} />
      </Panel>

      <Heading>Your data</Heading>
      <Button label="Delete everything on this phone" kind="danger" onPress={wipe} />
    </Screen>
  );
}
