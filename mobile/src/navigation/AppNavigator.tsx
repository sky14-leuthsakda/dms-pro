import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { DrawerActions, useNavigation } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  Files,
  History,
  Home,
  Menu,
  PenTool,
  Stamp,
  Trash2,
  Upload,
  User,
} from 'lucide-react-native';

import { useAuth } from '../context/AuthContext';
import { CustomDrawerContent } from './CustomDrawerContent';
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
  AppDrawerParamList,
  AppTabParamList,
  DocumentStackParamList,
  HomeStackParamList,
  SignatureStackParamList,
} from './types';
import { colors, fontFamilies, radii, spacing } from '../theme';

export type {
  AppDrawerParamList,
  AppTabParamList,
  DocumentStackParamList,
  HomeStackParamList,
  SignatureStackParamList,
} from './types';

const Drawer = createDrawerNavigator<AppDrawerParamList>();
const Tab = createBottomTabNavigator<AppTabParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const DocStack = createNativeStackNavigator<DocumentStackParamList>();
const SigStack = createNativeStackNavigator<SignatureStackParamList>();

const sharedHeaderOptions = {
  headerStyle: { backgroundColor: colors.surface },
  headerTintColor: colors.primary,
  headerTitleStyle: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 17,
    color: colors.textPrimary,
  },
};

const DrawerMenuButton = () => {
  const navigation = useNavigation();
  return (
    <TouchableOpacity
      style={styles.menuButton}
      onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityLabel="ເປີດເມນູ"
    >
      <Menu size={22} color={colors.primary} />
    </TouchableOpacity>
  );
};

const HomeStackNavigator = () => (
  <HomeStack.Navigator screenOptions={sharedHeaderOptions}>
    <HomeStack.Screen
      name="Dashboard"
      component={DashboardScreen}
      options={{
        title: 'DMS PRO',
        headerTitleStyle: {
          fontFamily: fontFamilies.latinBold,
          fontSize: 18,
          color: colors.primary,
        },
        headerLeft: () => <DrawerMenuButton />,
      }}
    />
    <HomeStack.Screen
      name="TemplateList"
      component={TemplateListScreen}
      options={{ title: 'ແບບຟອມອົງກອນ' }}
    />
    <HomeStack.Screen
      name="NotificationList"
      component={NotificationListScreen}
      options={{ title: 'ການແຈ້ງເຕືອນ' }}
    />
    <HomeStack.Screen
      name="DocumentDetail"
      component={DocumentDetailScreen}
      options={{ title: 'ລາຍລະອຽດເອກະສານ' }}
    />
    <HomeStack.Screen
      name="SignPad"
      component={SignPadScreen}
      options={{ title: 'ເຊັນເອກະສານດິຈິຕອນ' }}
    />
  </HomeStack.Navigator>
);

const DocumentStackNavigator = () => (
  <DocStack.Navigator screenOptions={sharedHeaderOptions}>
    <DocStack.Screen
      name="DocumentList"
      component={DocumentListScreen}
      options={{
        title: 'ເອກະສານທັງໝົດ',
        headerLeft: () => <DrawerMenuButton />,
      }}
    />
    <DocStack.Screen
      name="DocumentDetail"
      component={DocumentDetailScreen}
      options={{ title: 'ລາຍລະອຽດເອກະສານ' }}
    />
  </DocStack.Navigator>
);

const SignatureStackNavigator = () => (
  <SigStack.Navigator screenOptions={sharedHeaderOptions}>
    <SigStack.Screen
      name="SignatureList"
      component={SignatureListScreen}
      options={{
        title: 'ລາຍການເຊັນເອກະສານ',
        headerLeft: () => <DrawerMenuButton />,
      }}
    />
    <SigStack.Screen
      name="SignPad"
      component={SignPadScreen}
      options={{ title: 'ເຊັນເອກະສານດິຈິຕອນ' }}
    />
  </SigStack.Navigator>
);

const MainTabsNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: {
          fontFamily: fontFamilies.laoSemiBold,
          fontSize: 11,
          lineHeight: 16,
        },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        ...sharedHeaderOptions,
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeStackNavigator}
        options={{
          headerShown: false,
          tabBarLabel: 'ໜ້າຫຼັກ',
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="DocumentsTab"
        component={DocumentStackNavigator}
        options={{
          headerShown: false,
          tabBarLabel: 'ເອກະສານ',
          tabBarIcon: ({ color, size }) => <Files size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="UploadTab"
        component={DocumentUploadScreen}
        options={{
          title: 'ອັບໂຫຼດເອກະສານ',
          tabBarLabel: 'ອັບໂຫຼດ',
          headerLeft: () => <DrawerMenuButton />,
          tabBarIcon: ({ color, size }) => <Upload size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="SignaturesTab"
        component={SignatureStackNavigator}
        options={{
          headerShown: false,
          tabBarLabel: 'ເຊັນເອກະສານ',
          tabBarIcon: ({ color, size }) => <PenTool size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{
          title: 'ໂປຣໄຟລ໌',
          tabBarLabel: 'ໂປຣໄຟລ໌',
          headerLeft: () => <DrawerMenuButton />,
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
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
    <Drawer.Navigator
      initialRouteName="MainTabs"
      drawerContent={(props) => <CustomDrawerContent {...props} />}
      screenOptions={{
        ...sharedHeaderOptions,
        drawerActiveBackgroundColor: colors.primaryLight,
        drawerActiveTintColor: colors.primary,
        drawerInactiveTintColor: colors.textSecondary,
        drawerItemStyle: {
          borderRadius: radii.md,
          marginVertical: 2,
        },
        drawerLabelStyle: {
          fontFamily: fontFamilies.laoSemiBold,
          fontSize: 14,
          lineHeight: 22,
        },
        headerLeft: () => <DrawerMenuButton />,
      }}
    >
      <Drawer.Screen
        name="MainTabs"
        component={MainTabsNavigator}
        options={{
          headerShown: false,
          title: 'ໜ້າຫຼັກ',
          drawerIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Drawer.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'ໂປຣໄຟລ໌ ແລະ ຄວາມປອດໄພ',
          drawerIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
      <Drawer.Screen
        name="PersonalSignatures"
        component={PersonalSignaturesScreen}
        options={{
          title: 'ລາຍເຊັນສ່ວນຕົວ',
          drawerIcon: ({ color, size }) => <PenTool size={size} color={color} />,
        }}
      />
      {canManageStamps && (
        <Drawer.Screen
          name="OrganizationStamps"
          component={OrganizationStampsScreen}
          options={{
            title: 'ຈັດການຕາຈຳອົງກອນ',
            drawerIcon: ({ color, size }) => <Stamp size={size} color={color} />,
          }}
        />
      )}
      <Drawer.Screen
        name="Trash"
        component={TrashScreen}
        options={{
          title: 'ຖັງຂີ້ເຫຍື້ອ',
          drawerIcon: ({ color, size }) => <Trash2 size={size} color={color} />,
        }}
      />
      {canViewAuditLogs && (
        <Drawer.Screen
          name="AuditLogs"
          component={AuditLogScreen}
          options={{
            title: 'ບັນທຶກການນຳໃຊ້ລະບົບ',
            drawerIcon: ({ color, size }) => <History size={size} color={color} />,
          }}
        />
      )}
    </Drawer.Navigator>
  );
};

const styles = StyleSheet.create({
  menuButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    marginLeft: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
