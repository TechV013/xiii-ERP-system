import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { newIdempotencyKey } from "../api";
import { useCreateInvoice, useProducts, useWarehouses } from "../queries";
import type { CartLine } from "../types";
import { colors, styles } from "../theme";

export function PosScreen({ company, branch }: { company: string; branch: string }) {
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [key, setKey] = useState(() => newIdempotencyKey());
  const warehouses = useWarehouses(company, branch);
  const products = useProducts(company);
  const invoice = useCreateInvoice();
  const warehouse = warehouses.data?.[0]?.name ?? "";
  const total = useMemo(() => cart.reduce((sum, line) => sum + line.qty * line.rate, 0), [cart]);

  const visible = products.data?.filter((product) => {
    const term = search.trim().toLowerCase();
    return !term || product.product_name.toLowerCase().includes(term) || product.sku.toLowerCase().includes(term);
  });

  const add = (product: { name: string; product_name: string; standard_rate: number }) => {
    setCart((lines) => {
      const existing = lines.find((line) => line.product === product.name);
      if (existing) {
        return lines.map((line) =>
          line.product === product.name ? { ...line, qty: Number((line.qty + 1).toFixed(3)) } : line,
        );
      }
      return [...lines, {
        product: product.name,
        product_name: product.product_name,
        qty: 1,
        rate: Number(product.standard_rate ?? 0),
      }];
    });
  };

  const checkout = () => {
    if (!cart.length || !warehouse) return;
    invoice.mutate(
      {
        company,
        branch,
        warehouse,
        items: cart.map(({ product, qty, rate }) => ({ product, qty, rate })),
        paid_amount: Number(total.toFixed(2)),
        payment_mode: "Cash",
        idempotency_key: key,
      },
      {
        onSuccess: (result) => {
          Alert.alert("Sale recorded", result.name);
          setCart([]);
          setKey(newIdempotencyKey());
        },
        onError: (error) => Alert.alert("Checkout failed", error.message),
      },
    );
  };

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.title}>Point of sale</Text>
      <TextInput
        style={styles.input}
        value={search}
        onChangeText={setSearch}
        placeholder="Search name or SKU"
        autoCapitalize="none"
      />
      {products.isPending && <ActivityIndicator color={colors.brand} />}
      <FlatList
        data={visible ?? []}
        keyExtractor={(item) => item.name}
        scrollEnabled={false}
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => add(item)}>
            <Text style={{ fontWeight: "600", color: colors.ink }}>{item.product_name}</Text>
            <Text style={{ color: colors.muted }}>{item.sku} · {item.standard_rate}</Text>
          </Pressable>
        )}
      />

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.title}>Cart</Text>
          <Text style={{ fontSize: 18, fontWeight: "700", color: colors.brand }}>{total.toFixed(2)}</Text>
        </View>
        {cart.length === 0 && <Text style={{ color: colors.muted, marginTop: 8 }}>No items selected.</Text>}
        {cart.map((line) => (
          <View key={line.product} style={{ ...styles.row, paddingVertical: 8 }}>
            <Text style={{ flex: 1, color: colors.ink }}>{line.product_name}</Text>
            <TextInput
              style={{ ...styles.input, width: 60, height: 36, marginBottom: 0, textAlign: "center" }}
              value={String(line.qty)}
              keyboardType="decimal-pad"
              onChangeText={(text) => {
                const qty = Number(text);
                setCart((lines) => lines.map((item) => (item.product === line.product ? { ...item, qty } : item)));
              }}
            />
          </View>
        ))}
        <Pressable style={[styles.primary, { marginTop: 12 }]} onPress={checkout} disabled={invoice.isPending || !warehouse}>
          {invoice.isPending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryText}>Complete sale</Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}
