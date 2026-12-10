import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Files, PenTool, Upload, User } from 'lucide-react-native';

import { DocumentListScreen } from '../screens/documents/DocumentListScreen';
import { DocumentDetailScreen } from '../screens/documents/DocumentDetailScreen';
import { DocumentUploadScreen } from '../screens/documents/DocumentUploadScreen';
import { SignatureListScreen } from '../screens/signatures/SignatureListScreen';
import { SignPadScreen } from '../screens/signatures/SignPadScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { colors } from '../theme/colors';

const Tab = createBottomTabNavigator();
const DocStack = createNativeStackNavigator();
const SigStack = createNativeStackNavigator();

const DocumentStackNavigator = () => (
  <DocStack.Navigator
    screenOptions={{
      headerStyle: { backgroundColor: colors.surface },
      headerTintColor: colors.primary,
      headerTitleStyle: { fontWeight: '600' },
    }}
  >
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
  <SigStack.Navigator
    screenOptions={{
      headerStyle: { backgroundColor: colors.surface },
      headerTintColor: colors.primary,
      headerTitleStyle: { fontWeight: '600' },
    }}
  >
    <SigStack.Screen
      name="SignatureList"
      component={SignatureListScreen}
      options={{ title: 'ລາຍການລໍຖ້າເຊັນ' }}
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
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontWeight: '600' },
      }}
    >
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
