import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

function parseWorkspaceUrl(value) {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    ) {
      return { origin: url.origin, uri: `${url.origin}/` };
    }
  } catch {
    return null;
  }

  return null;
}

const workspace = parseWorkspaceUrl(process.env.EXPO_PUBLIC_KINWARD_URL);

function WorkspaceMessage({ title, children, onRetry }) {
  return (
    <View style={styles.message}>
      <Image source={require("../assets/icon.png")} style={styles.logo} />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.description}>{children}</Text>
      {onRetry && (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      )}
    </View>
  );
}

function Workspace({ endpoint }) {
  const browser = useRef(null);
  const canGoBack = useRef(false);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!canGoBack.current || !browser.current) return false;
      browser.current.goBack();
      return true;
    });
    return () => subscription.remove();
  }, []);

  function retry() {
    canGoBack.current = false;
    setStatus("loading");
    setAttempt((previous) => previous + 1);
  }

  function allowNavigation(request) {
    try {
      const url = new URL(request.url);
      return url.origin === endpoint.origin && !url.username && !url.password;
    } catch {
      return false;
    }
  }

  if (status === "error") {
    return (
      <WorkspaceMessage title="Workspace unavailable" onRetry={retry}>
        Check your connection and try again. If it still fails, ask your workspace administrator.
      </WorkspaceMessage>
    );
  }

  return (
    <View style={styles.workspace}>
      <WebView
        key={attempt}
        ref={browser}
        source={{ uri: endpoint.uri }}
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={allowNavigation}
        onNavigationStateChange={(state) => {
          canGoBack.current = state.canGoBack;
        }}
        onLoad={() => setStatus("ready")}
        onError={() => setStatus("error")}
        onHttpError={({ nativeEvent }) => {
          if (nativeEvent.url === endpoint.uri) setStatus("error");
        }}
        onContentProcessDidTerminate={() => setStatus("error")}
        onRenderProcessGone={() => setStatus("error")}
        onOpenWindow={() => {}}
        allowFileAccess={false}
        mixedContentMode="never"
        thirdPartyCookiesEnabled={false}
        allowsLinkPreview={false}
        style={styles.workspace}
      />
      {status === "loading" && (
        <View style={styles.loading} accessibilityLabel="Connecting to Kinward">
          <ActivityIndicator color="#236b4c" size="large" />
        </View>
      )}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.workspace}>
        <StatusBar barStyle="dark-content" />
        {workspace ? (
          <Workspace endpoint={workspace} />
        ) : (
          <WorkspaceMessage title="Connect Kinward">
            Ask your workspace administrator for a build configured with your Kinward server.
          </WorkspaceMessage>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  workspace: { flex: 1, backgroundColor: "#f8f5e8" },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f8f5e8",
  },
  message: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  logo: { width: 76, height: 76, borderRadius: 18, marginBottom: 24 },
  title: { color: "#153c2d", fontSize: 29, fontWeight: "700", textAlign: "center" },
  description: {
    color: "#375344",
    fontSize: 16,
    lineHeight: 24,
    marginTop: 10,
    maxWidth: 360,
    textAlign: "center",
  },
  button: {
    backgroundColor: "#153c2d",
    borderRadius: 12,
    marginTop: 24,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
