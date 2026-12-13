// Signs release builds with the key described by the properties file that
// VOAI_SIGNING_PROPERTIES names. The key and its password stay outside the
// project. Without it a release build stops, so a test key is never shipped.
const { withAppBuildGradle } = require('expo/config-plugins')

const SIGNING = `
        release {
            def described = System.getenv('VOAI_SIGNING_PROPERTIES') ?: "\${System.getProperty('user.home')}/.voai-signing/voai-release.properties"
            def source = new File(described)
            if (source.exists()) {
                def key = new Properties()
                source.withInputStream { key.load(it) }
                storeFile new File(source.parentFile, key.getProperty('storeFile'))
                storePassword key.getProperty('storePassword')
                keyAlias key.getProperty('keyAlias')
                keyPassword key.getProperty('keyPassword')
            }
        }`

function addSigning(gradle) {
  if (gradle.includes('VOAI_SIGNING_PROPERTIES')) return gradle
  const withKey = gradle.replace(/signingConfigs\s*\{/, (found) => `${found}${SIGNING}`)
  // Only the release build type; the debug one keeps the debug key.
  const result = withKey.replace(/(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.release')
  if (withKey === gradle || result === withKey) throw new Error('Could not set release signing in build.gradle.')
  return result
}

module.exports = (config) => withAppBuildGradle(config, (modified) => {
  modified.modResults.contents = addSigning(modified.modResults.contents)
  return modified
})
