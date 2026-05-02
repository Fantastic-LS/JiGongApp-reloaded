import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { colors } from "@/shared/constants/theme";

export default function IndexRoute() {
  const { status } = useAuthSession();

  if (status === "checking") {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return <Redirect href={status === "authenticated" ? "/dashboard" : "/auth"} />;
}

const styles = StyleSheet.create({
  loading: {
    alignItems: "center",
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: "center"
  }
});
