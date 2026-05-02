import * as SecureStore from "expo-secure-store";

const authTokenKey = "worklog.auth.token";

export const authTokenStore = {
  async getToken(): Promise<string | null> {
    return SecureStore.getItemAsync(authTokenKey);
  },

  async setToken(token: string): Promise<void> {
    await SecureStore.setItemAsync(authTokenKey, token);
  },

  async clearToken(): Promise<void> {
    await SecureStore.deleteItemAsync(authTokenKey);
  }
};
