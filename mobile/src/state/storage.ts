import AsyncStorage from "@react-native-async-storage/async-storage";
import { createJSONStorage } from "zustand/middleware";

/** On-device persistence (app sandbox). Survives app restarts and updates. */
export const deviceStorage = createJSONStorage(() => AsyncStorage);
