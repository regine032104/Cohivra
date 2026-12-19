import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font } from '../../lib/fonts';
import { ActionFill, useColors } from '../../components/ui';
import { AlertProvider, useAlerts } from '../../components/Alerts';

const sections = [
  ['(overview)', 'Home', 'home-outline'],
  ['(projects)', 'Projects', 'folder-outline'],
  ['(hub)', 'Team Hub', 'megaphone-outline'],
  ['alerts', 'Alerts', 'notifications-outline'],
  ['(more)', 'More', 'grid-outline'],
] as const;

export default function TabsLayout() {
  return <AlertProvider><WorkspaceTabs /></AlertProvider>;
}

function WorkspaceTabs() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const { unread } = useAlerts();
  return <Tabs backBehavior="history" screenOptions={{
    headerShown: false, tabBarShowLabel: false, tabBarHideOnKeyboard: true,
    tabBarStyle: { height: 60 + bottom, backgroundColor: c.canvas, borderTopColor: c.line, elevation: 0 },
    tabBarIconStyle: { width: '100%', height: 52 },
  }}>
    {sections.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{
      title, tabBarAccessibilityLabel: name === 'alerts' && unread ? title + ', ' + unread + ' unread' : title,
      tabBarIcon: ({focused}) => {
        const color = focused ? '#fff' : c.muted;
        return <View style={[styles.tab, focused && styles.glow]}>
          {focused && <View style={styles.fill}><ActionFill /></View>}
          <Ionicons name={icon} size={21} color={color} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{fontFamily:font.semibold,fontSize:11,color}}>{title}</Text>
          {name === 'alerts' && unread > 0 && <View style={styles.badge}>
            <Text style={{fontSize:10,fontFamily:font.bold,color:'#fff'}}>{unread > 99 ? '99+' : unread}</Text>
          </View>}
        </View>;
      },
    }} />)}
  </Tabs>;
}

const styles = StyleSheet.create({
  tab: { width:'89%', maxWidth:95, height:49, alignItems:'center', justifyContent:'center', gap:2, borderRadius:13 },
  glow: { boxShadow:'0px 3px 12px rgba(0,126,255,0.28)' },
  fill: { ...StyleSheet.absoluteFill, overflow:'hidden', borderRadius:13 },
  badge: { position:'absolute', left:'56%', top:1, borderRadius:10, minWidth:16, height:16, paddingHorizontal:3, alignItems:'center', justifyContent:'center', backgroundColor:'#bf163b' },
});
