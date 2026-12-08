import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Surface';
import { Segmented, TextField } from '@/components/Fields';
import { Sheet } from '@/components/Sheet';
import { Icon } from '@/components/Icon';
import { errorMessage, useStore } from '@/data/store';
import { colors, spacing } from '@/theme';

type Mode = 'entrar' | 'criar';

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** Tela 1 — Login e cadastro, com Supabase Auth (e-mail e senha). */
export default function Login() {
  const { state, actions } = useStore();
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirm?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);

  // Logado: o porteiro das abas decide entre dashboard e primeiro acesso.
  if (state.session) return <Redirect href="/" />;

  const canSubmit = isEmail(email) && password.length > 0 && (mode === 'entrar' || confirm.length > 0);

  const submit = async () => {
    const next: typeof errors = {};
    if (password.length < 8) next.password = 'Use pelo menos 8 caracteres.';
    if (mode === 'criar' && confirm !== password) next.confirm = 'As senhas não são iguais.';
    setErrors(next);
    setShowResend(false);
    if (Object.keys(next).length) return;
    setLoading(true);
    try {
      if (mode === 'criar') {
        const needsConfirmation = await actions.signUp(email.trim(), password);
        if (needsConfirmation) {
          setNotice(`Enviamos um link de confirmação para ${email.trim()}. Confirme e depois entre.`);
          setMode('entrar');
          setPassword('');
          setConfirm('');
        }
        // Sem confirmação de e-mail, a sessão chega sozinha e o <Redirect> acima assume.
        setLoading(false);
        return;
      }
      await actions.signIn(email.trim(), password);
      // Fica carregando até os dados chegarem; o <Redirect> leva adiante.
    } catch (e) {
      const message = errorMessage(e, 'Não deu para entrar. Tente de novo.');
      if (/já tem conta/.test(message)) setErrors({ email: message });
      else if (/8 caracteres/.test(message)) setErrors({ password: message });
      else setErrors({ form: message });
      setShowResend(/Confirme seu e-mail/.test(message));
      setLoading(false);
    }
  };

  const resend = async () => {
    try {
      await actions.resendConfirmation(email.trim());
      setNotice(`Enviamos um novo link para ${email.trim()}.`);
      setShowResend(false);
      setErrors({});
    } catch (e) {
      setErrors({ form: errorMessage(e, 'Não deu para reenviar o link.') });
    }
  };

  const sendReset = async () => {
    setForgotLoading(true);
    await actions.resetPassword(forgotEmail.trim()).catch(() => undefined);
    setForgotLoading(false);
    setForgotSent(true);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.logo}>
            <Icon name="wallet" size={32} color="onPrimary" />
          </View>
          <Text variant="title">Controle seu salário até o próximo pagamento</Text>
          <Text color="textSecondary">Lance cada gasto em segundos e veja quanto ainda está livre.</Text>

          <Segmented
            options={[
              { value: 'entrar', label: 'Entrar' },
              { value: 'criar', label: 'Criar conta' },
            ]}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setErrors({});
              setShowResend(false);
            }}
          />

          {notice ? (
            <Card tone="primary-soft">
              <Text>{notice}</Text>
            </Card>
          ) : null}

          <TextField
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            placeholder="nome@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            error={errors.email}
            editable={!loading}
          />
          <TextField
            label="Senha"
            value={password}
            onChangeText={setPassword}
            secure
            autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
            textContentType={mode === 'criar' ? 'newPassword' : 'password'}
            error={errors.password}
            hint={mode === 'criar' ? 'Mínimo de 8 caracteres' : undefined}
            editable={!loading}
          />
          {mode === 'criar' ? (
            <TextField label="Confirmar senha" value={confirm} onChangeText={setConfirm} secure error={errors.confirm} editable={!loading} />
          ) : (
            <Button
              variant="text"
              label="Esqueci a senha"
              onPress={() => {
                setForgotEmail(email);
                setForgotOpen(true);
              }}
              style={{ alignSelf: 'flex-end' }}
            />
          )}

          {errors.form ? (
            <Text variant="caption" color="danger">
              {errors.form}
            </Text>
          ) : null}
          {showResend ? <Button variant="text" label="Reenviar link" onPress={resend} style={{ alignSelf: 'flex-start' }} /> : null}
        </ScrollView>
        <View style={styles.footer}>
          <Button label={mode === 'entrar' ? 'Entrar' : 'Criar conta'} disabled={!canSubmit} loading={loading} onPress={submit} />
        </View>
      </KeyboardAvoidingView>

      <Sheet
        visible={forgotOpen}
        onClose={() => {
          setForgotOpen(false);
          setForgotSent(false);
        }}
        title="Esqueci a senha"
        footer={
          forgotSent ? null : (
            <Button label="Enviar link" disabled={!isEmail(forgotEmail)} loading={forgotLoading} onPress={sendReset} />
          )
        }
      >
        {forgotSent ? (
          <Text>Se esse e-mail tiver conta, você vai receber um link para criar uma nova senha.</Text>
        ) : (
          <TextField
            label="E-mail"
            value={forgotEmail}
            onChangeText={setForgotEmail}
            placeholder="nome@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />
        )}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.pageMargin, paddingTop: 64, paddingBottom: spacing.xl, gap: spacing.lg },
  logo: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: spacing.pageMargin, paddingBottom: spacing.lg, paddingTop: spacing.sm },
});
