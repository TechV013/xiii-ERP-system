export const colors = {
  brand: "#315efb",
  brandDark: "#1e40af",
  ink: "#111827",
  muted: "#64748b",
  surface: "#ffffff",
  background: "#f6f8fc",
  border: "#e2e8f0",
  danger: "#be123c",
  success: "#047857",
};

export const styles = {
  screen: { flex: 1, backgroundColor: colors.background, padding: 16 } as const,
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
  } as const,
  title: { fontSize: 20, fontWeight: "700" as const, color: colors.ink },
  label: { fontSize: 13, fontWeight: "600" as const, color: colors.muted, marginBottom: 6 },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    color: colors.ink,
    marginBottom: 12,
  } as const,
  primary: {
    backgroundColor: colors.brand,
    borderRadius: 8,
    height: 44,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  primaryText: { color: "#ffffff", fontWeight: "700" as const, fontSize: 15 },
  row: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const },
};
