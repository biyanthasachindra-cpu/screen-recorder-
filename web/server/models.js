// Catalog of the neural models the cloud-equivalent features would need.
//
// This file exists to make the gap explicit and actionable rather than hidden.
// Each entry names the exact file, its size, its licence and where it comes
// from. The server checks for the file in .media-data/models/ and flips the
// corresponding capability on when it is present. Nothing here is downloaded
// automatically: model hosts are unreachable from this machine, and downloading
// multi-hundred-megabyte weights without asking would be both slow and rude.
//
// To enable a capability, drop the file into:
//   web/.media-data/models/<filename>
// then reload the editor. The capability turns on and the job handlers use it.

export const MODEL_CATALOG = [
  {
    id: 'realesrgan-x4',
    task: 'superres',
    label: 'Real-ESRGAN ×4 (neural super-resolution)',
    filename: 'RealESRGAN_x4plus.onnx',
    bytes: 67_000_000,
    license: 'BSD-3-Clause',
    sourceUrl: 'https://github.com/xinntao/Real-ESRGAN/releases',
    note:
      'Turn 640x360 into 2560x1440 with invented plausible detail. Requires an ' +
      'ONNX export; the upstream release ships PyTorch .pth weights, so this ' +
      'needs a conversion step.',
  },
  {
    id: 'deoldify',
    task: 'colorize',
    label: 'DeOldify colourisation',
    filename: 'deoldify.onnx',
    bytes: 250_000_000,
    license: 'MIT (weights: CC BY-NC 4.0)',
    sourceUrl: 'https://github.com/jantic/DeOldify',
    note:
      'Colourises black-and-white footage. Non-commercial licence on the weights, ' +
      'so it is opt-in and never bundled.',
  },
  {
    id: 'wav2lip',
    task: 'avatar',
    label: 'Wav2Lip talking head',
    filename: 'wav2lip.onnx',
    bytes: 430_000_000,
    license: 'Non-commercial research only',
    sourceUrl: 'https://github.com/Rudrabha/Wav2Lip',
    note:
      'Drives a face from an audio track. Research licence prohibits commercial ' +
      'use, so this is deliberately not enabled by default even if weights exist.',
  },
];
