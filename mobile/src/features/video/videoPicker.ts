import * as ImagePicker from 'expo-image-picker';

import type { LocalVideo } from './types';

export type PickVideoResult =
  | { status: 'selected'; video: LocalVideo }
  | { status: 'canceled' }
  | { status: 'error'; message: string };

// Opens the system video library. On iOS 14+ this is PHPicker, which runs out of
// process and needs no photo-library permission. `Current` keeps the original
// file instead of transcoding it, and the file never leaves the device.
export async function pickVideo(): Promise<PickVideoResult> {
  let result: ImagePicker.ImagePickerResult;
  try {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'videos',
      allowsEditing: false,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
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
