import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeRoot, useTheme } from "@/components/ui";
import { useResumes } from "@/state/resumes";

SplashScreen.preventAutoHideAsync().catch(() => {});

function Navigator() {
  const t = useTheme();
  const hydrated = useResumes((s) => s.hydrated);
  useEffect(() => {
    if (hydrated) SplashScreen.hideAsync().catch(() => {});
  }, [hydrated]);
  if (!hydrated) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: t.bg }}>
        <ActivityIndicator color={t.accent} />
      </View>
    );
  }
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.surface },
          headerTintColor: t.accent,
          headerTitleStyle: { color: t.text, fontWeight: "600" },
          contentStyle: { backgroundColor: t.bg },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="index" options={{ title: "Elevé", headerLargeTitle: true }} />
        <Stack.Screen name="resume/[id]" options={{ title: "" }} />
        <Stack.Screen name="library" options={{ title: "Content library" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeRoot>
        <Navigator />
      </ThemeRoot>
    </SafeAreaProvider>
  );
}
