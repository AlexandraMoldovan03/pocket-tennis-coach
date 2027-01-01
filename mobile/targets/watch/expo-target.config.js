/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'watch',
  name: 'PTCWatch',
  displayName: 'Tennis Coach',
  bundleIdentifier: '.watch',
  icon: '../../assets/icon.png',
  // CMBatchedSensorManager needs watchOS 10.
  deploymentTarget: '10.0',
  frameworks: ['SwiftUI', 'CoreMotion', 'HealthKit', 'WatchConnectivity'],
  colors: { $accent: '#B4E352' },
  // A workout session is what keeps the sensors running with the wrist down.
  entitlements: { 'com.apple.developer.healthkit': true },
};
