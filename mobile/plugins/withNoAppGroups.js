const fs = require('fs');
const path = require('path');
const { withEntitlementsPlist, withDangerousMod } = require('@expo/config-plugins');

const KEY = 'com.apple.security.application-groups';

/**
 * Our Apple bundle IDs have no App Group assigned, so no target may carry the
 * application-groups entitlement. onesignal-expo-plugin adds it to the main app
 * entitlements, to the NSE entitlements file, and to the EAS appExtensions
 * credentials config. Strip all three. OneSignal push still works without it;
 * only badges and confirmed delivery degrade.
 *
 * This plugin applies onesignal-expo-plugin itself (props passed as options):
 * mods run in reverse registration order, so our mods are registered first (they
 * run after onesignal's), and the EAS extra is cleaned after onesignal sets it.
 */
function stripFromEntitlementsFile(file) {
  if (!fs.existsSync(file)) return;
  const xml = fs.readFileSync(file, 'utf8');
  const out = xml.replace(new RegExp(`\\s*<key>${KEY}</key>\\s*<array>[\\s\\S]*?</array>`, 'g'), '');
  if (out !== xml) fs.writeFileSync(file, out);
}

module.exports = function withNoAppGroups(config, oneSignalProps) {
  config = withEntitlementsPlist(config, (c) => {
    delete c.modResults[KEY];
    return c;
  });
  config = withDangerousMod(config, ['ios', async (c) => {
    const iosDir = path.join(c.modRequest.projectRoot, 'ios');
    const nse = path.join(iosDir, 'OneSignalNotificationServiceExtension', 'OneSignalNotificationServiceExtension.entitlements');
    stripFromEntitlementsFile(nse);
    return c;
  }]);
  config = require('onesignal-expo-plugin')(config, oneSignalProps);
  // EAS-managed credentials: don't request the capability for extensions.
  const exts = config.extra?.eas?.build?.experimental?.ios?.appExtensions;
  if (Array.isArray(exts)) for (const e of exts) if (e.entitlements) delete e.entitlements[KEY];
  return config;
};
