import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useDashboard, useLedger } from "../queries";
import { colors, styles } from "../theme";

export function OverviewScreen({ company, branch }: { company: string; branch: string }) {
  const dashboard = useDashboard(company, branch);
  const ledger = useLedger(company, "");

  const cards = [
    ["Products", dashboard.data?.products],
    ["Stock movements", dashboard.data?.stock_entries],
    ["POS invoices", dashboard.data?.pos_invoices],
    ["Receipts", dashboard.data?.purchase_receipts],
  ] as const;

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.title}>Overview</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
        {cards.map(([label, value]) => (
          <View key={label} style={{ ...styles.card, width: "47%" }}>
            <Text style={{ fontSize: 12, color: colors.muted, textTransform: "uppercase" }}>{label}</Text>
            <Text style={{ fontSize: 26, fontWeight: "700", color: colors.ink, marginTop: 4 }}>
              {dashboard.isPending ? "—" : (value ?? 0)}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink, marginBottom: 8 }}>
          Recent stock movements
        </Text>
        {ledger.isPending && <ActivityIndicator color={colors.brand} />}
        {ledger.data?.slice(0, 10).map((row) => (
          <View key={row.name} style={{ ...styles.row, paddingVertical: 6 }}>
            <Text style={{ flex: 1, color: colors.ink }}>{row.product}</Text>
            <Text style={{ color: colors.muted }}>{row.transaction_type}</Text>
            <Text style={{ marginLeft: 12, fontWeight: "600" }}>{row.quantity}</Text>
          </View>
        ))}
        {ledger.data?.length === 0 && <Text style={{ color: colors.muted }}>No movements yet.</Text>}
      </View>
    </ScrollView>
  );
}
