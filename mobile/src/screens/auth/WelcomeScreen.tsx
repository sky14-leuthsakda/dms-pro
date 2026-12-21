import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, Animated, Easing, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Files, FileCheck2, PenTool, ShieldCheck } from 'lucide-react-native';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/common/Button';
import type { AuthStackParamList } from '../../navigation/AuthNavigator';
import { colors } from '../../theme/colors';

type WelcomeNavProp = NativeStackNavigationProp<AuthStackParamList, 'Welcome'>;

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const HIGHLIGHTS = [
  {
    icon: Files,
    title: 'ຈັດເກັບເອກະສານເປັນລະບຽບ',
    desc: 'ແຍກພື້ນທີ່ສ່ວນຕົວ, ພະແນກ ແລະ ອົງກອນຢ່າງປອດໄພ',
  },
  {
    icon: FileCheck2,
    title: 'ນຳໃຊ້ແບບຟອມມາດຕະຖານ',
    desc: 'ດາວໂຫຼດແບບຟອມທາງການຂອງອົງກອນໄດ້ທັນທີ',
  },
  {
    icon: PenTool,
    title: 'ຂໍ ແລະ ເຊັນອະນຸມັດວ່ອງໄວ',
    desc: 'ສົ່ງຄຳຂໍເຊັນເຖິງຫົວໜ້າພະແນກ ຫຼື ຜູ້ບໍລິຫານຜ່ານມືຖື',
  },
  {
    icon: ShieldCheck,
    title: 'ປອດໄພລະດັບອົງກອນ',
    desc: 'ເຂົ້າລະຫັດໄຟລ໌, ຢືນຢັນ 2FA ແລະ ກວດສອບລາຍເຊັນໄດ້',
  },
];

export const WelcomeScreen = () => {
  const navigation = useNavigation<WelcomeNavProp>();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        easing: Easing.out(Easing.ease),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 450,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Animated.View
        style={{
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        }}
      >
        <View style={styles.hero}>
          <BrandLogo size={76} variant="filled" showWordmark />
          <Text style={styles.headline}>ຍິນດີຕ້ອນຮັບສູ່ DMS PRO</Text>
          <Text style={styles.subheadline}>
            ລະບົບຄຸ້ມຄອງເອກະສານ ແລະ ການເຊັນອະນຸມັດດິຈິຕອນສຳລັບອົງກອນ
          </Text>
        </View>

        <View style={styles.cardList}>
          {HIGHLIGHTS.map((item) => {
            const IconComponent = item.icon;
            return (
              <View key={item.title} style={styles.featureCard}>
                <View style={styles.iconWrap}>
                  <IconComponent size={22} color={colors.primary} />
                </View>
                <View style={styles.featureTextWrap}>
                  <Text style={styles.featureTitle}>{item.title}</Text>
                  <Text style={styles.featureDesc}>{item.desc}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </Animated.View>

      <View style={styles.footer}>
        <Button
          title="ເລີ່ມຕົ້ນໃຊ້ງານ"
          onPress={() => navigation.navigate('Login')}
          style={styles.ctaButton}
        />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'space-between',
  },
  hero: {
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 24,
  },
  headline: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    marginTop: 18,
    textAlign: 'center',
    lineHeight: 32,
  },
  subheadline: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 22,
  },
  cardList: {
    gap: 12,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  featureTextWrap: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 22,
  },
  featureDesc: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 2,
    lineHeight: 20,
  },
  footer: {
    marginTop: 28,
    marginBottom: 12,
  },
  ctaButton: {
    height: 52,
    borderRadius: 10,
  },
});
