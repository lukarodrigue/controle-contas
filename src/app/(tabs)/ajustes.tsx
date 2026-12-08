import { Alert, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, Divider, SettingsRow } from '@/components/Surface';
import { useStore } from '@/data/store';
import { spacing } from '@/theme';

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="caption" color="textSecondary" style={{ marginTop: spacing.sm }}>
        {title}
      </Text>
      <Card style={{ paddingVertical: 0, gap: 0 }}>{children}</Card>
    </View>
  );
}

export default function Ajustes() {
  const { state, actions } = useStore();
  const rule = state.paydayRule;
  const t = state.targets;

  const signOut = () =>
    Alert.alert('Sair da conta?', 'Você vai precisar entrar de novo.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => void actions.signOut() },
    ]);

  return (
    <Screen title="Ajustes">
      <Group title="Salário e metas">
        <SettingsRow
          label="Quando o salário cai"
          value={rule.type === 'business_day' ? `${rule.number}º dia útil` : `Todo dia ${rule.number}`}
          onPress={() => router.push('/config/salario-regra')}
        />
        <Divider />
        <SettingsRow label="Metas 50/30/20" value={`${t.essential} / ${t.nonEssential} / ${t.savings}`} onPress={() => router.push('/config/metas')} />
      </Group>

      <Group title="Gastos">
        <SettingsRow
          label="Categorias"
          value={String(state.categories.filter((c) => !c.archived).length)}
          onPress={() => router.push('/config/categorias')}
        />
        <Divider />
        <SettingsRow
          label="Formas de pagamento"
          value={String(state.paymentMethods.filter((m) => !m.archived).length)}
          onPress={() => router.push('/config/pagamentos')}
        />
        <Divider />
        <SettingsRow label="Gastos fixos" value={String(state.recurring.length)} onPress={() => router.push('/config/fixos')} />
      </Group>

      <Group title="Conta">
        <SettingsRow label="E-mail" value={state.session?.email ?? '—'} chevron={false} />
        <Divider />
        <SettingsRow label="Sair da conta" danger onPress={signOut} />
      </Group>

      <Text variant="caption" color="textMuted" align="center" style={{ marginTop: spacing.lg }}>
        Versão 1.0.0
      </Text>
    </Screen>
  );
}
