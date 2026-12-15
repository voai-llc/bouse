// Bouse's face moves while it thinks and works, as animated WebP pictures.
// Android needs an extra decoder for those, which Expo leaves out by default.
const { withGradleProperties } = require('expo/config-plugins')

module.exports = (config) => withGradleProperties(config, (modified) => {
  const items = modified.modResults.filter((item) => !(item.type === 'property' && item.key === 'expo.webp.animated'))
  items.push({ type: 'property', key: 'expo.webp.animated', value: 'true' })
  modified.modResults = items
  return modified
})
