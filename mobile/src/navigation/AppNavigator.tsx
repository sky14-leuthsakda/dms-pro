import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Files,
  Home,
  PenTool,
  Upload,
  User,
} from 'lucide-react-native';

import { useAuth } from '../context/AuthContext';
import { DashboardScreen } from '../screens/home/DashboardScreen';
import { TemplateListScreen } from '../screens/documents/TemplateListScreen';
import { NotificationListScreen } from '../screens/notifications/NotificationListScreen';
import { DocumentListScreen } from '../screens/documents/DocumentListScreen';
import { DocumentDetailScreen } from '../screens/documents/DocumentDetailScreen';
import { DocumentUploadScreen } from '../screens/documents/DocumentUploadScreen';
import { SignatureListScreen } from '../screens/signatures/SignatureListScreen';
import { SignPadScreen } from '../screens/signatures/SignPadScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { PersonalSignaturesScreen } from '../screens/signatures/PersonalSignaturesScreen';
import { OrganizationStampsScreen } from '../screens/signatures/OrganizationStampsScreen';
import { TrashScreen } from '../screens/documents/TrashScreen';
import { AuditLogScreen } from '../screens/audit/AuditLogScreen';
import type {
  AppTabParamList,
  RootStackParamList,
} from './types';
import { colors, fontFamilies, radii, shadows, spacing } from '../theme';

export type { AppTabParamList, RootStackParamList } from './types';

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<AppTabParamList>();

const sharedHeaderOptions = {
  headerStyle: { backgroundColor: colors.surface },
  headerTintColor: colors.primary,
  headerTitleAlign: 'center' as const,
  headerTitleStyle: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 17,
    color: colors.textPrimary,
  },
  headerBackTitle: 'ກັບຄືນ',
};

const TAB_CONFIG: Record<
  keyof AppTabParamList,
  {
    label: string;
    renderIcon: (color: string, size: number) => React.ReactNode;
  }
> = {
  HomeTab: {
    label: 'ໜ້າຫຼັກ',
    renderIcon: (color, size) => <Home size={size} color={color} />,
  },
  DocumentsTab: {
    label: 'ເອກະສານ',
    renderIcon: (color, size) => <Files size={size} color={color} />,
  },
  UploadTab: {
    label: 'ອັບໂຫຼດ',
    renderIcon: (color, size) => <Upload size={size} color={color} />,
  },
  SignaturesTab: {
    label: 'ເຊັນ',
    renderIcon: (color, size) => <PenTool size={size} color={color} />,
  },
  ProfileTab: {
    label: 'ໂປຣໄຟລ໌',
    renderIcon: (color, size) => <User size={size} color={color} />,
  },
};

const FloatingPillTabBar: React.FC<BottomTabBarProps> = ({
  state,
  descriptors,
  navigation,
}) => {
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.tabBarHost,
        { paddingBottom: Math.max(insets.bottom, spacing.sm) },
      ]}
    >
      <View style={styles.tabBarPill}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const routeKey = route.name as keyof AppTabParamList;
          const config = TAB_CONFIG[routeKey];
          const options = descriptors[route.key]?.options;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          const iconColor = isFocused ? colors.onPrimary : colors.textSubtle;

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options?.tabBarAccessibilityLabel || config.label}
              onPress={onPress}
              activeOpacity={0.82}
              style={[styles.tabItem, isFocused && styles.tabItemActive]}
            >
              {config.renderIcon(iconColor, 20)}
              {isFocused && (
                <Text style={styles.tabLabelActive} numberOfLines={1}>
                  {config.label}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const MainTabsNavigator = () => {
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingPillTabBar {...props} />}
      screenOptions={{
        ...sharedHeaderOptions,
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={DashboardScreen}
        options={{
          headerShown: false,
          tabBarLabel: 'ໜ້າຫຼັກ',
        }}
      />
      <Tab.Screen
        name="DocumentsTab"
        component={DocumentListScreen}
        options={{
          title: 'ເອກະສານທັງໝົດ',
          tabBarLabel: 'ເອກະສານ',
        }}
      />
      <Tab.Screen
        name="UploadTab"
        component={DocumentUploadScreen}
        options={{
          title: 'ອັບໂຫຼດເອກະສານ',
          tabBarLabel: 'ອັບໂຫຼດ',
        }}
      />
      <Tab.Screen
        name="SignaturesTab"
        component={SignatureListScreen}
        options={{
          title: 'ລາຍການເຊັນເອກະສານ',
          tabBarLabel: 'ເຊັນ',
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{
          title: 'ໂປຣໄຟລ໌ ແລະ ການຕັ້ງຄ່າ',
          tabBarLabel: 'ໂປຣໄຟລ໌',
        }}
      />
    </Tab.Navigator>
  );
};

export const AppNavigator = () => {
  const { user } = useAuth();
  const canManageStamps = user?.role === 'ceo' || user?.role === 'admin';
  const canViewAuditLogs =
    user?.role === 'admin' || user?.role === 'manager' || user?.role === 'ceo';

  return (
    <RootStack.Navigator
      initialRouteName="MainTabs"
      screenOptions={sharedHeaderOptions}
    >
      <RootStack.Screen
        name="MainTabs"
        component={MainTabsNavigator}
        options={{ headerShown: false }}
      />
      <RootStack.Screen
        name="TemplateList"
        component={TemplateListScreen}
        options={{ title: 'ແບບຟອມອົງກອນ' }}
      />
      <RootStack.Screen
        name="NotificationList"
        component={NotificationListScreen}
        options={{ title: 'ການແຈ້ງເຕືອນ' }}
      />
      <RootStack.Screen
        name="DocumentDetail"
        component={DocumentDetailScreen}
        options={{ title: 'ລາຍລະອຽດເອກະສານ' }}
      />
      <RootStack.Screen
        name="SignPad"
        component={SignPadScreen}
        options={{ title: 'ເຊັນເອກະສານດິຈິຕອນ' }}
      />
      <RootStack.Screen
        name="PersonalSignatures"
        component={PersonalSignaturesScreen}
        options={{ title: 'ລາຍເຊັນສ່ວນຕົວ' }}
      />
      {canManageStamps && (
        <RootStack.Screen
          name="OrganizationStamps"
          component={OrganizationStampsScreen}
          options={{ title: 'ຈັດການຕາຈຳອົງກອນ' }}
        />
      )}
      <RootStack.Screen
        name="Trash"
        component={TrashScreen}
        options={{ title: 'ຖັງຂີ້ເຫຍື້ອ' }}
      />
      {canViewAuditLogs && (
        <RootStack.Screen
          name="AuditLogs"
          component={AuditLogScreen}
          options={{ title: 'ບັນທຶກການນຳໃຊ້ລະບົບ' }}
        />
      )}
    </RootStack.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBarHost: {
    backgroundColor: colors.background,
    paddingTop: spacing.xs,
    paddingHorizontal: spacing.base,
  },
  tabBarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    padding: 6,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.lg,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: radii.pill,
    gap: 6,
  },
  tabItemActive: {
    flex: 1.7,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
  },
  tabLabelActive: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.onPrimary,
  },
});
