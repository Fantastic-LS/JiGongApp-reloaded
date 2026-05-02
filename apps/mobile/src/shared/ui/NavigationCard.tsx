import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/shared/constants/theme";
import type { NavigationItem } from "@/shared/constants/navigation";

type NavigationCardProps = {
  item: NavigationItem;
  active?: boolean;
};

export function NavigationCard({ active = false, item }: NavigationCardProps) {
  return (
    <Link asChild href={item.href}>
      <Pressable style={[styles.card, active ? styles.activeCard : null]}>
        <View style={styles.copy}>
          <Text style={[styles.eyebrow, active ? styles.activeEyebrow : null]}>
            {item.eyebrow}
          </Text>
          <Text style={[styles.title, active ? styles.activeTitle : null]}>{item.title}</Text>
          <Text style={[styles.description, active ? styles.activeDescription : null]}>
            {item.description}
          </Text>
        </View>
        <Text style={[styles.arrow, active ? styles.activeArrow : null]}>›</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  activeArrow: {
    color: colors.card
  },
  activeCard: {
    backgroundColor: colors.cardStrong,
    borderColor: colors.cardStrong
  },
  activeDescription: {
    color: "#d7ccb7"
  },
  activeEyebrow: {
    color: colors.accentSoft
  },
  activeTitle: {
    color: colors.white
  },
  arrow: {
    color: colors.accent,
    fontSize: 28,
    fontWeight: "800"
  },
  card: {
    alignItems: "center",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md
  },
  copy: {
    flex: 1,
    gap: spacing.xs
  },
  description: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.1,
    textTransform: "uppercase"
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900"
  }
});
