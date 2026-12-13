// Bouse is built for phones only: 64-bit ARM (arm64-v8a). This keeps the APK
// small and leaves out 32-bit phones, x86 emulators and Chromebooks.
const { withGradleProperties } = require('expo/config-plugins')

module.exports = (config) => withGradleProperties(config, (modified) => {
  const items = modified.modResults.filter((item) => !(item.type === 'property' && item.key === 'reactNativeArchitectures'))
  items.push({ type: 'property', key: 'reactNativeArchitectures', value: 'arm64-v8a' })
  modified.modResults = items
  return modified
})
