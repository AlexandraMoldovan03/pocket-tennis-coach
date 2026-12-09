import * as ImagePicker from 'expo-image-picker';

import type { LocalVideo } from './types';

export type PickVideoResult =
  | { status: 'selected'; video: LocalVideo }
  | { status: 'canceled' }
  | { status: 'error'; message: string };

// Read access to the library lets the picker copy the recorded file itself.
// Without it, iOS hands over a slow-motion clip already rendered at 30 fps with
// its timing stretched (a 26 s 120 fps clip arrives as 78 s), which makes every
// duration and speed wrong. Picking still works if the user declines.
async function ensureLibraryReadAccess(): Promise<void> {
  try {
    const current = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (current.status === 'undetermined') {
      await ImagePicker.requestMediaLibraryPermissionsAsync();
    }
  } catch {
    // The picker itself needs no permission, so carry on without it.
  }
}

// Opens the system video library (PHPicker on iOS 14+). `Passthrough` copies the
// original recorded file when library access was granted and never transcodes;
// `Current` avoids a compatibility re-encode otherwise. The file never leaves the device.
export async function pickVideo(): Promise<PickVideoResult> {
  await ensureLibraryReadAccess();
  let result: ImagePicker.ImagePickerResult;
  try {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'videos',
      allowsEditing: false,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
      // Deprecated by Apple for the camera, but it is the switch expo-image-picker
      // uses to copy the original asset resource from the library.
      videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
    });
  } catch {
    return { status: 'error', message: 'The video library could not be opened. Please try again.' };
  }

  if (result.canceled) {
    return { status: 'canceled' };
  }

  const asset = result.assets[0];
  if (!asset || asset.type !== 'video') {
    return { status: 'error', message: 'The selected file is not a supported video.' };
  }

  return {
    status: 'selected',
    video: {
      uri: asset.uri,
      metadata: {
        durationMs: asset.duration ?? null,
        width: asset.width > 0 ? asset.width : null,
        height: asset.height > 0 ? asset.height : null,
        fileSizeBytes: asset.fileSize ?? null,
        fileName: asset.fileName ?? null,
        mimeType: asset.mimeType ?? null,
      },
    },
  };
}
