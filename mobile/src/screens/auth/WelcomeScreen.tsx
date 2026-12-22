import React, { useRef, useState, type ComponentRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ImageSourcePropType,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight } from 'lucide-react-native';
import { BrandLogo } from '../../components/common/BrandLogo';
import slideStoreImage from '../../../assets/onboarding/slide-store.jpg';
import slideSignImage from '../../../assets/onboarding/slide-sign.jpg';
import slideSecurityImage from '../../../assets/onboarding/slide-security.jpg';
import type { AuthStackParamList } from '../../navigation/types';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

type WelcomeNavProp = NativeStackNavigationProp<AuthStackParamList, 'Welcome'>;

interface OnboardingSlide {
  key: string;
  badge: string;
  title: string;
  desc: string;
  image: ImageSourcePropType;
}

const SLIDES: OnboardingSlide[] = [
  {
    key: 'store',
    badge: 'ຈັດເກັບເອກະສານ',
    title: 'ບໍລິຫານເອກະສານໃນທີ່ດຽວ',
    desc: 'ແຍກພື້ນທີ່ສ່ວນຕົວ, ພະແນກ ແລະ ອົງກອນຢ່າງຊັດເຈນ ຄົ້ນຫາ ແລະ ແບ່ງປັນໄດ້ວ່ອງໄວ.',
    image: slideStoreImage,
  },
  {
    key: 'sign',
    badge: 'ລາຍເຊັນດິຈິຕອນ',
    title: 'ຂໍ ແລະ ເຊັນອະນຸມັດໄດ້ທຸກທີ່',
    desc: 'ສົ່ງຄຳຂໍເຊັນເຖິງຫົວໜ້າພະແນກ ຫຼື ຜູ້ອຳນວຍການຜ່ານມືຖື ພ້ອມຕາຈຳອົງກອນ ແລະ ໃບຢັ້ງຢືນ.',
    image: slideSignImage,
  },
  {
    key: 'security',
    badge: 'ປອດໄພລະດັບອົງກອນ',
    title: 'ໝັ້ນໃຈທຸກການເຄື່ອນໄຫວ',
    desc: 'ເຂົ້າລະຫັດໄຟລ໌, ຢືນຢັນຕົວຕົນ 2FA, ແຈ້ງເຕືອນທັນໃຈ ແລະ ກວດສອບປະຫວັດໄດ້ຄົບຖ້ວນ.',
    image: slideSecurityImage,
  },
];

export const WelcomeScreen = () => {
  const navigation = useNavigation<WelcomeNavProp>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const slideWidth = Math.max(width, 320);
  const isLastSlide = activeIndex === SLIDES.length - 1;

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const nextIdx = Math.round(offsetX / slideWidth);
    if (nextIdx >= 0 && nextIdx < SLIDES.length) {
      setActiveIndex(nextIdx);
    }
  };

  const goToSlide = (index: number) => {
    scrollRef.current?.scrollTo({ x: index * slideWidth, animated: true });
    setActiveIndex(index);
  };

  const handleNextOrStart = () => {
    if (!isLastSlide) {
      goToSlide(activeIndex + 1);
      return;
    }
    navigation.navigate('Login');
  };

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(insets.top, spacing.md) + spacing.xs,
          paddingBottom: Math.max(insets.bottom, spacing.lg),
        },
      ]}
    >
      {/* Top Bar: SkyDocs Brand + Skip */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <BrandLogo size={34} variant="filled" />
          <Text style={styles.brandTitle}>
            Sky<Text style={styles.brandTitleBold}>Docs</Text>
          </Text>
        </View>

        <TouchableOpacity
          style={styles.skipBtn}
          onPress={() => navigation.navigate('Login')}
          activeOpacity={0.75}
        >
          <Text style={styles.skipText}>ຂ້າມ</Text>
        </TouchableOpacity>
      </View>

      {/* Swipeable Onboarding Slides */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScrollEnd}
        scrollEventThrottle={16}
        style={styles.carousel}
      >
        {SLIDES.map((slide) => (
          <View key={slide.key} style={[styles.slide, { width: slideWidth }]}>
            <View style={styles.artFrame}>
              <Image
                source={slide.image}
                style={styles.artImage}
                resizeMode="contain"
              />
            </View>

            <View style={styles.slideBadge}>
              <Text style={styles.slideBadgeText}>{slide.badge}</Text>
            </View>

            <Text style={styles.slideTitle}>{slide.title}</Text>
            <Text style={styles.slideDesc}>{slide.desc}</Text>
          </View>
        ))}
      </ScrollView>

      {/* Bottom Controls: Pagination Dots + Primary CTA */}
      <View style={styles.footer}>
        <View style={styles.dotsRow}>
          {SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            return (
              <TouchableOpacity
                key={slide.key}
                onPress={() => goToSlide(idx)}
                style={[styles.dot, isActive && styles.dotActive]}
                accessibilityLabel={`ໜ້າທີ ${idx + 1}`}
              />
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.ctaButton}
          onPress={handleNextOrStart}
          activeOpacity={0.85}
        >
          <Text style={styles.ctaText}>
            {isLastSlide ? 'ເລີ່ມຕົ້ນໃຊ້ງານ' : 'ຕໍ່ໄປ'}
          </Text>
          <ArrowRight size={18} color={colors.onPrimary} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandTitle: {
    fontFamily: fontFamilies.latinSemiBold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.textPrimary,
  },
  brandTitleBold: {
    fontFamily: fontFamilies.latinBold,
    color: colors.primary,
  },
  skipBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
  },
  skipText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  },
  carousel: {
    flex: 1,
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  artFrame: {
    width: '100%',
    maxWidth: 300,
    aspectRatio: 1,
    backgroundColor: colors.background,
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    overflow: 'hidden',
  },
  artImage: {
    width: '100%',
    height: '100%',
  },
  slideBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
    marginBottom: spacing.sm,
  },
  slideBadgeText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.primary,
  },
  slideTitle: {
    ...textStyles.h1,
    fontSize: 22,
    lineHeight: 32,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  slideDesc: {
    ...textStyles.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 320,
  },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    gap: spacing.lg,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
  },
  dotActive: {
    width: 26,
    backgroundColor: colors.primary,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    height: 52,
    ...shadows.fab,
  },
  ctaText: {
    fontFamily: fontFamilies.laoBold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.onPrimary,
  },
});
