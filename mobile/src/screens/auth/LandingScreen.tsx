import React, { useEffect, useRef, useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Platform,
  TouchableOpacity,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BrandLogo } from '../../components/common/BrandLogo';
import type { AuthStackParamList } from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

type LandingNavProp = NativeStackNavigationProp<AuthStackParamList, 'Landing'>;

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const SPLASH_DURATION_MS = 2200;

export const LandingScreen = () => {
  const navigation = useNavigation<LandingNavProp>();
  const navigatedRef = useRef(false);

  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [logoScale] = useState(() => new Animated.Value(0.72));
  const [ringScale] = useState(() => new Animated.Value(0.85));
  const [ringOpacity] = useState(() => new Animated.Value(0));
  const [textOpacity] = useState(() => new Animated.Value(0));
  const [textTranslateY] = useState(() => new Animated.Value(16));
  const [progressScaleX] = useState(() => new Animated.Value(0.05));

  const goToWelcome = useCallback(() => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    navigation.replace('Welcome');
  }, [navigation]);

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringScale, {
          toValue: 1.12,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(ringScale, {
          toValue: 0.94,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 550,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.spring(logoScale, {
          toValue: 1,
          friction: 6,
          tension: 60,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(ringOpacity, {
          toValue: 1,
          duration: 500,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.parallel([
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 450,
          easing: Easing.out(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(textTranslateY, {
          toValue: 0,
          duration: 450,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]).start();

    pulseLoop.start();

    Animated.timing(progressScaleX, {
      toValue: 1,
      duration: SPLASH_DURATION_MS - 150,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();

    const timer = setTimeout(goToWelcome, SPLASH_DURATION_MS);

    return () => {
      clearTimeout(timer);
      pulseLoop.stop();
    };
  }, [
    goToWelcome,
    logoOpacity,
    logoScale,
    progressScaleX,
    ringOpacity,
    ringScale,
    textOpacity,
    textTranslateY,
  ]);

  return (
    <View style={styles.container}>
      <View style={styles.center}>
        <View style={styles.logoStage}>
          <Animated.View
            style={[
              styles.pulseRing,
              {
                opacity: ringOpacity,
                transform: [{ scale: ringScale }],
              },
            ]}
          />
          <Animated.View
            style={{
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            }}
          >
            <BrandLogo size={92} variant="filled" showWordmark />
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.textBlock,
            {
              opacity: textOpacity,
              transform: [{ translateY: textTranslateY }],
            },
          ]}
        >
          <Text style={styles.tagline}>ລະບົບຄຸ້ມຄອງເອກະສານດິຈິຕອນອົງກອນ</Text>
          <Text style={styles.subTagline}>ປອດໄພ • ວ່ອງໄວ • ເປັນລະບົບ</Text>
        </Animated.View>

        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              {
                transform: [{ scaleX: progressScaleX }],
              },
            ]}
          />
        </View>
      </View>

      <TouchableOpacity style={styles.skipButton} onPress={goToWelcome} activeOpacity={0.7}>
        <Text style={styles.skipText}>ຂ້າມ</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoStage: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  pulseRing: {
    position: 'absolute',
    width: 156,
    height: 156,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  textBlock: {
    alignItems: 'center',
    marginTop: 14,
  },
  tagline: {
    ...textStyles.bodySemiBold,
    fontSize: 16,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subTagline: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.textSubtle,
    marginTop: 6,
    textAlign: 'center',
  },
  progressTrack: {
    width: 160,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginTop: 28,
  },
  progressFill: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
  },
  skipButton: {
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingVertical: spacing.sm,
  },
  skipText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.primary,
  },
});
