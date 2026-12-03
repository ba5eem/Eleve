import { ActionSheetIOS, Alert, Platform } from "react-native";

export interface MenuAction {
  label: string;
  destructive?: boolean;
  run: () => void;
}

/** Native action sheet on iOS, an Alert with buttons elsewhere. */
export function actionMenu(title: string, actions: MenuAction[]) {
  if (Platform.OS === "ios") {
    const labels = [...actions.map((a) => a.label), "Cancel"];
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: labels, cancelButtonIndex: labels.length - 1, destructiveButtonIndex: actions.findIndex((a) => a.destructive) },
      (i) => actions[i]?.run(),
    );
  } else {
    Alert.alert(title, undefined, [
      ...actions.map((a) => ({ text: a.label, style: a.destructive ? ("destructive" as const) : ("default" as const), onPress: a.run })),
      { text: "Cancel", style: "cancel" as const },
    ]);
  }
}

export function confirm(title: string, message: string, action: string, onYes: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: action, style: "destructive", onPress: onYes },
  ]);
}

export function notify(title: string, message?: string) {
  if (Platform.OS === "web") window.alert(message ? `${title}\n${message}` : title);
  else Alert.alert(title, message);
}
