import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { TabBar } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { useStore } from '@/data/store';
import { colors, spacing } from '@/theme';

function Centered({ children }: { children: React.ReactNode }) {
  return <View style={styles.center}>{children}</View>;
}

export default function TabsLayout() {
  const { state, actions } = useStore();

  // Porteiro: só entra nas abas quem está logado, com dados carregados e com o primeiro ciclo aberto.
  if (state.status === 'notConfigured') {
    return (
      <Centered>
        <Text variant="heading" align="center">
          Supabase não configurado
        </Text>
        <Text color="textSecondary" align="center">
          Crie o arquivo .env na raiz do projeto com EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY e reinicie o
          npx expo start.
        </Text>
      </Centered>
    );
  }
  if (state.status === 'loading') {
    return (
      <Centered>
        <ActivityIndicator color={colors.primary} />
      </Centered>
    );
  }
  if (state.status === 'signedOut' || !state.session) return <Redirect href="/login" />;
  if (state.status === 'error') {
    return (
      <Centered>
        <Text align="center">{state.loadError ?? 'Não deu para carregar seus dados.'}</Text>
        <Button variant="secondary" label="Tentar de novo" onPress={actions.reload} style={{ alignSelf: 'stretch' }} />
        <Button variant="text" label="Sair da conta" onPress={actions.signOut} />
      </Centered>
    );
  }
  if (state.needsOnboarding) return <Redirect href="/boas-vindas" />;

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="lancamentos" />
      <Tabs.Screen name="faturas" />
      <Tabs.Screen name="ajustes" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xxl,
    backgroundColor: colors.background,
  },
});
