import { createContext, useContext } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { SymbolView } from "expo-symbols";
import type { SFSymbol } from "sf-symbols-typescript";

const light = {
  bg: "#f6f7f9",
  surface: "#ffffff",
  surface2: "#f1f3f6",
  border: "#e2e5ea",
  text: "#16181d",
  muted: "#5f6673",
  accent: "#2f5bea",
  accentSoft: "#e8eeff",
  good: "#1a7f4b",
  goodSoft: "#e3f5ea",
  warn: "#a35c00",
  warnSoft: "#fdf1df",
  bad: "#c42b2b",
  badSoft: "#fde8e8",
};
const dark: typeof light = {
  bg: "#0f1115",
  surface: "#171a20",
  surface2: "#1e222a",
  border: "#2b3039",
  text: "#e8eaee",
  muted: "#9aa2b1",
  accent: "#7c9bff",
  accentSoft: "#1d2647",
  good: "#4cc488",
  goodSoft: "#15301f",
  warn: "#f0a945",
  warnSoft: "#33260f",
  bad: "#ff7676",
  badSoft: "#3a1717",
};
export type Theme = typeof light;

const ThemeCtx = createContext<Theme>(light);
export function ThemeRoot({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  return <ThemeCtx.Provider value={scheme === "dark" ? dark : light}>{children}</ThemeCtx.Provider>;
}
export const useTheme = () => useContext(ThemeCtx);

export const tap = () => Haptics.selectionAsync().catch(() => {});

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 14, padding: 14 }, style]}>{children}</View>;
}

export function H({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return <Text style={[{ color: t.text, fontSize: 16, fontWeight: "600" }, style]}>{children}</Text>;
}

export function T({ children, muted, small, style, numberOfLines }: { children: React.ReactNode; muted?: boolean; small?: boolean; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const t = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: muted ? t.muted : t.text, fontSize: small ? 12.5 : 15, lineHeight: small ? 17 : 21 }, style]}>
      {children}
    </Text>
  );
}

type BtnKind = "primary" | "default" | "ghost" | "danger";
export function Button({
  title,
  onPress,
  kind = "default",
  small,
  disabled,
  loading,
  style,
  ...rest
}: { title: string; kind?: BtnKind; small?: boolean; loading?: boolean; style?: StyleProp<ViewStyle> } & Omit<PressableProps, "style">) {
  const t = useTheme();
  const bg = kind === "primary" ? t.accent : kind === "default" ? t.surface : "transparent";
  const fg = kind === "primary" ? "#fff" : kind === "danger" ? t.bad : kind === "ghost" ? t.accent : t.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      hitSlop={small ? 8 : 4}
      disabled={disabled || loading}
      onPress={(e) => {
        tap();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderColor: kind === "default" ? t.border : "transparent",
          borderWidth: 1,
          borderRadius: 10,
          paddingHorizontal: small ? 10 : 14,
          paddingVertical: small ? 6 : 10,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 6,
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
        style,
      ]}
      {...rest}
    >
      {loading && <ActivityIndicator size="small" color={fg} />}
      <Text style={{ color: fg, fontWeight: "600", fontSize: small ? 13 : 15 }}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, style, multiline, ...rest }: { label?: string } & TextInputProps) {
  const t = useTheme();
  return (
    <View style={{ gap: 4, flex: (style as ViewStyle)?.flex }}>
      {label && <Text style={{ color: t.muted, fontSize: 12.5, fontWeight: "500" }}>{label}</Text>}
      <TextInput
        placeholderTextColor={t.muted}
        multiline={multiline}
        style={[
          {
            color: t.text,
            backgroundColor: t.surface,
            borderColor: t.border,
            borderWidth: 1,
            borderRadius: 10,
            paddingHorizontal: 11,
            paddingVertical: 9,
            fontSize: 16,
            lineHeight: multiline ? 22 : undefined,
            minHeight: multiline ? 44 : undefined,
            textAlignVertical: multiline ? "top" : "center",
          },
          style,
        ]}
        {...rest}
      />
    </View>
  );
}

export type ChipTone = "neutral" | "good" | "warn" | "bad" | "accent";
export function Chip({ label, tone = "neutral", onPress, onLongPress, right }: { label: string; tone?: ChipTone; onPress?: () => void; onLongPress?: () => void; right?: string }) {
  const t = useTheme();
  const colors: Record<ChipTone, [string, string]> = {
    neutral: [t.surface, t.text],
    good: [t.goodSoft, t.good],
    warn: [t.warnSoft, t.warn],
    bad: [t.badSoft, t.bad],
    accent: [t.accent, "#fff"],
  };
  const [bg, fg] = colors[tone];
  return (
    <Pressable
      onPress={onPress && (() => (tap(), onPress()))}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      accessibilityRole={onPress || onLongPress ? "button" : "text"}
      accessibilityLabel={right ? `${label}, ${right}` : label}
      hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
      style={({ pressed }) => ({
        backgroundColor: bg,
        borderColor: tone === "neutral" ? t.border : "transparent",
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 5,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: fg, fontSize: 13, fontWeight: "500" }}>{label}</Text>
      {right && <Text style={{ color: fg, fontSize: 13, opacity: 0.6 }}>{right}</Text>}
    </Pressable>
  );
}

export function Score({ value, label, big }: { value: number; label?: string; big?: boolean }) {
  const t = useTheme();
  const [bg, fg] = value >= 80 ? [t.goodSoft, t.good] : value >= 60 ? [t.warnSoft, t.warn] : [t.badSoft, t.bad];
  if (big) {
    return (
      <View style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 7, borderColor: fg, alignItems: "center", justifyContent: "center", backgroundColor: bg }}>
        <Text style={{ color: fg, fontSize: 24, fontWeight: "700" }}>{value}</Text>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      {label && <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>}
      <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 }}>
        <Text style={{ color: fg, fontSize: 12, fontWeight: "700" }}>{value}</Text>
      </View>
    </View>
  );
}

export function Segmented<K extends string>({ value, options, onChange }: { value: K; options: { id: K; label: string }[]; onChange: (k: K) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", backgroundColor: t.surface2, borderRadius: 10, padding: 3, gap: 2 }}>
      {options.map((o) => (
        <Pressable
          key={o.id}
          onPress={() => (tap(), onChange(o.id))}
          style={{ flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: "center", backgroundColor: value === o.id ? t.surface : "transparent" }}
        >
          <Text numberOfLines={1} style={{ color: value === o.id ? t.accent : t.muted, fontWeight: "600", fontSize: 13 }}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Row({ children, style, wrap }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; wrap?: boolean }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: wrap ? "wrap" : "nowrap" }, style]}>{children}</View>;
}

export function IconButton({ icon, onPress, label, color }: { icon: string; onPress: () => void; label: string; color?: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityLabel={label} hitSlop={6} onPress={() => (tap(), onPress())} style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.5 : 1 })}>
      <Text style={{ color: color ?? t.muted, fontSize: 16 }}>{icon}</Text>
    </Pressable>
  );
}

/**
 * Navigation-bar button: a bare SF Symbol with no background, so it sits
 * cleanly inside the system header (and iOS 26's glass pill) like the back button.
 */
export function HeaderButton({ symbol, fallback, label, onPress }: { symbol: SFSymbol; fallback: string; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => (tap(), onPress())}
      style={({ pressed }) => ({ paddingHorizontal: 6, paddingVertical: 4, opacity: pressed ? 0.5 : 1 })}
    >
      <SymbolView name={symbol} size={22} tintColor={t.text} fallback={<Text style={{ color: t.text, fontSize: 17 }}>{fallback}</Text>} />
    </Pressable>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: t.border, borderRadius: 12, padding: 16 }}>
      <Text style={{ color: t.muted, textAlign: "center", fontSize: 14 }}>{children}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  gap16: { gap: 16 },
});
