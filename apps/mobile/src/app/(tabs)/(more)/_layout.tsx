import { HeaderFill } from '../../../components/ui';
import { Stack } from 'expo-router';
import { font } from '../../../lib/fonts';

export const unstable_settings = { initialRouteName: 'more' };

export default function Layout() {
  return <Stack screenOptions={{headerTitleStyle: {fontFamily: font.display, fontSize: 23}, headerShadowVisible: false, headerBackground: () => <HeaderFill />}}>
    <Stack.Screen name="more" options={{title:'More'}} />
    <Stack.Screen name="settings" options={{title:"Settings"}} />
    <Stack.Screen name="documents" options={{title:'Documents'}} />
  </Stack>;
}
