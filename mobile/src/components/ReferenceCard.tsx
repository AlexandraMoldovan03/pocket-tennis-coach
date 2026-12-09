import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from './ui';
import { markReference, unmarkReference } from '../features/sessions/sessionsClient';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type ReferenceCardProps = {
  sessionId: string;
  initialLabel: string | null;
  onCompare: () => void;
  // Keeps the parent's copy of the result in sync after marking/unmarking.
  onLabelChange: (label: string | null) => void;
};

// Lets a saved session be compared with a reference, or become one itself
// (for example a video of a coach or of a player the user may use).
export function ReferenceCard({ sessionId, initialLabel, onCompare, onLabelChange }: ReferenceCardProps) {
  const [label, setLabel] = useState(initialLabel);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const trimmed = draft.trim();
    if (!trimmed || isBusy) {
      return;
    }
    setIsBusy(true);
    setError(null);
    const result = await markReference(sessionId, trimmed);
    setIsBusy(false);
    if (result.status === 'success') {
      setLabel(result.data.referenceLabel);
      onLabelChange(result.data.referenceLabel);
      setIsEditing(false);
    } else {
      setError(result.message);
    }
  }

  async function remove() {
    setIsBusy(true);
    setError(null);
    const result = await unmarkReference(sessionId);
    setIsBusy(false);
    if (result.status === 'success') {
      setLabel(null);
      onLabelChange(null);
    } else {
      setError(result.message);
    }
  }

  return (
    <View style={styles.card}>
      <Button variant="secondary" label="Compare With a Reference" icon="users" onPress={onCompare} />

      {label !== null ? (
        <View style={styles.markedRow}>
          <Feather name="award" size={18} color={colors.info} />
          <Text style={styles.markedText}>
            Used as reference: <Text style={styles.markedLabel}>{label}</Text>
          </Text>
          <Button variant="secondary" label="Remove" onPress={remove} disabled={isBusy} />
        </View>
      ) : isEditing ? (
        <View style={styles.form}>
          <Text style={styles.hint}>
            Name this reference, e.g. “Coach forehand”. Only use videos you are allowed to use.
          </Text>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Reference name"
            placeholderTextColor={colors.textTertiary}
            maxLength={40}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={save}
            style={styles.input}
            accessibilityLabel="Reference name"
          />
          <View style={styles.formButtons}>
            <View style={styles.flex}>
              <Button variant="secondary" label="Cancel" onPress={() => setIsEditing(false)} disabled={isBusy} />
            </View>
            <View style={styles.flex}>
              <Button variant="secondary" label="Save" icon="check" onPress={save} disabled={isBusy || !draft.trim()} />
            </View>
          </View>
        </View>
      ) : (
        <Button variant="secondary" label="Use as Reference" icon="award" onPress={() => setIsEditing(true)} />
      )}

      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  markedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.infoSoft,
    borderRadius: radius.md,
  },
  markedText: {
    ...typography.caption,
    flex: 1,
    color: colors.textSecondary,
  },
  markedLabel: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  form: {
    gap: spacing.md,
  },
  hint: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  input: {
    ...typography.body,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  formButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  error: {
    ...typography.caption,
    color: colors.caution,
  },
});
