import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';

type ListGroupProps = {
  children: ReactNode;
};

// An iOS "inset grouped" list: rows share one rounded surface and are divided by
// hairlines, instead of each row being its own bordered card.
export function ListGroup({ children }: ListGroupProps) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.group}>
      {rows.map((row, index) => (
        <Fragment key={row.key ?? index}>
          {index > 0 && <View style={styles.separator} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  separator: {
    height: layout.hairline,
    marginLeft: spacing.lg,
    backgroundColor: colors.borderStrong,
  },
});
