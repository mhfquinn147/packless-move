import { useRouter } from 'expo-router';
import { Banner, Body, Button, Screen, Title } from '@/ui/components';
import { backendConfigured, startFounderMode } from '@/lib/session';

export default function SignIn() {
  const router = useRouter();
  const connected = backendConfigured();
  return (
    <Screen>
      <Title>The Reuse Crew</Title>
      <Body>Already going there? Take something with you.</Body>
      {connected ? (
        <Banner>Driver sign-in will appear here once Reuse Crew driver accounts are switched on.</Banner>
      ) : (
        <Banner>Driver accounts aren't connected yet. Founder testing mode keeps everything on this phone.</Banner>
      )}
      <Button
        label="Start founder testing mode"
        onPress={async () => {
          await startFounderMode();
          router.replace('/');
        }}
      />
      <Body quiet>Nothing leaves this phone in founder testing mode. You can delete all of it from Profile at any time.</Body>
    </Screen>
  );
}
