import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useLedger, useProducts, useStock, useWarehouses } from "../queries";
import { colors, styles } from "../theme";

export function StockScreen({ company, branch }: { company: string; branch: string }) {
  const [product, setProduct] = useState("");
  const warehouses = useWarehouses(company, branch);
  const products = useProducts(company);
  const warehouse = warehouses.data?.[0]?.name ?? "";
  const stock = useStock(company, branch, warehouse, product);
  const ledger = useLedger(company, product);

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.title}>Stock</Text>
      <Text style={styles.label}>Select a product</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        {products.data?.map((item) => (
          <PressableChip
            key={item.name}
            label={item.product_name}
            active={item.name === product}
            onPress={() => setProduct(item.name)}
          />
        ))}
      </ScrollView>
      {product && stock.isPending && <ActivityIndicator color={colors.brand} />}
      {stock.data && (
        <View style={styles.card}>
          <Text style={{ fontSize: 12, color: colors.muted }}>On hand</Text>
          <Text style={{ fontSize: 30, fontWeight: "700", color: colors.ink }}>{stock.data.balance}</Text>
          <Text style={{ color: colors.muted }}>Average rate {stock.data.average_rate}</Text>
        </View>
      )}
      <View style={styles.card}>
        <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink, marginBottom: 8 }}>Ledger</Text>
        {ledger.data?.slice(0, 20).map((row) => (
          <View key={row.name} style={{ ...styles.row, paddingVertical: 6 }}>
            <Text style={{ flex: 1, color: colors.ink }}>{row.posting_date}</Text>
            <Text style={{ color: colors.muted }}>{row.transaction_type}</Text>
            <Text style={{ marginLeft: 10, fontWeight: "600" }}>{row.balance_quantity}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function PressableChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
        marginRight: 8,
        backgroundColor: active ? colors.brand : colors.surface,
        borderWidth: 1,
        borderColor: active ? colors.brand : colors.border,
      }}
    >
      <Text style={{ color: active ? "#fff" : colors.ink }}>{label}</Text>
    </Pressable>
  );
}
