import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { hasSession } from "@/src/api";
import { LoginScreen } from "@/src/screens/login";
import { Workspace } from "@/src/screens/workspace";
import { colors } from "@/src/theme";

export default function Index() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const client = useQueryClient();

  useEffect(() => {
    hasSession().then(setSignedIn).catch(() => setSignedIn(false));
  }, []);

  if (signedIn === null) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (!signedIn) {
    return (
      <LoginScreen
        onSuccess={async () => {
          await client.invalidateQueries();
          setSignedIn(true);
        }}
      />
    );
  }

  return <Workspace />;
}
