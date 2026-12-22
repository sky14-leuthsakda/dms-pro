import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  TextInput,
  Text,
  StyleSheet,
  TextInputProps,
  StyleProp,
  ViewStyle,
  TextStyle,
  Platform,
  Pressable,
} from 'react-native';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightAccessory?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

interface WebStyleDocumentRuntime {
  document?: {
    getElementById: (id: string) => unknown;
    createElement: (tag: string) => {
      id: string;
      textContent: string | null;
    };
    head?: {
      appendChild: (node: unknown) => void;
    };
  };
}

const WEB_STYLE_ID = 'dms-pro-web-input-reset';

const ensureWebInputResetStyle = (): void => {
  if (Platform.OS !== 'web') return;
  const runtime = globalThis as unknown as WebStyleDocumentRuntime;
  const doc = runtime.document;
  if (!doc || !doc.head || doc.getElementById(WEB_STYLE_ID)) return;

  const styleEl = doc.createElement('style');
  styleEl.id = WEB_STYLE_ID;
  styleEl.textContent = `
    input:-webkit-autofill,
    input:-webkit-autofill:hover,
    input:-webkit-autofill:focus,
    input:-webkit-autofill:active,
    textarea:-webkit-autofill,
    textarea:-webkit-autofill:hover,
    textarea:-webkit-autofill:focus {
      -webkit-box-shadow: 0 0 0 1000px ${colors.surface} inset !important;
      box-shadow: 0 0 0 1000px ${colors.surface} inset !important;
      -webkit-text-fill-color: ${colors.text} !important;
      caret-color: ${colors.text} !important;
      transition: background-color 5000s ease-in-out 0s;
    }
  `;
  doc.head.appendChild(styleEl);
};

const WEB_INPUT_STYLE: TextStyle | undefined =
  Platform.OS === 'web'
    ? ({
        outlineStyle: 'none',
        outlineWidth: 0,
        backgroundColor: 'transparent',
        boxShadow: 'none',
      } as unknown as TextStyle)
    : undefined;

export const Input: React.FC<InputProps> = ({
  label,
  error,
  leftIcon,
  rightAccessory,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...props
}) => {
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    ensureWebInputResetStyle();
  }, []);

  const hasAccessories = Boolean(leftIcon || rightAccessory);
  const isActive = isFocused || isHovered;

  const handleFocus: NonNullable<TextInputProps['onFocus']> = (event) => {
    setIsFocused(true);
    onFocus?.(event);
  };

  const handleBlur: NonNullable<TextInputProps['onBlur']> = (event) => {
    setIsFocused(false);
    onBlur?.(event);
  };

  const activeBorderStyle = error
    ? styles.inputError
    : isActive
      ? styles.inputActive
      : null;

  return (
    <View
      style={[styles.container, containerStyle]}
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
    >
      {label && (
        <Text style={[styles.label, isActive && !error ? styles.labelActive : null]}>
          {label}
        </Text>
      )}
      {hasAccessories ? (
        <View style={[styles.inputWrapper, activeBorderStyle]}>
          {leftIcon && (
            <Pressable
              style={styles.leftIcon}
              onPress={() => inputRef.current?.focus()}
            >
              {leftIcon}
            </Pressable>
          )}
          <TextInput
            ref={inputRef}
            style={[styles.inputInner, WEB_INPUT_STYLE, style]}
            placeholderTextColor={colors.textMuted}
            onFocus={handleFocus}
            onBlur={handleBlur}
            {...props}
          />
          {rightAccessory && <View style={styles.rightAccessory}>{rightAccessory}</View>}
        </View>
      ) : (
        <TextInput
          ref={inputRef}
          style={[
            styles.input,
            activeBorderStyle,
            WEB_INPUT_STYLE,
            style,
          ]}
          placeholderTextColor={colors.textMuted}
          onFocus={handleFocus}
          onBlur={handleBlur}
          {...props}
        />
      )}
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.base,
  },
  label: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 14,
    lineHeight: 22,
    color: colors.text,
    marginBottom: 6,
  },
  labelActive: {
    color: colors.primary,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    ...textStyles.body,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  inputWrapper: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  inputActive: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  leftIcon: {
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputInner: {
    flex: 1,
    height: '100%',
    ...textStyles.body,
    color: colors.text,
  },
  rightAccessory: {
    marginLeft: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputError: {
    borderColor: colors.danger,
  },
  errorText: {
    ...textStyles.caption,
    color: colors.danger,
    marginTop: spacing.xs,
  },
});
