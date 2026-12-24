import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLogout, useSession } from "../queries";
import { colors, styles } from "../theme";
import { OverviewScreen } from "./overview";
import { PosScreen } from "./pos";
import { StockScreen } from "./stock";

type Tab = "overview" | "pos" | "stock";

export function Workspace() {
  const session = useSession();
  const logout = useLogout();
  const [company, setCompany] = useState("");
  const [branch, setBranch] = useState("");
  const [tab, setTab] = useState<Tab>("overview");

  const context = session.data;
  const activeCompany = company || context?.default_company || context?.companies[0] || "";
  const branches = context?.branches[activeCompany] ?? [];
  const activeBranch = branch || branches[0] || "";

  if (session.isPending) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: colors.muted }}>Loading workspace…</Text>
      </View>
    );
  }
  if (session.isError || !context) return null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 }}>
        <View style={styles.row}>
          <View>
            <Text style={{ fontSize: 20, fontWeight: "800", color: colors.ink }}>XIII Platform</Text>
            <Text style={{ color: colors.muted }}>{context.user}{context.read_only ? " · Read only" : ""}</Text>
          </View>
          <Pressable onPress={() => logout.mutate()}>
            <Text style={{ color: colors.brand, fontWeight: "600" }}>Sign out</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          {context.companies.map((name) => (
            <Pressable
              key={name}
              onPress={() => {
                setCompany(name);
                setBranch("");
              }}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 16,
                marginRight: 8,
                backgroundColor: name === activeCompany ? colors.brand : colors.surface,
                borderWidth: 1,
                borderColor: name === activeCompany ? colors.brand : colors.border,
              }}
            >
              <Text style={{ color: name === activeCompany ? "#fff" : colors.ink }}>{name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
          {branches.map((name) => (
            <Pressable
              key={name}
              onPress={() => setBranch(name)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 16,
                marginRight: 8,
                backgroundColor: name === activeBranch ? colors.brandDark : colors.surface,
                borderWidth: 1,
                borderColor: name === activeBranch ? colors.brandDark : colors.border,
              }}
            >
              <Text style={{ color: name === activeBranch ? "#fff" : colors.ink }}>{name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          {(["overview", "pos", "stock"] as Tab[]).map((item) => (
            <Pressable key={item} onPress={() => setTab(item)} style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text
                style={{
                  color: item === tab ? colors.brand : colors.muted,
                  fontWeight: item === tab ? "700" : "500",
                  textTransform: "capitalize",
                }}
              >
                {item}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <View style={{ flex: 1 }}>
        {tab === "overview" ? (
          <OverviewScreen company={activeCompany} branch={activeBranch} />
        ) : tab === "pos" ? (
          <PosScreen company={activeCompany} branch={activeBranch} />
        ) : (
          <StockScreen company={activeCompany} branch={activeBranch} />
        )}
      </View>
    </View>
  );
}
