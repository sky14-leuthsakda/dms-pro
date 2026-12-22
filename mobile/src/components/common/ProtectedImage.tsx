import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageResizeMode,
  ImageStyle,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { apiClient } from '../../services/api/client';
import { colors } from '../../theme';

export interface ProtectedImageProps {
  uri: string | null | undefined;
  style?: StyleProp<ImageStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  resizeMode?: ImageResizeMode;
  fallback?: React.ReactNode;
  refreshKey?: string | number;
}

const normalizeProtectedUri = (rawUri: string): string => {
  const trimmed = rawUri.trim();
  if (trimmed.startsWith('/api/v1/')) {
    return trimmed.replace(/^\/api\/v1/, '');
  }
  return trimmed;
};

/**
 * Fetches Bearer-authenticated private images (avatars, personal signatures, organization stamps)
 * via apiClient so Authorization headers and 401 refresh rotation work identically on Web and Native.
 */
export const ProtectedImage: React.FC<ProtectedImageProps> = ({
  uri,
  style,
  containerStyle,
  resizeMode = 'contain',
  fallback = null,
  refreshKey,
}) => {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    const trimmedUri = uri?.trim();
    if (!trimmedUri) {
      setDataUrl(null);
      setLoading(false);
      return;
    }

    if (trimmedUri.startsWith('data:')) {
      setDataUrl(trimmedUri);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setDataUrl(null);

    const loadProtectedImage = async () => {
      try {
        const blob = await apiClient
          .get<Blob>(normalizeProtectedUri(trimmedUri), { responseType: 'blob' })
          .then((res) => res.data);

        if (cancelled) return;

        if (!blob || blob.size <= 0) {
          setDataUrl(null);
          setLoading(false);
          return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
          if (cancelled) return;
          const result =
            typeof reader.result === 'string' && reader.result.length > 0
              ? reader.result
              : null;
          setDataUrl(result);
          setLoading(false);
        };
        reader.onerror = () => {
          if (cancelled) return;
          setDataUrl(null);
          setLoading(false);
        };
        reader.readAsDataURL(blob);
      } catch {
        if (!cancelled) {
          setDataUrl(null);
          setLoading(false);
        }
      }
    };

    void loadProtectedImage();

    return () => {
      cancelled = true;
    };
  }, [uri, refreshKey]);

  if (loading) {
    return (
      <View style={[styles.centered, containerStyle]}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  }

  if (!dataUrl) {
    if (!fallback) {
      return null;
    }
    return containerStyle ? (
      <View style={[styles.centered, containerStyle]}>{fallback}</View>
    ) : (
      <>{fallback}</>
    );
  }

  const imageElement = (
    <Image
      source={{ uri: dataUrl }}
      style={style}
      resizeMode={resizeMode}
      onError={() => setDataUrl(null)}
    />
  );

  return containerStyle ? <View style={containerStyle}>{imageElement}</View> : imageElement;
};

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
