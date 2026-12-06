import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { TabBar } from '@/components/TabBar';
import { useStore } from '@/data/store';

export default function TabsLayout() {
  const { state } = useStore();
  // Porteiro: sem sessão vai para o login; conta nova passa pelo primeiro acesso.
  if (!state.session) return <Redirect href="/login" />;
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
