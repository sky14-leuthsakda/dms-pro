import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Check,
  FileText,
  PenTool,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { Button } from '../common/Button';
import { SectionHeader } from '../common/SectionHeader';
import type { SignatureRequestStatus } from '../../types/document';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

export interface SignatureRequestStepperProps {
  status: SignatureRequestStatus;
  requesterName: string;
  assigneeName: string;
  createdDate: string;
  completedDate?: string | null;
}

/**
 * Horizontal Step 1 -> Step 2 -> Step 3 approval track for a single SignatureRequest card.
 */
export const SignatureRequestStepper: React.FC<SignatureRequestStepperProps> = ({
  status,
  requesterName,
  assigneeName,
  createdDate,
  completedDate,
}) => {
  const isSigned = status === 'signed';
  const isDeclined = status === 'declined';
  const isPending = status === 'pending';

  const connectorTwoColor = isSigned
    ? colors.success
    : isDeclined
      ? colors.danger
      : colors.border;

  return (
    <View style={styles.stepperCard}>
      {/* Visual Track: Nodes + Connecting Lines */}
      <View style={styles.trackRow}>
        {/* Node 1: Submitted (Always completed) */}
        <View style={[styles.node, styles.nodeDone]}>
          <Check size={14} color={colors.onPrimary} />
        </View>

        <View style={[styles.line, styles.lineDone]} />

        {/* Node 2: Signer Review */}
        <View
          style={[
            styles.node,
            isPending && styles.nodeActive,
            isSigned && styles.nodeDone,
            isDeclined && styles.nodeDeclined,
          ]}
        >
          {isSigned ? (
            <Check size={14} color={colors.onPrimary} />
          ) : isDeclined ? (
            <X size={14} color={colors.onPrimary} />
          ) : (
            <PenTool size={13} color={colors.onPrimary} />
          )}
        </View>

        <View
          style={[
            styles.line,
            isPending && styles.lineDashed,
            { backgroundColor: isPending ? 'transparent' : connectorTwoColor },
            isPending && { borderColor: colors.border },
          ]}
        />

        {/* Node 3: Completed Certificate */}
        <View
          style={[
            styles.node,
            isSigned && styles.nodeDone,
            isDeclined && styles.nodeDeclinedMuted,
            isPending && styles.nodePending,
          ]}
        >
          {isSigned ? (
            <ShieldCheck size={14} color={colors.onPrimary} />
          ) : isDeclined ? (
            <X size={13} color={colors.danger} />
          ) : (
            <ShieldCheck size={13} color={colors.textMuted} />
          )}
        </View>
      </View>

      {/* Step Labels Row */}
      <View style={styles.labelsRow}>
        <View style={styles.labelCol}>
          <Text style={styles.stepIndex}>ຂັ້ນຕອນ 1</Text>
          <Text style={styles.stepTitle} numberOfLines={1}>
            ສົ່ງຄຳຂໍແລ້ວ
          </Text>
          <Text style={styles.stepMeta} numberOfLines={1}>
            {requesterName}
          </Text>
          <Text style={styles.stepDate} numberOfLines={1}>
            {createdDate}
          </Text>
        </View>

        <View style={[styles.labelCol, styles.labelColCenter]}>
          <Text
            style={[
              styles.stepIndex,
              isPending && { color: colors.primary },
              isDeclined && { color: colors.danger },
            ]}
          >
            ຂັ້ນຕອນ 2
          </Text>
          <Text
            style={[
              styles.stepTitle,
              isPending && { color: colors.primary },
              isDeclined && { color: colors.danger },
            ]}
            numberOfLines={1}
          >
            {isSigned ? 'ເຊັນສຳເລັດ' : isDeclined ? 'ປະຕິເສດ' : 'ລໍຖ້າເຊັນ'}
          </Text>
          <Text style={styles.stepMeta} numberOfLines={1}>
            {assigneeName}
          </Text>
        </View>

        <View style={[styles.labelCol, styles.labelColEnd]}>
          <Text
            style={[
              styles.stepIndex,
              isSigned && { color: colors.success },
              isDeclined && { color: colors.danger },
            ]}
          >
            ຂັ້ນຕອນ 3
          </Text>
          <Text
            style={[
              styles.stepTitle,
              isSigned && { color: colors.success },
              isDeclined && { color: colors.danger },
              isPending && { color: colors.textMuted },
            ]}
            numberOfLines={1}
          >
            {isSigned ? 'ສຳເລັດ' : isDeclined ? 'ຢຸດຂັ້ນຕອນ' : 'ໃບຢັ້ງຢືນ'}
          </Text>
          {Boolean(completedDate) && (
            <Text style={styles.stepDate} numberOfLines={1}>
              {completedDate}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
};

export interface SignatureRoadmapEmptyGuideProps {
  mode: 'pending' | 'sent';
  onGoDocuments: () => void;
}

const ROADMAP_STEPS = [
  {
    step: '1',
    title: 'ເລືອກເອກະສານ ແລະ ສົ່ງຄຳຂໍ',
    desc: 'ເປີດເອກະສານທີ່ຕ້ອງການ ແລ້ວກົດປຸ່ມສົ່ງຄຳຂໍເຊັນເຖິງຫົວໜ້າພະແນກ ຫຼື ຜູ້ອຳນວຍການ.',
    icon: Send,
  },
  {
    step: '2',
    title: 'ຜູ້ອະນຸມັດກວດສອບ ແລະ ເຊັນ',
    desc: 'ຜູ້ຮັບຄຳຂໍຈະໄດ້ຮັບແຈ້ງເຕືອນ ແລະ ເຊັນອະນຸມັດພ້ອມຕາຈຳອົງກອນໄດ້ທັນທີ.',
    icon: PenTool,
  },
  {
    step: '3',
    title: 'ອອກໃບຢັ້ງຢືນດິຈິຕອນ',
    desc: 'ລະບົບບັນທຶກລາຍເຊັນ ແລະ ກວດສອບຄວາມຖືກຕ້ອງຂອງເອກະສານໄດ້ທຸກເວລາ.',
    icon: ShieldCheck,
  },
];

/**
 * Vertical Step 1 -> Step 2 -> Step 3 roadmap guide displayed when no requests exist yet.
 */
export const SignatureRoadmapEmptyGuide: React.FC<
  SignatureRoadmapEmptyGuideProps
> = ({ mode, onGoDocuments }) => {
  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyBannerCard}>
        <View style={styles.emptyIconCircle}>
          <FileText size={26} color={colors.primary} />
        </View>
        <Text style={styles.emptyHeadline}>
          {mode === 'pending'
            ? 'ບໍ່ມີເອກະສານລໍຖ້າທ່ານເຊັນໃນຕອນນີ້'
            : 'ທ່ານຍັງບໍ່ໄດ້ສົ່ງຄຳຂໍເຊັນເອກະສານ'}
        </Text>
        <Text style={styles.emptySub}>
          {mode === 'pending'
            ? 'ເມື່ອພະນັກງານ ຫຼື ພະແນກສົ່ງຄຳຂໍເຊັນມາຫາທ່ານ ເສັ້ນທາງການອະນຸມັດຈະປາກົດຢູ່ນີ້'
            : 'ເລີ່ມຕົ້ນສົ່ງຄຳຂໍເຊັນ ແລະ ຕິດຕາມສະຖານະແຕ່ລະຂັ້ນຕອນໄດ້ງ່າຍໆ ຕາມຂັ້ນຕອນດ້ານລຸ່ມ'}
        </Text>
      </View>

      <View style={styles.roadmapCard}>
        <SectionHeader title="ຂັ້ນຕອນການເຊັນເອກະສານ" />

        {ROADMAP_STEPS.map((item, idx) => {
          const IconComponent = item.icon;
          const isLast = idx === ROADMAP_STEPS.length - 1;
          return (
            <View key={item.step} style={styles.roadmapRow}>
              <View style={styles.roadmapAxis}>
                <View style={styles.roadmapBadge}>
                  <IconComponent size={16} color={colors.onPrimary} />
                </View>
                {!isLast && <View style={styles.roadmapVerticalLine} />}
              </View>

              <View
                style={[
                  styles.roadmapContent,
                  !isLast && styles.roadmapContentSpaced,
                ]}
              >
                <Text style={styles.roadmapStepLabel}>
                  ຂັ້ນຕອນ {item.step}
                </Text>
                <Text style={styles.roadmapTitle}>{item.title}</Text>
                <Text style={styles.roadmapDesc}>{item.desc}</Text>
              </View>
            </View>
          );
        })}

        <Button
          title="ໄປທີ່ຄັງເອກະສານ"
          onPress={onGoDocuments}
          style={styles.goDocsBtn}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  stepperCard: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.md,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    marginBottom: spacing.sm,
  },
  node: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeDone: {
    backgroundColor: colors.success,
  },
  nodeActive: {
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: colors.brandSoft,
    width: 32,
    height: 32,
  },
  nodeDeclined: {
    backgroundColor: colors.danger,
  },
  nodeDeclinedMuted: {
    backgroundColor: colors.dangerLight,
    borderWidth: 1.5,
    borderColor: colors.danger,
  },
  nodePending: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  line: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    marginHorizontal: 4,
  },
  lineDone: {
    backgroundColor: colors.success,
  },
  lineDashed: {
    height: 0,
    borderTopWidth: 2,
    borderStyle: 'dashed',
  },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  labelCol: {
    flex: 1,
    alignItems: 'flex-start',
  },
  labelColCenter: {
    alignItems: 'center',
  },
  labelColEnd: {
    alignItems: 'flex-end',
  },
  stepIndex: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 10,
    lineHeight: 14,
    color: colors.success,
  },
  stepTitle: {
    fontFamily: fontFamilies.laoBold,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textPrimary,
  },
  stepMeta: {
    ...textStyles.caption,
    fontSize: 11,
    lineHeight: 15,
    color: colors.textSubtle,
  },
  stepDate: {
    fontFamily: fontFamilies.latinMedium,
    fontSize: 10,
    lineHeight: 14,
    color: colors.textMuted,
  },
  emptyWrap: {
    gap: spacing.base,
    paddingTop: spacing.xs,
  },
  emptyBannerCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    ...shadows.sm,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  emptyHeadline: {
    ...textStyles.h3,
    fontSize: 16,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptySub: {
    ...textStyles.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSubtle,
    textAlign: 'center',
    marginTop: 4,
  },
  roadmapCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    ...shadows.sm,
  },
  roadmapRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.md,
  },
  roadmapAxis: {
    alignItems: 'center',
    width: 34,
  },
  roadmapBadge: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  roadmapVerticalLine: {
    flex: 1,
    width: 2.5,
    backgroundColor: colors.brandSoft,
    marginVertical: 4,
    borderRadius: 2,
  },
  roadmapContent: {
    flex: 1,
  },
  roadmapContentSpaced: {
    paddingBottom: spacing.base,
  },
  roadmapStepLabel: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 11,
    lineHeight: 16,
    color: colors.primary,
  },
  roadmapTitle: {
    ...textStyles.bodySemiBold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  roadmapDesc: {
    ...textStyles.caption,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSubtle,
    marginTop: 2,
  },
  goDocsBtn: {
    marginTop: spacing.base,
  },
});
