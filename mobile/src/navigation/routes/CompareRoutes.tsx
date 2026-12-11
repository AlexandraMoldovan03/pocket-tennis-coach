import { CompareScreen } from '../../screens/CompareScreen';
import { ReferenceCompareScreen } from '../../screens/ReferenceCompareScreen';
import { ReferencePickerScreen } from '../../screens/ReferencePickerScreen';
import { StrokePickerScreen } from '../../screens/StrokePickerScreen';
import { StrokeStackScreen } from '../../screens/StrokeStackScreen';
import { RouteFrame } from '../RouteFrame';
import { useStrokeSelection } from '../StrokeSelectionContext';
import type { RootStackScreenProps } from '../types';

export function CompareRoute({ navigation, route }: RootStackScreenProps<'Compare'>) {
  return (
    <RouteFrame>
      <CompareScreen firstId={route.params.firstId} secondId={route.params.secondId} onBack={navigation.goBack} />
    </RouteFrame>
  );
}

export function StrokePickerRoute({ navigation, route }: RootStackScreenProps<'StrokePicker'>) {
  const { selection, setSelection } = useStrokeSelection();
  return (
    <RouteFrame>
      <StrokePickerScreen
        currentSession={route.params.session}
        selection={selection}
        onSelectionChange={setSelection}
        onBack={navigation.goBack}
        onCompare={() => navigation.navigate('StrokeCompare')}
      />
    </RouteFrame>
  );
}

export function StrokeCompareRoute({ navigation }: RootStackScreenProps<'StrokeCompare'>) {
  const { selection } = useStrokeSelection();
  return (
    <RouteFrame>
      {/* The picker opens this only with two or more strokes chosen. */}
      {selection.length >= 2 && <StrokeStackScreen selection={selection} onBack={navigation.goBack} />}
    </RouteFrame>
  );
}

export function ReferencePickerRoute({ navigation, route }: RootStackScreenProps<'ReferencePicker'>) {
  const { sessionId } = route.params;
  return (
    <RouteFrame>
      <ReferencePickerScreen
        sessionId={sessionId}
        onBack={navigation.goBack}
        onSelect={(referenceId) => navigation.navigate('Reference', { sessionId, referenceId })}
      />
    </RouteFrame>
  );
}

export function ReferenceRoute({ navigation, route }: RootStackScreenProps<'Reference'>) {
  return (
    <RouteFrame>
      <ReferenceCompareScreen
        sessionId={route.params.sessionId}
        referenceId={route.params.referenceId}
        onBack={navigation.goBack}
      />
    </RouteFrame>
  );
}
