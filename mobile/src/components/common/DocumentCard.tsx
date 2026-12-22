import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { FileText, ChevronRight, PenTool, Star } from 'lucide-react-native';
import type { DocumentItem, DocumentStatus } from '../../types/document';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

interface DocumentCardProps {
  document: DocumentItem;
  onPress: () => void;
}

const getStatusStyle = (status: DocumentStatus) => {
  switch (status) {
    case 'approved':
      return { bg: colors.successLight, text: colors.success };
    case 'review':
      return { bg: colors.warningLight, text: colors.warning };
    case 'archived':
    case 'draft':
    default:
      return { bg: colors.background, text: colors.textSubtle };
  }
};

export const DocumentCard: React.FC<DocumentCardProps> = ({ document, onPress }) => {
  const statusTone = getStatusStyle(document.status);
  const authorLabel = document.author?.fullName || document.author?.username || '';

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.iconContainer}>
        <FileText size={24} color={colors.primary} />
      </View>
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {document.title}
          </Text>
          {document.isFavorite && <Star size={14} color={colors.warning} fill={colors.warning} />}
        </View>

        <Text style={styles.subtitle} numberOfLines={1}>
          {document.fileExtension.toUpperCase()} • {document.fileSize}
          {authorLabel ? ` • ${authorLabel}` : ''}
        </Text>

        <View style={styles.badgesRow}>
          <View style={[styles.badge, { backgroundColor: statusTone.bg }]}>
            <Text style={[styles.badgeText, { color: statusTone.text }]}>
              {document.statusDisplay || document.status}
            </Text>
          </View>

          {document.category && (
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryText}>{document.category.name}</Text>
            </View>
          )}

          {document.requiresSignature && (
            <View style={styles.signBadge}>
              <PenTool size={11} color={colors.warning} />
              <Text style={styles.signBadgeText}>ລໍຖ້າເຊັນ</Text>
            </View>
          )}
        </View>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  content: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  title: {
    flex: 1,
    ...textStyles.bodySemiBold,
    color: colors.text,
  },
  subtitle: {
    ...textStyles.caption,
    color: colors.textSubtle,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.sm,
  },
  badgeText: {
    ...textStyles.badge,
  },
  categoryBadge: {
    backgroundColor: colors.background,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.sm,
  },
  categoryText: {
    fontFamily: fontFamilies.laoRegular,
    fontSize: 11,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  signBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.warningLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.sm,
  },
  signBadgeText: {
    ...textStyles.badge,
    color: colors.warning,
  },
});
