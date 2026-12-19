import { createCloudStore, createWorkspace, listWorkspaces, space, syncGoogleIdentity, type CohivraStore, type Workspace } from '@cohivra/shared';
import { useWorkspace, WorkspaceProvider } from '@cohivra/shared/react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, ActivityIndicator, AppState, Linking, ScrollView } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import { openAuthSessionAsync } from 'expo-web-browser';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createPhoneStore } from '../lib/local';
import { cloud, supabase } from '../lib/supabase';
import { finishGoogleLogin, googleLogin, isLoginLink, verifiedGmail } from '../lib/googleLogin';
import { BrandPanel } from './BrandPanel';
import { Button, Canvas, ENTER, EXIT, Input, T, useColors } from './ui';

export const ChangeWorkspace = createContext<(() => void) | null>(null);
const passwordLogin = process.env.EXPO_PUBLIC_PASSWORD_LOGIN === '1';

export function Gate({ children }: { children: ReactNode }) {
  if (cloud && !supabase) return <Centered><T tone="danger">Online access needs the Supabase URL and publishable key. Check this build’s settings.</T></Centered>;
  return supabase ? <CloudGate>{children}</CloudGate> : <PersonalGate>{children}</PersonalGate>;
}

/** The personal app opens straight to your work, with no sign-in. */
function PersonalGate({ children }: { children: ReactNode }) {
  const store = useMemo(() => createPhoneStore(), []);
  return <Workspaced store={store}>{children}</Workspaced>;
}

const confirmRetest = (title: string) => new Promise<boolean>(resolve => {
  Alert.alert('Confirm retest', 'Did you retest “' + title + '” and confirm the fix?', [
    { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
    { text: 'Retested · Mark done', onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) });
});

function Workspaced({ store, children }: { store: CohivraStore; children: ReactNode }) {
  const change = useContext(ChangeWorkspace);
  return (
    <WorkspaceProvider store={store} confirmRetest={confirmRetest} fallback={(error, retry) => (
      <Centered>{error ? <>
        <T tone="danger">{error}</T>
        <Button label="Try again" onPress={retry} />
        {change && <Button kind="quiet" label={store.mode === 'cloud' ? 'Switch workspace' : 'Return to sign in'} onPress={change} />}
        {store.mode === 'cloud' && <Button label="Sign out" kind="quiet" onPress={() => void supabase?.auth.signOut({ scope: 'local' })} />}
      </> : <ActivityIndicator />}</Centered>
    )}>
      <RefreshOnResume />
      {children}
    </WorkspaceProvider>
  );
}

/** Live updates can be missed while the app is in the background. */
function RefreshOnResume() {
  const { refresh } = useWorkspace();
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh(); });
    return () => sub.remove();
  }, [refresh]);
  return null;
}

function Centered({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
      <Canvas />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.md }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>{children}</ScrollView>
    </SafeAreaView>
  );
}

let initialLinkChecked = false;

function CloudGate({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [notice, setNotice] = useState('');
  const [personal, setPersonal] = useState(false);
  const [returning, setReturning] = useState(false);
  useEffect(() => {
    const client = supabase!;
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (session && !passwordLogin && !verifiedGmail(session.user)) {
        setNotice('Please sign in with a verified Gmail account.');
        setUserId(null);
        setTimeout(() => void client.auth.signOut({ scope: 'local' }), 0);
        return;
      }
      if (session) {
        setNotice('');
        if (event === 'SIGNED_IN') setTimeout(() => void syncGoogleIdentity(client), 0);
      }
      setUserId(session?.user.id ?? null);
      // Android can reclaim the app while the account picker is open.
      if (event === 'INITIAL_SESSION' && !initialLinkChecked) {
        initialLinkChecked = true;
        if (!session) {
          setReturning(true);
          void Linking.getInitialURL().then(async url => {
            if (url && isLoginLink(url)) await finishGoogleLogin(client.auth, url);
          }).catch(() => setNotice('Sign in again to reopen your workspace.')).finally(() => setReturning(false));
        }
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (userId === undefined || returning) return <Centered><ActivityIndicator /></Centered>;
  if (userId === null && personal) return <ChangeWorkspace.Provider value={() => setPersonal(false)}><PersonalGate>{children}</PersonalGate></ChangeWorkspace.Provider>;
  if (userId === null) return <SignIn notice={notice} onPersonal={() => setPersonal(true)} />;
  return <WorkspaceGate key={userId} userId={userId}>{children}</WorkspaceGate>;
}

function WorkspaceGate({ userId, children }: { userId: string; children: ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => listWorkspaces(supabase!).then((list) => { setError(''); setWorkspaces(list); }, (e: Error) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  const [selected, select] = useState('');
  const workspace = workspaces?.length === 1 ? workspaces[0] : workspaces?.find(w => w.id === selected);
  const store = useMemo(() => (workspace ? createCloudStore(supabase!, workspace, userId) : null), [workspace, userId]);

  const signOut = <Button label="Sign out" kind="quiet" onPress={() => void supabase!.auth.signOut({ scope: 'local' })} />;
  if (store) return <ChangeWorkspace.Provider value={workspaces && workspaces.length > 1 ? () => select('') : null}>
    <Workspaced key={workspace!.id} store={store}>{children}</Workspaced>
  </ChangeWorkspace.Provider>;
  if (!workspaces) return <Centered>{error ? <><T tone="danger">{error}</T><Button label="Try again" onPress={() => void load()} />{signOut}</> : <ActivityIndicator />}</Centered>;
  if (workspaces.length) return <Centered>
    <T size="display">Choose a workspace</T>
    {workspaces.map(w => <Button key={w.id} label={w.name} kind="quiet" onPress={() => select(w.id)} />)}
    {signOut}
  </Centered>;
  return (
    <Centered>
      <T size="display" style={{ fontWeight: '700', letterSpacing: -0.6 }}>Name your workspace</T>
      <T tone="muted">No workspaces found for this account. If you already have one, sign out and use the same Google account as on the website.</T>
      <Input label="Workspace name" value={name} onChangeText={setName} maxLength={80} />
      {!!error && <T tone="danger">{error}</T>}
      <Button label="Create workspace" disabled={!name.trim()} onPress={() => void createWorkspace(supabase!, name).then(load, (e: Error) => setError(e.message))} />
      {signOut}
    </Centered>
  );
}

function SignIn({ notice, onPersonal }: { notice: string; onPersonal: () => void }) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const preview = isRunningInExpoGo();
  async function google() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await googleLogin(supabase!.auth, openAuthSessionAsync);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setBusy(true);
    setMessage('');
    const { data, error } = creating
      ? await supabase!.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() } } })
      : await supabase!.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setMessage(error.message);
    else if (creating && !data.session) {
      setCreating(false);
      setPassword('');
      setMessage('Check your email to confirm your account, then sign in.');
    }
  }
  return (
    <Centered>
      <BrandPanel title="Cohivra" note={preview ? 'Local preview' : creating ? 'Create your account' : 'Log in to your workspace'} />
      {!preview && <T tone="muted">Use the same Gmail account as on the website to see your projects and QA tickets.</T>}
      {!!(message || notice) && <T tone="signal">{message || notice}</T>}
      {preview ? <T tone="muted">Expo Go only previews files on this phone. Open the installed Cohivra app to sign in with Google.</T> :
        <Button label={busy ? 'Please wait…' : 'Continue with Google'} disabled={busy} onPress={() => void google()} />}
      {passwordLogin && <>
        {creating && (
          <Animated.View entering={ENTER} exiting={EXIT}>
            <Input label="Full name" value={name} onChangeText={setName} autoComplete="name" />
          </Animated.View>
        )}
        <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
        <Button kind="quiet" label={creating ? 'Create account' : 'Log in'} disabled={busy || !email || password.length < 8 || (creating && !name.trim())} onPress={() => void submit()} />
        <Button label={creating ? 'I already have an account' : 'Create an account'} kind="quiet" disabled={busy} onPress={() => { setCreating(!creating); setMessage(''); }} />
      </>}
      <Button label="Use files on this device" kind="quiet" disabled={busy} onPress={onPersonal} />
    </Centered>
  );
}
