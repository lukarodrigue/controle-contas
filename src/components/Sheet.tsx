import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, TOUCH } from '@/theme';
import { Text } from './Text';
import { Icon } from './Icon';

const SCREEN_H = Dimensions.get('window').height;

/**
 * Folha inferior: sobe em ~250 ms, cantos superiores 20, alça de 36 x 4,
 * fundo escurecido (preto 40%). Feita com Modal do próprio React Native.
 */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
  heightRatio,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Altura fixa em fração da tela (ex.: 0.92 no lançamento rápido). */
  heightRatio?: number;
}) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const translate = useRef(new Animated.Value(SCREEN_H)).current;

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      const duration = reduce ? 0 : 250;
      if (visible) {
        setMounted(true);
        Animated.timing(translate, { toValue: 0, duration, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }).start();
      } else if (mounted) {
        Animated.timing(translate, { toValue: SCREEN_H, duration: reduce ? 0 : 200, useNativeDriver: true }).start(() =>
          setMounted(false),
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visible, mounted, translate]);

  return (
    <Modal visible={mounted} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar" accessibilityRole="button" />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.panel,
            { paddingBottom: Math.max(insets.bottom, spacing.lg), transform: [{ translateY: translate }] },
            heightRatio ? { height: SCREEN_H * heightRatio } : { maxHeight: SCREEN_H * 0.92 },
          ]}
        >
          <View style={styles.handle} />
          {title ? (
            <View style={styles.header}>
              <Text variant="heading" style={{ flex: 1 }}>
                {title}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose} style={styles.close}>
                <Icon name="x" />
              </Pressable>
            </View>
          ) : null}
          <ScrollView
            style={{ flexGrow: heightRatio ? 1 : 0 }}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.backdrop },
  panel: {
    marginTop: 'auto',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: spacing.sm,
  },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.pageMargin, paddingRight: spacing.xs },
  close: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: spacing.pageMargin, paddingTop: spacing.md, gap: spacing.lg, paddingBottom: spacing.lg },
  footer: { paddingHorizontal: spacing.pageMargin, paddingTop: spacing.sm },
});
