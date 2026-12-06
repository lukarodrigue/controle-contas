import { useRef, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/theme';
import { Text } from './Text';

const ACTION_W = 88;

/**
 * Linha que, ao deslizar para a esquerda, revela o botão "Excluir" (fundo danger).
 * Feita com PanResponder do React Native, sem biblioteca nativa extra.
 */
export function SwipeableRow({
  children,
  onDelete,
  enabled = true,
}: {
  children: ReactNode;
  onDelete: () => void;
  enabled?: boolean;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const open = useRef(false);

  const snap = (to: number) => {
    open.current = to !== 0;
    Animated.spring(x, { toValue: to, useNativeDriver: true, bounciness: 0 }).start();
  };

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => enabled && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        const base = open.current ? -ACTION_W : 0;
        x.setValue(Math.min(0, Math.max(-ACTION_W * 1.3, base + g.dx)));
      },
      onPanResponderRelease: (_, g) => {
        const base = open.current ? -ACTION_W : 0;
        snap(base + g.dx < -ACTION_W / 2 ? -ACTION_W : 0);
      },
      onPanResponderTerminate: () => snap(open.current ? -ACTION_W : 0),
    }),
  ).current;

  return (
    <View style={styles.wrap}>
      <View style={styles.action}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Excluir"
          onPress={() => {
            snap(0);
            onDelete();
          }}
          style={styles.actionBtn}
        >
          <Text variant="bodyStrong" color="onPrimary">
            Excluir
          </Text>
        </Pressable>
      </View>
      <Animated.View style={{ transform: [{ translateX: x }], backgroundColor: colors.surface }} {...responder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  action: { ...StyleSheet.absoluteFill, alignItems: 'flex-end', backgroundColor: colors.danger },
  actionBtn: { width: ACTION_W, height: '100%', alignItems: 'center', justifyContent: 'center' },
});
