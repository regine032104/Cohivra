import Ionicons from '@expo/vector-icons/Ionicons';
import { font } from '../lib/fonts';
import { radius, space, themeColors, type, type Colors } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import * as Haptics from 'expo-haptics';
import { useState, Children, isValidElement, type ComponentProps, type ReactNode } from 'react';
import { useWindowDimensions, Pressable, ScrollView, StyleSheet, Text, TextInput, useColorScheme, View, type TextInputProps, type TextStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '../lib/theme';


export function useColors(): Colors {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return themeColors(scheme, useTheme().accent);
}
export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Reanimated follows the system Reduce Motion setting for these by default. */
export const MOVE = LinearTransition.duration(320);
export const ENTER = FadeIn.duration(260);
export const EXIT = FadeOut.duration(160);
const SPRING = { damping: 18, stiffness: 340, mass: 0.6 };

const ignore = () => {};
export const selectionHaptic = () => { void Haptics.selectionAsync().catch(ignore); };
export const impactHaptic = () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(ignore); };

export function Screen({ children, tools }: { children: ReactNode; tools?: ReactNode }) {
  const { height } = useWindowDimensions();
  const [toolsHeight, setToolsHeight] = useState(0);
  const c = useColors();
  return (
    <ScrollView stickyHeaderIndices={tools && toolsHeight < height * 0.52 ? [1] : undefined} style={{ backgroundColor: c.canvas }} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets contentInsetAdjustmentBehavior="automatic">
      <Notices />
      {tools && <View onLayout={e => setToolsHeight(e.nativeEvent.layout.height)} style={{ backgroundColor: c.canvas, gap: space.sm, paddingVertical: space.xs }}>{tools}</View>}
      {children}
    </ScrollView>
  );
}

function Notices() {
  const c = useColors();
  const { error, dismissError, canEdit } = useWorkspace();
  return (
    <>
      {!canEdit && <Text style={[styles.notice, { backgroundColor: c.sunken, color: c.ink }]}>You have view-only access.</Text>}
      {error && (
        <Animated.View entering={ENTER} exiting={EXIT}>
          <Pressable accessibilityRole="alert" onPress={dismissError}>
            <Text style={[styles.notice, { backgroundColor: c.dangerSoft, color: c.danger }]}>{error} (tap to dismiss)</Text>
          </Pressable>
        </Animated.View>
      )}
    </>
  );
}

export function T({ children, tone = 'ink', size = 'body', bold, selectable, style }: { children: ReactNode; tone?: keyof Colors; size?: keyof typeof type; bold?: boolean; selectable?: boolean; style?: TextStyle }) {
  const c = useColors();
  const { fontWeight, ...rest } = style ?? {};
  const fontFamily = fontWeight === '700' ? font.bold : bold || fontWeight === '600' ? font.semibold : fontWeight === '500' ? font.medium : font.regular;
  return <Text selectable={selectable} style={[{ color: c[tone], fontSize: type[size], fontFamily }, rest]}>{children}</Text>;
}

export const Heading = ({ children }: { children: ReactNode }) => (
  <Text accessibilityRole="header" style={styles.heading}><T size="title" style={{ fontWeight: '700', letterSpacing: -0.3 }}>{children}</T></Text>
);

export function Card({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Animated.View layout={MOVE} style={[styles.card, { backgroundColor: c.surface }]}>{children}</Animated.View>;
}

/** Grouped inset list. Rows slide, fade in and fade out as the data changes. */
export function Group({ children, edge }: { children: ReactNode; edge?: string }) {
  const c = useColors();
  const items = Children.toArray(children).filter(isValidElement);
  if (!items.length) return null;
  return (
    <Animated.View layout={MOVE} style={[styles.group, { backgroundColor: c.surface }, !!edge && { borderLeftWidth: 3, borderLeftColor: edge }]}>
      <LayoutAnimationConfig skipEntering>
        {items.map((child, i) => (
          <Animated.View key={child.key ?? i} entering={ENTER} exiting={EXIT} layout={MOVE}>
            {i > 0 && <View style={[styles.separator, { backgroundColor: c.line }]} />}
            {child}
          </Animated.View>
        ))}
      </LayoutAnimationConfig>
    </Animated.View>
  );
}

export function Row({ title, subtitle, tone = 'muted', onPress, leading, trailing, children }: { title: string; subtitle?: string; tone?: keyof Colors; onPress?: () => void; leading?: ReactNode; trailing?: ReactNode; children?: ReactNode }) {
  const c = useColors();
  const content = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <T bold>{title}</T>
        {!!subtitle && <T tone={tone} size="caption">{subtitle}</T>}
      </View>
      {onPress && !trailing && <Ionicons name="chevron-forward" size={18} color={c.muted} />}
    </>
  );
  return (
    <View>
      <View style={styles.rowLine}>
        {onPress
          ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.sunken }]}>{content}</Pressable>
          : <View style={styles.row}>{content}</View>}
        {trailing}
      </View>
      {children}
    </View>
  );
}

export function IconTile({ name }: { name: IconName }) {
  const c = useColors();
  return <View style={[styles.tile, { backgroundColor: c.accentSoft }]}><Ionicons name={name} size={22} color={c.accent} /></View>;
}

export function IconButton({ icon, label, onPress, tone = 'accent', disabled }: { icon: IconName; label: string; onPress: () => void; tone?: keyof Colors; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} hitSlop={6} onPress={() => { selectionHaptic(); onPress(); }}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.4 : pressed ? 0.5 : 1 }]}>
      <Ionicons name={icon} size={24} color={c[tone]} />
    </Pressable>
  );
}

/** A text button for navigation bars, such as Cancel or New project. */
export function BarButton({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress} style={({ pressed }) => [styles.barButton, { opacity: pressed ? 0.5 : 1 }]}>
      <Text style={{ color: c.accent, fontSize: type.body, fontFamily: font.semibold }}>{label}</Text>
    </Pressable>
  );
}

export function Button({ label, onPress, kind = 'primary', disabled }: { label: string; onPress: () => void; kind?: 'primary' | 'quiet' | 'danger'; disabled?: boolean }) {
  const c = useColors();
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const background = kind === 'primary' ? c.accent : kind === 'danger' ? c.dangerSoft : c.surface;
  const color = kind === 'primary' ? c.accentInk : kind === 'danger' ? c.danger : c.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPressIn={() => { scale.value = withSpring(0.96, SPRING); }}
      onPressOut={() => { scale.value = withSpring(1, SPRING); }}
      onPress={() => { if (kind === 'primary') impactHaptic(); else selectionHaptic(); onPress(); }}>
      <Animated.View style={[styles.button, { backgroundColor: background, borderColor: kind === 'quiet' ? c.line : background, opacity: disabled ? 0.4 : 1 }, pressed]}>
        <Text style={{ color, fontFamily: font.semibold, textAlign: 'center', fontSize: type.body }}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function Input({ label, style, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs + 2 }}>
      <T tone="muted" size="caption" style={styles.label}>{label}</T>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.muted} selectionColor={c.accent} clearButtonMode={props.multiline ? 'never' : 'while-editing'} {...props}
        style={[styles.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }, props.multiline && { minHeight: 112, textAlignVertical: 'top' }, style]} />
    </View>
  );
}

export function SearchField({ label, value, onChangeText }: { label: string; value: string; onChangeText: (text: string) => void }) {
  const c = useColors();
  return (
    <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Ionicons name="search" size={18} color={c.muted} />
      <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} selectionColor={c.accent} clearButtonMode="while-editing" autoCorrect={false}
        value={value} onChangeText={onChangeText} style={[styles.searchInput, { color: c.ink }]} />
    </View>
  );
}

/** A row that ticks on and off. */
export function CheckRow({ title, subtitle, checked, onChange }: { title: string; subtitle?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => { selectionHaptic(); onChange(!checked); }}
      style={({ pressed }) => [styles.row, { flex: 0 }, pressed && { backgroundColor: c.sunken }]}>
      <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={checked ? c.accent : c.muted} />
      <View style={{ flex: 1, gap: 2 }}>
        <T size="lead">{title}</T>
        {!!subtitle && <T tone="muted" size="caption">{subtitle}</T>}
      </View>
    </Pressable>
  );
}

/** Let labels wrap at large text sizes instead of truncating native segments. */
export function Segmented<V extends string>({ label, options, value, onChange }: { label: string; options: { id: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs + 2 }}>
      {!['Show', 'View', 'Section', 'Board view'].includes(label) && <T tone="muted" size="caption" style={styles.label}>{label}</T>}
      <View accessibilityLabel={label} style={[styles.segmented, { backgroundColor: c.surface, borderColor: c.line }]}>
        {options.map(option => {
          const selected = option.id === value;
          return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected }}
            accessibilityLabel={label + ', ' + option.label}
            onPress={() => { selectionHaptic(); onChange(option.id); }}
            style={({ pressed }) => [styles.segment, { backgroundColor: selected ? c.accent : pressed ? c.sunken : 'transparent' }]}>
            <T size="caption" bold={selected} tone={selected ? 'accentInk' : 'muted'} style={{ textAlign: 'center' }}>{option.label}</T>
          </Pressable>;
        })}
      </View>
    </View>
  );
}

export function Chips<V extends string>({ label, options, value, onChange }: { label: string; options: { id: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs + 2 }}>
      <T tone="muted" size="caption" style={styles.label}>{label}</T>
      <View style={styles.chips}>
        {options.map((o) => {
          const active = o.id === value;
          return (
            <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => { selectionHaptic(); onChange(o.id); }}
              style={({ pressed }) => [styles.chip, { backgroundColor: active ? c.accent : c.surface, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={{ color: active ? c.accentInk : c.ink, fontFamily: active ? font.semibold : font.regular, fontSize: type.body }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Empty({ children, icon }: { children: ReactNode; icon?: IconName }) {
  const c = useColors();
  return (
    <Animated.View entering={ENTER} layout={MOVE} style={[styles.empty, { backgroundColor: c.surface }]}>
      {icon && <IconTile name={icon} />}
      <T tone="muted" style={{ textAlign: 'center' }}>{children}</T>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: space.lg, gap: space.md, paddingBottom: space.xxl * 3 },
  notice: { fontFamily: font.medium, padding: space.md, borderRadius: radius.md, overflow: 'hidden', fontSize: type.body },
  heading: { marginTop: space.md, marginLeft: space.xs },
  card: { borderRadius: radius.lg, borderCurve: 'continuous', padding: space.lg, gap: space.sm },
  group: { borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.lg },
  rowLine: { flexDirection: 'row', alignItems: 'center' },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.md },
  tile: { width: 40, height: 40, borderRadius: radius.md, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  barButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.xs },
  button: { minHeight: 46, borderWidth: 1, borderRadius: radius.md, paddingVertical: space.sm, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center' },
  label: { marginLeft: space.xs, fontWeight: '600' },
  input: { fontFamily: font.regular, borderWidth: 1, minHeight: 46, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: space.lg, paddingVertical: space.md, fontSize: type.lead },
  segmented: { flexDirection: 'row', padding: 3, borderRadius: radius.hero, borderWidth: 1 },
  segment: { flex: 1, minHeight: 44, justifyContent: 'center', padding: 3, borderRadius: radius.hero },
  search: { borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 46, borderRadius: radius.pill, paddingHorizontal: space.lg },
  searchInput: { fontFamily: font.regular, flex: 1, fontSize: type.lead, paddingVertical: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { minHeight: 44, justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: space.lg },
  empty: { alignItems: 'center', gap: space.md, padding: space.xl, borderRadius: radius.lg, borderCurve: 'continuous' },
});
