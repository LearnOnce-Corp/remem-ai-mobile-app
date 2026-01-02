import { Ionicons } from '@expo/vector-icons';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { Drawer } from 'expo-router/drawer';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';

export const unstable_settings = {
  initialRouteName: "index",
  config: {},
  // Use hash-based routing for web on GitHub Pages:
  useHash: true,
};

export const linking = {
  prefixes: ["/remem-ai-mobile-app"],
};

export default function RootLayout() {
  // Although useColorScheme now always returns 'dark', 
  // keeping the hook call for consistency as requested.
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={DarkTheme}>
      <Drawer screenOptions={{
        drawerActiveTintColor: '#fff',
        drawerInactiveTintColor: '#8E8E93',
        drawerStyle: {
          backgroundColor: '#1C1C1E',
        },
        headerStyle: {
          backgroundColor: '#1C1C1E',
        },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: {
          fontWeight: '600',
        },
      }}>
        <Drawer.Screen
          name="index"
          options={{
            title: 'Remem AI',
            drawerLabel: 'New Chat',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="chatbubble-ellipses-outline" size={size} color={color} />
            ),
          }}
        />
        <Drawer.Screen
          name="saved"
          options={{
            title: 'Saved Responses',
            drawerLabel: 'Saved Responses',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="bookmark-outline" size={size} color={color} />
            ),
          }}
        />
      </Drawer>
      <StatusBar style="light" />
    </ThemeProvider>
  );
}
