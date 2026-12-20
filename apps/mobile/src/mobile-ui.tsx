import { Pressable, StyleSheet, Text } from "react-native";

export const palette = {
  background: "#141516", panel: "#212225", amber: "#F7C565", amberInk: "#231902",
  text: "#F6F3EB", muted: "#BEBAB1", border: "#3B3C40", issue: "#FFC6AA",
};

export function Action({ label, onPress, disabled = false, secondary = false }: {
  label: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.action, secondary && styles.secondaryAction, pressed && styles.pressed, disabled && styles.disabled]}>
    <Text style={[styles.actionLabel, secondary && styles.secondaryLabel]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  action: { backgroundColor: palette.amber, borderWidth: 1, borderColor: palette.amber, minHeight: 46, borderRadius: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 10, paddingVertical: 7 },
  secondaryAction: { backgroundColor: palette.panel, borderColor: palette.border },
  actionLabel: { color: palette.amberInk, fontSize: 14, fontWeight: "800", textAlign: "center" },
  secondaryLabel: { color: palette.text },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
});
