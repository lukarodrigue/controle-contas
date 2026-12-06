import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type KeyboardTypeOptions, type TextInputProps } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { colors, fonts, radius, spacing, TOUCH, typography } from '@/theme';
import { formatAmount, formatFullDate, type ISODate } from '@/lib/format';
import { Text } from './Text';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Button } from './Button';

/* ---------- Campo de texto ---------- */

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string | null;
  hint?: string;
  secure?: boolean;
  keyboardType?: KeyboardTypeOptions;
}

/** Campo de 52 pt com rótulo acima, foco em primary e erro em danger. */
export function TextField({ label, error, hint, secure, ...rest }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? (
        <Text variant="caption" color="textSecondary">
          {label}
        </Text>
      ) : null}
      <View style={[styles.box, focused && { borderColor: colors.primary }, !!error && { borderColor: colors.danger }]}>
        <TextInput
          {...rest}
          accessibilityLabel={label}
          secureTextEntry={secure && hidden}
          placeholderTextColor={colors.textMuted}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={styles.input}
          maxFontSizeMultiplier={1.3}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar senha' : 'Ocultar senha'}
            onPress={() => setHidden((h) => !h)}
            style={styles.eye}
          >
            <Icon name={hidden ? 'eye' : 'eye-off'} size={20} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textSecondary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/* ---------- Campo de valor (centavos, da direita para a esquerda) ---------- */

const MAX_CENTS = 99_999_999; // 999.999,99

/** Digitar 1500 mostra R$ 15,00. O valor é sempre inteiro em centavos. */
export function MoneyInput({
  value,
  onChange,
  size = 'display',
  autoFocus,
  label,
  error,
  accessibilityLabel,
}: {
  value: number;
  onChange: (cents: number) => void;
  size?: 'display' | 'field';
  autoFocus?: boolean;
  label?: string;
  error?: string | null;
  accessibilityLabel?: string;
}) {
  const handle = (text: string) => {
    const digits = text.replace(/\D/g, '').replace(/^0+/, '');
    const cents = digits === '' ? 0 : Number(digits);
    if (cents <= MAX_CENTS) onChange(cents);
  };
  const text = formatAmount(value);
  if (size === 'display') {
    return (
      <View style={styles.displayRow}>
        <Text variant="heading" color={value === 0 ? 'textMuted' : 'textSecondary'}>
          R$
        </Text>
        <TextInput
          value={text}
          onChangeText={handle}
          keyboardType="number-pad"
          autoFocus={autoFocus}
          accessibilityLabel={accessibilityLabel ?? 'Valor'}
          selection={{ start: text.length, end: text.length }}
          caretHidden
          maxFontSizeMultiplier={1.2}
          style={[typography.display, styles.displayInput, { color: value === 0 ? colors.textMuted : colors.textPrimary }]}
        />
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? (
        <Text variant="caption" color="textSecondary">
          {label}
        </Text>
      ) : null}
      <View style={[styles.box, !!error && { borderColor: colors.danger }]}>
        <Text color="textSecondary" style={{ marginLeft: spacing.lg }}>
          R$
        </Text>
        <TextInput
          value={text}
          onChangeText={handle}
          keyboardType="number-pad"
          accessibilityLabel={accessibilityLabel ?? label ?? 'Valor'}
          selection={{ start: text.length, end: text.length }}
          maxFontSizeMultiplier={1.3}
          style={[styles.input, { paddingLeft: spacing.sm, fontVariant: ['tabular-nums'] }]}
        />
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/* ---------- Data (seletor do sistema) ---------- */

const toDate = (iso: ISODate) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const toISO = (date: Date): ISODate =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function DateField({
  label,
  value,
  onChange,
  maximumDate,
  error,
  displayText,
}: {
  label?: string;
  value: ISODate;
  onChange: (iso: ISODate) => void;
  maximumDate?: ISODate;
  error?: string | null;
  /** Texto alternativo (ex.: "Hoje, 20/12"). */
  displayText?: string;
}) {
  const [iosOpen, setIosOpen] = useState(false);
  const [draft, setDraft] = useState(toDate(value));
  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: toDate(value),
        mode: 'date',
        maximumDate: maximumDate ? toDate(maximumDate) : undefined,
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(toISO(date));
        },
      });
    } else {
      setDraft(toDate(value));
      setIosOpen(true);
    }
  };
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? (
        <Text variant="caption" color="textSecondary">
          {label}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label ?? 'Data'}: ${formatFullDate(value)}`}
        onPress={open}
        style={[label ? styles.box : styles.inlineDate, !!error && { borderColor: colors.danger }]}
      >
        <View style={{ marginLeft: label ? spacing.lg : 0 }}>
          <Icon name="calendar" size={20} />
        </View>
        <Text style={{ marginLeft: spacing.sm, fontVariant: ['tabular-nums'] }}>{displayText ?? formatFullDate(value)}</Text>
      </Pressable>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      {Platform.OS === 'ios' ? (
        <Sheet visible={iosOpen} onClose={() => setIosOpen(false)} title={label ?? 'Data'}>
          <DateTimePicker
            value={draft}
            mode="date"
            display="inline"
            locale="pt-BR"
            themeVariant="light"          
            textColor={colors.textPrimary}
            accentColor={colors.primary}
            maximumDate={maximumDate ? toDate(maximumDate) : undefined}
            onChange={(_, date) => date && setDraft(date)}
          />
          <Button
            label="Confirmar"
            onPress={() => {
              onChange(toISO(draft));
              setIosOpen(false);
            }}
          />
        </Sheet>
      ) : null}
    </View>
  );
}

/* ---------- Seletor numérico (− valor +) ---------- */

export function Stepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  decreaseLabel = 'Diminuir',
  increaseLabel = 'Aumentar',
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  label: string;
  decreaseLabel?: string;
  increaseLabel?: string;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={decreaseLabel}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - step))}
        style={[styles.stepBtn, value <= min && { opacity: 0.4 }]}
      >
        <Icon name="minus" size={20} color="textPrimary" />
      </Pressable>
      <Text variant="bodyStrong" style={{ minWidth: 72, textAlign: 'center' }}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={increaseLabel}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + step))}
        style={[styles.stepBtn, value >= max && { opacity: 0.4 }]}
      >
        <Icon name="plus" size={20} color="textPrimary" />
      </Pressable>
    </View>
  );
}

/* ---------- Seletor de segmentos ---------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Text variant="bodyStrong" color={active ? 'textPrimary' : 'textSecondary'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Interruptor simples (sem dependência nativa extra). */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={[styles.toggle, { backgroundColor: value ? colors.primary : colors.surfaceMuted }]}
    >
      <View style={[styles.knob, { alignSelf: value ? 'flex-end' : 'flex-start' }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 52,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: { flex: 1, height: '100%', paddingHorizontal: spacing.lg, fontFamily: fonts.regular, fontSize: 15, color: colors.textPrimary },
  eye: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center', marginRight: spacing.xs },
  displayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  displayInput: { minWidth: 120, textAlign: 'center', padding: 0 },
  inlineDate: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepBtn: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmented: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: radius.control, padding: spacing.xs },
  segment: { flex: 1, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control - 2 },
  segmentActive: { backgroundColor: colors.surface },
  toggle: { width: 52, height: 32, borderRadius: radius.full, padding: 3, justifyContent: 'center' },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.surface },
});
