import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Files, Home, PenTool, Upload, User } from 'lucide-react-native';

import { DashboardScreen } from '../screens/home/DashboardScreen';
import { TemplateListScreen } from '../screens/documents/TemplateListScreen';
import { NotificationListScreen } from '../screens/notifications/NotificationListScreen';
import { DocumentListScreen } from '../screens/documents/DocumentListScreen';
import { DocumentDetailScreen } from '../screens/documents/DocumentDetailScreen';
import { DocumentUploadScreen } from '../screens/documents/DocumentUploadScreen';
import { SignatureListScreen } from '../screens/signatures/SignatureListScreen';
import { SignPadScreen } from '../screens/signatures/SignPadScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { colors } from '../theme/colors';

export type HomeStackParamList = {
  Dashboard: undefined;
  TemplateList: undefined;
  NotificationList: undefined;
  DocumentDetail: { id: number };
  SignPad: {
    requestId: number;
    documentTitle: string;
    requesterName?: string;
    message?: string;
  };
};

export type DocumentStackParamList = {
  DocumentList: undefined;
  DocumentDetail: { id: number };
};

export type SignatureStackParamList = {
  SignatureList: undefined;
  SignPad: {
    requestId: number;
    documentTitle: string;
    requesterName?: string;
    message?: string;
  };
};

export type AppTabParamList = {
  HomeTab: undefined;
  DocumentsTab: undefined;
  UploadTab: undefined;
  SignaturesTab: undefined;
  ProfileTab: undefined;
};

const Tab = createBottomTabNavigator<AppTabParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const DocStack = createNativeStackNavigator<DocumentStackParamList>();
const SigStack = createNativeStackNavigator<SignatureStackParamList>();

const sharedHeaderOptions = {
  headerStyle: { backgroundColor: colors.surface },
  headerTintColor: colors.primary,
  headerTitleStyle: { fontWeight: '600' as const },
};

const HomeStackNavigator = () => (
  <HomeStack.Navigator screenOptions={sharedHeaderOptions}>
    <HomeStack.Screen
      name="Dashboard"
      component={DashboardScreen}
      options={{ title: 'DMS PRO' }}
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
      options={{ title: 'ເອກະສານທັງໝົດ' }}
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
      options={{ title: 'ລາຍການເຊັນເອກະສານ' }}
    />
    <SigStack.Screen
      name="SignPad"
      component={SignPadScreen}
      options={{ title: 'ເຊັນເອກະສານດິຈິຕອນ' }}
    />
  </SigStack.Navigator>
);

export const AppNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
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
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
};
