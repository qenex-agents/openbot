import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

const BASE_URL_KEY = "openbot.mobile.qenex-seats.baseUrl.v1";
const TOKEN_KEY = "openbot.mobile.qenex-seats.token.v1";

interface QenexSeatsConfigState {
  baseUrl: string;
  token: string;
  hasToken: boolean;
  ready: boolean;
  load: () => Promise<void>;
  save: (baseUrl: string, token: string) => Promise<void>;
}

export const useQenexSeatsConfig = create<QenexSeatsConfigState>((set, get) => ({
  baseUrl: "",
  token: "",
  hasToken: false,
  ready: false,
  load: async () => {
    if (get().ready) return;
    try {
      const [baseUrl, token] = await Promise.all([
        SecureStore.getItemAsync(BASE_URL_KEY),
        SecureStore.getItemAsync(TOKEN_KEY),
      ]);
      if (!get().ready) set({ baseUrl: baseUrl ?? "", token: token ?? "", hasToken: Boolean(token) });
    } finally {
      set({ ready: true });
    }
  },
  save: async (baseUrl, token) => {
    const current = get();
    const nextToken = token.trim() || current.token;
    const next = { baseUrl: baseUrl.trim(), token: nextToken, hasToken: Boolean(nextToken) };
    set(next);
    try {
      await SecureStore.setItemAsync(BASE_URL_KEY, next.baseUrl);
      await SecureStore.setItemAsync(TOKEN_KEY, next.token);
    } catch (error) {
      set({ baseUrl: current.baseUrl, token: current.token, hasToken: current.hasToken });
      throw error;
    }
  },
}));
