import AsyncStorage from "@react-native-async-storage/async-storage";
import { createStores } from "@shared/state/stores.ts";
import { createUseFlow } from "@shared/state/flow-hook.ts";
import { deviceStorage } from "./storage";

/** iPhone stores: the same career library and applications model as the web app, kept in AsyncStorage. */
export const { useCareer, useApplications, migrateIfNeeded } = createStores(deviceStorage!, (key) => AsyncStorage.getItem(key));
export const useFlow = createUseFlow({ useCareer, useApplications });
