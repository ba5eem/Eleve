import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeRoot, useTheme } from "@/components/ui";
import { migrateIfNeeded, useApplications, useCareer } from "@/state/stores";

SplashScreen.preventAutoHideAsync().catch(() => {});

function Navigator() {
  const t = useTheme();
  const careerReady = useCareer((s) => s.hydrated);
  const appsReady = useApplications((s) => s.hydrated);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (careerReady && appsReady) migrateIfNeeded().finally(() => setReady(true));
  }, [careerReady, appsReady]);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) {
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
        <Stack.Screen name="apply/[id]" options={{ title: "" }} />
        <Stack.Screen name="library" options={{ title: "Career library" }} />
        <Stack.Screen name="applications" options={{ title: "Applications" }} />
        <Stack.Screen name="import" options={{ title: "Import your resume", presentation: "modal" }} />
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
